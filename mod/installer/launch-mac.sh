#!/bin/bash
# Bento OS - the launcher (macOS, 1.0.459). The "Bento OS" app (~/Applications; 1.0.462: not in the Dock - Vivaldi's own icon is) runs this:
#  * Vivaldi updated itself (and so lost Bento OS): Vivaldi OS Updater puts Bento OS back first (macOS lets only it change
#    Vivaldi), then Vivaldi starts - with Bento OS
#  * Vivaldi starts with Claude for Vivaldi in it (--load-extension: no Developer mode, nothing to add by hand)
#  * Vivaldi open already: it just comes to the front. "restart" (bentoos://restart, from Bento OS's Settings): Vivaldi quits
#    (it asks you if a page needs to) and starts again this way
set -u
APP="${BENTO_APP:-/Applications/Vivaldi.app}"; RES="$APP/Contents/Frameworks/Vivaldi Framework.framework/Versions/Current/Resources/vivaldi"
VO="${BENTO_VO:-$HOME/Library/Application Support/Vivaldi/VivaldiOS}"; UPD="${BENTO_UPD:-$HOME/Applications/Vivaldi OS Updater.app}"
CL="${BENTO_CL:-$HOME/Library/Application Support/Claude for Vivaldi}"; LOG="$VO/launch.log"
EXTRA=(); [[ -n "${BENTO_ARGS:-}" ]] && EXTRA=($BENTO_ARGS)                          # (tests: another profile)
up() { pgrep -f "$APP/Contents/MacOS/Vivaldi" >/dev/null; }                        # (this Vivaldi, by its place)
mkdir -p "$VO"; exec >>"$LOG" 2>&1; echo "$(date '+%F %T') launch ${1:-}"
if [[ "${1:-}" == restart ]] && up; then
  osascript -e 'tell application "Vivaldi" to quit' || true
  for i in $(seq 60); do up || break; sleep 0.5; done
  up && { echo "Vivaldi stayed open"; open -a "$APP"; exit 0; }
  sleep 1
fi
if up; then open -a "$APP"; exit 0; fi
has_bento() { [[ -f "$RES/custom-version.js" ]] && grep -q 'custom-floating-tile.js' "$RES/window.html" 2>/dev/null; }
if ! has_bento && [[ -d "$UPD" ]]; then
  echo "no Bento OS in Vivaldi (a Vivaldi update): the updater puts it back"
  : > "$VO/auto-update.go"; open -g -j "$UPD"
  # (the version file goes in last: then Bento OS is whole; the updater gone without it: no luck this time)
  sleep 2; for i in $(seq 240); do has_bento && break; (( i > 8 )) && ! pgrep -f "$UPD" >/dev/null && break; sleep 0.5; done; sleep 1
  has_bento && echo "Bento OS back" || echo "Bento OS not back (see auto-update.log)"
fi
# 1.0.462: Vivaldi as it is (no --load-extension: Claude for Vivaldi is added once with Load Unpacked - a flag would make it
# one that goes at the next start from Vivaldi's own icon). BENTO_CLAUDE_FLAG=1: the old way (tests)
if [[ "${BENTO_CLAUDE_FLAG:-}" == 1 && -f "$CL/manifest.json" ]]; then open -a "$APP" --args ${EXTRA[@]+"${EXTRA[@]}"} "--load-extension=$CL"; else open -a "$APP" ${EXTRA[@]+--args "${EXTRA[@]}"}; fi
