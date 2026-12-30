#!/bin/bash
# Bento OS - the launcher (macOS, 1.0.459). The "Bento OS" app (~/Applications; 1.0.462: not in the Dock - Vivaldi's own icon is) runs this:
#  * Vivaldi updated itself (and so lost Bento OS): Vivaldi OS Updater puts Bento OS back first (macOS lets only it change
#    Vivaldi), then Vivaldi starts - with Bento OS
#  * Vivaldi starts with Claude for Vivaldi in it (--load-extension: no Developer mode, nothing to add by hand)
#  * Vivaldi open already: it just comes to the front. "restart" (bentoos://restart, from Bento OS's Settings): Vivaldi quits
#    (it asks you if a page needs to) and starts again this way
#  * 1.0.568: a Vivaldi update waiting for that quit ("Restart Required") goes in first, then Bento OS into it, then Vivaldi
#    opens: one restart, with Bento OS
set -u
APP="${BENTO_APP:-/Applications/Vivaldi.app}"; RES="$APP/Contents/Frameworks/Vivaldi Framework.framework/Versions/Current/Resources/vivaldi"
VO="${BENTO_VO:-$HOME/Library/Application Support/Vivaldi/VivaldiOS}"; UPD="${BENTO_UPD:-$HOME/Applications/Vivaldi OS Updater.app}"
CL="${BENTO_CL:-$HOME/Library/Application Support/Claude for Vivaldi}"; LOG="$VO/launch.log"
EXTRA=(); [[ -n "${BENTO_ARGS:-}" ]] && EXTRA=($BENTO_ARGS)                          # (tests: another profile)
up() { pgrep -f "$APP/Contents/MacOS/Vivaldi" >/dev/null; }                        # (this Vivaldi, by its place)
# the update Vivaldi (Sparkle) has ready, and the program that puts it in once Vivaldi has quit
SPK="${BENTO_SPK:-$HOME/Library/Caches/com.vivaldi.Vivaldi/org.sparkle-project.Sparkle/Installation}"
ver() { /usr/libexec/PlistBuddy -c 'Print CFBundleVersion' "$1/Contents/Info.plist" 2>/dev/null; }
putting() { pgrep -f "$APP/Contents/Frameworks/Sparkle.framework/Autoupdate" >/dev/null; }
waiting() { local a v h; h="$(ver "$APP")"; putting || return 0
  for a in "$SPK"/*/*/Vivaldi.app; do v="$(ver "$a")"; [[ -n "$v" && "$v" != "$h" ]] && echo "$v"; done | sort -V | tail -1; }
