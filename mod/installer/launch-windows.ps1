# Bento OS - start Vivaldi with Claude for Vivaldi (Windows, 1.0.459). Run by bentoos://restart (Settings > Claude: Set Up)
# and usable as a launcher. The installer also puts the same switch (--load-extension) on your Vivaldi shortcuts, so Vivaldi
# opened from the taskbar, the Start menu or the desktop has Claude for Vivaldi in, with no Developer mode.
# -Restart: Vivaldi closes (as when you close its windows) and starts again with your tabs. No Bento OS in Vivaldi (Vivaldi
# updated itself): the updater puts it back first.
param([switch]$Restart)
$vo = $PSScriptRoot; $userData = Split-Path $vo -Parent
$app = Join-Path (Split-Path $userData -Parent) 'Application'
$ap = Join-Path $vo 'app.path'; if (Test-Path $ap) { $p0 = (Get-Content $ap -Raw).Trim(); if ($p0 -and (Test-Path $p0)) { $app = $p0 } }   # 1.0.469: Program Files too
$exe = Join-Path $app 'vivaldi.exe'
$cl = Join-Path $env:LOCALAPPDATA 'Claude for Vivaldi'
$log = Join-Path $vo 'launch.log'; function Say($t) { try { Add-Content -Path $log -Value "$(Get-Date -Format s) $t" } catch {} }
$running = { @(Get-Process vivaldi -ErrorAction SilentlyContinue).Count -gt 0 }
Say "launch restart=$Restart"
if ($Restart -and (& $running)) {
  foreach ($p in Get-Process vivaldi -ErrorAction SilentlyContinue) { try { [void]$p.CloseMainWindow() } catch {} }
  for ($i = 0; $i -lt 60 -and (& $running); $i++) { Start-Sleep -Milliseconds 500 }
  if (& $running) { Say 'Vivaldi stayed open'; exit 0 }
  Start-Sleep -Seconds 1
}
if (& $running) { exit 0 }
$ver = Get-ChildItem $app -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^\d+(\.\d+)+$' -and (Test-Path (Join-Path $_.FullName 'resources\vivaldi\window.html')) } |
  Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if ($ver -and -not (Test-Path (Join-Path $ver.FullName 'resources\vivaldi\custom-version.js')) -and (Test-Path (Join-Path $vo 'auto-update-windows.ps1'))) {
  Say 'no Bento OS in Vivaldi (a Vivaldi update): the updater puts it back'
  try { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $vo 'auto-update-windows.ps1') -Now } catch { Say $_.Exception.Message }
}
# 1.0.610: only until Vivaldi keeps Claude for Vivaldi by itself (claude-start.ps1 says why)
$kept = $false; try { . (Join-Path $vo 'claude-start.ps1'); $kept = Test-ClaudeKept $userData } catch {}
$a = '--restore-last-session'; if (-not $kept -and (Test-Path (Join-Path $cl 'manifest.json'))) { $a += " --load-extension=`"$cl`"" }
if (-not (& $running)) { Start-Process $exe -ArgumentList $a }
