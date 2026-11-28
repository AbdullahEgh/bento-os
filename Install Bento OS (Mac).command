#!/bin/bash
# Bento OS — one-click installer for macOS. Double-click this file.
#   • floating windows, traffic lights, desktop clock, tab tint (JS mods)
#   • the CSS mods (mod/css, copied next to the Vivaldi profile) + "Allow CSS modifications"
#   • your Vivaldi light/dark themes with the wallpaper, and the tab bar setup
# Re-run after every Vivaldi update. Undo: the .vivaldi-os.bak / window.html.orig backups.
set -euo pipefail

PKG="$(cd "$(dirname "$0")" && pwd)/mod"                          # everything the installer puts in place
APP="/Applications/Vivaldi.app"
RES="$APP/Contents/Frameworks/Vivaldi Framework.framework/Versions/Current/Resources/vivaldi"
WIN="$RES/window.html"
USERDATA="$HOME/Library/Application Support/Vivaldi"

MODE="${1:-install}"                                              # install / --uninstall (the setup app's Remove Bento OS) / --get-vivaldi

# GET VIVALDI (the setup window's Install Vivaldi, when there is none yet): the newest Vivaldi from vivaldi.com's own
# update feed, used only if it carries Vivaldi Technologies' Apple signature, then put in /Applications
if [[ "$MODE" == "--get-vivaldi" ]]; then
  [[ -d "$APP" ]] && { echo "Vivaldi: already in /Applications"; exit 0; }
  VT="4XF3XNRN6Y"                                                 # (Vivaldi Technologies' Apple Team ID)
  D="$(mktemp -d)"; trap 'rm -rf "$D"' EXIT
  echo "Downloading Vivaldi…"
  U="$(curl -fsSL --max-time 30 https://update.vivaldi.com/update/1.0/public/mac/appcast.xml | sed -n 's/.*<enclosure url="\(https:\/\/downloads\.vivaldi\.com\/[^"]*\.universal\.tar\.xz\)".*/\1/p' | head -1)"
  [[ -n "$U" ]] || { echo "Vivaldi's download could not be found (no internet?)."; exit 4; }
  curl -fsSL --retry 2 "$U" -o "$D/v.tar.xz" || { echo "Vivaldi could not be downloaded (no internet?)."; exit 4; }
  echo "Unpacking Vivaldi…"
  mkdir "$D/x" && tar -xJf "$D/v.tar.xz" -C "$D/x" || { echo "Vivaldi's download was damaged. Try again."; exit 4; }
  [[ -d "$D/x/Vivaldi.app" ]] || { echo "Vivaldi's download was not what was expected. Nothing was installed."; exit 4; }
  if ! codesign --verify --deep --strict "$D/x/Vivaldi.app" 2>/dev/null || [[ "$(codesign -dv "$D/x/Vivaldi.app" 2>&1 | sed -n 's/^TeamIdentifier=//p')" != "$VT" ]]; then
    echo "Vivaldi's download did not carry Vivaldi's signature. Nothing was installed."; exit 4
  fi
  ditto "$D/x/Vivaldi.app" "$APP" 2>/dev/null || { rm -rf "$APP"; echo "Vivaldi could not be put in your Applications folder (no permission)."; exit 4; }
  echo "Vivaldi installed: $APP"
  exit 0
fi

echo "== Bento OS $(cat "$PKG/VERSION" 2>/dev/null) installer =="
[[ -f "$WIN" ]] || { echo "Vivaldi not found in /Applications."; [[ -t 0 ]] && read -r -p "Press Return to close."; exit 1; }
echo "Vivaldi: $APP"
# can this app change Vivaldi's files? (macOS asks once: Privacy & Security > App Management) - asked before Vivaldi closes
if ! { touch "$RES/.bento-os-write-test" && rm -f "$RES/.bento-os-write-test"; } 2>/dev/null; then
  echo "NO ACCESS: macOS did not let this installer change Vivaldi. Allow it in System Settings > Privacy & Security > App Management, then run it again."
  exit 3
fi

# 1. quit Vivaldi (it saves the open tabs and brings them back)
if pgrep -x Vivaldi >/dev/null; then
  echo "Closing Vivaldi…"
  osascript -e 'quit app "Vivaldi"' || true
  for _ in $(seq 1 60); do pgrep -x Vivaldi >/dev/null || break; sleep 0.5; done
  if pgrep -x Vivaldi >/dev/null; then echo "Vivaldi did not close. Close it and run this again."; [[ -t 0 ]] && read -r -p "Press Return to close."; exit 1; fi
  sleep 1
fi

# REMOVE: Vivaldi's own window.html back, the scripts and the CSS mods off, the updater gone
# (your tabs, bookmarks and other settings stay; the Bento themes stay in Settings > Themes)
if [[ "$MODE" == "--uninstall" ]]; then
  [[ -f "$WIN.orig" ]] && { cp "$WIN.orig" "$WIN"; rm -f "$WIN.orig"; }
  rm -f "$RES"/custom-* "$RES"/window.html.removed-*
  echo "removed: Bento OS scripts"
  P="$USERDATA/Default/Preferences"
  [[ -f "$P" ]] && osascript -l JavaScript -e 'ObjC.import("Foundation"); function run(a) { const p = a[0], s = $.NSString.stringWithContentsOfFileEncodingError(p, 4, null).js, o = JSON.parse(s); if (o.vivaldi?.appearance) delete o.vivaldi.appearance.css_ui_mods_directory; $(JSON.stringify(o)).writeToFileAtomicallyEncodingError(p, true, 4, null); return "ok"; }' "$P" >/dev/null
  rm -rf "$USERDATA/VivaldiOS/css" "$HOME/Applications/Vivaldi OS Updater.app"
  echo "settings applied (CSS mods off)"
  open -a Vivaldi --args --restore-last-session
  echo "Done. Bento OS is removed."
  exit 0
fi

# 1b. on the Mac that built the package, its own latest look goes into the
#     package first, so installing never undoes a change made since the build
PERS="$(cd "$(dirname "$0")" && pwd)/personal"                 # your own data: only on your machines, never in a release
if [[ "$(cat "$PERS/built-on" 2>/dev/null)" == "$(ioreg -rd1 -c IOPlatformExpertDevice | awk -F\" '/IOPlatformUUID/{print $4}' | shasum | cut -c1-12)" ]]; then
  python3 -I "$PKG/installer/sync-settings-from-mac.py" "$PKG" >/dev/null && echo "kept this Mac's current look"
fi

# 2. JS mods into Vivaldi.app
[[ -f "$WIN.orig" ]] || cp "$WIN" "$WIN.orig"
for js in "$PKG"/js/*.js; do
  [[ -f "$js" ]] || continue
  name="custom-$(basename "$js")"
  cp "$js" "$RES/$name"
  if ! grep -q "src=\"$name\"" "$WIN"; then
    NAME="$name" /usr/bin/perl -0pi -e 's#</body>#  <script src="$ENV{NAME}"></script>\n</body>#' "$WIN"
  fi
  echo "installed: $name"
done
# the page-start file (one tab's own look): loaded by pages, not by window.html
if [[ -f "$PKG/page/page-look.js" ]]; then cp "$PKG/page/page-look.js" "$RES/custom-vivaldi-os-page-look.js"; echo "installed: custom-vivaldi-os-page-look.js"; fi
# your own Launchpad apps instead of the starter set, when personal/ is here
if [[ -f "$PERS/launchpad-seed.js" ]]; then cp "$PERS/launchpad-seed.js" "$RES/custom-launchpad-seed.js"; echo "installed: your Launchpad apps (personal)"; fi
# scripts no longer in the package (e.g. a mod that was removed): out of Vivaldi too
for old in "$RES"/custom-*.js; do
  [[ -f "$old" ]] || continue
  base="$(basename "$old")"
  [[ -f "$PKG/js/${base#custom-}" ]] && continue
  [[ "$base" == custom-vivaldi-os-page-look.js && -f "$PKG/page/page-look.js" ]] && continue
  /bin/mv -f "$old" "$WIN.removed-$base"
  NAME="$base" /usr/bin/perl -0pi -e 's#[ \t]*<script src="\Q$ENV{NAME}\E"></script>\n?##g' "$WIN"
  echo "removed: $base"
done

# 3. settings: themes + wallpaper, tab bar, CSS folder, CSS experiment
osascript -l JavaScript "$PKG/installer/apply-settings-mac.js" "$PKG" "$USERDATA" "$PERS"

# the updater: Bento OS's "Update Now" opens vivaldios://update, and this small app
# (in your Applications folder) asks you, then runs the update in Terminal.
# Remove it: delete ~/Applications/Vivaldi OS Updater.app
UPD="$HOME/Applications/Vivaldi OS Updater.app"
if [[ -f "$PKG/installer/updater-mac.applescript" ]]; then
  mkdir -p "$HOME/Applications"; rm -rf "$UPD"
  # its channel: the one this build checks (js/version.js: bento-os, or bento-os-beta for a beta)
  CH="$(sed -n 's/.*vosRepo = "\([A-Za-z0-9_.-]*\/[A-Za-z0-9_.-]*\)".*/\1/p' "$PKG/js/version.js" 2>/dev/null)"; CH="${CH:-AbdullahEgh/bento-os}"
  UPS="$(mktemp -d)/updater.applescript"
  sed "s#github.com/AbdullahEgh/[A-Za-z0-9_.-]*/releases#github.com/$CH/releases#g; s#github.com/AbdullahEgh/[A-Za-z0-9_.-]* (Bento OS's update channel)#github.com/$CH#" "$PKG/installer/updater-mac.applescript" > "$UPS"
  if osacompile -o "$UPD" "$UPS" 2>/dev/null; then
    PB=/usr/libexec/PlistBuddy; PL="$UPD/Contents/Info.plist"
    $PB -c "Set :CFBundleIdentifier com.vivaldios.updater" "$PL" 2>/dev/null || $PB -c "Add :CFBundleIdentifier string com.vivaldios.updater" "$PL"
    $PB -c "Add :CFBundleURLTypes array" "$PL"
    $PB -c "Add :CFBundleURLTypes:0 dict" "$PL"
    $PB -c "Add :CFBundleURLTypes:0:CFBundleURLName string Bento OS Update" "$PL"
    $PB -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" "$PL"
    $PB -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string vivaldios" "$PL"
    $PB -c "Add :NSAppleEventsUsageDescription string 'Vivaldi OS Updater opens Terminal to install the update.'" "$PL" 2>/dev/null || true
    codesign --force --deep -s - "$UPD" 2>/dev/null || true
    /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$UPD" 2>/dev/null || true
    echo "updater: ready (Update Now in Bento OS)"
  fi
fi

# 4. start Vivaldi again
open -a Vivaldi --args --restore-last-session      # your windows and tabs, as they were
echo "Done. Vivaldi is now an OS."
