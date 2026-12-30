#!/bin/bash
# Bento OS - Automatic Updates (macOS, 1.0.433). Run every 2 minutes by launchd (~/Library/LaunchAgents/com.vivaldios.autoupdate.plist,
# set up by the installer). It only looks: is there a newer Bento OS on GitHub than the one in Vivaldi? Then it starts
# Vivaldi OS Updater, which downloads it, checks its signature and installs it (macOS lets only that app change Vivaldi).
# Off: Bento OS Settings > Update > Automatic Updates (Bento OS's own note in Vivaldi's Preferences, read here).
set -u
UD="$HOME/Library/Application Support/Vivaldi"; VO="$UD/VivaldiOS"; P="$UD/Default/Preferences"
RES="/Applications/Vivaldi.app/Contents/Frameworks/Vivaldi Framework.framework/Versions/Current/Resources/vivaldi"
UPD="$HOME/Applications/Vivaldi OS Updater.app"
# 1.0.469: a quick text search (Vivaldi writes Preferences as one compact line) - no parsing the whole file each time
flag() { grep -oE "\"$1\":(true|false)" "$P" 2>/dev/null | head -1 | cut -d: -f2; }
# 1.0.499: VIVALDI'S BENTO OS ICON FOLLOWS THE MAC'S LIGHT / DARK - always, within seconds: the toggle (Control Center,
# System Settings) and Auto (Light by day, Dark at night). Bento OS's own look no longer holds it (Bento OS follows the Mac
# anyway). Vivaldi OS Updater changes it (macOS lets only it change Vivaldi): it sets the look written to icons/want.
# "icon [light|dark]": only this - run by com.vivaldios.look (it hears every Mac switch and passes the look) and by
# com.vivaldios.icon (a fallback: the Mac's preferences or Vivaldi's changed)
icon_check() {
  # 1.0.513: the icon is ADAPTIVE now (Bento OS's Assets.car in Vivaldi: macOS shows white in Light, black in Dark, by itself).
  # This only checks it is in Vivaldi (a Vivaldi update brings Vivaldi's own back) and asks Vivaldi OS Updater to put it
  # there - at most once a minute. Then the Dock draws it again (look-watch --nudge: no Dock restart)
  local C="$VO/icons/Bento.car" A=/Applications/Vivaldi.app
  [[ -f "$C" && -d "$UPD" && -d "$A" ]] || return 0
  cmp -s "$C" "$A/Contents/Resources/Assets.car" && [[ ! -e "$A/Icon"$'\r' ]] && return 0
  local T="$VO/icons/tried"
  (( $(date +%s) - $(awk '{print $NF}' "$T" 2>/dev/null || echo 0) < 60 )) && return 0
  date +%s > "$T"; : > "$VO/icon.go"; open -g -j "$UPD"
  local i; for i in $(seq 40); do sleep 0.5; cmp -s "$C" "$A/Contents/Resources/Assets.car" && { "$VO/look-watch" --nudge 2>/dev/null; break; }; done
}
if [[ "${1:-}" == icon ]]; then icon_check "${2:-}"; exit 0; fi
[[ -d "$UPD" ]] || exit 0
# 1.0.459: no Bento OS in Vivaldi (Vivaldi updated itself): put it back now (at most every 30 minutes), so the next start has
# it. 1.0.462: also while Vivaldi is open (you start Vivaldi from its own icon now) - then, once it is back, one question:
# restart Vivaldi now to see it (Later: it shows at your next start)
# 1.0.523: run the moment Vivaldi's app changes too (launchd WatchPaths on its Info.plist), not only every 2 minutes - and it
# waits for the repair, then: a Vivaldi its update has JUST started (under 3 minutes) restarts at once, without asking
# (nothing of yours is lost: the update restarted it a moment ago, your tabs come back); one in use longer: asked, as before
vup() { local p; p="$(pgrep -x Vivaldi | head -1)"; [[ -n "$p" ]] || return 1
  local e; e="$(ps -o etime= -p "$p" | tr -d ' ')"; local d=0 h=0 m=0 s=0
  [[ "$e" == *-* ]] && { d="${e%%-*}"; e="${e#*-}"; }
  IFS=: read -r a b c <<< "$e"; if [[ -n "$c" ]]; then h=$a; m=$b; s=$c; else m=$a; s=$b; fi
  echo $(( 10#$d*86400 + 10#$h*3600 + 10#$m*60 + 10#$s )); }
# 1.0.576: is the open Vivaldi one that started before Bento OS's files came? (one opened after them has Bento OS: nothing to
# ask) And: launch-mac.sh restarting Vivaldi just now does the rest itself
vearly() { local u; u="$(vup)" || return 1; (( $(date +%s) - u <= $(stat -f %m "$RES/custom-version.js" 2>/dev/null || echo 0) )); }
launching() { pgrep -f "VivaldiOS/launch-mac.sh restart" >/dev/null; }
if [[ ! -f "$RES/custom-version.js" ]]; then
  S="$VO/auto-update.tried"; (( $(date +%s) - $(cut -d' ' -f2 "$S" 2>/dev/null || echo 0) < $(grep -q "NO ACCESS" "$VO/auto-update.log" 2>/dev/null && echo 1800 || echo 300) )) && exit 0      # (1.0.576: again after 5 minutes, not 30)
  mkdir -p "$VO"; echo "repair $(date +%s)" > "$S"
  : > "$VO/auto-update.go"; open -g -j "$UPD"
  for i in $(seq 90); do sleep 1; [[ -f "$RES/custom-version.js" ]] && break; done
  [[ -f "$RES/custom-version.js" ]] || exit 0
  launching || : > "$VO/repaired-while-open"
fi
if [[ -f "$VO/repaired-while-open" ]]; then
  rm -f "$VO/repaired-while-open"
  { launching || ! vearly; } && exit 0
  up="$(vup || echo -1)"
  if (( up >= 0 && up < 180 )) && [[ -x "$VO/launch-mac.sh" ]]; then "$VO/launch-mac.sh" restart >/dev/null 2>&1 & exit 0; fi
  if pgrep -x Vivaldi >/dev/null; then
    a="$(osascript -e 'display dialog "Vivaldi updated itself. Bento OS is back in it - restart Vivaldi to see it (your tabs come back)." with title "Bento OS" buttons {"Later", "Restart Vivaldi"} default button "Restart Vivaldi" giving up after 900' 2>/dev/null)"
    if [[ "$a" == *"Restart Vivaldi"* && -x "$VO/launch-mac.sh" ]]; then "$VO/launch-mac.sh" restart >/dev/null 2>&1 & fi
  fi
  exit 0
fi
icon_check
# (1.0.634: Automatic Updates off stops only the updates below - never Bento OS going back into an updated Vivaldi, above)
[[ "$(flag bento-os-auto-update)" == false ]] && exit 0
# 1.0.469: GitHub is asked at most every 30 minutes (the check above, for a missing Bento OS, stays every 2 minutes).
# Update Now does not wait: it starts Vivaldi OS Updater itself
C="$VO/auto-update.checked"; (( $(date +%s) - $(cat "$C" 2>/dev/null || echo 0) < 1800 )) && exit 0
mkdir -p "$VO"; date +%s > "$C"
have="$(sed -n 's/.*vosVersion = "\([0-9.]*\)".*/\1/p' "$RES/custom-version.js")"
repo="$(sed -n 's/.*vosRepo = "\([A-Za-z0-9_.-]*\/[A-Za-z0-9_.-]*\)".*/\1/p' "$RES/custom-version.js")"; repo="${repo:-AbdullahEgh/bento-os}"
[[ "$(flag bento-os-beta)" == true ]] && repo="AbdullahEgh/bento-os-beta"
# 1.0.484: a NEWER CLAUDE on the Chrome Web Store (and Claude for Vivaldi made here) - the updater installs this Bento OS
# again, which makes the new Claude for Vivaldi; Bento OS then reloads it. No zip, no Unzip Line
cl=""
if [[ -f "$VO/claude-for-vivaldi.built" ]]; then
  cv="$(curl -sf -m 20 "https://clients2.google.com/service/update2/crx?response=updatecheck&acceptformat=crx3&prodversion=145.0.0.0&x=id%3Dfcoeoabgfenejglbffodgkkbkcdhcgfn%26v%3D0.0.0%26uc" 2>/dev/null | grep -o 'version="[0-9.]*"' | tail -1 | tr -dc 0-9.)"
  cb="$(cut -d' ' -f1 "$VO/claude-for-vivaldi.built" | sed 's/_[0-9]*$//')"
  [[ "$cv" =~ ^[0-9]+(\.[0-9]+)+$ && -n "$cb" && "$cv" != "$cb" && "$(printf '%s\n%s\n' "$cb" "$cv" | sort -V | tail -1)" == "$cv" ]] && cl="claude-$cv"
fi
url="$(curl -fsSLI --max-time 20 -o /dev/null -w '%{url_effective}' "https://github.com/$repo/releases/latest" 2>/dev/null)" || url=""
v="${url##*/}"; v="${v#v}"
if [[ "$v" =~ ^[0-9]+(\.[0-9]+)+$ && -n "$have" && "$v" != "$have" && "$(printf '%s\n%s\n' "$have" "$v" | sort -t. -k1,1n -k2,2n -k3,3n | tail -1)" == "$v" ]]; then :
elif [[ -n "$cl" ]]; then v="$cl"
else exit 0; fi
# the same version tried less than 30 minutes ago (it needed a restart, or failed): again once Vivaldi is closed - and
# 1.0.469: a try with Vivaldi closed that still failed waits the 30 minutes too (no download every 2 minutes)
S="$VO/auto-update.tried"; how=open; pgrep -x Vivaldi >/dev/null || how=closed
if [[ "$(cut -d' ' -f1 "$S" 2>/dev/null)" == "$v" ]] && (( $(date +%s) - $(cut -d' ' -f2 "$S" 2>/dev/null || echo 0) < 1800 )) && [[ $how == open || "$(cut -d' ' -f3 "$S" 2>/dev/null)" == closed ]]; then exit 0; fi
echo "$v $(date +%s) $how" > "$S"
mkdir -p "$VO"; : > "$VO/auto-update.go"
open -g -j "$UPD"
