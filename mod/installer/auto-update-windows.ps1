# Bento OS - Automatic Updates (Windows, 1.0.433). Run every 2 minutes by Task Scheduler ("Bento OS Automatic Updates",
# set up by the installer), without a window. Is there a newer Bento OS on GitHub than the one in Vivaldi? Then it is
# downloaded, installed only if Bento OS's release key signed it (Windows' own ssh-keygen checks that), and the open
# Vivaldi takes it over (install-windows.ps1 -Auto: Vivaldi is never closed - an update that needs a restart is left for
# Update Now). Off: Bento OS Settings > Update > Automatic Updates (Bento OS's own note in Vivaldi's Preferences).
# 1.0.451: -Now is Update Now (Bento OS opens vivaldios://update): it runs even with Automatic Updates off, and an update
# that needs a restart is installed too - Vivaldi closes and comes back with your windows and tabs
param([switch]$Now, [switch]$Icon, [switch]$Look)   # (1.0.512 -Look: the look watch - the icon only, when Windows' look changed)
$ErrorActionPreference = 'Stop'
$vo = $PSScriptRoot                                                          # (User Data\VivaldiOS)
$userData = Split-Path $vo -Parent
$log = Join-Path $vo 'auto-update.log'
function Say($t) { try { Add-Content -Path $log -Value "$(Get-Date -Format s) $t" } catch {} }
try {
  # 1.0.469: Bento OS's notes found by a quick text search (Vivaldi writes Preferences as one compact line) - no parsing it all
  $prefs = ''; try { $prefs = [IO.File]::ReadAllText((Join-Path $userData 'Default\Preferences')) } catch {}
  $flag = { param($k) $m = [regex]::Match($prefs, '"' + [regex]::Escape($k) + '":(true|false)'); if ($m.Success) { $m.Groups[1].Value -eq 'true' } else { $null } }
  # 1.0.485: VIVALDI'S ICON FOLLOWS BENTO OS'S LOOK (as on the Mac) - your Vivaldi shortcuts (taskbar, Start menu, desktop)
  # show the light or dark Bento OS icon (VivaldiOS\icons, from the installer). Bento OS notes its look in Vivaldi's
  # Preferences as bento-os-dark; without it, Windows' own app look. -Icon: only this (the installer)
  try {
    $icd = Join-Path $vo 'icons'
    if (Test-Path (Join-Path $icd 'bento-dark-2.ico')) {
      # 1.0.512: Windows' own look, as the taskbar wears it (SystemUsesLightTheme: Windows mode; apps can differ)
      try { $dk = (Get-ItemPropertyValue 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize' 'SystemUsesLightTheme') -eq 0 } catch { $dk = $false }
      $m = if ($dk) { 'dark' } else { 'light' }; $mf = Join-Path $icd 'mode'
      $was = if (Test-Path $mf) { (Get-Content $mf -Raw).Trim() } else { '' }
      if ($Icon -or $was -ne $m) {
        $ico = Join-Path $icd "bento-$m-2.ico"; $ws = New-Object -ComObject WScript.Shell; $n = 0
        $done = @()
        foreach ($l in @((Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\Vivaldi.lnk'), (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Vivaldi.lnk'),
                         (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Vivaldi.lnk'))) {
          if (-not (Test-Path $l)) { continue }
          $sc = $ws.CreateShortcut($l); if ($sc.TargetPath -notlike '*vivaldi.exe') { continue }
          if ($sc.IconLocation -ne "$ico,0") { $sc.IconLocation = "$ico,0"; $sc.Save(); $n++; $done += $l }
        }
        Set-Content -Path $mf -Value $m
        # 1.0.512: Windows draws just those shortcuts again (SHChangeNotify: item updated) - Explorer is not restarted
        if ($n) {
          try {
            if (-not ('Vos.Shell' -as [type])) { Add-Type -Namespace Vos -Name Shell -MemberDefinition '[DllImport("shell32.dll", CharSet = CharSet.Unicode)] public static extern void SHChangeNotify(int e, uint f, string a, IntPtr b);' }
            foreach ($l in $done) { [Vos.Shell]::SHChangeNotify(0x2000, 0x1005, $l, [IntPtr]::Zero) }   # (SHCNE_UPDATEITEM, SHCNF_PATHW | FLUSH)
          } catch {}
          Say "icon: $m ($n shortcuts)"
        }
      }
    }
  } catch { Say "icon: $($_.Exception.Message)" }
  if ($Icon -or $Look) { exit 0 }
  # 1.0.610: Vivaldi keeps Claude for Vivaldi by itself now: its switch leaves the shortcuts (claude-start.ps1 says why)
  try { $cs = Join-Path $vo 'claude-start.ps1'; if (Test-Path $cs) { . $cs; $n = Clear-ClaudeSwitch $userData; if ($n) { Say "Claude for Vivaldi: Vivaldi keeps it ($n shortcuts as they were)" } } } catch { Say "claude: $($_.Exception.Message)" }

  # the Bento OS in Vivaldi (its newest version folder, as the installer finds it)
  $app = Join-Path (Split-Path $userData -Parent) 'Application'
  $ap = Join-Path $vo 'app.path'; if (Test-Path $ap) { $p0 = (Get-Content $ap -Raw).Trim(); if ($p0 -and (Test-Path $p0)) { $app = $p0 } }   # 1.0.469: where the installer found Vivaldi (Program Files too)
  $ver = Get-ChildItem $app -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^\d+(\.\d+)+$' -and (Test-Path (Join-Path $_.FullName 'resources\vivaldi\window.html')) } |
    Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
  if (-not $ver) { exit 0 }
  $vjs = Join-Path $ver.FullName 'resources\vivaldi\custom-version.js'
  # 1.0.588: VIVALDI UPDATED ITSELF - Bento OS goes straight into its new version, even with Vivaldi open (as on the Mac), and
  # even with Automatic Updates off: the files of the version before it (Vivaldi keeps that folder until it restarts), or
  # this PC's own copy of them (VivaldiOS\kept, made below after each install) - no download. Then: a Vivaldi that started
  # BEFORE the new version came still runs the old one, with Bento OS (nothing to ask: its next start has it); one that
  # started without Bento OS restarts at once if its update just started it (under 3 minutes), else you are asked
  $resN = Join-Path $ver.FullName 'resources\vivaldi'; $kept = Join-Path $vo 'kept'
  $mine = { param($d) Get-ChildItem $d -File -Filter 'custom-*' | Where-Object { $_.Name -ne 'custom-settings.json' } }
  # 1.0.635: one repair at a time (the task, the watch and Update Now can meet): the later one waits, then finds it done
  $mx = $null; try { $mx = New-Object Threading.Mutex($false, 'Local\BentoOSRepair'); [void]$mx.WaitOne(60000) } catch {}
  $free = { if ($mx) { try { $mx.ReleaseMutex() } catch {} } }
  # a Vivaldi without Bento OS is restarted by itself once for each Vivaldi version (a repair that cannot work must not loop)
  $rf = Join-Path $vo 'repair.restarted'
  $once = { $o = ''; try { $o = (Get-Content $rf -Raw).Trim() } catch {}; if ($o -eq $ver.Name) { $false } else { Set-Content -Path $rf -Value $ver.Name; $true } }
  $deniedF = Join-Path $vo 'repair.denied'
  $tags = { param($f) [regex]::Matches([IO.File]::ReadAllText($f), '<script src="(custom-[^"]+)"></script>') | ForEach-Object { $_.Groups[1].Value } }
  if (Test-Path $vjs) {
    try {
      $kv = Join-Path $kept 'custom-version.js'
      if (-not (Test-Path $kv) -or (Get-FileHash -LiteralPath $kv).Hash -ne (Get-FileHash -LiteralPath $vjs).Hash) {
        New-Item -ItemType Directory -Force $kept | Out-Null
        Get-ChildItem $kept -File | Remove-Item -Force -ErrorAction SilentlyContinue
        $order = @(& $tags (Join-Path $resN 'window.html'))
        if ($order.Count) {
          foreach ($f in & $mine $resN) { if ($f.Name -ne 'custom-version.js') { Copy-Item -LiteralPath $f.FullName (Join-Path $kept $f.Name) -Force } }
          Set-Content -Path (Join-Path $kept 'scripts.txt') -Value $order
          Copy-Item -LiteralPath $vjs $kv -Force   # (last: a whole copy)
        }
      }
    } catch { Say "kept copy: $($_.Exception.Message)" }
    Remove-Item $deniedF -Force -ErrorAction SilentlyContinue
  } else {
    try {
      $prev = Get-ChildItem $app -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^\d+(\.\d+)+$' -and $_.FullName -ne $ver.FullName -and (Test-Path (Join-Path $_.FullName 'resources\vivaldi\custom-version.js')) } |
        Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
      $src = $null; $order = @()
      if ($prev) { $src = Join-Path $prev.FullName 'resources\vivaldi'; $order = @(& $tags (Join-Path $src 'window.html')) }
      if (-not $order.Count -and (Test-Path (Join-Path $kept 'custom-version.js')) -and (Test-Path (Join-Path $kept 'scripts.txt'))) { $src = $kept; $order = @(Get-Content (Join-Path $kept 'scripts.txt') | Where-Object { $_ }) }
      if ($order.Count) {
        $win = Join-Path $resN 'window.html'
        if (-not (Test-Path "$win.orig")) { Copy-Item -LiteralPath $win "$win.orig" }
        foreach ($f in & $mine $src) { if ($f.Name -ne 'custom-version.js') { Copy-Item -LiteralPath $f.FullName (Join-Path $resN $f.Name) -Force } }
        $html = [IO.File]::ReadAllText($win) -replace '[ \t]*<script src="custom-[^"]*"></script>\r?\n?', ''
        $i = $html.LastIndexOf('</body>')
        $html = $html.Substring(0, $i) + (($order | ForEach-Object { "  <script src=`"$_`"></script>`n" }) -join '') + $html.Substring($i)
        [IO.File]::WriteAllText($win, $html, (New-Object System.Text.UTF8Encoding $false))
        Copy-Item -LiteralPath (Join-Path $src 'custom-version.js') $vjs -Force   # (last: what Vivaldi's windows look for)
        Say "Vivaldi $($ver.Name) came without Bento OS: put back (from $src)"
        Remove-Item $deniedF -Force -ErrorAction SilentlyContinue; & $free
        $first = Get-Process vivaldi -ErrorAction SilentlyContinue | Sort-Object StartTime | Select-Object -First 1
        $lw = Join-Path $vo 'launch-windows.ps1'
        if ($first -and $first.StartTime -gt $ver.CreationTime -and (Test-Path $lw)) {
          if (((Get-Date) - $first.StartTime).TotalSeconds -lt 180 -and (& $once)) { Say 'restarted it now (its update just started it)'; & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $lw -Restart; exit 0 }
          Add-Type -AssemblyName System.Windows.Forms
          $a = [System.Windows.Forms.MessageBox]::Show('Vivaldi updated itself. Bento OS is back in it - restart Vivaldi now to see it? Your windows and tabs come back.', 'Bento OS', 'YesNo', 'Information')
          if ($a -eq 'Yes') { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $lw -Restart }
        }
        exit 0
      }
    } catch {
      Say "put back: $($_.Exception.Message)"
      # Windows does not let your account change Vivaldi (installed for all users): launch-windows.ps1 asks you
      if ($_.Exception -is [UnauthorizedAccessException] -or $_.Exception.InnerException -is [UnauthorizedAccessException]) { try { Set-Content -Path $deniedF -Value $ver.Name } catch {} }
    }
  }
  & $free
  if (-not $Now -and (& $flag 'bento-os-auto-update') -eq $false) { exit 0 }
  # 1.0.459: no Bento OS in this Vivaldi (Vivaldi updated itself): with Vivaldi closed, the newest Bento OS goes back in now
  $missing = -not (Test-Path $vjs)
  # 1.0.469: Vivaldi open without Bento OS: asked (at most every 12 hours) - Restart closes Vivaldi, puts Bento OS back and opens
  # it again with your tabs (launch-windows.ps1 -Restart); Later: Bento OS comes back once Vivaldi is closed
  # 1.0.523: a Vivaldi its update JUST started (under 3 minutes): restarted at once with Bento OS, without asking (your tabs come back)
  if ($missing) {
    $first = Get-Process vivaldi -ErrorAction SilentlyContinue | Sort-Object StartTime | Select-Object -First 1
    $lw0 = Join-Path $vo 'launch-windows.ps1'
    if ($first -and ((Get-Date) - $first.StartTime).TotalSeconds -lt 180 -and (Test-Path $lw0) -and (& $once)) {
      Say 'Vivaldi just updated without Bento OS: restarted with it'; & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $lw0 -Restart; exit 0
    }
  }
  if ($missing -and @(Get-Process vivaldi -ErrorAction SilentlyContinue).Count) {
    $askd = Join-Path $vo 'repair.asked'; $t0 = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    if ($Now -or -not (Test-Path $askd) -or ($t0 - [long]((Get-Content $askd -Raw).Trim())) -gt 43200) {
      Set-Content -Path $askd -Value $t0; Say 'Vivaldi open without Bento OS: asked to restart'
      Add-Type -AssemblyName System.Windows.Forms
      $a = [System.Windows.Forms.MessageBox]::Show('Vivaldi updated itself, and Bento OS is not in it yet. Restart Vivaldi now to put Bento OS back? Your windows and tabs come back.', 'Bento OS', 'YesNo', 'Information')
      $lw = Join-Path $vo 'launch-windows.ps1'
      if ($a -eq 'Yes' -and (Test-Path $lw)) { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $lw -Restart }
    }
    exit 0
  }
  $vt = if ($missing) { '' } else { [IO.File]::ReadAllText($vjs) }
  $have = if ($missing) { '0.0.0' } else { [regex]::Match($vt, 'vosVersion = "([0-9.]+)"').Groups[1].Value }
  $repo = [regex]::Match($vt, 'vosRepo = "([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)"').Groups[1].Value
  if (-not $repo) { $repo = 'AbdullahEgh/bento-os' }
  if ((& $flag 'bento-os-beta') -eq $true) { $repo = 'AbdullahEgh/bento-os-beta' }
  if (-not $have) { exit 0 }

  # 1.0.469: GitHub is asked at most every 30 minutes (Update Now: at once)
  $chk = Join-Path $vo 'auto-update.checked'; $tCheck = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()   # (not $now: PowerShell names ignore case - that is -Now)
  if (-not $Now -and -not $missing -and (Test-Path $chk)) { try { if ($tCheck - [long](Get-Content $chk -Raw).Trim() -lt 1800) { exit 0 } } catch {} }
  Set-Content -Path $chk -Value $tCheck
  # the newest release: where GitHub's "latest" link points (…/tag/v1.2.3)
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $rq = [Net.HttpWebRequest]::Create("https://github.com/$repo/releases/latest"); $rq.Method = 'HEAD'; $rq.AllowAutoRedirect = $false; $rq.Timeout = 20000; $rq.UserAgent = 'BentoOS-Updater'
  $rs = $rq.GetResponse(); $loc = $rs.Headers['Location']; $rs.Close()
  $v = [regex]::Match([string]$loc, '/tag/v?([0-9]+(\.[0-9]+)+)$').Groups[1].Value
  # 1.0.485: a NEWER CLAUDE on the Chrome Web Store (Claude for Vivaldi made here): this Bento OS is installed again, which
  # makes the new Claude for Vivaldi - Bento OS then reloads it. No zip, no Unzip Line
  $cl = ''
  try {
    $bf = Join-Path $vo 'claude-for-vivaldi.built'
    if (Test-Path $bf) {
      $cb = ((Get-Content $bf -Raw).Trim().Split(' ')[0] -split '_')[0]
      $x = (New-Object Net.WebClient).DownloadString('https://clients2.google.com/service/update2/crx?response=updatecheck&acceptformat=crx3&prodversion=145.0.0.0&x=id%3Dfcoeoabgfenejglbffodgkkbkcdhcgfn%26v%3D0.0.0%26uc')
      $cv = [regex]::Match($x, '<updatecheck[^>]* version="([0-9.]+)"').Groups[1].Value
      if ($cv -and $cb -and [version]$cv -gt [version]$cb) { $cl = $cv }
    }
  } catch {}
  if (-not $v -or [version]$v -le [version]$have) { if ($cl -and -not $missing) { $v = $have; Say "Claude $cl is out: Claude for Vivaldi made again" } else { exit 0 } }

  # the same version tried less than 30 minutes ago (it needed a restart, or failed): again only once Vivaldi is closed
  $tried = Join-Path $vo 'auto-update.tried'
  if (-not $Now -and (Test-Path $tried)) {
    $t = (Get-Content $tried -Raw).Trim().Split(' ')
    $open = [bool](Get-Process vivaldi -ErrorAction SilentlyContinue)   # 1.0.469: a failed try with Vivaldi closed waits too
    if ($t[0] -eq $v -and ([DateTimeOffset]::UtcNow.ToUnixTimeSeconds() - [long]$t[1]) -lt 1800 -and ($open -or ($t.Count -gt 2 -and $t[2] -eq 'closed'))) { exit 0 }
  }
  $how = if (Get-Process vivaldi -ErrorAction SilentlyContinue) { 'open' } else { 'closed' }
  Set-Content -Path $tried -Value "$v $([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) $how"
  # 1.0.523: live progress for the open Vivaldi's notice (the installer goes on from 30)
  $resA = Join-Path $ver.FullName 'resources\vivaldi'
  $ust = { param($p, $s) try { [IO.File]::WriteAllText((Join-Path $resA 'vos-update.json'), ('{"v":"' + $v + '","p":' + $p + ',"s":"' + $s + '","t":' + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + '}')) } catch {} }
  & $ust 6 'Downloading'

  $kg = Join-Path $env:WINDIR 'System32\OpenSSH\ssh-keygen.exe'
  if (-not (Test-Path $kg)) { Say "no ssh-keygen: $v left for Update Now"; exit 0 }   # (no way to check the signature: nothing installed)
  $tmp = Join-Path $env:TEMP ('BentoOS-auto-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory $tmp | Out-Null
  try {
    $base = "https://github.com/AbdullahEgh/bento-os-beta/releases/download/v$v/"   # (the beta repo has every release's update files)
    $wc = New-Object Net.WebClient; $wc.Headers['User-Agent'] = 'BentoOS-Updater'
    $cmd = Join-Path $tmp 'v.cmd'; $sig = Join-Path $tmp 'v.cmd.sig'; $key = Join-Path $tmp 'k'
    $wc.DownloadFile($base + 'BentoOS-Windows.cmd', $cmd); $wc.DownloadFile($base + 'BentoOS-Windows.cmd.sig', $sig); & $ust 20 'Checking the signature'
    [IO.File]::WriteAllText($key, "vivaldi-os ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJJewhzxQTTIQOK45iTV0OoL3VTClELYcOCLU9GvmG3a`n")
    $p = Start-Process -FilePath $kg -ArgumentList @('-q', '-Y', 'verify', '-f', "`"$key`"", '-I', 'vivaldi-os', '-n', 'vivaldi-os-release', '-s', "`"$sig`"") -RedirectStandardInput $cmd -NoNewWindow -Wait -PassThru
    if ($p.ExitCode -ne 0) { & $ust -1 'Its signature did not check out'; Say "$v NOT installed: its signature did not check out"; exit 0 }
    & $ust 25 'Unpacking'
    # the package at the end of the one-file installer, as the installer itself unpacks it
    $text = [IO.File]::ReadAllText($cmd); $m = '::' + 'PAYLOAD' + '::'; $i = $text.LastIndexOf($m)
    [IO.File]::WriteAllBytes((Join-Path $tmp 'p.zip'), [Convert]::FromBase64String(($text.Substring($i + $m.Length) -replace '\s', '')))
    Expand-Archive -LiteralPath (Join-Path $tmp 'p.zip') -DestinationPath (Join-Path $tmp 'x') -Force
    $inst = Join-Path $tmp 'x\mod\installer\install-windows.ps1'
    $out = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $inst -Auto 2>&1 | Out-String
    if ($Now -and $LASTEXITCODE -eq 5) { $out = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $inst 2>&1 | Out-String }   # (Update Now: with the restart)
    Say "$v (exit $LASTEXITCODE): $(($out -split "`r?`n" | Where-Object { $_ } | Select-Object -Last 2) -join ' | ')"
  } finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
} catch { Say "error: $($_.Exception.Message)" }
