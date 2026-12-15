#!/bin/bash
# Bento OS 1.0.439 - CLAUDE FOR VIVALDI. Vivaldi answers Chrome's tab group calls but keeps no groups, so the Claude
# extension cannot find the tabs it works in (it can't read or control them). This makes "Claude for Vivaldi" from YOUR
# copy of the Claude extension (from the Chrome Web Store, in Vivaldi): the same extension, with vos-tabgroups.js loaded
# first in each part of it. Same ID and sign-in (its own key is kept). Nothing of Anthropic's is in Bento OS: it is made
# here, from your Vivaldi. Run by the installer; again only when the store version (or this fix) changed.
# Load it once: vivaldi://extensions > Developer mode > drop the folder ~/Library/Application Support/Claude for Vivaldi on it
# (or Load unpacked). After that it stays up to date by itself: Bento OS reloads it when a newer one was made.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
ID=fcoeoabgfenejglbffodgkkbkcdhcgfn
UD="$HOME/Library/Application Support/Vivaldi"
OUT="$HOME/Library/Application Support/Claude for Vivaldi"
# the Claude app (Claude Code, the desktop app) talks to the extension: its address, as Chrome has it
NM="com.anthropic.claude_browser_extension.json"; CN="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts/$NM"
if [[ -f "$CN" && ! -f "$UD/NativeMessagingHosts/$NM" ]]; then mkdir -p "$UD/NativeMessagingHosts" && cp "$CN" "$UD/NativeMessagingHosts/$NM"; fi
SRC="$(ls -d "$UD/Default/Extensions/$ID"/*/ 2>/dev/null | sort -V | tail -1)"; SRC="${SRC%/}"; [[ -f "$SRC/manifest.json" ]] || SRC=""
# 1.0.449: no need to add Claude from the store first, or to keep it there - the newest Claude comes from Google's own
# Chrome Web Store download, checked: Google's SHA-256 of it, and its key is Claude's ID. 1.0.451: looked for on every install
# (this runs only then): one small question to Google, the download only when there is a newer Claude
DL="$UD/VivaldiOS/claude-store"; mkdir -p "$DL"
vnum() { basename "$1" | sed 's/_[0-9]*$//'; }
rm -f "$DL/checked"
{ T2="$(mktemp -d)"
  X="$(curl -sf -m 30 "https://clients2.google.com/service/update2/crx?response=updatecheck&acceptformat=crx3&prodversion=145.0.0.0&x=id%3D$ID%26v%3D0.0.0%26uc" 2>/dev/null)"
  U="$(sed -n 's/.*codebase="\([^"]*\)".*/\1/p' <<<"$X")"; H="$(sed -n 's/.*hash_sha256="\([0-9a-f]*\)".*/\1/p' <<<"$X")"; V="$(sed -n 's/.* version="\([0-9.]*\)".*/\1/p' <<<"$X")"
  HAVE="$( { [[ -n "$SRC" ]] && vnum "$SRC"; ls "$DL" | grep -E '^[0-9.]+$'; echo 0; } | sort -V | tail -1)"
  if [[ "$U" == https://* && -n "$H" && -n "$V" && "$(printf '%s\n%s\n' "$HAVE" "$V" | sort -V | tail -1)" == "$V" && "$HAVE" != "$V" ]]; then
    if curl -sfL -m 300 -o "$T2/c.crx" "$U" && [[ "$(shasum -a 256 "$T2/c.crx" | cut -c1-64)" == "$H" ]] \
       && K="$(perl "$HERE/crx.pl" "$T2/c.crx" "$ID" "$T2/c.zip")" && mkdir "$T2/x" && ditto -x -k "$T2/c.zip" "$T2/x" && [[ -f "$T2/x/manifest.json" ]] \
       && VOS_KEY="$K" perl -MJSON::PP -e 'local $/; open(my $f,"<:raw",$ARGV[0]) or die; my $m=JSON::PP->new->utf8->relaxed->decode(<$f>); close $f;
            $m->{key} //= $ENV{VOS_KEY}; open($f,">:raw",$ARGV[0]) or die; print $f JSON::PP->new->utf8->pretty->canonical->encode($m); close $f' "$T2/x/manifest.json"; then
      rm -rf "$DL/$V" && mv "$T2/x" "$DL/$V" && echo "Claude $V: downloaded from the Chrome Web Store"
      for o in $(ls "$DL" | grep -E '^[0-9.]+$'); do [[ "$o" == "$V" ]] || rm -rf "$DL/$o"; done      # (the newest only)
    else echo "Claude: the Chrome Web Store download did not work (next install again)"; fi
  fi
  rm -rf "$T2"
}
D2="$(ls "$DL" | grep -E '^[0-9.]+$' | sort -V | tail -1)"
if [[ -n "$D2" && -f "$DL/$D2/manifest.json" ]] && [[ -z "$SRC" || "$(printf '%s\n%s\n' "$(vnum "$SRC")" "$D2" | sort -V | tail -1)" == "$D2" ]]; then SRC="$DL/$D2"; fi
if [[ -z "$SRC" ]]; then echo "Claude for Vivaldi: Claude could not be downloaded (no internet?) - next time"; exit 0; fi
STAMP="$(basename "$SRC") $(shasum "$HERE/vos-tabgroups.js" | cut -c1-12)"; SF="$UD/VivaldiOS/claude-for-vivaldi.built"
if [[ -f "$OUT/manifest.json" && "$(cat "$SF" 2>/dev/null)" == "$STAMP" ]]; then echo "Claude for Vivaldi: up to date"; exit 0; fi
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
cp -R "$SRC" "$TMP/x" && rm -rf "$TMP/x/_metadata" && cp "$HERE/vos-tabgroups.js" "$TMP/x/vos-tabgroups.js" || exit 0
perl -MJSON::PP - "$TMP/x" <<'PL' || { echo "Claude for Vivaldi: not made (this Claude version is not as expected)"; exit 0; }
use strict; my $x = shift;
sub rd { local $/; open(my $f, "<:raw", $_[0]) or die "$_[0]\n"; my $s = <$f>; close $f; $s }
sub wr { open(my $f, ">:raw", $_[0]) or die "$_[0]\n"; print $f $_[1]; close $f }
my $m = JSON::PP->new->utf8->relaxed->decode(rd("$x/manifest.json"));
die "no key: the ID would change\n" unless $m->{key};
$m->{name} = "Claude for Vivaldi"; delete $m->{update_url};             # (loaded from this folder: never swapped for the store one)
if (ref $m->{externally_connectable} eq "HASH") {                     # 1.0.466: Bento OS's window may tell it which desktop each tab is on
  my $v = "mpognobbkildjkofajifpdfhcoklimli"; my $i = $m->{externally_connectable}{ids} ||= []; push @$i, $v unless grep { $_ eq $v } @$i; }
for my $cs (@{ $m->{content_scripts} || [] }) { my $j = $cs->{js} or next; unshift @$j, "vos-tabgroups.js" unless grep { $_ eq "vos-tabgroups.js" } @$j; }   # 1.0.506: its pages' scripts too (quiet after an update)
wr("$x/manifest.json", JSON::PP->new->utf8->pretty->canonical->encode($m));
my $sw = $m->{background}{service_worker} or die "no service worker\n"; my $p = "$x/$sw"; my $s = rd($p);
if (index($s, "vos-tabgroups") < 0) { wr($p, ((($m->{background}{type} // "") eq "module") ? "import \"/vos-tabgroups.js\";\n" : "importScripts(\"/vos-tabgroups.js\");\n") . $s) }
opendir(my $d, $x) or die; for my $h (grep { /\.html$/i } readdir $d) {
  my $t = rd("$x/$h"); next if index($t, "vos-tabgroups") >= 0;
  ($t =~ s/(<head[^>]*>)/$1\n    <script src="\/vos-tabgroups.js"><\/script>/i) or ($t = "<script src=\"/vos-tabgroups.js\"></script>\n" . $t);
  wr("$x/$h", $t) }
# 1.0.493: Claude lets a chat use only its group's tabs, and only the chat that MADE the group (another chat - another desktop -
# gets its own tab alone). With "all tabs" on (the fix's ALL), its tab list is every open tab, new ones too, for every chat
sub walk { my $dir = shift; opendir(my $dh, $dir) or return; for my $e (grep { !/^\.\.?$/ } readdir $dh) { my $f = "$dir/$e";
  if (-d $f) { walk($f) } elsif ($f =~ /\.js$/i) { my $t = rd($f);
    next unless index($t, "async getValidTabIds(") >= 0 || index($t, "async isTabInSameGroup(") >= 0 || index($t, "TabContext(") >= 0 || index($t, "isInClaudesGroup(") >= 0 || index($t, "get_sidepanel_host_info") >= 0 || index($t, ".title??\"\",") >= 0;
    $t =~ s/(async getValidTabIds\((\w+)\)\{)(?!if\(globalThis)/$1if(globalThis.__vosAll)try{return(await chrome.tabs.query({})).filter(x=>x.id!=null&&x.id>=0).map(x=>x.id)}catch(_){}/;
    $t =~ s/(async isTabInSameGroup\((\w+),(\w+)\)\{)(?!if\(globalThis)/$1if(globalThis.__vosAll)return!0;/;
    # 1.0.497: Work mode's tab group (session / MCP) = every open tab too (vos-tabgroups.js __vosAllCtx)
    $t =~ s/(async getOrCreateSessionTabContext\((\w+),(\w+)\)\{)(?!if\(globalThis)/$1if(globalThis.__vosAllCtx)try{const _r=await globalThis.__vosAllCtx(this,"session");if(_r)return _r}catch(_){}/;
    $t =~ s/(async getOrCreateMcpTabContext\((\w+)\)\{)(?!if\(globalThis)/$1if(globalThis.__vosAllCtx)try{const _r=await globalThis.__vosAllCtx(this,"mcp");if(_r)return _r}catch(_){}/;
    # 1.0.499: the claude.ai chat in the panel (cowork iframe) starts with createIsolatedGroup(its tab), which insists the group
    # holds ONLY that tab - with every tab in Claude's one group it failed ("anchor tab-group initialization failed") and that
    # chat could not see or use any tab but its own. With __vosAll that check is skipped (the group is every tab)
    $t =~ s/if\(1!==(\w+)\.memberTabs\.length\|\|([^;]*?)\)throw new Error\(`createIsolatedGroup/if(!globalThis.__vosAll&&(1!==$1.memberTabs.length||$2))throw new Error(`createIsolatedGroup/;
    # 1.0.501: each tab in Claude's tab list also says its window, desktop, active, pinned, audible, asleep, last used
    # (vos-tabgroups.js __vosTab / __vosPick)
    $t =~ s/return\{id:([\w\$]+),title:([\w\$]+)\.title\|\|"Untitled",url:\2\.url\|\|""\}/return globalThis.__vosTab?globalThis.__vosTab($2,$1):{id:$1,title:$2.title||"Untitled",url:$2.url||""}/;
    $t =~ s/shared:([\w\$]+)\.shared\}\)\)\}/shared:$1.shared,...globalThis.__vosPick?.($1)}))}/;
    # 1.0.503: "SHARE THIS TAB?" - Claude offers (and claude.ai's Share button gives) only tabs that are NOT in Claude's group.
    # With every tab in its one group (ALL) no tab could be offered and claude.ai's Share click was dropped. With __vosAll those
    # three checks treat no tab as in the group (the other uses - the debugger, releasing a tab - are kept)
    $t =~ s/(?<!__vosAll&&)(?<![\w.\$])([\w\$]+)\.isInClaudesGroup\(([\w\$]+)\.id\)/(!globalThis.__vosAll&&$1.isInClaudesGroup($2.id))/g;
    $t =~ s/(async getSharedTabIds\((\w+)\)\{[^}]*?)(?<!__vosAll\?!1:)this\.isInClaudesGroup\((\w+)\)\.catch\(\(\)=>!0\)/$1(globalThis.__vosAll?!1:this.isInClaudesGroup($3).catch(()=>!0))/;
    # 1.0.504: CLAUDE PINNED AS AN APP - its chat page in a tab of its own (?vosApp=1, vos-tabgroups.js __vosAppTab): Claude
    # answers claude.ai inside it as it answers its side panel (else the chat said "Can't reach Claude in Chrome")
    $t =~ s/(get_sidepanel_host_info"===\w+\.type\)try\{const (\w+)=void 0===(\w+)\.tab)(?!\|\|)/$1||!!globalThis.__vosAppTab?.($3)/;
    $t =~ s/if\(void 0!==(\w+)\.tab\|\|!(\w+)\(\1\.origin\)\)return void (\w+)\(\{ok:!1,error:"Action not allowed/if((void 0!==$1.tab&&!globalThis.__vosAppTab?.($1))||!$2($1.origin))return void $3({ok:!1,error:"Action not allowed/;
    # 1.0.562: a chat that opens is told of one tab; its title now says how many are open, and where (vos-tabgroups.js __vosHow)
    $t =~ s/return\{tabId:([\w\$]+),title:([\w\$]+\(([\w\$]+)\.title\?\?"",\3\.url\?\?""\)),url:/return{tabId:$1,title:(globalThis.__vosHow||String)($2,$1),url:/;
    wr($f, $t) } } }
walk($x);
print "Claude for Vivaldi $m->{version}\n";
PL
mkdir -p "$OUT" "$UD/VivaldiOS" && rsync -a --delete "$TMP/x/" "$OUT/" && echo "$STAMP" > "$SF"
echo "Claude for Vivaldi: ready in $OUT"
