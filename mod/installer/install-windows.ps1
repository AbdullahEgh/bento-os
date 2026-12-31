# Bento OS - installer for Windows (started by "Install Bento OS (Windows).cmd").
#   - floating windows, traffic lights, desktop clock, tab tint (JS mods)
#   - the CSS mods (mod\css, copied next to the Vivaldi profile) + "Allow CSS modifications"
#   - the Vivaldi light/dark themes with the wallpaper, and the tab bar setup
# Re-run after every Vivaldi update. Undo: the .vivaldi-os.bak / window.html.orig backups.
#   -TestProfile <folder>  another Vivaldi profile folder (a test profile: vivaldi.exe --user-data-dir=<folder>)
#   -SettingsOnly       only the settings of that profile: Vivaldi's files and the open Vivaldi are left alone
#   -Uninstall          takes Bento OS out: Vivaldi's own window.html back, the scripts and the CSS mods off (your tabs,
#                       bookmarks and other settings stay; the Bento themes stay in Settings > Themes, unused or not)
#   -Auto               (1.0.433) the background updater (Automatic Updates): never closes Vivaldi - an update that needs
#                       a restart is left for Update Now (exit 5); with Vivaldi closed it installs and leaves it closed
param([string]$TestProfile = '', [switch]$SettingsOnly, [switch]$Uninstall, [switch]$Auto)

$ErrorActionPreference = 'Stop'
$pkg = Split-Path $PSScriptRoot -Parent                    # the package's mod folder
# 1.0.441: the version file, and where Claude for Vivaldi is on this PC (its real folder, for Settings > Claude)
function Copy-Version($to) {
  $dir = (Join-Path $env:LOCALAPPDATA 'Claude for Vivaldi') -replace '\\', '\\' -replace '"', '\"'
  # 1.0.451: the Claude for Vivaldi version made here (Bento OS reloads the loaded one when this is newer), and Update Now
  # in the background (the vivaldios: link, set up by Register-AutoUpdate)
  $cv = ''; try { $cv = [regex]::Match([IO.File]::ReadAllText((Join-Path (Join-Path $env:LOCALAPPDATA 'Claude for Vivaldi') 'manifest.json')), '"version"\s*:\s*"([0-9.]+)"').Groups[1].Value } catch {}
  $bg = if (-not $TestProfile) { "window.vosWinUpdater = true;`n" } else { '' }
  # 1.0.452: and what it was made from (Claude's version and this fix's fingerprint): a new fix reloads it too
  $stamp = ''; try { if ($userData) { $stamp = ([IO.File]::ReadAllText((Join-Path $userData 'VivaldiOS\claude-for-vivaldi.built'))).Trim() -replace '[\\"]', '' } } catch {}
  $bg += "window.vosClaudeStamp = `"$stamp`";`n"
  # 1.0.454: the connector's key (Bento OS answers the Claude app's connector with it)
  $bk = ''; try { if ($userData) { $bk = ([IO.File]::ReadAllText((Join-Path $userData 'VivaldiOS\bridge.key'))).Trim() -replace '[^0-9a-f]', '' } } catch {}
  $bg += "window.vosBridgeKey = `"$bk`";`n"
  if (-not $TestProfile -and (Test-Path 'HKCU:\Software\Classes\bentoos')) { $bg += "window.vosLauncher = `"win`";`n" }   # 1.0.459
  [IO.File]::WriteAllText($to, [IO.File]::ReadAllText((Join-Path $pkg 'js\version.js'), [Text.Encoding]::UTF8) + "window.vosClaudeDir = `"$dir`";`nwindow.vosClaudeBuilt = `"$cv`";`n" + $bg, (New-Object Text.UTF8Encoding $false))
}
Add-Type -AssemblyName System.Web.Extensions
$json = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$json.MaxJsonLength = [int]::MaxValue
$json.RecursionLimit = 1000

function Read-Json($path) {
  if (-not (Test-Path -LiteralPath $path)) { return (New-Object 'System.Collections.Generic.Dictionary[string,object]') }
  return $json.DeserializeObject([IO.File]::ReadAllText($path))
}
# values that passed through PowerShell (function output, New-Object, Join-Path...) end up
# PSObject-wrapped inside the dictionaries, and JavaScriptSerializer fails on those
# ("circular reference"). Unwrapping in PowerShell itself re-wraps, so it is done in C#.
if (-not ('VivaldiOsJson' -as [type])) {
  Add-Type -TypeDefinition @'
using System.Collections;
using System.Collections.Generic;
using System.Management.Automation;
public static class VivaldiOsJson {
  public static object Plain(object o) {
    PSObject p = o as PSObject;
    if (p != null) o = p.BaseObject;
    IDictionary d = o as IDictionary;
    if (d != null) {
      Dictionary<string, object> r = new Dictionary<string, object>();
      foreach (DictionaryEntry e in d) r[e.Key.ToString()] = Plain(e.Value);
      return r;
    }
    if (o is string) return o;
    IEnumerable list = o as IEnumerable;
    if (list != null) {
      List<object> r = new List<object>();
      foreach (object x in list) r.Add(Plain(x));
      return r.ToArray();
    }
    return o;
  }
}
'@
}
function Write-Json($path, $obj) {
  $text = $json.Serialize([VivaldiOsJson]::Plain($obj))
  if ($text.Length -lt 3) { throw "refusing to write an empty $path" }
  [IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding $false))
}
function Backup-Once($path) {
  if ((Test-Path -LiteralPath $path) -and -not (Test-Path -LiteralPath "$path.vivaldi-os.bak")) { Copy-Item -LiteralPath $path "$path.vivaldi-os.bak" }
}
function New-Dict { New-Object 'System.Collections.Generic.Dictionary[string,object]' }
function Set-JsonPath($obj, [string]$path, $value) {
  $keys = $path.Split('.')
  for ($i = 0; $i -lt $keys.Length - 1; $i++) {
    $k = $keys[$i]
    if (-not $obj.ContainsKey($k) -or -not ($obj[$k] -is [System.Collections.Generic.IDictionary[string,object]])) { $obj[$k] = New-Dict }
    $obj = $obj[$k]
  }
  $obj[$keys[-1]] = $value
}
function Remove-JsonPath($obj, [string]$path) {
  $keys = $path.Split('.')
  for ($i = 0; $i -lt $keys.Length - 1; $i++) {
    if (-not $obj.ContainsKey($keys[$i])) { return }
    $obj = $obj[$keys[$i]]
  }
  [void]$obj.Remove($keys[-1])
}

