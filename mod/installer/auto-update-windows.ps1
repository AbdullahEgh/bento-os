# Bento OS - Automatic Updates (Windows, 1.0.433). Run every 2 minutes by Task Scheduler ("Bento OS Automatic Updates",
# set up by the installer), without a window. Is there a newer Bento OS on GitHub than the one in Vivaldi? Then it is
# downloaded, installed only if Bento OS's release key signed it (Windows' own ssh-keygen checks that), and the open
# Vivaldi takes it over (install-windows.ps1 -Auto: Vivaldi is never closed - an update that needs a restart is left for
# Update Now). Off: Bento OS Settings > Update > Automatic Updates (Bento OS's own note in Vivaldi's Preferences).
# 1.0.451: -Now is Update Now (Bento OS opens vivaldios://update): it runs even with Automatic Updates off, and an update
# that needs a restart is installed too - Vivaldi closes and comes back with your windows and tabs
param([switch]$Now)
$ErrorActionPreference = 'Stop'
$vo = $PSScriptRoot                                                          # (User Data\VivaldiOS)
$userData = Split-Path $vo -Parent
$log = Join-Path $vo 'auto-update.log'
function Say($t) { try { Add-Content -Path $log -Value "$(Get-Date -Format s) $t" } catch {} }
try {
  Add-Type -AssemblyName System.Web.Extensions
  $js = New-Object System.Web.Script.Serialization.JavaScriptSerializer; $js.MaxJsonLength = [int]::MaxValue; $js.RecursionLimit = 1000
  $flags = $null
  try { $flags = $js.DeserializeObject([IO.File]::ReadAllText((Join-Path $userData 'Default\Preferences')))['vivaldi']['context_dialogs']['seen'] } catch {}
  $flag = { param($k) if ($flags -and $flags.ContainsKey($k)) { $flags[$k] } else { $null } }
  if (-not $Now -and (& $flag 'bento-os-auto-update') -eq $false) { exit 0 }

  # the Bento OS in Vivaldi (its newest version folder, as the installer finds it)
  $app = Join-Path (Split-Path $userData -Parent) 'Application'
  $ver = Get-ChildItem $app -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^\d+(\.\d+)+$' -and (Test-Path (Join-Path $_.FullName 'resources\vivaldi\window.html')) } |
    Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
  if (-not $ver) { exit 0 }
  $vjs = Join-Path $ver.FullName 'resources\vivaldi\custom-version.js'
  # 1.0.459: no Bento OS in this Vivaldi (Vivaldi updated itself): with Vivaldi closed, the newest Bento OS goes back in now
  $missing = -not (Test-Path $vjs)
  if ($missing -and @(Get-Process vivaldi -ErrorAction SilentlyContinue).Count) { exit 0 }
  $vt = if ($missing) { '' } else { [IO.File]::ReadAllText($vjs) }
  $have = if ($missing) { '0.0.0' } else { [regex]::Match($vt, 'vosVersion = "([0-9.]+)"').Groups[1].Value }
  $repo = [regex]::Match($vt, 'vosRepo = "([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)"').Groups[1].Value
  if (-not $repo) { $repo = 'AbdullahEgh/bento-os' }
  if ((& $flag 'bento-os-beta') -eq $true) { $repo = 'AbdullahEgh/bento-os-beta' }
  if (-not $have) { exit 0 }

  # the newest release: where GitHub's "latest" link points (…/tag/v1.2.3)
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $rq = [Net.HttpWebRequest]::Create("https://github.com/$repo/releases/latest"); $rq.Method = 'HEAD'; $rq.AllowAutoRedirect = $false; $rq.Timeout = 20000; $rq.UserAgent = 'BentoOS-Updater'
  $rs = $rq.GetResponse(); $loc = $rs.Headers['Location']; $rs.Close()
  $v = [regex]::Match([string]$loc, '/tag/v?([0-9]+(\.[0-9]+)+)$').Groups[1].Value
  if (-not $v -or [version]$v -le [version]$have) { exit 0 }

  # the same version tried less than 30 minutes ago (it needed a restart, or failed): again only once Vivaldi is closed
  $tried = Join-Path $vo 'auto-update.tried'
  if (-not $Now -and (Test-Path $tried)) {
    $t = (Get-Content $tried -Raw).Trim().Split(' ')
    if ($t[0] -eq $v -and ([DateTimeOffset]::UtcNow.ToUnixTimeSeconds() - [long]$t[1]) -lt 1800 -and (Get-Process vivaldi -ErrorAction SilentlyContinue)) { exit 0 }
  }
  Set-Content -Path $tried -Value "$v $([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())"

  $kg = Join-Path $env:WINDIR 'System32\OpenSSH\ssh-keygen.exe'
  if (-not (Test-Path $kg)) { Say "no ssh-keygen: $v left for Update Now"; exit 0 }   # (no way to check the signature: nothing installed)
  $tmp = Join-Path $env:TEMP ('BentoOS-auto-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory $tmp | Out-Null
  try {
    $base = "https://github.com/AbdullahEgh/bento-os-beta/releases/download/v$v/"   # (the beta repo has every release's update files)
    $wc = New-Object Net.WebClient; $wc.Headers['User-Agent'] = 'BentoOS-Updater'
    $cmd = Join-Path $tmp 'v.cmd'; $sig = Join-Path $tmp 'v.cmd.sig'; $key = Join-Path $tmp 'k'
    $wc.DownloadFile($base + 'BentoOS-Windows.cmd', $cmd); $wc.DownloadFile($base + 'BentoOS-Windows.cmd.sig', $sig)
    [IO.File]::WriteAllText($key, "vivaldi-os ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJJewhzxQTTIQOK45iTV0OoL3VTClELYcOCLU9GvmG3a`n")
    $p = Start-Process -FilePath $kg -ArgumentList @('-q', '-Y', 'verify', '-f', "`"$key`"", '-I', 'vivaldi-os', '-n', 'vivaldi-os-release', '-s', "`"$sig`"") -RedirectStandardInput $cmd -NoNewWindow -Wait -PassThru
    if ($p.ExitCode -ne 0) { Say "$v NOT installed: its signature did not check out"; exit 0 }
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
