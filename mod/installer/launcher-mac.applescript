-- Bento OS (macOS, 1.0.459): opens Vivaldi with Bento OS - after a Vivaldi update Bento OS comes back first, and Claude for
-- Vivaldi comes in by itself. The work is in VivaldiOS/launch-mac.sh (put there by the installer, updated with Bento OS)
on launchWith(a)
	set s to (POSIX path of (path to home folder)) & "Library/Application Support/Vivaldi/VivaldiOS/launch-mac.sh"
	try
		do shell script "/bin/bash " & quoted form of s & " " & a & " > /dev/null 2>&1 &"
	on error
		tell application "Vivaldi" to activate
	end try
end launchWith
on run
	launchWith("")
end run
on reopen
	launchWith("")
end reopen
on open location theURL
	if theURL starts with "bentoos://restart" then launchWith("restart")
end open location
