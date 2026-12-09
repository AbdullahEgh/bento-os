-- Vivaldi OS Updater (macOS). Two ways in, one rule: it only ever installs the latest official release of its channel
-- (the channel of the installed build, set by the installer as __CHANNEL__, or AbdullahEgh/bento-os-beta with Beta Updates
-- on in Bento OS's Settings), and only if it carries the signature of Bento OS's release key. It takes nothing from a link.
--  * vivaldios://update links: Bento OS's "Update" - installs in the background, no question, no window (1.0.448: never Terminal)
--  * started by the background updater (auto-update-mac.sh, Automatic Updates): no question, no window. Vivaldi stays
--    open; an update that would need a restart is left for Update Now. macOS lets it change Vivaldi only once it is allowed
--    in System Settings > Privacy & Security > App Management - until then nothing is installed (Bento OS says how to allow it)

on updateLine()
	set p to (POSIX path of (path to home folder)) & "Library/Application Support/Vivaldi/Default/Preferences"
	-- the channel: Beta Updates (Settings > Update) is Bento OS's own note in Vivaldi's Preferences
	set c to "r=__CHANNEL__; [ \"$(plutil -extract vivaldi.context_dialogs.seen.bento-os-beta raw -o - " & quoted form of p & " 2>/dev/null)\" = true ] && r=AbdullahEgh/bento-os-beta; "
	-- its update files are on the beta repo, which has every release (the public page shows only the two installers)
	set u to "https://github.com/" & "AbdullahEgh/bento-os-beta" & "/releases/download/$v/BentoOS-Mac.command"
	set k to "vivaldi-os ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJJewhzxQTTIQOK45iTV0OoL3VTClELYcOCLU9GvmG3a"
	-- a private folder (not /tmp), and the installer runs only if Bento OS's release key signed it
	return c & "d=$(mktemp -d) && v=$(curl -fsSLI -o /dev/null -w '%{url_effective}' https://github.com/$r/releases/latest) && v=${v##*/} && curl -fsSL " & u & " -o $d/v.command && curl -fsSL " & u & ".sig -o $d/v.sig && echo " & quoted form of k & " > $d/k && ssh-keygen -q -Y verify -f $d/k -I vivaldi-os -n vivaldi-os-release -s $d/v.sig < $d/v.command"
end updateLine

on open location theURL
	if theURL does not start with "vivaldios://update" then return
	-- 1.0.434: Update in Bento OS's notification - no question, no window (it installs only the latest signed release);
	-- Vivaldi stays open, or comes back with your tabs if this update needs a restart
	set lg to (POSIX path of (path to home folder)) & "Library/Application Support/Vivaldi/VivaldiOS/auto-update.log"
	-- 1.0.448: never a Terminal window - if macOS has not (yet) let this app change Vivaldi (App Management), the log says
	-- so and Bento OS's notification, in Vivaldi, says how to allow it
	try
		do shell script updateLine() & " && bash $d/v.command > " & quoted form of lg & " 2>&1"
	end try
end open location

on run
	-- 1.0.513: Vivaldi wears the ADAPTIVE Bento OS icon (white in Light, black in Dark, switched by macOS itself, no lag): Bento OS's
	-- Assets.car in Vivaldi (icons/Bento.car), Vivaldi's own kept as Assets.car.vivaldi. A Vivaldi update brings its own back: put again
	set vo to (POSIX path of (path to home folder)) & "Library/Application Support/Vivaldi/VivaldiOS/"
	set iconGo to false
	try
		do shell script "test -f " & quoted form of (vo & "icon.go") & " && rm -f " & quoted form of (vo & "icon.go")
		set iconGo to true
	end try
	if iconGo then
		try
			do shell script "d=" & quoted form of (vo & "icons") & "; A=/Applications/Vivaldi.app; R=$A/Contents/Resources; [ -f \"$d/Bento.car\" ] || exit 0; if ! cmp -s \"$d/Bento.car\" \"$R/Assets.car\"; then [ -f \"$R/Assets.car.vivaldi\" ] || cp \"$R/Assets.car\" \"$R/Assets.car.vivaldi\"; cp \"$d/Bento.car\" \"$R/Assets.car\"; fi; rm -f \"$A\"/Icon?; xattr -d com.apple.FinderInfo \"$A\" 2>/dev/null; touch \"$A\"; /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f \"$A\"; cmp -s \"$d/Bento.car\" \"$R/Assets.car\" && echo adaptive > \"$d/mode\""
		end try
		return
	end if
	set f to (POSIX path of (path to home folder)) & "Library/Application Support/Vivaldi/VivaldiOS/auto-update.go"
	try
		do shell script "test -f " & quoted form of f & " && rm -f " & quoted form of f
	on error
		activate
		display dialog "Vivaldi OS Updater installs Bento OS updates: by itself with Automatic Updates on (Bento OS Settings > Update), or when you press Update Now." buttons {"OK"} default button "OK" with title "Bento OS" with icon note
		return
	end try
	-- AUTOMATIC UPDATES: in the background, no question
	set lg to (POSIX path of (path to home folder)) & "Library/Application Support/Vivaldi/VivaldiOS/auto-update.log"
	try
		do shell script updateLine() & " && BENTO_AUTO=1 bash $d/v.command > " & quoted form of lg & " 2>&1"
	end try
end run
