# Bento OS 1.0.610 - CLAUDE FOR VIVALDI STAYS (Windows; the Mac: 1.0.462). Until now your Vivaldi shortcuts carried
# --load-extension for it. An extension started that way is Vivaldi's for that run only (location 8 in Secure Preferences), also
# one you had added with Load Unpacked (location 4): the next start without the switch - Vivaldi's own restart after an update,
# a link from another app - dropped it. Now the switch only brings it in; Bento OS reloads it once, which makes Vivaldi keep it
# (launchpad.js claudeKeep), and then the switch leaves the shortcuts. Read by the installer, launch-windows.ps1 and the updater.

# does Vivaldi keep it (added from its folder, location 4)?
function Test-ClaudeKept([string]$ud) {
  $f = Join-Path (Join-Path $ud 'Default') 'Secure Preferences'
  if (-not (Test-Path -LiteralPath $f)) { return $false }
  try {
    $t = [IO.File]::ReadAllText($f)
    if ($PSVersionTable.PSVersion.Major -ge 6) { $d = $t | ConvertFrom-Json -AsHashtable }
    else { Add-Type -AssemblyName System.Web.Extensions; $js = New-Object System.Web.Script.Serialization.JavaScriptSerializer; $js.MaxJsonLength = [int]::MaxValue; $js.RecursionLimit = 1000; $d = $js.DeserializeObject($t) }
    return ($d['extensions']['settings']['fcoeoabgfenejglbffodgkkbkcdhcgfn']['location'] -eq 4)
  } catch { return $false }
}
function Get-VivaldiShortcuts {
  @((Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\Vivaldi.lnk'), (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Vivaldi.lnk'),
    (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Vivaldi.lnk')) | Where-Object { Test-Path -LiteralPath $_ }
}
# a shortcut's arguments without Bento OS's switch (another --load-extension of yours stays)
function Remove-ClaudeSwitch([string]$a) { ($a -replace '\s*--load-extension="[^"]*\\Claude for Vivaldi"', '').Trim() }
# the switch leaves the shortcuts once Vivaldi keeps the extension. Returns how many changed
function Clear-ClaudeSwitch([string]$ud) {
  $n = 0; $ws = $null; $kept = $null
  foreach ($l in @(Get-VivaldiShortcuts)) {
    if ([Text.Encoding]::Unicode.GetString([IO.File]::ReadAllBytes($l)) -notmatch 'load-extension' -and [Text.Encoding]::Unicode.GetString([IO.File]::ReadAllBytes($l), 1, ([IO.FileInfo]$l).Length - 1) -notmatch 'load-extension') { continue }   # (quick: most runs end here)
    if ($null -eq $kept) { $kept = Test-ClaudeKept $ud }
    if (-not $kept) { return 0 }
    if (-not $ws) { $ws = New-Object -ComObject WScript.Shell }
    $sc = $ws.CreateShortcut($l); $a = Remove-ClaudeSwitch $sc.Arguments
    if ($sc.TargetPath -like '*vivaldi.exe' -and $a -ne $sc.Arguments) { $sc.Arguments = $a; $sc.Save(); $n++ }
  }
  return $n
}
