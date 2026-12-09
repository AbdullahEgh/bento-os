# Bento OS 1.0.512 - LOOK WATCH (Windows). A tiny hidden helper, started at sign-in (HKCU Run "Bento OS Look", no admin
# rights): Windows notes its Light / Dark in the registry (Personalize). Each change, this runs  auto-update-windows.ps1 -Icon
# at once, so Vivaldi's shortcuts (taskbar, Start, desktop) wear the Bento OS icon of Windows' look within a second.
# Explorer is never restarted. Usage: look-watch-windows.ps1 -Au <path to auto-update-windows.ps1>
param([string]$Au)
$ErrorActionPreference = 'Stop'
$mx = New-Object Threading.Mutex($false, 'Local\BentoOSLookWatch'); if (-not $mx.WaitOne(0)) { exit 0 }   # (one at a time)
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