# 1.0.576: a Vivaldi opened (from the Dock) while its update and Bento OS were going in: it started before Bento OS's files
# came, so it shows none. Bento OS goes in all the same, and that Vivaldi starts once more (it is seconds old)
has_bento() { [[ -f "$RES/custom-version.js" ]] && grep -q 'custom-floating-tile.js' "$RES/window.html" 2>/dev/null; }
early() { local p e a b c d=0 s; p="$(pgrep -f "$APP/Contents/MacOS/Vivaldi" | head -1)"; [[ -n "$p" ]] || return 1
  e="$(ps -o etime= -p "$p" | tr -d ' ')"; [[ -n "$e" ]] || return 1; [[ "$e" == *-* ]] && { d="${e%%-*}"; e="${e#*-}"; }
  IFS=: read -r a b c <<< "$e"; if [[ -n "$c" ]]; then s=$(( 10#$a*3600 + 10#$b*60 + 10#$c )); else s=$(( 10#$a*60 + 10#$b )); fi
  (( $(date +%s) - 10#$d*86400 - s <= $(stat -f %m "$RES/custom-version.js" 2>/dev/null || echo 0) )); }
leave() { local p i; p="$(pgrep -f "$APP/Contents/MacOS/Vivaldi" | head -1)"; [[ -n "$p" ]] || return 0                   # (that very one: another may open at once)
  osascript -e 'tell application "Vivaldi" to quit' || true; for i in $(seq 120); do kill -0 "$p" 2>/dev/null || return 0; sleep 0.25; done; return 1; }
mkdir -p "$VO"; exec >>"$LOG" 2>&1; echo "$(date '+%F %T') launch ${1:-}"
new=""
if [[ "${1:-}" == restart ]] && up; then
  new="$(waiting)"
  leave || { echo "Vivaldi stayed open"; open -a "$APP"; exit 0; }
  if [[ -n "$new" ]]; then
    echo "Vivaldi $new goes in"
    osascript -e 'display notification "Vivaldi opens by itself in a moment." with title "Updating Vivaldi and Bento OS"' || true
    off=0
    for i in $(seq 240); do
      [[ "$(ver "$APP")" == "$new" ]] && break
      if putting; then off=0; else off=$((off + 1)); (( off > 6 )) && break; fi
      sleep 0.5
    done
    for i in $(seq 40); do putting || break; sleep 0.5; done                      # (its last steps)
    echo "Vivaldi is $(ver "$APP")"
  fi
  sleep 1
  EXTRA=(--restore-last-session ${EXTRA[@]+"${EXTRA[@]}"})
fi
if up && { [[ "${1:-}" != restart ]] || { has_bento && ! early; }; }; then open -a "$APP"; exit 0; fi
if ! has_bento && [[ -d "$UPD" ]]; then
  echo "no Bento OS in Vivaldi (a Vivaldi update): the updater puts it back"
  # 1.0.568: the updater may be busy with Vivaldi's icon just now (opening it again does nothing then): asked again once it
  # is done, up to 3 times - and Vivaldi opens only after it has finished its last steps
  busy() { pgrep -f "$UPD/Contents/MacOS/" >/dev/null; }
  # 1.0.634: no internet for a moment: asked again for up to a minute, not 3 times in a row. macOS does not let the updater
  # change Vivaldi (App Management): said at once, with the way to allow it - and tried again while you do
  denied() { grep -q "NO ACCESS" "$VO/auto-update.log" 2>/dev/null && (( $(stat -f %m "$VO/auto-update.log") >= t0 )); }
  tries=0; idle=9; t0=$(date +%s); until=$((t0 + ${BENTO_WAIT:-60})); asked=""
  for i in $(seq 900); do
    has_bento && break
    if ! busy && denied && [[ -z "$asked" ]]; then
      asked=1; a="$(osascript -e 'display dialog "macOS did not let Bento OS back into the new Vivaldi. In App Management, turn on Vivaldi OS Updater. Bento OS then goes in by itself." with title "Bento OS" buttons {"Later", "Open Settings"} default button "Open Settings" giving up after 300' 2>/dev/null)"
      [[ "$a" == *"Open Settings"* ]] || break
      open "x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_AppBundles"; until=$(( $(date +%s) + 240 ))
    fi
    if busy; then idle=0; else idle=$((idle + 1)); fi
    if (( idle > (tries < 3 ? 8 : 16) )); then (( tries >= 3 && $(date +%s) >= until )) && break; tries=$((tries + 1)); idle=0; : > "$VO/auto-update.go"; open -g -j "$UPD"; fi
    sleep 0.5
  done
  for i in $(seq 60); do busy || break; sleep 0.5; done; rm -f "$VO/auto-update.go"; sleep 1
  has_bento && echo "Bento OS back" || echo "Bento OS not back (see auto-update.log)"
fi
if up; then                                                                       # (opened meanwhile)
  if has_bento && early; then
    echo "Vivaldi was opened before Bento OS was back: once more"
    leave || { echo "Vivaldi stayed open"; open -a "$APP"; exit 0; }
    sleep 1; EXTRA=(--restore-last-session ${EXTRA[@]+"${EXTRA[@]}"})
  else open -a "$APP"; exit 0; fi
fi
# 1.0.462: Vivaldi as it is (no --load-extension: Claude for Vivaldi is added once with Load Unpacked - a flag would make it
# one that goes at the next start from Vivaldi's own icon). BENTO_CLAUDE_FLAG=1: the old way (tests)
if [[ "${BENTO_CLAUDE_FLAG:-}" == 1 && -f "$CL/manifest.json" ]]; then open -a "$APP" --args ${EXTRA[@]+"${EXTRA[@]}"} "--load-extension=$CL"; else open -a "$APP" ${EXTRA[@]+--args "${EXTRA[@]}"}; fi
