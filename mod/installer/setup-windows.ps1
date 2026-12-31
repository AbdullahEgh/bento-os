# Bento OS - the setup window for Windows (started by "Install Bento OS (Windows).cmd").
# A simple window for first-timers: what Bento OS is, what it changes, one Install button, the steps ticking off,
# and a clear Done or error. The work itself is install-windows.ps1 (next to this file), run hidden.
#   -TestProfile <folder>  run it on a test Vivaldi profile (vivaldi.exe --user-data-dir=<folder>), Vivaldi's files untouched
param([string]$TestProfile = '')

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
try { Add-Type -Namespace VosSetup -Name Dpi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'; [void][VosSetup.Dpi]::SetProcessDPIAware() } catch {}
[System.Windows.Forms.Application]::EnableVisualStyles()

$installer = Join-Path $PSScriptRoot 'install-windows.ps1'
$verFile = Join-Path (Split-Path $PSScriptRoot -Parent) 'VERSION'
$version = if (Test-Path $verFile) { (Get-Content $verFile -Raw).Trim() } else { '' }

function Find-Vivaldi {
  foreach ($root in @((Join-Path $env:LOCALAPPDATA 'Vivaldi\Application'), (Join-Path $env:ProgramFiles 'Vivaldi\Application'), (Join-Path ${env:ProgramFiles(x86)} 'Vivaldi\Application'))) {
    if ($root -and (Test-Path (Join-Path $root 'vivaldi.exe'))) { return $root }
  }
  return $null
}

# ---------- look ----------
$ink = [Drawing.Color]::FromArgb(29, 29, 31); $soft = [Drawing.Color]::FromArgb(110, 110, 115)
$accent = [Drawing.Color]::FromArgb(0, 113, 227); $good = [Drawing.Color]::FromArgb(40, 160, 70); $bad = [Drawing.Color]::FromArgb(215, 50, 40)
$font = { param($size, $style = 'Regular') New-Object Drawing.Font('Segoe UI', $size, [Drawing.FontStyle]::$style) }

$form = New-Object Windows.Forms.Form
$form.Text = 'Bento OS Setup' + $(if ($TestProfile) { ' (test profile)' } else { '' })
$form.ClientSize = New-Object Drawing.Size(520, 600)
$form.AutoScaleMode = 'None'                      # (sized for 96 dpi below, then scaled by hand to the screen's dpi)
$form.FormBorderStyle = 'FixedSingle'; $form.MaximizeBox = $false
$form.StartPosition = 'CenterScreen'
$form.BackColor = [Drawing.Color]::White
$form.Font = & $font 10

function Add-Label($text, $x, $y, $w, $h, $f, $color) {
  $l = New-Object Windows.Forms.Label
  $l.Text = $text; $l.Location = New-Object Drawing.Point($x, $y); $l.Size = New-Object Drawing.Size($w, $h)
  $l.Font = $f; $l.ForeColor = $color; $l.BackColor = [Drawing.Color]::Transparent
  $form.Controls.Add($l); return $l
}
function Add-Button($text, $x, $y, $w, $primary) {
  $b = New-Object Windows.Forms.Button
  $b.Text = $text; $b.Location = New-Object Drawing.Point($x, $y); $b.Size = New-Object Drawing.Size($w, 40)
  $b.FlatStyle = 'Flat'; $b.Font = & $font 10.5 'Bold'; $b.Cursor = 'Hand'
  if ($primary) { $b.BackColor = $accent; $b.ForeColor = [Drawing.Color]::White; $b.FlatAppearance.BorderSize = 0 }
  else { $b.BackColor = [Drawing.Color]::FromArgb(242, 242, 247); $b.ForeColor = $ink; $b.FlatAppearance.BorderSize = 0 }
  $form.Controls.Add($b); return $b
}

# the badge: Bento's mark from the tab bar's Bento button (floating-tile.js BENTO_SLOTS, 18x18, radius 1.9): one tall
# tile, two stacked, in one colour
$logo = New-Object Windows.Forms.PictureBox
$logo.Location = New-Object Drawing.Point(32, 28); $logo.Size = New-Object Drawing.Size(56, 56)
$logo.Add_Paint({
  param($s, $e)
  $g = $e.Graphics; $g.SmoothingMode = 'AntiAlias'
  $k = $s.Width / 18.0; $brush = New-Object Drawing.SolidBrush $ink
  foreach ($r in @(@(1.5, 1.5, 6.6, 15), @(9.6, 1.5, 6.9, 6.75), @(9.6, 9.75, 6.9, 6.75))) {
    $p = New-Object Drawing.Drawing2D.GraphicsPath; $x = $r[0] * $k; $y = $r[1] * $k; $w = $r[2] * $k; $h = $r[3] * $k; $c = 3.8 * $k
    $p.AddArc($x, $y, $c, $c, 180, 90); $p.AddArc($x + $w - $c, $y, $c, $c, 270, 90); $p.AddArc($x + $w - $c, $y + $h - $c, $c, $c, 0, 90); $p.AddArc($x, $y + $h - $c, $c, $c, 90, 90); $p.CloseFigure()
    $g.FillPath($brush, $p)
  }
})
$form.Controls.Add($logo)
[void](Add-Label 'Bento OS' 104 26 380 36 (& $font 20 'Bold') $ink)
[void](Add-Label ("Vivaldi as a desktop" + $(if ($version) { "  ·  version $version" } else { '' })) 106 62 380 22 (& $font 10) $soft)

[void](Add-Label "Floating windows with Mac-style buttons, desktops and Mission Control, a Launchpad for your apps, and a dock-style tab bar." 32 104 456 44 (& $font 10.5) $ink)

$whatTitle = Add-Label 'What it changes' 32 158 456 22 (& $font 10.5 'Bold') $ink
$what = Add-Label ("•  Adds Bento OS to Vivaldi (Vivaldi's own files are backed up)`n" +
  "•  Sets its look: themes, wallpaper and tab bar`n" +
  "•  Keeps your tabs, bookmarks, passwords and history`n" +
  "•  Vivaldi may close for a moment; it opens again with your tabs`n" +
  "•  After a Vivaldi update, run this again") 32 182 456 112 (& $font 10) $soft

# the steps (shown once it starts)
$stepNames = @('Find Vivaldi', 'Close Vivaldi (your tabs come back)', 'Add Bento OS', 'Set the look and settings', 'Open Bento OS')
$steps = @()
for ($i = 0; $i -lt $stepNames.Count; $i++) {
  $l = Add-Label ("○   " + $stepNames[$i]) 40 (176 + $i * 30) 440 26 (& $font 10.5) $soft
  $l.Visible = $false; $steps += $l
}
function Set-Step($i, $state) {                  # state: wait / now / done / fail
  $l = $steps[$i]; $n = $stepNames[$i]
  switch ($state) {
    'now'  { $l.Text = "◉   $n…"; $l.ForeColor = $accent; $l.Font = & $font 10.5 'Bold' }
    'done' { $l.Text = "✓   $n"; $l.ForeColor = $good; $l.Font = & $font 10.5 }
    'fail' { $l.Text = "✕   $n"; $l.ForeColor = $bad; $l.Font = & $font 10.5 'Bold' }
    default { $l.Text = "○   $n"; $l.ForeColor = $soft; $l.Font = & $font 10.5 }
  }
}

$status = Add-Label '' 32 340 456 70 (& $font 10.5) $ink
$details = New-Object Windows.Forms.TextBox
$details.Multiline = $true; $details.ReadOnly = $true; $details.ScrollBars = 'Vertical'; $details.Visible = $false
$details.Location = New-Object Drawing.Point(32, 410); $details.Size = New-Object Drawing.Size(456, 88); $details.Font = New-Object Drawing.Font('Consolas', 8.5)
$form.Controls.Add($details)

$main = Add-Button 'Install Bento OS' 32 532 300 $true
$close = Add-Button 'Close' 344 532 144 $false
$remove = New-Object Windows.Forms.LinkLabel
$remove.Text = 'Remove Bento OS'; $remove.Location = New-Object Drawing.Point(32, 506); $remove.Size = New-Object Drawing.Size(200, 20)
$remove.LinkColor = $soft; $remove.Font = & $font 9; $form.Controls.Add($remove)
# 1.0.583: no Vivaldi yet: the other choice, its download page (the big button installs it)
$own = New-Object Windows.Forms.LinkLabel
$own.Text = "I'll install Vivaldi myself"; $own.Location = New-Object Drawing.Point(32, 506); $own.Size = New-Object Drawing.Size(240, 20)
$own.LinkColor = $soft; $own.Font = & $font 9; $own.Visible = $false; $form.Controls.Add($own)
$close.Add_Click({ $form.Close() })

# ---------- Vivaldi there? ----------
$app = Find-Vivaldi
$mode = 'ready'                                   # ready / novivaldi / running / done / failed
function Show-Ready {
  $script:app = Find-Vivaldi
  if ($script:app) {
    $script:mode = 'ready'; $main.Text = 'Install Bento OS'; $main.Enabled = $true; $remove.Visible = $true; $own.Visible = $false
    $status.Text = ''
  } else {
    $script:mode = 'novivaldi'; $main.Text = 'Install Vivaldi and Bento OS'; $main.Enabled = $true; $remove.Visible = $false; $own.Visible = $true
    $status.ForeColor = $ink
    $status.Text = "Bento OS runs inside the Vivaldi browser, and Vivaldi isn't on this PC yet. One press installs both (Vivaldi is free)."
  }
}

# ---------- running the installer hidden, its lines as steps ----------
$proc = $null; $outFile = $null; $errFile = $null; $seen = 0; $job = 'install'; $fresh = $false   # (fresh: no Vivaldi yet - this install brings it too)
$timer = New-Object Windows.Forms.Timer; $timer.Interval = 250
function Read-Shared($path) {
  if (-not (Test-Path $path)) { return '' }
  try { $fs = [IO.File]::Open($path, 'Open', 'Read', 'ReadWrite'); $sr = New-Object IO.StreamReader($fs); $t = $sr.ReadToEnd(); $sr.Close(); return $t } catch { return '' }
}
$timer.Add_Tick({
  $lines = @((Read-Shared $script:outFile) -split "`r?`n" | Where-Object { $_ })
  for ($i = $script:seen; $i -lt $lines.Count; $i++) {
    $ln = $lines[$i]
    if ($ln -like 'Downloading Vivaldi*') { $status.Text = 'Downloading and installing Vivaldi. This takes a minute or two.' }
    elseif ($ln -like 'Installed Vivaldi*') { Set-Step 0 'done'; Set-Step 1 'now'; $status.Text = '' }
    elseif ($ln -like 'Vivaldi:*') { Set-Step 0 'done'; if ($script:fresh) { Set-Step 1 'done'; Set-Step 2 'now' } else { Set-Step 1 'now' } }
    elseif ($ln -like 'First time*') { $status.Text = 'Setting up Vivaldi for the first time…' }
    elseif ($ln -like 'Closing Vivaldi*') { Set-Step 1 'now'; $status.Text = 'Vivaldi is closing. It keeps your open tabs and brings them back.' }
    elseif ($ln -like 'installed:*' -or $ln -like 'removed:*') { Set-Step 0 'done'; Set-Step 1 'done'; Set-Step 2 'now'; $status.Text = '' }
    elseif ($ln -like 'settings applied*') { Set-Step 0 'done'; Set-Step 1 'done'; Set-Step 2 'done'; Set-Step 3 'done'; Set-Step 4 'now' }
    elseif ($ln -like 'Done.*') { 0..4 | ForEach-Object { Set-Step $_ 'done' } }
  }
  $script:seen = $lines.Count
  if ($script:proc -and $script:proc.HasExited) {
    $timer.Stop()
    $err = (Read-Shared $script:errFile).Trim()
    if (($lines -like 'Done.*') -and ($script:proc.ExitCode -eq 0 -or $null -eq $script:proc.ExitCode)) {   # (its last line says it finished)
      $script:mode = 'done'
      0..4 | ForEach-Object { Set-Step $_ 'done' }
      $status.ForeColor = $good
      $status.Text = if ($script:job -eq 'install') { "$(if ($lines -contains 'Vivaldi stays open.') { 'Bento OS is updated. Vivaldi stayed open.' } elseif ($script:fresh) { 'Vivaldi and Bento OS are installed. Vivaldi is opening now.' } else { 'Bento OS is installed. Vivaldi is opening now.' })`nTip: right-click the desktop for its menu. Run this again after a Vivaldi update." } else { "Bento OS is removed. Vivaldi is opening as it was." }
      $main.Text = 'Done'; $main.Enabled = $true; $close.Enabled = $true
    } elseif ($script:fresh -and ($lines -like 'NO VIVALDI*')) {   # (its download page, then the rest from here)
      $script:mode = 'novivaldi'; $steps | ForEach-Object { $_.Visible = $false }; $whatTitle.Visible = $true; $what.Visible = $true
      Start-Process 'https://vivaldi.com/download/'
      $status.ForeColor = $ink; $status.Text = "Vivaldi couldn't be installed automatically. Its download page is open in your browser: install it, then press the button."
      $main.Text = 'I installed Vivaldi'; $main.Enabled = $true; $close.Enabled = $true
    } else {
      $script:mode = 'failed'
      for ($i = 0; $i -lt 5; $i++) { if ($steps[$i].Text.StartsWith('◉')) { Set-Step $i 'fail' } }
      $status.ForeColor = $bad
      $msg = ($err -split "`r?`n" | Where-Object { $_ -and $_ -notmatch '^(At |\+ |    \+|CategoryInfo|FullyQualifiedErrorId)' } | Select-Object -First 1)
      $status.Text = "Something went wrong" + $(if ($msg) { ": $msg" } else { '.' }) + "`nNothing is half-done: you can try again."
      $details.Text = (($lines + '' + ($err -split "`r?`n")) -join "`r`n"); $details.Visible = $true
      $main.Text = 'Try again'; $main.Enabled = $true; $close.Enabled = $true; $remove.Visible = $true
    }
  }
})
function Start-Job2($kind) {
  $script:job = $kind
  $whatTitle.Visible = $false; $what.Visible = $false; $details.Visible = $false; $remove.Visible = $false; $own.Visible = $false
  $script:fresh = $kind -eq 'install' -and -not (Find-Vivaldi)
  $stepNames[0] = if ($script:fresh) { 'Install Vivaldi' } else { 'Find Vivaldi' }
  $stepNames[1] = if ($script:fresh) { 'Check Vivaldi' } else { 'Close Vivaldi (your tabs come back)' }
  $stepNames[2] = if ($kind -eq 'install') { 'Add Bento OS' } else { 'Take Bento OS out' }
  $stepNames[3] = if ($kind -eq 'install') { 'Set the look and settings' } else { 'Turn its look off' }
  $stepNames[4] = if ($kind -eq 'install') { 'Open Bento OS' } else { 'Open Vivaldi' }
  for ($i = 0; $i -lt 5; $i++) { $steps[$i].Visible = $true; Set-Step $i 'wait' }
  Set-Step 0 'now'
  $status.ForeColor = $ink; $status.Text = ''
  $main.Enabled = $false; $main.Text = if ($kind -eq 'install') { 'Installing…' } else { 'Removing…' }; $close.Enabled = $false
  $script:outFile = [IO.Path]::GetTempFileName(); $script:errFile = [IO.Path]::GetTempFileName(); $script:seen = 0
  $a = "-NoProfile -ExecutionPolicy Bypass -File `"$installer`""
  if ($TestProfile) { $a += " -TestProfile `"$TestProfile`" -SettingsOnly" }   # (a test: that profile only - Vivaldi's own files as they are)
  if ($kind -eq 'remove') { $a += ' -Uninstall' }
  $script:proc = Start-Process powershell -ArgumentList $a -WindowStyle Hidden -RedirectStandardOutput $script:outFile -RedirectStandardError $script:errFile -PassThru
  $null = $script:proc.Handle                     # (Windows PowerShell: without the handle taken now, its exit code reads empty later)
  $timer.Start()
}

$main.Add_Click({
  switch ($script:mode) {
    'done' { $form.Close() }
    'novivaldi' {                                 # 1.0.650: one press - the installer brings Vivaldi, then adds Bento OS
      if ($main.Text -eq 'I installed Vivaldi' -and -not (Find-Vivaldi)) { $status.ForeColor = $ink; $status.Text = "Vivaldi isn't on this PC yet." }
      else { Start-Job2 'install' }
    }
    default { Start-Job2 'install' }
  }
})
$own.Add_LinkClicked({
  Start-Process 'https://vivaldi.com/download/'
  $status.ForeColor = $ink; $status.Text = "Vivaldi's download page is open in your browser. Install Vivaldi, then press I installed Vivaldi."
  $main.Text = 'I installed Vivaldi'; $own.Visible = $false
})
$remove.Add_LinkClicked({
  $r = [Windows.Forms.MessageBox]::Show("Remove Bento OS from Vivaldi?`n`nVivaldi closes for a moment and opens again as plain Vivaldi. Your tabs, bookmarks and passwords stay.", 'Remove Bento OS', 'OKCancel', 'Question')
  if ($r -eq 'OK') { Start-Job2 'remove' }
})
$form.Add_FormClosing({ param($s, $e) if ($script:proc -and -not $script:proc.HasExited) { $e.Cancel = $true } })   # (never half-way)

#   a high-dpi screen (a Surface: 150-200%): the fonts (points) grow by themselves, the boxes (pixels) by this
$gx = $form.CreateGraphics(); $k = $gx.DpiX / 96.0; $gx.Dispose()
if ($k -gt 1.01) {
  foreach ($c in $form.Controls) {
    $c.Location = New-Object Drawing.Point([int]($c.Left * $k), [int]($c.Top * $k))
    $c.Size = New-Object Drawing.Size([int]($c.Width * $k), [int]($c.Height * $k))
  }
  $form.ClientSize = New-Object Drawing.Size([int](520 * $k), [int](600 * $k))
}
$form.Add_Shown({ $form.TopMost = $true; $form.Activate(); $form.TopMost = $false })   # (in front, even started from a hidden console)
Show-Ready
[void]$form.ShowDialog()
