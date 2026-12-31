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
# 1.0.441: the version file, and where Claude for Vivaldi is on this Mac (its real folder, for Settings > Claude)
# 1.0.449: and the Claude for Vivaldi version made here (Bento OS reloads the loaded one when this is newer)
put_version() { { cat "$PKG/js/version.js"; printf 'window.vosClaudeDir = "%s";\n' "$(printf '%s' "$HOME/Library/Application Support/Claude for Vivaldi" | sed 's/[\\"]/\\&/g')"
  printf 'window.vosClaudeBuilt = "%s";\n' "$(sed -n 's/^ *"version" *: *"\([0-9.]*\)".*/\1/p' "$HOME/Library/Application Support/Claude for Vivaldi/manifest.json" 2>/dev/null | head -1)"
  printf 'window.vosClaudeStamp = "%s";\n' "$(head -1 "$HOME/Library/Application Support/Vivaldi/VivaldiOS/claude-for-vivaldi.built" 2>/dev/null | tr -d '\\"')"
  { [[ -d "$HOME/Applications/Bento OS.app" ]] || [[ -f "$PKG/installer/launcher-mac.applescript" ]]; } && printf 'window.vosLauncher = "mac";\n'   # 1.0.459: the Bento OS app is there (or made by this install)
  printf 'window.vosBridgeKey = "%s";\n' "$(tr -dc 0-9a-f < "$HOME/Library/Application Support/Vivaldi/VivaldiOS/bridge.key" 2>/dev/null)"; } > "$1"; }   # 1.0.454: the connector's key   # 1.0.452: Claude's version + the fix's fingerprint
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
  U="$(curl -fsSL --max-time 30 https://update.vivaldi.com/update/1.0/public/mac/appcast.xml | sed -n 's/.*<enclosure url="\(https:\/\/downloads\.vivaldi\.com\/[^"]*\.universal\.tar\.xz\)".*/\1/p' | head -1)" || true   # (no internet: said below)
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
# 1.0.650: no Vivaldi on this Mac: it is installed first, then Bento OS, in one go (never by the background updater: a Vivaldi you removed stays removed)
if [[ "$MODE" == install && "${BENTO_AUTO:-0}" != 1 && ! -d "$APP" ]]; then
  bash "$0" --get-vivaldi || { [[ -t 0 ]] && read -r -p "Press Return to close."; exit 4; }
fi
[[ -f "$WIN" ]] || { echo "Vivaldi not found in /Applications."; [[ -t 0 ]] && read -r -p "Press Return to close."; exit 1; }
echo "Vivaldi: $APP"
# 1.0.484: LIVE PROGRESS - each step written for the open Vivaldi (its "Updating Bento OS" notice reads it): p = percent,
# s = the step; -1 = stopped (and why)
ust() { printf '{"v":"%s","p":%s,"s":"%s","t":%s}\n' "$(cat "$PKG/VERSION" 2>/dev/null)" "$1" "$2" "$(date +%s)" 2>/dev/null > "$RES/vos-update.json" || true; }
# 1.0.651: macOS said no? The update WAITS with its download (below), instead of ending: then "Allow the update" in Vivaldi
VOW="$USERDATA/VivaldiOS"; WNOTE="$VOW/css/zz-update-wait.css"; WAITF="$VOW/update.waiting"
can_write() { { touch "$RES/.bento-os-write-test" && rm -f "$RES/.bento-os-write-test"; } 2>/dev/null; }
wait_end() { if [[ "$(cat "$WAITF" 2>/dev/null)" == "$$" ]]; then rm -f "$WAITF" "$WNOTE" "$VOW/auto-update.go"; fi; }
# one waits already and this is Vivaldi OS Updater started anew (macOS: "Quit & Reopen" after you allowed it): this one goes on
# for it - you asked for this update, so it is not a silent one
RESUME=0
if [[ "$MODE" == install && -f "$WAITF" ]]; then
  if (( $(date +%s) - $(stat -f %m "$WAITF") < 900 )); then RESUME=1; BENTO_AUTO=0; fi
  rm -f "$WAITF" "$WNOTE"
fi
if [[ "$MODE" == install ]]; then
  trap 'rc=$?; wait_end; if (( rc == 3 )); then ust -1 "macOS needs your OK: App Management"; elif (( rc == 5 )); then ust -1 "Needs a Vivaldi restart"; elif (( rc )); then ust -1 "Stopped (error $rc)"; fi' EXIT
  ust 30 "Preparing"
fi
# can this app change Vivaldi's files? (macOS asks once: Privacy & Security > App Management) - asked before Vivaldi closes
if ! can_write; then
  echo "NO ACCESS: macOS did not let this installer change Vivaldi. Allow it in System Settings > Privacy & Security > App Management, then run it again."
  # (only Update Now, by Vivaldi OS Updater: its output goes to auto-update.log. The setup window has its own button for this)
  [[ "$MODE" == install && "${BENTO_AUTO:-0}" != 1 && -d "$VOW/css" ]] || exit 3
  exec 9>&1; [[ "$(stat -f "%d %i" <&9)" == "$(stat -f "%d %i" "$VOW/auto-update.log" 2>/dev/null)" ]] || exit 3; exec 9>&-
  echo "$$" > "$WAITF"; : > "$VOW/auto-update.go"      # (macOS may quit and reopen the app: it then goes on with this update)
  (( RESUME )) || open "x-apple.systempreferences:com.apple.preference.security?Privacy_AppBundles" 2>/dev/null || true
  OKW=0
  for (( i = 0; i < ${BENTO_WAIT:-600}; i++ )); do
    [[ "$(cat "$WAITF" 2>/dev/null)" == "$$" ]] || { echo "Another run went on with it."; exit 3; }
    (( i % 5 )) || printf ':root{--vos-update-wait:%s}\n' "$(date +%s)" > "$WNOTE"
    if can_write; then OKW=1; break; fi
    sleep 1
  done
  wait_end
  (( OKW )) || { echo "Not allowed in time. Press Update again."; exit 3; }
  echo "Allowed: going on."; ust 30 "Preparing"
fi

# LIVE UPDATE: Vivaldi open with Bento OS's live loader (js/0-live.js), and the same scripts (newer versions of them): the
# files are put in place and every open window takes the new version over by itself - Vivaldi never closes. 1.0.433: other
# Vivaldi settings no longer need a restart either: the open Vivaldi sets them (custom-settings.json). Anything else (a new
# loader, a script more or less, a Vivaldi without Bento OS): the normal way, with a restart
# AUTO (1.0.433, BENTO_AUTO=1: the background updater, Automatic Updates): never closes Vivaldi - an update that needs a
# restart is left for Update Now (exit 5); with Vivaldi closed it installs and leaves it closed
settings_sum() { { grep -vE '"(last_change|vivaldi.themes.current)"' "$PKG/settings/vivaldi-os-settings.json"; cat "$PKG/settings/wallpaper.jpg"; } 2>/dev/null | shasum | cut -c1-20; }   # (without a counter of Vivaldi's, and the theme a first install starts in)
SUM="$(settings_sum)"
can_live() {
  local pid start js n old
  [[ "$MODE" == "install" && -f "$PKG/js/0-live.js" && -d "$USERDATA/VivaldiOS/css" ]] || return 1
  cmp -s "$PKG/js/0-live.js" "$RES/custom-0-live.js" || return 1
  pid="$(pgrep -f "^$APP/Contents/MacOS/Vivaldi" | head -1)"; [[ -n "$pid" ]] || return 1
  start="$(LC_ALL=C date -j -f '%a %b %e %T %Y' "$(LC_ALL=C ps -o lstart= -p "$pid" | xargs)" +%s 2>/dev/null)" || return 1
  (( start >= $(stat -f %m "$RES/custom-0-live.js") && start >= $(stat -f %m "$WIN") )) || return 1      # (it started with the loader)
  for js in "$PKG"/js/*.js; do n="custom-$(basename "$js")"; [[ -f "$RES/$n" ]] && grep -q "src=\"$n\"" "$WIN" || return 1; done
  for old in "$RES"/custom-*.js; do n="$(basename "$old")"; [[ "$n" == custom-vivaldi-os-page-look.js || -f "$PKG/js/${n#custom-}" ]] || return 1; done
}
LIVE=0; if can_live; then LIVE=1; echo "Vivaldi stays open."; fi
AUTO="${BENTO_AUTO:-0}"; WAS_OPEN=0; pgrep -x Vivaldi >/dev/null && WAS_OPEN=1
# 1.0.576: REPAIR - a Vivaldi that updated itself and is open again WITHOUT Bento OS (opened from the Dock before Bento OS was
# back): its files go in while it is open, nothing is closed or set. Whoever started this restarts it (launch-mac.sh at once,
# auto-update-mac.sh: at once or asked). Before, this was "left for Update Now" - which that Vivaldi does not have
REPAIR=0
if [[ "$AUTO" == 1 && "$MODE" == install ]] && (( ! LIVE && WAS_OPEN )) && { [[ ! -f "$RES/custom-version.js" ]] || ! grep -q 'src="custom-version.js"' "$WIN"; }; then REPAIR=1; echo "Vivaldi is open without Bento OS: put back, for its next start."; fi
if [[ "$AUTO" == 1 ]] && (( ! LIVE && ! REPAIR && WAS_OPEN )); then echo "This update needs Vivaldi to restart: left for Update Now."; exit 5; fi

# 1. quit Vivaldi (it saves the open tabs and brings them back)
if (( ! LIVE && ! REPAIR )) && pgrep -x Vivaldi >/dev/null; then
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
  launchctl bootout "gui/$(id -u)/com.vivaldios.autoupdate" 2>/dev/null || true; rm -f "$HOME/Library/LaunchAgents/com.vivaldios.autoupdate.plist"
  launchctl bootout "gui/$(id -u)/com.vivaldios.icon" 2>/dev/null || true; rm -f "$HOME/Library/LaunchAgents/com.vivaldios.icon.plist"
  launchctl bootout "gui/$(id -u)/com.vivaldios.look" 2>/dev/null || true; rm -f "$HOME/Library/LaunchAgents/com.vivaldios.look.plist" "$USERDATA/VivaldiOS/look-watch"
  rm -rf "$USERDATA/VivaldiOS/css" "$HOME/Applications/Vivaldi OS Updater.app" "$USERDATA/VivaldiOS/auto-update-mac.sh"
  echo "settings applied (CSS mods off)"
  open -a Vivaldi --args --restore-last-session
  echo "Done. Bento OS is removed."
  exit 0
fi

# 1b. on the Mac that built the package, its own latest look goes into the
#     package first, so installing never undoes a change made since the build
PERS="$(cd "$(dirname "$0")" && pwd)/personal"                 # your own data: only on your machines, never in a release
# 1.0.450: an update downloaded in the background (Update Now, Automatic Updates) has no personal folder next to it: the copy
# of it this Mac keeps (in Vivaldi's own folder, never in a release) is used, so your Launchpad apps and settings stay yours
PCOPY="$HOME/Library/Application Support/Vivaldi/VivaldiOS/personal"
if [[ -d "$PERS" ]]; then mkdir -p "$PCOPY" && rsync -a --delete --exclude claude-for-vivaldi "$PERS/" "$PCOPY/" 2>/dev/null || true
elif [[ -d "$PCOPY" ]]; then PERS="$PCOPY"; fi
if [[ "$(cat "$PERS/built-on" 2>/dev/null)" == "$(ioreg -rd1 -c IOPlatformExpertDevice | awk -F\" '/IOPlatformUUID/{print $4}' | shasum | cut -c1-12)" ]]; then
  python3 -I "$PKG/installer/sync-settings-from-mac.py" "$PKG" >/dev/null && echo "kept this Mac's current look"
fi

# Vivaldi's settings of this package for the open Vivaldi to set (js/launchpad.js), before the version that reads them
live_settings() {
  [[ -f "$PKG/installer/live-settings-mac.js" ]] || return 0
  osascript -l JavaScript "$PKG/installer/live-settings-mac.js" "$PKG" "$USERDATA" "$PERS" "$RES/custom-settings.json" "$(settings_sum)" || echo "(settings for the open Vivaldi: not written)"
}
# 1.0.439: Claude for Vivaldi - the Claude extension, able to see Vivaldi's tabs (made here; 1.0.449: from the newest Claude,
# downloaded from the Chrome Web Store when needed). Before the version file, which says which Claude was made
ust 40 "Claude for Vivaldi"
[[ -f "$PKG/claude/build-mac.sh" ]] && { bash "$PKG/claude/build-mac.sh" || true; }
ust 50 "Claude connector"
# 1.0.454: the Bento OS connector for the Claude app (Claude can open apps, make desktops, split... in Bento OS). Its key
# (made here once, only you can read it) lets only Bento OS answer it. "Bento OS.mcpb" is the connector: the Claude app
# asks you once to add it (Install) - again only when a newer one comes (the background updater: only the first time)
if [[ -d "$PKG/connector" ]]; then
  mkdir -p "$USERDATA/VivaldiOS"; KEYF="$USERDATA/VivaldiOS/bridge.key"; MCPB="$USERDATA/VivaldiOS/Bento OS.mcpb"
  [[ -s "$KEYF" ]] || (umask 077; openssl rand -hex 24 > "$KEYF")
  CSUM="$(cd "$PKG/connector" && cat manifest.json server/index.js | shasum | cut -c1-20)"
  if [[ "$(cat "$USERDATA/VivaldiOS/connector.sum" 2>/dev/null)" != "$CSUM" || ! -f "$MCPB" ]]; then
    rm -f "$MCPB"; (cd "$PKG/connector" && zip -qrX "$MCPB" manifest.json server) && echo "$CSUM" > "$USERDATA/VivaldiOS/connector.sum"
  fi
  OFF="$USERDATA/VivaldiOS/connector.offered"                  # (the background updater: only the very first time)
  if [[ -d /Applications/Claude.app && -f "$MCPB" && "$(cat "$OFF" 2>/dev/null)" != "$CSUM" ]] && { (( ! AUTO )) || [[ ! -f "$OFF" ]]; }; then
    open -a Claude "$MCPB" && echo "$CSUM" > "$OFF" && echo "connector: the Claude app asks to add Bento OS (Install)"
  else echo "connector: ready"; fi
fi

# 2. JS mods into Vivaldi.app
ust 60 "Installing"
if (( LIVE )); then
  rsync -a --delete "$PKG/css/" "$USERDATA/VivaldiOS/css/"
  if [[ "$(cat "$USERDATA/VivaldiOS/settings.sum" 2>/dev/null)" != "$(settings_sum)" ]]; then
    WPF="$(plutil -extract wallpaper.file raw -o - "$PKG/settings/vivaldi-os-settings.json" 2>/dev/null || true)"
    [[ -n "$WPF" && -f "$PKG/settings/$WPF" ]] && cp "$PKG/settings/$WPF" "$USERDATA/VivaldiOS/$WPF"
    live_settings
    settings_sum > "$USERDATA/VivaldiOS/settings.sum"
  fi
else
  [[ -f "$WIN.orig" ]] || cp "$WIN" "$WIN.orig"
  # Bento OS's script lines: put in again below, in their order (0-live.js is the first)
  /usr/bin/perl -0pi -e 's#[ \t]*<script src="custom-[^"]*"></script>\n?##g' "$WIN"
fi
for js in "$PKG"/js/*.js; do
  [[ -f "$js" ]] || continue
  name="custom-$(basename "$js")"
  (( LIVE )) && [[ "$name" == custom-version.js || "$name" == custom-0-live.js ]] && continue      # (the version: last, see below)
  if [[ "$name" == custom-version.js ]]; then put_version "$RES/$name"; else cp "$js" "$RES/$name"; fi
  if ! grep -q "src=\"$name\"" "$WIN"; then
    NAME="$name" /usr/bin/perl -0pi -e 's#</body>#  <script src="$ENV{NAME}"></script>\n</body>#' "$WIN"
  fi
  echo "installed: $name"
done
# the page-start file (one tab's own look): loaded by pages, not by window.html
if [[ -f "$PKG/page/page-look.js" ]]; then cp "$PKG/page/page-look.js" "$RES/custom-vivaldi-os-page-look.js"; echo "installed: custom-vivaldi-os-page-look.js"; fi
# your own Launchpad apps instead of the starter set, when personal/ is here
if [[ -f "$PERS/launchpad-seed.js" ]]; then cp "$PERS/launchpad-seed.js" "$RES/custom-launchpad-seed.js"; echo "installed: your Launchpad apps (personal)"; fi
if (( LIVE )); then put_version "$RES/custom-version.js"; echo "installed: custom-version.js"; ust 85 "Starting the new version"; fi      # (what the open windows look for: everything else is in place)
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
if (( LIVE )); then echo "settings applied (by the open Vivaldi)"
elif (( REPAIR )) || { [[ "$AUTO" == 1 ]] && pgrep -x Vivaldi >/dev/null; }; then      # (an open Vivaldi would write its own over them; yours are still there)
  mkdir -p "$USERDATA/VivaldiOS/css"; rsync -a --delete "$PKG/css/" "$USERDATA/VivaldiOS/css/"; live_settings >/dev/null
  echo "settings: as they were"
else
  osascript -l JavaScript "$PKG/installer/apply-settings-mac.js" "$PKG" "$USERDATA" "$PERS"
  settings_sum > "$USERDATA/VivaldiOS/settings.sum"
  live_settings >/dev/null
fi

ust 92 "Updater"
# the updater: Bento OS's "Update Now" opens vivaldios://update, and this small app (in your Applications folder) asks
# you, then runs the update in Terminal. 1.0.433: Automatic Updates - a small check every 2 minutes (launchd) starts it
# when a newer version is out, and it installs that by itself (Vivaldi stays open). Off: Bento OS Settings > Update.
# Remove both: delete ~/Applications/Vivaldi OS Updater.app and ~/Library/LaunchAgents/com.vivaldios.autoupdate.plist
UPD="$HOME/Applications/Vivaldi OS Updater.app"
if [[ -f "$PKG/installer/updater-mac.applescript" ]]; then
  mkdir -p "$HOME/Applications"
  # its channel: the one this build checks (js/version.js: bento-os, or bento-os-beta for a beta)
  CH="$(sed -n 's/.*vosRepo = "\([A-Za-z0-9_.-]*\/[A-Za-z0-9_.-]*\)".*/\1/p' "$PKG/js/version.js" 2>/dev/null)"; CH="${CH:-AbdullahEgh/bento-os}"
  UPS="$(mktemp -d)/updater.applescript"
  sed "s#__CHANNEL__#$CH#g" "$PKG/installer/updater-mac.applescript" > "$UPS"
  SRC="$(shasum "$UPS" | cut -c1-20)"
  # made again only when it changed: macOS remembers what you allowed it (App Management) for this very app
  # 1.0.651: a public release after a beta (or the other way) is no change: with Beta Updates on, the app asks the beta page
  # whatever channel is written in it. Each switch made it anew, and macOS forgot that you had allowed it
  if [[ "$(plutil -extract vivaldi.context_dialogs.seen.bento-os-beta raw -o - "$USERDATA/Default/Preferences" 2>/dev/null)" == true ]]; then
    for c in AbdullahEgh/bento-os AbdullahEgh/bento-os-beta; do
      S2="$(sed "s#__CHANNEL__#$c#g" "$PKG/installer/updater-mac.applescript" | shasum | cut -c1-20)"
      if [[ "$(cat "$UPD/Contents/Resources/bento-src.sum" 2>/dev/null)" == "$S2" ]]; then SRC="$S2"; fi
    done
  fi
  if [[ "$(cat "$UPD/Contents/Resources/bento-src.sum" 2>/dev/null)" == "$SRC" ]]; then echo "updater: ready (Update Now and Automatic Updates)"
  elif rm -rf "$UPD" && osacompile -o "$UPD" "$UPS" 2>/dev/null; then
    PB=/usr/libexec/PlistBuddy; PL="$UPD/Contents/Info.plist"
    $PB -c "Set :CFBundleIdentifier com.vivaldios.updater" "$PL" 2>/dev/null || $PB -c "Add :CFBundleIdentifier string com.vivaldios.updater" "$PL"
    $PB -c "Add :CFBundleURLTypes array" "$PL"
    $PB -c "Add :CFBundleURLTypes:0 dict" "$PL"
    $PB -c "Add :CFBundleURLTypes:0:CFBundleURLName string Bento OS Update" "$PL"
    $PB -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" "$PL"
    $PB -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string vivaldios" "$PL"
    $PB -c "Add :LSUIElement bool true" "$PL" 2>/dev/null || true                     # (no Dock icon while it works in the background)
    $PB -c "Add :NSAppleEventsUsageDescription string 'Vivaldi OS Updater installs Bento OS updates.'" "$PL" 2>/dev/null || true
    echo "$SRC" > "$UPD/Contents/Resources/bento-src.sum"
    # signed with your own developer identity when this Mac has one: macOS keeps App Management on only for a signed app
    SID="$(security find-identity -v -p codesigning 2>/dev/null | awk 'NR==1 && /\)/{print $2}')"
    { [[ -n "$SID" ]] && codesign --force --deep -s "$SID" "$UPD" 2>/dev/null; } || codesign --force --deep -s - "$UPD" 2>/dev/null || true
    /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$UPD" 2>/dev/null || true
    echo "updater: ready (Update Now and Automatic Updates)"
  fi
  # the check, every 2 minutes while you are logged in
  if [[ -f "$PKG/installer/auto-update-mac.sh" ]]; then
    AU="$USERDATA/VivaldiOS/auto-update-mac.sh"; LA="$HOME/Library/LaunchAgents/com.vivaldios.autoupdate.plist"
    mkdir -p "$USERDATA/VivaldiOS" "$HOME/Library/LaunchAgents"; cp "$PKG/installer/auto-update-mac.sh" "$AU"; chmod 755 "$AU"
    NEW="$(mktemp)"
    cat > "$NEW" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.vivaldios.autoupdate</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$AU</string></array>
  <key>StartInterval</key><integer>120</integer>
  <key>WatchPaths</key><array><string>/Applications/Vivaldi.app/Contents/Info.plist</string></array>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Background</string>
  <key>LowPriorityIO</key><true/>
</dict></plist>
PL
    if ! cmp -s "$NEW" "$LA" || ! launchctl print "gui/$(id -u)/com.vivaldios.autoupdate" >/dev/null 2>&1; then
      mv "$NEW" "$LA"
      launchctl bootout "gui/$(id -u)/com.vivaldios.autoupdate" 2>/dev/null || true
      launchctl bootstrap "gui/$(id -u)" "$LA" 2>/dev/null || true
    else rm -f "$NEW"; fi
    echo "automatic updates: on (GitHub checked every 30 minutes)"
    # 1.0.463: Vivaldi's Bento OS icon follows Bento OS's Light / Dark within seconds: looked at when Vivaldi's Preferences change
    # 1.0.497: and when the Mac's own Light / Dark changes (its global preferences)
    LI="$HOME/Library/LaunchAgents/com.vivaldios.icon.plist"; NEW="$(mktemp)"
    cat > "$NEW" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.vivaldios.icon</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$AU</string><string>icon</string></array>
  <key>WatchPaths</key><array><string>$USERDATA/Default/Preferences</string><string>$HOME/Library/Preferences/.GlobalPreferences.plist</string></array>
  <key>ThrottleInterval</key><integer>5</integer>
  <key>ProcessType</key><string>Background</string>
  <key>LowPriorityIO</key><true/>
</dict></plist>
PL
    if ! cmp -s "$NEW" "$LI" || ! launchctl print "gui/$(id -u)/com.vivaldios.icon" >/dev/null 2>&1; then
      mv "$NEW" "$LI"; launchctl bootout "gui/$(id -u)/com.vivaldios.icon" 2>/dev/null || true; launchctl bootstrap "gui/$(id -u)" "$LI" 2>/dev/null || true
    else rm -f "$NEW"; fi
    # 1.0.499: and AT ONCE on every Light / Dark switch of the Mac (the toggle, and Auto at sunset and sunrise): the look watch,
    # a tiny background helper (no window) that macOS tells about each switch - it runs auto-update-mac.sh icon <look>
    if [[ -f "$PKG/installer/look-watch" ]]; then
      LW="$USERDATA/VivaldiOS/look-watch"; LWCH=""
      if ! cmp -s "$PKG/installer/look-watch" "$LW"; then cp "$PKG/installer/look-watch" "$LW.new" && chmod 755 "$LW.new" && mv -f "$LW.new" "$LW"; LWCH=1; fi
      LL="$HOME/Library/LaunchAgents/com.vivaldios.look.plist"; NEW="$(mktemp)"
      cat > "$NEW" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.vivaldios.look</string>
  <key>ProgramArguments</key><array><string>$LW</string><string>$AU</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
</dict></plist>
PL
      if [[ -n "$LWCH" ]] || ! cmp -s "$NEW" "$LL" || ! launchctl print "gui/$(id -u)/com.vivaldios.look" >/dev/null 2>&1; then
        mv "$NEW" "$LL"; launchctl bootout "gui/$(id -u)/com.vivaldios.look" 2>/dev/null || true; launchctl bootstrap "gui/$(id -u)" "$LL" 2>/dev/null || true
      else rm -f "$NEW"; fi
      echo "icon: follows the Mac's Light / Dark"
    fi
  fi
fi

# 1.0.459: THE BENTO OS APP (~/Applications/Bento OS.app, in the Dock in Vivaldi's place - once): it opens Vivaldi with
# Bento OS - after a Vivaldi update the updater puts Bento OS back first - and with Claude for Vivaldi in it (no Developer
# mode, nothing to add by hand). bentoos://restart (Settings > Claude) starts Vivaldi again that way. Remove: delete the app
LAUNCH="$HOME/Applications/Bento OS.app"
if [[ -f "$PKG/installer/launcher-mac.applescript" && -f "$PKG/installer/launch-mac.sh" ]]; then
  mkdir -p "$HOME/Applications" "$USERDATA/VivaldiOS"
  cp "$PKG/installer/launch-mac.sh" "$USERDATA/VivaldiOS/launch-mac.sh"; chmod 755 "$USERDATA/VivaldiOS/launch-mac.sh"
  ICNS=""; for f in "$PKG/installer/AppIcon.icns" "$PKG/../AppIcon.icns"; do [[ -f "$f" ]] && { ICNS="$f"; break; }; done
  # 1.0.460: its icon follows Light / Dark (white tile + black Bento OS logo / black tile + white logo): launcher-icon/Bento.icon
  # (Icon Composer), made with: xcrun actool Bento.icon --compile . --app-icon AppIcon --platform macosx ... -> Assets.car + launcher.icns
  LIC="$PKG/installer/launcher-icon"; [[ -f "$LIC/Assets.car" && -f "$LIC/launcher.icns" ]] && ICNS="$LIC/launcher.icns" || LIC=""
  LSUM="$( { cat "$PKG/installer/launcher-mac.applescript"; [[ -n "$ICNS" ]] && cat "$ICNS"; [[ -n "$LIC" ]] && cat "$LIC/Assets.car"; } | shasum | cut -c1-20)"
  if [[ "$(cat "$LAUNCH/Contents/Resources/bento-src.sum" 2>/dev/null)" != "$LSUM" ]] && rm -rf "$LAUNCH" && osacompile -o "$LAUNCH" "$PKG/installer/launcher-mac.applescript" 2>/dev/null; then
    PB=/usr/libexec/PlistBuddy; PL="$LAUNCH/Contents/Info.plist"
    $PB -c "Set :CFBundleIdentifier com.bentoos.launcher" "$PL" 2>/dev/null || $PB -c "Add :CFBundleIdentifier string com.bentoos.launcher" "$PL"
    $PB -c "Add :CFBundleURLTypes array" "$PL"; $PB -c "Add :CFBundleURLTypes:0 dict" "$PL"
    $PB -c "Add :CFBundleURLTypes:0:CFBundleURLName string Bento OS" "$PL"
    $PB -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" "$PL"; $PB -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string bentoos" "$PL"
    $PB -c "Add :LSUIElement bool true" "$PL" 2>/dev/null || true
    $PB -c "Add :NSAppleEventsUsageDescription string 'Bento OS quits Vivaldi when you ask it to start Vivaldi again.'" "$PL" 2>/dev/null || true
    [[ -n "$ICNS" ]] && cp "$ICNS" "$LAUNCH/Contents/Resources/applet.icns"
    if [[ -n "$LIC" ]]; then cp "$LIC/Assets.car" "$LAUNCH/Contents/Resources/Assets.car"; $PB -c "Add :CFBundleIconName string AppIcon" "$PL" 2>/dev/null || $PB -c "Set :CFBundleIconName AppIcon" "$PL"; fi
    echo "$LSUM" > "$LAUNCH/Contents/Resources/bento-src.sum"
    SID="$(security find-identity -v -p codesigning 2>/dev/null | awk 'NR==1 && /\)/{print $2}')"
    { [[ -n "$SID" ]] && codesign --force --deep -s "$SID" "$LAUNCH" 2>/dev/null; } || codesign --force --deep -s - "$LAUNCH" 2>/dev/null || true
    /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$LAUNCH" 2>/dev/null || true
    touch "$LAUNCH"
  fi
  # 1.0.513: Vivaldi wears the ADAPTIVE Bento OS icon - white in Light, black in Dark, switched by macOS itself at once (Dock,
  # Finder, Launchpad, while it runs). Bento OS's Assets.car (launcher-icon, Icon Composer) goes in Vivaldi's Resources (Vivaldi's
  # own kept as Assets.car.vivaldi), put there by Vivaldi OS Updater (macOS lets only it change Vivaldi). A Vivaldi update
  # brings Vivaldi's icon back: Automatic Updates puts Bento OS's again (auto-update-mac.sh icon_check)
  VIC="$USERDATA/VivaldiOS/icons"; mkdir -p "$VIC"
  if [[ -f "$PKG/installer/launcher-icon/Assets.car" && -f "$USERDATA/VivaldiOS/auto-update-mac.sh" ]]; then
    cp "$PKG/installer/launcher-icon/Assets.car" "$VIC/Bento.car"; rm -f "$VIC/tried" "$VIC/want" "$VIC/os" "$VIC/bento-light.icns" "$VIC/bento-dark.icns" "$VIC/set-icon.js"
    bash "$USERDATA/VivaldiOS/auto-update-mac.sh" icon
    if cmp -s "$VIC/Bento.car" "/Applications/Vivaldi.app/Contents/Resources/Assets.car"; then echo "Vivaldi: the Bento OS icon (follows Light / Dark)"; else echo "Vivaldi: its icon stays (macOS did not let Vivaldi OS Updater change it yet)"; fi
  fi
  # 1.0.462: ONE icon - Vivaldi's own in the Dock again (a running Vivaldi always shows its own icon, so the Bento OS app's tile
  # made two). Where 1.0.459 put the Bento OS app in Vivaldi's place, Vivaldi goes back there (once). The app stays in
  # ~/Applications, out of sight: it puts Bento OS back after a Vivaldi update and restarts Vivaldi when asked
  if [[ -f "$USERDATA/VivaldiOS/launcher.docked" ]]; then
    if python3 -I - "$LAUNCH" <<'PYD'
import plistlib, subprocess, sys, urllib.parse
app = sys.argv[1]; url = "file://" + urllib.parse.quote(app.rstrip("/") + "/")
raw = subprocess.run(["defaults", "export", "com.apple.dock", "-"], capture_output=True, check=True).stdout
d = plistlib.loads(raw); apps = d.get("persistent-apps", [])
u = lambda t: t.get("tile-data", {}).get("file-data", {}).get("_CFURLString", "")
i = next((k for k, t in enumerate(apps) if u(t) == url), None)
has_viv = any(u(t).rstrip("/").endswith("/Vivaldi.app") for t in apps)
viv = {"tile-type": "file-tile", "tile-data": {"file-label": "Vivaldi", "file-type": 41, "file-data": {"_CFURLString": "file:///Applications/Vivaldi.app/", "_CFURLStringType": 15}}}
if i is None:                       # (the Bento OS tile already gone: Vivaldi back at the end, unless it is there)
    if has_viv: sys.exit(0)
    apps.append(viv)
elif has_viv: del apps[i]
else: apps[i] = viv
d["persistent-apps"] = apps
subprocess.run(["defaults", "import", "com.apple.dock", "-"], input=plistlib.dumps(d), check=True)
sys.exit(3)
PYD
    then :; elif [[ $? == 3 ]]; then killall Dock 2>/dev/null || true; echo "Dock: Vivaldi's own icon is back (one icon)"; fi
    rm -f "$USERDATA/VivaldiOS/launcher.docked"
  fi
  echo "Bento OS app: ready"
fi

# 4. start Vivaldi again
CLX=()   # 1.0.462: no --load-extension any more (Claude for Vivaldi is added once with Load Unpacked and stays; started by flag it would be one that goes at the next plain start)
if (( ! LIVE && ! REPAIR )) && [[ "$AUTO" != 1 || $WAS_OPEN == 1 ]]; then open -a Vivaldi --args --restore-last-session ${CLX[@]+"${CLX[@]}"}; fi      # your windows and tabs, as they were
ust 100 "Done"
echo "Done. Vivaldi is now an OS."
