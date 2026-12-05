#!/bin/bash
# Bento OS 1.0.439 - CLAUDE FOR VIVALDI. Vivaldi answers Chrome's tab group calls but keeps no groups, so the Claude
# extension cannot find the tabs it works in (it can't read or control them). This makes "Claude for Vivaldi" from YOUR
# copy of the Claude extension (from the Chrome Web Store, in Vivaldi): the same extension, with vos-tabgroups.js loaded
# first in each part of it. Same ID and sign-in (its own key is kept). Nothing of Anthropic's is in Bento OS: it is made
# here, from your Vivaldi. Run by the installer; again only when the store version (or this fix) changed.
# Load it once: vivaldi://extensions > Developer mode > Load unpacked > ~/Library/Application Support/Claude for Vivaldi
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
ID=fcoeoabgfenejglbffodgkkbkcdhcgfn
UD="$HOME/Library/Application Support/Vivaldi"
OUT="$HOME/Library/Application Support/Claude for Vivaldi"
# the Claude app (Claude Code, the desktop app) talks to the extension: its address, as Chrome has it
NM="com.anthropic.claude_browser_extension.json"; CN="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts/$NM"
if [[ -f "$CN" && ! -f "$UD/NativeMessagingHosts/$NM" ]]; then mkdir -p "$UD/NativeMessagingHosts" && cp "$CN" "$UD/NativeMessagingHosts/$NM"; fi
SRC="$(ls -d "$UD/Default/Extensions/$ID"/*/ 2>/dev/null | sort -V | tail -1)"; SRC="${SRC%/}"
if [[ -z "$SRC" || ! -f "$SRC/manifest.json" ]]; then exit 0; fi          # (no Claude extension in this Vivaldi: nothing to make)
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
wr("$x/manifest.json", JSON::PP->new->utf8->pretty->canonical->encode($m));
my $sw = $m->{background}{service_worker} or die "no service worker\n"; my $p = "$x/$sw"; my $s = rd($p);
if (index($s, "vos-tabgroups") < 0) { wr($p, ((($m->{background}{type} // "") eq "module") ? "import \"/vos-tabgroups.js\";\n" : "importScripts(\"/vos-tabgroups.js\");\n") . $s) }
opendir(my $d, $x) or die; for my $h (grep { /\.html$/i } readdir $d) {
  my $t = rd("$x/$h"); next if index($t, "vos-tabgroups") >= 0;
  ($t =~ s/(<head[^>]*>)/$1\n    <script src="\/vos-tabgroups.js"><\/script>/i) or ($t = "<script src=\"/vos-tabgroups.js\"></script>\n" . $t);
  wr("$x/$h", $t) }
print "Claude for Vivaldi $m->{version}\n";
PL
mkdir -p "$OUT" "$UD/VivaldiOS" && rsync -a --delete "$TMP/x/" "$OUT/" && echo "$STAMP" > "$SF"
echo "Claude for Vivaldi: ready in $OUT"
