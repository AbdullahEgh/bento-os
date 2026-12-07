# Bento OS

Vivaldi as an operating system: floating windows with traffic lights, window snapping
(top = full screen, sides = Bento), Bento tiling, a macOS-style Launchpad with iOS
widgets (clocks, calendar, timer), a desktop, a dock-style tab bar and light/dark themes.
For Vivaldi on macOS and Windows.

## Install

Download the installer for your computer from the [latest release](https://github.com/AbdullahEgh/bento-os/releases/latest):

- **Mac:** [`BentoOS-Mac.zip`](https://github.com/AbdullahEgh/bento-os/releases/latest/download/BentoOS-Mac.zip). Open it and double-click
  **Install Bento OS**. A setup window opens: press **Install Bento OS**. The first time, macOS may say it can't check
  the app: System Settings > Privacy & Security > **Open Anyway**. If macOS asks to let it change Vivaldi, allow it. No Vivaldi yet? The same window installs it first.
- **Windows:** [`BentoOS-Windows.zip`](https://github.com/AbdullahEgh/bento-os/releases/latest/download/BentoOS-Windows.zip).
  Extract it (right-click > Extract All) and double-click **Install Bento OS (Windows).cmd** (if SmartScreen warns
  you: More info > Run anyway). A setup window opens: press **Install Bento OS**. No Vivaldi yet? The same window
  installs it first.

The setup window says what Bento OS changes and ticks off each step. Vivaldi may close for a moment and open again
with your tabs. **Remove Bento OS** in the same window takes it out again.

## Update, or put it back after a Vivaldi update

Bento OS checks for new versions itself and shows a notice with **Update Now** (desktop right-click menu:
Check for Updates). A Vivaldi update replaces Vivaldi's own files and with them the mod's scripts: run the installer again.

**Update by hand:** download the newest installer above and run it, the same as the first time. It updates what is there and keeps your tabs and settings.

**Windows PC that blocks the installer:** close Vivaldi, paste this line into Command Prompt, press Enter:
```
curl -L -o "%USERPROFILE%\Downloads\BentoOS-Windows-Manual.zip" https://github.com/AbdullahEgh/bento-os-beta/releases/latest/download/BentoOS-Windows-Manual.zip & (for /f "delims=" %Z in ('dir /b /o:d "%USERPROFILE%\Downloads\BentoOS*Manual*.zip"') do tar -xf "%USERPROFILE%\Downloads\%Z" -C "%USERPROFILE%\Documents") & (for /d %D in ("%LOCALAPPDATA%\Vivaldi\Application\*.*.*.*") do (copy /y "%USERPROFILE%\Documents\BentoOS\custom-vivaldi-os*.*" "%D\resources\vivaldi\" >nul & (if not exist "%D\resources\vivaldi\window.html.orig" copy "%D\resources\vivaldi\window.html" "%D\resources\vivaldi\window.html.orig" >nul) & (findstr /v /l /x /c:"</body>" /c:"</html>" "%D\resources\vivaldi\window.html.orig" & echo   ^<script src="custom-vivaldi-os.js"^>^</script^>& echo ^</body^>& echo ^</html^>) > "%D\resources\vivaldi\window.html" & echo Bento OS installed in %D)) & (if exist "%LOCALAPPDATA%\Vivaldi\Application\vivaldi.exe" (start "" "%LOCALAPPDATA%\Vivaldi\Application\vivaldi.exe" --restore-last-session) else (echo. & echo Bento OS was NOT installed: Vivaldi on this PC is installed for all users, in Program Files, and needs IT rights to change. Install Vivaldi again and choose Install per user, or ask IT.))
```

**Beta:** try new versions early from [Bento OS Beta](https://github.com/AbdullahEgh/bento-os-beta/releases): an install from a beta gets the next betas, until the next public release brings it back to the public channel.

## What it changes
- Scripts added to Vivaldi's own files (`custom-*.js`, loaded by `window.html`; the original is kept as `window.html.orig`).
- Vivaldi settings: themes and wallpaper, tab bar and toolbars, "Allow CSS modifications" and the CSS folder.
- Backups of changed settings files: `*.vivaldi-os.bak`.
- A fresh install gets a few starter apps in the Launchpad, only when it is empty. No personal data is included.

## Check
`Check Bento OS (Mac).command` / `Check Bento OS (Windows).cmd` check that everything is in place and reinstall what is missing.
