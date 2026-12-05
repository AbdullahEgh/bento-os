#!/bin/bash
# Bento OS - Automatic Updates (macOS, 1.0.433). Run every 2 minutes by launchd (~/Library/LaunchAgents/com.vivaldios.autoupdate.plist,
# set up by the installer). It only looks: is there a newer Bento OS on GitHub than the one in Vivaldi? Then it starts
# Vivaldi OS Updater, which downloads it, checks its signature and installs it (macOS lets only that app change Vivaldi).
# Off: Bento OS Settings > Update > Automatic Updates (Bento OS's own note in Vivaldi's Preferences, read here).
set -u
UD="$HOME/Library/Application Support/Vivaldi"; VO="$UD/VivaldiOS"; P="$UD/Default/Preferences"
RES="/Applications/Vivaldi.app/Contents/Frameworks/Vivaldi Framework.framework/Versions/Current/Resources/vivaldi"
UPD="$HOME/Applications/Vivaldi OS Updater.app"
flag() { plutil -extract "vivaldi.context_dialogs.seen.$1" raw -o - "$P" 2>/dev/null; }
[[ "$(flag bento-os-auto-update)" == false ]] && exit 0
[[ -d "$UPD" ]] || exit 0
# 1.0.459: no Bento OS in Vivaldi (Vivaldi updated itself) and Vivaldi closed: put it back now (at most every 30 minutes),
# so the next start has it however Vivaldi is opened. Vivaldi open: the Bento OS app does it at the next start
if [[ ! -f "$RES/custom-version.js" ]]; then
  pgrep -x Vivaldi >/dev/null && exit 0
  S="$VO/auto-update.tried"; (( $(date +%s) - $(cut -d' ' -f2 "$S" 2>/dev/null || echo 0) < 1800 )) && exit 0
  mkdir -p "$VO"; echo "repair $(date +%s)" > "$S"; : > "$VO/auto-update.go"; open -g -j "$UPD"; exit 0
fi
have="$(sed -n 's/.*vosVersion = "\([0-9.]*\)".*/\1/p' "$RES/custom-version.js")"
repo="$(sed -n 's/.*vosRepo = "\([A-Za-z0-9_.-]*\/[A-Za-z0-9_.-]*\)".*/\1/p' "$RES/custom-version.js")"; repo="${repo:-AbdullahEgh/bento-os}"
[[ "$(flag bento-os-beta)" == true ]] && repo="AbdullahEgh/bento-os-beta"
url="$(curl -fsSLI --max-time 20 -o /dev/null -w '%{url_effective}' "https://github.com/$repo/releases/latest" 2>/dev/null)" || exit 0
v="${url##*/}"; v="${v#v}"
[[ "$v" =~ ^[0-9]+(\.[0-9]+)+$ && -n "$have" && "$v" != "$have" ]] || exit 0
[[ "$(printf '%s\n%s\n' "$have" "$v" | sort -t. -k1,1n -k2,2n -k3,3n | tail -1)" == "$v" ]] || exit 0
# the same version tried less than 30 minutes ago (it needed a restart, or failed): again only once Vivaldi is closed
S="$VO/auto-update.tried"
if [[ "$(cut -d' ' -f1 "$S" 2>/dev/null)" == "$v" ]] && (( $(date +%s) - $(cut -d' ' -f2 "$S" 2>/dev/null || echo 0) < 1800 )) && pgrep -x Vivaldi >/dev/null; then exit 0; fi
echo "$v $(date +%s)" > "$S"
mkdir -p "$VO"; : > "$VO/auto-update.go"
open -g -j "$UPD"