$version = if (Test-Path (Join-Path $pkg 'VERSION')) { (Get-Content (Join-Path $pkg 'VERSION') -Raw).Trim() } else { '' }
Write-Host "== Bento OS $version installer =="

# find Vivaldi (newest version folder with the UI files)
$roots = @(
  (Join-Path $env:LOCALAPPDATA 'Vivaldi\Application'),
  (Join-Path $env:ProgramFiles 'Vivaldi\Application'),
  (Join-Path ${env:ProgramFiles(x86)} 'Vivaldi\Application')
)
$app = $null; $res = $null
function Find-VivaldiFiles {
  foreach ($root in $roots) {
    if (-not (Test-Path $root)) { continue }
    $ver = Get-ChildItem $root -Directory |
      Where-Object { $_.Name -match '^\d+(\.\d+)+$' -and (Test-Path (Join-Path $_.FullName 'resources\vivaldi\window.html')) } |
      Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
    if ($ver) { $script:app = $root; $script:res = Join-Path $ver.FullName 'resources\vivaldi'; break }
  }
}
Find-VivaldiFiles
# 1.0.650: no Vivaldi on this PC: it is installed first (winget, Windows' own installer of apps), then Bento OS, in one go. Never by
# the background updater (a Vivaldi you removed stays removed), nor for a test profile
if (-not $res -and -not $Auto -and -not $Uninstall -and -not $TestProfile -and -not $SettingsOnly) {
  Write-Host 'Downloading Vivaldi...'
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    try { $w = Start-Process winget -ArgumentList 'install --id Vivaldi.Vivaldi -e --silent --accept-package-agreements --accept-source-agreements' -WindowStyle Hidden -PassThru; $w.WaitForExit() } catch { Write-Host "(winget: $($_.Exception.Message))" }
    for ($i = 0; $i -lt 20 -and -not $res; $i++) { Find-VivaldiFiles; if (-not $res) { Start-Sleep -Milliseconds 500 } }
  }
  if (-not $res) { Write-Host 'NO VIVALDI: it could not be installed automatically.'; exit 4 }
  Write-Host 'Installed Vivaldi.'
}
if (-not $res) { throw 'Vivaldi not found in AppData\Local or Program Files.' }
# 1.0.523: LIVE PROGRESS for the open Vivaldi's "Updating Bento OS" notice (as on the Mac): p = percent, s = the step
function Ust($p, $s) { try { if ($res) { $vv = ''; try { $vv = (Get-Content (Join-Path $pkg 'VERSION') -Raw).Trim() } catch {}
  [IO.File]::WriteAllText((Join-Path $res 'vos-update.json'), ('{"v":"' + $vv + '","p":' + $p + ',"s":"' + $s + '","t":' + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + '}')) } } catch {} }
