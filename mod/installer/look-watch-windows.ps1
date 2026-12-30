# Bento OS 1.0.512 - LOOK WATCH (Windows). A tiny hidden helper, started at sign-in (HKCU Run "Bento OS Look", no admin
# rights): Windows notes its Light / Dark in the registry (Personalize). Each change, this runs  auto-update-windows.ps1 -Icon
# at once, so Vivaldi's shortcuts (taskbar, Start, desktop) wear the Bento OS icon of Windows' look within a second.
# Explorer is never restarted. Usage: look-watch-windows.ps1 -Au <path to auto-update-windows.ps1>
param([string]$Au)
$ErrorActionPreference = 'Stop'
$mx = New-Object Threading.Mutex($false, 'Local\BentoOSLookWatch'); if (-not $mx.WaitOne(0)) { exit 0 }   # (one at a time)
# 1.0.635: and it sees a Vivaldi update within seconds (as on the Mac; the check itself runs every 10 minutes): a new version
# folder without Bento OS, there and whole at two looks in a row -> auto-update-windows.ps1 puts Bento OS in. Once for each
# version (the 10-minute check goes on trying). On a thread of its own: the wait below never ends by itself
$watch = {
  param($Au, $every)
  $vo = Split-Path $Au -Parent; $seen = ''; $did = ''
  while ($true) {
    Start-Sleep -Seconds $every
    try {
      $app = Join-Path (Split-Path (Split-Path $vo -Parent) -Parent) 'Application'
      $ap = Join-Path $vo 'app.path'; if (Test-Path $ap) { $p0 = (Get-Content $ap -Raw).Trim(); if ($p0 -and (Test-Path $p0)) { $app = $p0 } }
      $v = Get-ChildItem $app -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^\d+(\.\d+)+$' } | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
      if (-not $v -or $v.Name -eq $did) { continue }
      $r = Join-Path $v.FullName 'resources\vivaldi'; $w = Join-Path $r 'window.html'
      if ((Test-Path (Join-Path $r 'custom-version.js')) -or -not (Test-Path $w) -or [IO.File]::ReadAllText($w) -notmatch '</body>') { $seen = ''; continue }
      if ($seen -ne $v.Name) { $seen = $v.Name; continue }
      $did = $v.Name
      & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $Au
    } catch {}
  }
}
$bg = [powershell]::Create(); [void]$bg.AddScript($watch.ToString()).AddArgument($Au).AddArgument(10); [void]$bg.BeginInvoke()
Add-Type -Namespace Vos -Name Reg -MemberDefinition @'
[DllImport("advapi32.dll", CharSet = CharSet.Unicode)] public static extern int RegOpenKeyEx(IntPtr h, string k, int o, int s, out IntPtr r);
[DllImport("advapi32.dll")] public static extern int RegNotifyChangeKeyValue(IntPtr h, bool sub, int f, IntPtr e, bool async);
'@
$k = [IntPtr]::Zero
if ([Vos.Reg]::RegOpenKeyEx([IntPtr][int]-2147483647, 'Software\Microsoft\Windows\CurrentVersion\Themes\Personalize', 0, 0x10, [ref]$k) -ne 0) { exit 1 }
while ($true) {
  if ([Vos.Reg]::RegNotifyChangeKeyValue($k, $false, 4, [IntPtr]::Zero, $false) -ne 0) { Start-Sleep 5; continue }   # (waits for a change)
  Start-Sleep -Milliseconds 300
  try { & $Au -Look } catch {}
}
