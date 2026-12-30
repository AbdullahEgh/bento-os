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
  # 1.0.635 (as on the Mac): no internet for a moment - tried again for up to a minute; Windows does not let Bento OS change
  # Vivaldi (installed for all users) - said at once, and Windows itself asks for your OK
  $au = Join-Path $vo 'auto-update-windows.ps1'; $vjs = Join-Path $ver.FullName 'resources\vivaldi\custom-version.js'; $den = Join-Path $vo 'repair.denied'
  $wait = 60; if ($env:BENTO_WAIT) { $wait = [int]$env:BENTO_WAIT }
  $until = (Get-Date).AddSeconds($wait); $asked = $false
  Remove-Item $den -Force -ErrorAction SilentlyContinue
  while (-not (Test-Path $vjs)) {
    try { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $au -Now } catch { Say $_.Exception.Message }
    if (Test-Path $vjs) { break }
    if ((Test-Path $den) -and -not $asked) {
      $asked = $true; Say 'Windows did not let Bento OS change Vivaldi: asked'
      Add-Type -AssemblyName System.Windows.Forms
      $a = [System.Windows.Forms.MessageBox]::Show('Windows did not let Bento OS back into the new Vivaldi, because Vivaldi is installed for all users. Allow it now? Windows asks for your OK next.', 'Bento OS', 'YesNo', 'Information')
      if ($a -ne 'Yes') { break }
      try { Start-Process -FilePath 'powershell.exe' -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$au`" -Now" -Verb RunAs -Wait } catch { Say "not allowed: $($_.Exception.Message)"; break }
      if (Test-Path $vjs) { break }
    }
    if ((Get-Date) -ge $until) { break }
    Start-Sleep -Seconds 5
  }
  if (Test-Path $vjs) { Say 'Bento OS back' } else { Say 'Bento OS not back (see auto-update.log)' }
}
# 1.0.610: only until Vivaldi keeps Claude for Vivaldi by itself (claude-start.ps1 says why)
$kept = $false; try { . (Join-Path $vo 'claude-start.ps1'); $kept = Test-ClaudeKept $userData } catch {}
$a = '--restore-last-session'; if (-not $kept -and (Test-Path (Join-Path $cl 'manifest.json'))) { $a += " --load-extension=`"$cl`"" }
if (-not (& $running)) { Start-Process $exe -ArgumentList $a }