Ust 30 'Preparing'
$userData = Join-Path (Split-Path $app -Parent) 'User Data'      # standalone install
if (-not (Test-Path $userData)) { $userData = Join-Path $env:LOCALAPPDATA 'Vivaldi\User Data' }
if ($TestProfile) {
  $TestProfile = [IO.Path]::GetFullPath($TestProfile)
  if ($TestProfile.TrimEnd('\') -ieq $userData.TrimEnd('\')) { throw 'The test profile must be a different folder from your Vivaldi profile.' }
  $userData = $TestProfile; New-Item -ItemType Directory -Force $userData | Out-Null
}
$prof = Join-Path $userData 'Default'
# your own data (never in a release): a "personal" folder next to the mod folder. 1.0.451: an update downloaded in the
# background (Update Now, Automatic Updates) has none next to it - the copy this PC keeps (in Vivaldi's folder) is used
$personal = Join-Path (Split-Path $pkg -Parent) 'personal'
if (-not $TestProfile) {
  $pcopy = Join-Path $userData 'VivaldiOS\personal'
  try {
    if (Test-Path $personal) {
      New-Item -ItemType Directory -Force $pcopy | Out-Null
      Get-ChildItem $pcopy -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force
      Get-ChildItem $personal -Force | Where-Object { $_.Name -ne 'claude-for-vivaldi' } | Copy-Item -Destination $pcopy -Recurse -Force
    } elseif (Test-Path $pcopy) { $personal = $pcopy }
  } catch {}
}
Ust 40 'Claude for Vivaldi'
# 1.0.439: Claude for Vivaldi (1.0.451: made first, from the newest Claude - the version file below says which)
if (-not $TestProfile -and -not $SettingsOnly -and -not $Uninstall -and (Test-Path (Join-Path $pkg 'claude\build-windows.ps1'))) { & (Join-Path $pkg 'claude\build-windows.ps1') -UserData $userData }
# 1.0.454: the Bento OS connector for the Claude app (the Mac installer says more): its key (made once), "Bento OS.mcpb",
# and the Claude app asked once to add it (again only for a newer one; the background updater: the first time only)
if (-not $TestProfile -and -not $SettingsOnly -and -not $Uninstall -and (Test-Path (Join-Path $pkg 'connector\manifest.json'))) {
  try {
    $vo = Join-Path $userData 'VivaldiOS'; New-Item -ItemType Directory -Force $vo | Out-Null
    $kf = Join-Path $vo 'bridge.key'
    if (-not (Test-Path $kf) -or -not ([IO.File]::ReadAllText($kf).Trim())) {
      $rb = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($rb)
      [IO.File]::WriteAllText($kf, (-join ($rb | ForEach-Object { $_.ToString('x2') })))
    }
    $cdir = Join-Path $pkg 'connector'; $mcpb = Join-Path $vo 'Bento OS.mcpb'
    $sha = [Security.Cryptography.SHA1]::Create()
    $csum = [BitConverter]::ToString($sha.ComputeHash([byte[]]([IO.File]::ReadAllBytes((Join-Path $cdir 'manifest.json')) + [IO.File]::ReadAllBytes((Join-Path $cdir 'server\index.js'))))).Replace('-', '').Substring(0, 20)
    $sf = Join-Path $vo 'connector.sum'; $of = Join-Path $vo 'connector.offered'
    if (-not (Test-Path $mcpb) -or -not (Test-Path $sf) -or (Get-Content $sf -Raw).Trim() -ne $csum) {
      $zip = Join-Path $env:TEMP ('BentoOS-mcpb-' + [guid]::NewGuid().ToString('N') + '.zip')
      Compress-Archive -Path (Join-Path $cdir 'manifest.json'), (Join-Path $cdir 'server') -DestinationPath $zip -Force
      Move-Item $zip $mcpb -Force; Set-Content -Path $sf -Value $csum
    }
    $claudeApp = @((Join-Path $env:LOCALAPPDATA 'AnthropicClaude'), (Join-Path $env:LOCALAPPDATA 'Programs\Claude')) | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($claudeApp -and (-not (Test-Path $of) -or (-not $Auto -and (Get-Content $of -Raw).Trim() -ne $csum))) {   # (background: the first time only)
      Start-Process -FilePath $mcpb; Set-Content -Path $of -Value $csum
      Write-Host 'connector: the Claude app asks to add Bento OS (Install)'
    } else { Write-Host 'connector: ready' }
  } catch { Write-Host "(connector: not set up - $($_.Exception.Message))" }
}
$udArg = if ($TestProfile) { "--user-data-dir=`"$TestProfile`" " } else { '' }   # (one string: Windows PowerShell 5 joins a list's quoted items without a space)
Write-Host "Vivaldi: $res"
# 1.0.469: Vivaldi installed for all users (Program Files) needs administrator rights to change - found out BEFORE Vivaldi is
# closed, so a failed install never leaves it closed. And where Vivaldi is, noted for the updater and the Bento OS link
if (-not $TestProfile -and -not $SettingsOnly) {
  try { $wt = Join-Path $res '.bento-write-test'; [IO.File]::WriteAllText($wt, ''); Remove-Item $wt -Force }
  catch { throw "NO ACCESS: Vivaldi is installed for all users ($app). Run this installer as administrator (right-click > Run as administrator), or install Vivaldi for your account only." }
  try { New-Item -ItemType Directory -Force (Join-Path $userData 'VivaldiOS') | Out-Null; Set-Content -Path (Join-Path $userData 'VivaldiOS\app.path') -Value $app } catch {}
}

# the Vivaldi processes of this profile only (a test profile: never the Vivaldi you have open)
function Get-ProfileVivaldi {
  if (-not $TestProfile) { return @(Get-Process vivaldi -ErrorAction SilentlyContinue) }
  $ids = @(Get-CimInstance Win32_Process -Filter "Name='vivaldi.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf("--user-data-dir=`"$TestProfile`"", [StringComparison]::OrdinalIgnoreCase) -ge 0 } | ForEach-Object { $_.ProcessId })
  return @($ids | ForEach-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue })
}
function Close-ProfileVivaldi {
  $procs = Get-ProfileVivaldi
  if (-not $procs) { return }
  $procs | ForEach-Object { [void]$_.CloseMainWindow() }
  for ($i = 0; $i -lt 90 -and (Get-ProfileVivaldi); $i++) { Start-Sleep -Milliseconds 500 }   # up to 45 s: Vivaldi saves your session as it closes
  if (Get-ProfileVivaldi) {
    Write-Host 'Vivaldi is still running in the background - stopping it.'
    Get-ProfileVivaldi | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
  }
  Start-Sleep -Seconds 1
}

# 0. a Vivaldi never opened yet has no profile: its settings files are made here (Vivaldi starts from them - its own
#    setup wizard skipped, see below), so Vivaldi need not be opened first
$newProfile = -not (Test-Path (Join-Path $prof 'Preferences'))
if ($newProfile) {
  Write-Host 'First time: setting up a new Vivaldi profile...'
  New-Item -ItemType Directory -Force $prof | Out-Null
  $fr = Join-Path $userData 'First Run'                              # (Chromium's "first run done" mark: no first-run welcome tab)
  if (-not (Test-Path $fr)) { New-Item -ItemType File $fr | Out-Null }
}

# LIVE UPDATE: Vivaldi open with Bento OS's live loader (js\0-live.js), and the same scripts (newer versions of them): the
# files are put in place and every open window takes the new version over by itself - Vivaldi never closes. 1.0.433: other
# Vivaldi settings no longer need a restart either: the open Vivaldi sets them (custom-settings.json). Anything else (or
# any doubt): the normal way below, with a restart
$sumFile = Join-Path (Join-Path $userData 'VivaldiOS') 'settings.sum'
function Get-SettingsSum {                                          # (without a counter of Vivaldi's, and the theme a first install starts in)
  $text = [IO.File]::ReadAllText((Join-Path $pkg 'settings\vivaldi-os-settings.json')) -replace '"(last_change|vivaldi\.themes\.current)": *[^\r\n]*', ''
  $sha = [Security.Cryptography.SHA256]::Create()
  $hash = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($text))).Replace('-', '')
  return $hash + (Get-FileHash -LiteralPath (Join-Path $pkg 'settings\wallpaper.jpg')).Hash
}
function Test-Live {
  try {
    if ($Uninstall -or $SettingsOnly -or $TestProfile -or $newProfile) { return $false }
    $loader = Join-Path $res 'custom-0-live.js'; $page = Join-Path $res 'window.html'
    if (-not (Test-Path $loader) -or -not (Test-Path (Join-Path $userData 'VivaldiOS\css'))) { return $false }
    if ((Get-FileHash -LiteralPath $loader).Hash -ne (Get-FileHash -LiteralPath (Join-Path $pkg 'js\0-live.js')).Hash) { return $false }
    $first = Get-Process vivaldi -ErrorAction SilentlyContinue | Sort-Object StartTime | Select-Object -First 1
    if (-not $first) { return $false }
    $mark = @((Get-Item $loader).LastWriteTime, (Get-Item $page).LastWriteTime) | Sort-Object -Descending | Select-Object -First 1
    if ($first.StartTime.AddSeconds(1) -lt $mark) { return $false }                 # (it started with the loader)
    if ($first.Path -and -not $first.Path.StartsWith($app, [StringComparison]::OrdinalIgnoreCase)) { return $false }
    $text = [IO.File]::ReadAllText($page)
    $names = @(Get-ChildItem (Join-Path $pkg 'js') -Filter *.js | ForEach-Object { "custom-$($_.Name)" })
    foreach ($n in $names) { if (-not (Test-Path (Join-Path $res $n)) -or -not $text.Contains("src=`"$n`"")) { return $false } }
    foreach ($o in Get-ChildItem $res -Filter 'custom-*.js') { if ($o.Name -ne 'custom-vivaldi-os-page-look.js' -and $names -notcontains $o.Name) { return $false } }
    foreach ($f in Get-ChildItem $pkg -Recurse -Include *.js, *.css) { if ($f.Length -eq 0) { return $false } }
    return $true
  } catch { return $false }
}
# 1.0.433: Vivaldi's settings of this package for the open Vivaldi to set (js\launchpad.js: liveSettings) - made here, never shipped
function Write-LiveSettings {
  try {
    $c = Read-Json (Join-Path $pkg 'settings\vivaldi-os-settings.json')
    $mf = Join-Path $personal 'personal-settings.json'
    if (Test-Path $mf) { $m = Read-Json $mf; foreach ($k in $m['set'].Keys) { $c['set'][$k] = $m['set'][$k] } }
    $um = Join-Path (Join-Path $userData 'VivaldiOS') 'updates-once.done'
    $dn = New-Object System.Collections.ArrayList
    if (Test-Path $um) { $dn.AddRange(@(Get-Content $um | Where-Object { $_ })) }
    $pend = New-Object System.Collections.ArrayList
    foreach ($u in @($c['updatesOnce'])) { if ($null -ne $u -and -not $dn.Contains($u['id'])) { [void]$pend.Add($u); [void]$dn.Add($u['id']) } }
    if ($pend.Count) { Set-Content -Path $um -Value ($dn -join "`n") }
    $o = New-Dict
    $o['stamp'] = [string](Get-SettingsSum); $o['set'] = $c['set']; $o['reset'] = @($c['reset']); $o['themeIds'] = @($c['themeIds'])
    $o['systemThemes'] = @($c['systemThemes']); $o['osChains'] = @($c['osChains']); $o['updatesOnce'] = $pend.ToArray()
    Write-Json (Join-Path $res 'custom-settings.json') $o
  } catch { Write-Host "(settings for the open Vivaldi: not written - $($_.Exception.Message))" }
}
# 1.0.433: AUTOMATIC UPDATES - a check every 2 minutes (Task Scheduler, no window): a newer, signed Bento OS is installed
# by itself (installer\auto-update-windows.ps1). Off: Bento OS Settings > Update > Automatic Updates
function Register-AutoUpdate {
  if ($TestProfile -or $SettingsOnly) { return }
  try {
    $src = Join-Path $pkg 'installer\auto-update-windows.ps1'
    if (-not (Test-Path $src)) { return }
    $vo = Join-Path $userData 'VivaldiOS'; New-Item -ItemType Directory -Force $vo | Out-Null
    $au = Join-Path $vo 'auto-update-windows.ps1'; Copy-Item $src $au -Force
    # 1.0.485: Vivaldi's shortcuts wear the Bento OS icon of Bento OS's look (light / dark), switched by the updater
    try {
      $icd = Join-Path $vo 'icons'; New-Item -ItemType Directory -Force $icd | Out-Null
      # 1.0.523: a new file name for each new icon (Windows keeps an icon by its file's path - the same name kept the old, small one)
      foreach ($m in 'light', 'dark') { Copy-Item (Join-Path $pkg "installer\launcher-icon\bento-$m.ico") (Join-Path $icd "bento-$m-2.ico") -Force }
      & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $au -Icon
      # 1.0.521: a new icon in the same file - Windows' icon cache would keep showing the old one until told
      try { Start-Process -FilePath "$env:SystemRoot\System32\ie4uinit.exe" -ArgumentList '-show' -WindowStyle Hidden -ErrorAction SilentlyContinue } catch {}
      Write-Host 'icon: Bento OS (follows Light / Dark)'
    } catch { Write-Host "(icon: not set - $($_.Exception.Message))" }
    # 1.0.512: the look watch - hears each Windows Light / Dark switch and changes the icon at once (started at sign-in by
    # HKCU Run, your account only, no admin rights; the old one stops first so an update's new one takes over)
    try {
      $lws = Join-Path $pkg 'installer\look-watch-windows.ps1'
      if (Test-Path $lws) {
        $lw = Join-Path $vo 'look-watch-windows.ps1'
        Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*look-watch-windows.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
        Copy-Item $lws $lw -Force
        $lwa = "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$lw`" -Au `"$au`""
        Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'Bento OS Look' -Value "conhost.exe $lwa"
        Start-Process -FilePath 'conhost.exe' -ArgumentList $lwa -WindowStyle Hidden
        Write-Host 'icon: follows Windows Light / Dark at once'
      }
    } catch { Write-Host "(look watch: not set up - $($_.Exception.Message))" }
    # 1.0.469: the Update Now link first, on its own - a task that can't be made no longer takes it down too
    try {
      # 1.0.451: UPDATE NOW in the background - Bento OS opens vivaldios://update, Windows runs the same checked updater, now,
      # without a window (Vivaldi asks once whether to open it: Always allow). Your account only (HKCU), no admin rights
      $k = 'HKCU:\Software\Classes\vivaldios'
      New-Item -Path "$k\shell\open\command" -Force | Out-Null
      Set-ItemProperty -Path $k -Name '(default)' -Value 'URL:Bento OS Update'; Set-ItemProperty -Path $k -Name 'URL Protocol' -Value ''
      Set-ItemProperty -Path "$k\shell\open\command" -Name '(default)' -Value "conhost.exe --headless powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$au`" -Now"
    } catch { Write-Host "(Update Now link: not set up - $($_.Exception.Message))" }
    $act = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$au`""
    $trg = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 10)   # 1.0.469: no logon trigger (it can need admin rights); missed runs: StartWhenAvailable
    $set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 20)
    Register-ScheduledTask -TaskName 'Bento OS Automatic Updates' -Action $act -Trigger $trg -Settings $set -Force | Out-Null
    Write-Host 'automatic updates: on (GitHub checked every 30 minutes)'
  } catch { Write-Host "(automatic updates: not set up - $($_.Exception.Message))" }
}
$wasOpen = [bool](Get-ProfileVivaldi)
if (Test-Live) {
  Write-Host 'Vivaldi stays open.'
  $cssTo = Join-Path $userData 'VivaldiOS\css'
  foreach ($c in Get-ChildItem (Join-Path $pkg 'css') -Filter *.css) { Copy-Item $c.FullName (Join-Path $cssTo $c.Name) -Force }
  foreach ($c in Get-ChildItem $cssTo -Filter *.css) { if (-not (Test-Path (Join-Path (Join-Path $pkg 'css') $c.Name))) { Remove-Item $c.FullName -Force } }
  $look = Join-Path $pkg 'page\page-look.js'
  if (Test-Path $look) { Copy-Item $look (Join-Path $res 'custom-vivaldi-os-page-look.js') -Force }
  $seed = Join-Path $personal 'launchpad-seed.js'
  foreach ($js in Get-ChildItem (Join-Path $pkg 'js') -Filter *.js) {
    if ($js.Name -eq 'version.js' -or $js.Name -eq '0-live.js') { continue }
    $from = $js.FullName
    if ($js.Name -eq 'launchpad-seed.js' -and (Test-Path $seed)) { $from = $seed }
    Copy-Item $from (Join-Path $res "custom-$($js.Name)") -Force
    Write-Host "installed: custom-$($js.Name)"
  }
  $sumNow = Get-SettingsSum
  if (-not (Test-Path $sumFile) -or (Get-Content $sumFile -Raw).Trim() -ne $sumNow) {       # other settings: the open Vivaldi sets them
    try { $wf = (Read-Json (Join-Path $pkg 'settings\vivaldi-os-settings.json'))['wallpaper']['file']; Copy-Item (Join-Path $pkg "settings\$wf") (Join-Path (Join-Path $userData 'VivaldiOS') $wf) -Force } catch {}
    Write-LiveSettings
    Set-Content -Path $sumFile -Value $sumNow
  }
  Copy-Version (Join-Path $res 'custom-version.js')      # (last: what the open windows look for)
  Write-Host 'installed: custom-version.js'; Ust 85 'Starting the new version'
  Write-Host 'settings applied (by the open Vivaldi)'
  Register-AutoUpdate
  Ust 100 'Done'; Write-Host 'Done. Bento OS is updated, Vivaldi stayed open.'
  exit 0
}

if ($Auto -and $wasOpen -and -not $Uninstall) { Write-Host 'This update needs Vivaldi to restart: left for Update Now.'; exit 5 }
# 1. close Vivaldi (it saves the open tabs and brings them back)
if (Get-ProfileVivaldi) { Write-Host 'Closing Vivaldi...'; Close-ProfileVivaldi }

# UNINSTALL: every Vivaldi version folder back to its own window.html, the scripts out, the CSS mods folder off
if ($Uninstall) {
  if (-not $SettingsOnly) {
    foreach ($vd in Get-ChildItem $app -Directory | Where-Object { $_.Name -match '^\d+(\.\d+)+$' }) {
      $r = Join-Path $vd.FullName 'resources\vivaldi'
      if (Test-Path (Join-Path $r 'window.html.orig')) { Copy-Item (Join-Path $r 'window.html.orig') (Join-Path $r 'window.html') -Force; Remove-Item (Join-Path $r 'window.html.orig') -Force }
      Get-ChildItem $r -File | Where-Object { $_.Name -like 'custom-*' -or $_.Name -like 'window.html.removed-*' } | Remove-Item -Force -ErrorAction SilentlyContinue
    }
    Write-Host 'removed: Bento OS scripts'
  }
  $prefPath = Join-Path $prof 'Preferences'
  if (Test-Path $prefPath) { $prefs = Read-Json $prefPath; Remove-JsonPath $prefs 'vivaldi.appearance.css_ui_mods_directory'; Write-Json $prefPath $prefs }
  Remove-Item (Join-Path (Join-Path $userData 'VivaldiOS') 'css') -Recurse -Force -ErrorAction SilentlyContinue
  if (-not $TestProfile) { try { Unregister-ScheduledTask -TaskName 'Bento OS Automatic Updates' -Confirm:$false -ErrorAction Stop } catch {}; Remove-Item 'HKCU:\Software\Classes\vivaldios' -Recurse -Force -ErrorAction SilentlyContinue }
  if (-not $TestProfile) {                                          # 1.0.485: Vivaldi's own icon back on its shortcuts
    try {
      $ws = New-Object -ComObject WScript.Shell
      foreach ($l in @((Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\Vivaldi.lnk'), (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Vivaldi.lnk'),
                       (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Vivaldi.lnk'))) {
        if (-not (Test-Path $l)) { continue }; $sc = $ws.CreateShortcut($l)
        if ($sc.TargetPath -like '*vivaldi.exe' -and $sc.IconLocation -like '*bento-*.ico*') { $sc.IconLocation = "$($sc.TargetPath),0"; $sc.Save() }
      }
      Remove-Item (Join-Path (Join-Path $userData 'VivaldiOS') 'icons') -Recurse -Force -ErrorAction SilentlyContinue
      Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'Bento OS Look' -ErrorAction SilentlyContinue   # 1.0.512: the look watch out
      Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*look-watch-windows.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    } catch {}
  }
  Write-Host 'settings applied (CSS mods off)'
  Start-Process (Join-Path $app 'vivaldi.exe') -ArgumentList ($udArg + '--restore-last-session')
  Write-Host 'Done. Bento OS is removed.'
  exit 0
}

# 2. JS mods into Vivaldi
Ust 60 'Installing'
$win = Join-Path $res 'window.html'
if (-not $SettingsOnly) {
if (-not (Test-Path "$win.orig")) { Copy-Item $win "$win.orig" }
$html = [IO.File]::ReadAllText($win)
# the CSS now comes from the CSS mods folder; drop the copy older installers added
$html = $html -replace '\s*<link rel="stylesheet" href="custom-vivaldi-os.css">', ''
Remove-Item (Join-Path $res 'custom-vivaldi-os.css') -ErrorAction SilentlyContinue
# Bento OS's script lines: put in again below, in their order (0-live.js is the first)
$html = $html -replace '[ \t]*<script src="custom-[^"]*"></script>\r?\n?', ''
foreach ($js in Get-ChildItem (Join-Path $pkg 'js') -Filter *.js | Sort-Object { $_.Name -ne '0-live.js' }, Name) {
  if ($js.Length -eq 0) { throw "$($js.FullName) is empty - wait for iCloud to finish syncing, then run again." }
  $name = "custom-$($js.Name)"
  if ($js.Name -eq 'version.js') { Copy-Version (Join-Path $res $name) } else { Copy-Item $js.FullName (Join-Path $res $name) -Force }
  if (-not $html.Contains("src=`"$name`"")) {
    $html = $html -replace '</body>', "  <script src=`"$name`"></script>`n</body>"
  }
  Write-Host "installed: $name"
}
# the page-start file (one tab's own look): loaded by pages, not by window.html
$pageLook = Join-Path $pkg 'page\page-look.js'
if (Test-Path $pageLook) { Copy-Item $pageLook (Join-Path $res 'custom-vivaldi-os-page-look.js') -Force; Write-Host 'installed: custom-vivaldi-os-page-look.js' }
# your own data (never in a release): the personal folder (see above)
if (Test-Path (Join-Path $personal 'launchpad-seed.js')) {
  Copy-Item (Join-Path $personal 'launchpad-seed.js') (Join-Path $res 'custom-launchpad-seed.js') -Force
  Write-Host 'installed: your Launchpad apps (personal)'
}
# scripts no longer in the package (e.g. a mod that was removed): out of Vivaldi too
foreach ($old in Get-ChildItem $res -Filter 'custom-*.js') {
  if (Test-Path (Join-Path (Join-Path $pkg 'js') ($old.Name -replace '^custom-', ''))) { continue }
  if ($old.Name -eq 'custom-vivaldi-os-page-look.js' -and (Test-Path $pageLook)) { continue }
  Move-Item $old.FullName "$win.removed-$($old.Name)" -Force
  $html = $html -replace ('[ \t]*<script src="' + [regex]::Escape($old.Name) + '"></script>\r?\n?'), ''
  Write-Host "removed: $($old.Name)"
}
[IO.File]::WriteAllText($win, $html, (New-Object System.Text.UTF8Encoding $false))
}

# 3. settings
$cfg = Read-Json (Join-Path $pkg 'settings\vivaldi-os-settings.json')
$mineFile = Join-Path $personal 'personal-settings.json'
if (-not $TestProfile -and (Test-Path $mineFile)) { $mine = Read-Json $mineFile; foreach ($k in $mine['set'].Keys) { $cfg['set'][$k] = $mine['set'][$k] } }   # (a test profile: as a newcomer gets it, none of your own)

#   wallpaper, copied next to the profile (iCloud may free up files in the package)
$wpDir = Join-Path $userData 'VivaldiOS'
New-Item -ItemType Directory -Force $wpDir | Out-Null
$wp = Join-Path $wpDir $cfg['wallpaper']['file']
Copy-Item (Join-Path $pkg ('settings\' + $cfg['wallpaper']['file'])) $wp -Force
$mapPath = Join-Path $prof 'file_mapping.json'
Backup-Once $mapPath
$map = Read-Json $mapPath
if (-not $map.ContainsKey('mappings')) { $map['mappings'] = New-Dict }
$entry = New-Dict; $entry['local_path'] = [string]$wp   # plain string: the serializer chokes on PowerShell-wrapped ones
$map['mappings'][$cfg['wallpaper']['id']] = $entry
Write-Json $mapPath $map

#   Preferences: themes, tab bar, CSS folder
$prefPath = Join-Path $prof 'Preferences'
Backup-Once $prefPath
$prefs = Read-Json $prefPath
# your open windows and websites come back after the restart: continue where you left
# off, and closing Vivaldi for this install (even a forced close) counts as a clean exit
Set-JsonPath $prefs 'session.restore_on_startup' 1
Set-JsonPath $prefs 'profile.exit_type' 'Normal'
Set-JsonPath $prefs 'profile.exited_cleanly' $true
if (-not $prefs.ContainsKey('vivaldi')) { $prefs['vivaldi'] = New-Dict }
if (-not $prefs['vivaldi'].ContainsKey('themes')) { $prefs['vivaldi']['themes'] = New-Dict }
$themes = $prefs['vivaldi']['themes']
if (-not $themes.ContainsKey('system') -or @($themes['system']).Count -eq 0) {
  $themes['system'] = $cfg['systemThemes']
} else {
  $list = New-Object System.Collections.ArrayList
  $list.AddRange(@($themes['system']))
  foreach ($id in $cfg['themeIds']) {
    $t = @($cfg['systemThemes']) | Where-Object { $_['id'] -eq $id } | Select-Object -First 1
    $found = $false
    for ($i = 0; $i -lt $list.Count; $i++) { if ($list[$i]['id'] -eq $id) { $list[$i] = $t; $found = $true } }
    if (-not $found) { [void]$list.Add($t) }
  }
  $themes['system'] = $list.ToArray()
}
#   Bento OS's tab bar buttons are Command Chains: they exist before a toolbar names them
#   (a toolbar naming a missing chain breaks Vivaldi's tab bar) - added to your own, none of yours touched
if ($cfg['osChains']) {
  if (-not $prefs['vivaldi'].ContainsKey('chained_commands')) { $prefs['vivaldi']['chained_commands'] = New-Dict }
  $cc = $prefs['vivaldi']['chained_commands']
  $cl = New-Object System.Collections.ArrayList
  if ($cc.ContainsKey('command_list') -and $cc['command_list']) { $cl.AddRange(@($cc['command_list'])) }
  foreach ($c in @($cfg['osChains'])) {
    $has = $false
    foreach ($x in $cl) { if ($x -and $x['name'] -eq $c['name']) { $has = $true } }
    if (-not $has) { [void]$cl.Add($c) }
  }
  $cc['command_list'] = $cl.ToArray()
}
foreach ($k in $cfg['set'].Keys) { Set-JsonPath $prefs $k $cfg['set'][$k] }
#   Vivaldi's own setup wizard (theme, tab bar, layout) would undo Bento OS's look on a new Vivaldi: marked as seen
Set-JsonPath $prefs 'vivaldi.startup.has_seen_welcome_page' $true
if ($newProfile) {                                                   # (a profile with no "first seen" version is a new Vivaldi to it: it opens its welcome tab)
  $vv = Split-Path (Split-Path (Split-Path $res -Parent) -Parent) -Leaf
  foreach ($k in 'first_seen_version', 'last_seen_version', 'crash_detection_last_seen_version') { Set-JsonPath $prefs "vivaldi.startup.$k" $vv }
}
$wel = if ($prefs['vivaldi'].ContainsKey('welcome')) { $prefs['vivaldi']['welcome'] } else { $null }
if (-not ($wel -is [System.Collections.IDictionary] -and @($wel.Keys) -contains 'read_pages')) {   # (Keys: a Dictionary has no plain Contains)
  $pages = @('intro', 'a11y_settings', 'account', 'control', 'import_data', 'tracker_and_ad', 'layouts', 'personalize', 'panel_internal', 'panel_apps', 'tabs', 'welcome_feature_amount', 'mail_setup')   # (Vivaldi 8.3's pages)
  Set-JsonPath $prefs 'vivaldi.welcome.read_pages' $pages
  Set-JsonPath $prefs 'vivaldi.welcome.seen_pages' $pages
}
#   a Mac's keyboard shortcuts that came with an earlier package (Cmd keys): Ctrl again - shortcuts of your own stay
if ($prefs['vivaldi'] -and $prefs['vivaldi'].ContainsKey('actions')) {
  $aj = $json.Serialize([VivaldiOsJson]::Plain($prefs['vivaldi']['actions']))
  if ($aj -match '"meta\+') { $prefs['vivaldi']['actions'] = $json.DeserializeObject(($aj -replace '"meta\+', '"ctrl+') -replace '\+meta\+', '+ctrl+') }
}
#   the tab bar items are only a starting point: set on the first install,
#   then your own arrangement is never touched again
$onceMark = Join-Path $wpDir 'set-once.done'
if (-not (Test-Path $onceMark)) {
  if ($cfg['setOnce']) { foreach ($k in $cfg['setOnce'].Keys) { Set-JsonPath $prefs $k $cfg['setOnce'][$k] } }
  Set-Content -Path $onceMark -Value "tab bar items were set on $(Get-Date -Format o)"
}
#   later additions to the default setup (e.g. the Clock): each one once per machine,
#   so an older install gets it too, and removing it afterwards sticks
$updMark = Join-Path $wpDir 'updates-once.done'
$done = New-Object System.Collections.ArrayList
if (Test-Path $updMark) { $done.AddRange(@(Get-Content $updMark | Where-Object { $_ })) }
foreach ($u in @($cfg['updatesOnce'])) {
  if ($null -eq $u -or $done.Contains($u['id'])) { continue }
  if ($u.ContainsKey('set')) { foreach ($k in $u['set'].Keys) { Set-JsonPath $prefs $k $u['set'][$k] } }
  if ($u.ContainsKey('insert')) {
    foreach ($ins in @($u['insert'])) {
      $parent = $prefs; $keys = $ins['toolbar'].Split('.')
      for ($i = 0; $i -lt $keys.Length - 1 -and $null -ne $parent; $i++) { $parent = if ($parent.ContainsKey($keys[$i])) { $parent[$keys[$i]] } else { $null } }
      if ($null -eq $parent -or -not $parent.ContainsKey($keys[-1])) { continue }   # toolbar not customised yet: Vivaldi's default applies
      $bar = New-Object System.Collections.ArrayList
      $bar.AddRange(@($parent[$keys[-1]]))
      if ($bar.Contains($ins['item'])) { continue }
      $at = $bar.IndexOf($ins['before'])
      if ($at -ge 0) { $bar.Insert($at, $ins['item']) } else { [void]$bar.Add($ins['item']) }
      $parent[$keys[-1]] = $bar.ToArray()
    }
  }
  [void]$done.Add($u['id'])
}
Set-Content -Path $updMark -Value ($done -join "`n")
foreach ($k in $cfg['reset']) { Remove-JsonPath $prefs $k }
#   the CSS mods: copied next to the profile too, so the package folder can be moved or deleted
$cssDir = Join-Path $wpDir 'css'
foreach ($c in Get-ChildItem (Join-Path $pkg 'css') -Filter *.css) {
  if ($c.Length -eq 0) { throw "$($c.FullName) is empty - wait for iCloud to finish syncing, then run again." }
}
if (Test-Path $cssDir) { Remove-Item $cssDir -Recurse -Force }
Copy-Item (Join-Path $pkg 'css') $cssDir -Recurse -Force
Set-JsonPath $prefs 'vivaldi.appearance.css_ui_mods_directory' ([string]$cssDir)
Write-Json $prefPath $prefs

#   Local State: vivaldi://experiments -> Allow for using CSS modifications
$lsPath = Join-Path $userData 'Local State'
Backup-Once $lsPath
$ls = Read-Json $lsPath
if (-not $ls.ContainsKey('browser')) { $ls['browser'] = New-Dict }
$labs = New-Object System.Collections.ArrayList
if ($ls['browser'].ContainsKey('enabled_labs_experiments')) { $labs.AddRange(@($ls['browser']['enabled_labs_experiments'])) }
if (-not $labs.Contains('vivaldi-css-mods@1')) { [void]$labs.Add('vivaldi-css-mods@1') }
$ls['browser']['enabled_labs_experiments'] = $labs.ToArray()
Write-Json $lsPath $ls
if (-not $TestProfile) { try { Set-Content -Path $sumFile -Value (Get-SettingsSum) } catch {} }      # (the next update can tell whether the settings are new)
Write-Host 'settings applied (themes, wallpaper, tab bar, CSS folder, CSS experiment)'
if (-not $SettingsOnly -and -not $TestProfile) { Write-LiveSettings }
Register-AutoUpdate

# 1.0.459: CLAUDE FOR VIVALDI IN BY ITSELF - your Vivaldi shortcuts (taskbar, Start menu, desktop) start Vivaldi with it
# (--load-extension) until Vivaldi keeps it by itself (1.0.610, claude-start.ps1: then never again); bentoos://restart (Settings > Claude: Set Up) starts Vivaldi
# again that way (launch-windows.ps1). After a Vivaldi update, Automatic Updates puts Bento OS back once Vivaldi is closed
$clDir = Join-Path $env:LOCALAPPDATA 'Claude for Vivaldi'; $clArg = ''
if (-not $TestProfile -and -not $Uninstall -and (Test-Path (Join-Path $clDir 'manifest.json'))) {
  . (Join-Path $pkg 'installer\claude-start.ps1'); $kept = Test-ClaudeKept $userData
  if (-not $kept) { $clArg = " --load-extension=`"$clDir`"" }
  if ($kept) { try { $n = Clear-ClaudeSwitch $userData; Write-Host 'Claude for Vivaldi: Vivaldi keeps it' } catch { Write-Host "(shortcuts: not changed - $($_.Exception.Message))" } }
  else { try {
    $ws = New-Object -ComObject WScript.Shell
    $lnks = @((Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\Vivaldi.lnk'), (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Vivaldi.lnk'),
              (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Vivaldi.lnk'))
    foreach ($l in $lnks) {
      if (-not (Test-Path $l)) { continue }
      $sc = $ws.CreateShortcut($l)
      if ($sc.TargetPath -like '*vivaldi.exe' -and $sc.Arguments -notmatch 'load-extension') { $sc.Arguments = ($sc.Arguments + $clArg).Trim(); $sc.Save(); Write-Host "Claude for Vivaldi: on $([IO.Path]::GetFileName((Split-Path $l -Parent)))\Vivaldi" }
    }
  } catch { Write-Host "(shortcuts: not changed - $($_.Exception.Message))" } }
  try {
    $vo = Join-Path $userData 'VivaldiOS'; New-Item -ItemType Directory -Force $vo | Out-Null
    Copy-Item (Join-Path $pkg 'installer\launch-windows.ps1') (Join-Path $vo 'launch-windows.ps1') -Force
    Copy-Item (Join-Path $pkg 'installer\claude-start.ps1') (Join-Path $vo 'claude-start.ps1') -Force
    $k = 'HKCU:\Software\Classes\bentoos'
    New-Item -Path "$k\shell\open\command" -Force | Out-Null
    Set-ItemProperty -Path $k -Name '(default)' -Value 'URL:Bento OS'; Set-ItemProperty -Path $k -Name 'URL Protocol' -Value ''
    Set-ItemProperty -Path "$k\shell\open\command" -Name '(default)' -Value "conhost.exe --headless powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $vo 'launch-windows.ps1')`" -Restart"
  } catch { Write-Host "(bentoos: link not set up - $($_.Exception.Message))" }
}

# 4. start Vivaldi again (Automatic Updates with Vivaldi closed: it stays closed)
if (-not ($Auto -and -not $wasOpen)) { Start-Process (Join-Path $app 'vivaldi.exe') -ArgumentList ($udArg + '--restore-last-session' + $clArg) }   # your windows and tabs, as they were
Ust 100 'Done'; Write-Host 'Done. Vivaldi is now an OS.'
