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
# 1.0.462/463: VIVALDI'S BENTO OS ICON FOLLOWS BENTO OS'S LOOK - Bento OS's own Light / Dark (it notes it in Vivaldi's Preferences
# as bento-os-dark; it follows the Mac unless you chose the other look), else the Mac's. Vivaldi OS Updater changes it (macOS
# lets only it change Vivaldi). "icon": only this - run by com.vivaldios.icon each time Vivaldi's Preferences change (seconds)
icon_check() {
  [[ -f "$VO/icons/mode" && -d "$UPD" ]] || return 0
  local m f os O; f="$(flag bento-os-dark)"
  # 1.0.498: the Mac's look as it is now - also in Auto (Light by day, Dark at night), where AppleInterfaceStyle is not written
  os=light; case "$(osascript -l JavaScript -e 'ObjC.import("AppKit");$.NSApplication.sharedApplication;ObjC.unwrap($.NSApp.effectiveAppearance.name)' 2>/dev/null)" in
    *Dark*) os=dark ;; *) [[ "$(defaults read -g AppleInterfaceStyle 2>/dev/null)" == Dark ]] && os=dark ;; esac
  # 1.0.497: THE MAC'S OWN LIGHT / DARK switched (com.vivaldios.icon also watches it): the icon follows it at once, and for a
  # minute (Bento OS follows the Mac too, and notes it in Vivaldi's Preferences a few seconds later); after that, Bento OS's look
  O="$VO/icons/os"
  if [[ "$(cut -d' ' -f1 "$O" 2>/dev/null)" != "$os" ]]; then echo "$os $(date +%s)" > "$O"; m=$os
  elif (( $(date +%s) - $(cut -d' ' -f2 "$O" 2>/dev/null || echo 0) < 60 )); then m=$os
  elif [[ "$f" == true ]]; then m=dark; elif [[ "$f" == false ]]; then m=light; else m=$os; fi
  [[ "$(cat "$VO/icons/mode")" == "$m" ]] && return 0
  local T="$VO/icons/tried"                                          # (the same look tried in the last 2 minutes: not again yet)
  [[ "$(cut -d' ' -f1 "$T" 2>/dev/null)" == "$m" ]] && (( $(date +%s) - $(cut -d' ' -f2 "$T" 2>/dev/null || echo 0) < 120 )) && return 0
  echo "$m $(date +%s)" > "$T"; : > "$VO/icon.go"; open -g -j "$UPD"
  # 1.0.483: the Dock keeps showing a running app's old icon - once Vivaldi has its new one, the Dock draws it again
  local i; for i in $(seq 40); do sleep 0.5; [[ "$(cat "$VO/icons/mode" 2>/dev/null)" == "$m" ]] && { pgrep -x Vivaldi >/dev/null && killall Dock 2>/dev/null; break; }; done
}
if [[ "${1:-}" == icon ]]; then icon_check; exit 0; fi
[[ "$(flag bento-os-auto-update)" == false ]] && { icon_check; exit 0; }
[[ -d "$UPD" ]] || exit 0
# 1.0.459: no Bento OS in Vivaldi (Vivaldi updated itself): put it back now (at most every 30 minutes), so the next start has
# it. 1.0.462: also while Vivaldi is open (you start Vivaldi from its own icon now) - then, once it is back, one question:
# restart Vivaldi now to see it (Later: it shows at your next start)
if [[ ! -f "$RES/custom-version.js" ]]; then
  S="$VO/auto-update.tried"; (( $(date +%s) - $(cut -d' ' -f2 "$S" 2>/dev/null || echo 0) < 1800 )) && exit 0
  mkdir -p "$VO"; echo "repair $(date +%s)" > "$S"; pgrep -x Vivaldi >/dev/null && : > "$VO/repaired-while-open"
  : > "$VO/auto-update.go"; open -g -j "$UPD"; exit 0
fi
if [[ -f "$VO/repaired-while-open" ]]; then
  rm -f "$VO/repaired-while-open"
  if pgrep -x Vivaldi >/dev/null; then
    a="$(osascript -e 'display dialog "Vivaldi updated itself. Bento OS is back in it - restart Vivaldi to see it (your tabs come back)." with title "Bento OS" buttons {"Later", "Restart Vivaldi"} default button "Restart Vivaldi" giving up after 900' 2>/dev/null)"
    if [[ "$a" == *"Restart Vivaldi"* && -x "$VO/launch-mac.sh" ]]; then "$VO/launch-mac.sh" restart >/dev/null 2>&1 & fi
  fi
  exit 0
fi
icon_check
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
