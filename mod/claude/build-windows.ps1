# Bento OS 1.0.439 - CLAUDE FOR VIVALDI (Windows; the Mac twin: build-mac.sh, which says why). Makes "Claude for Vivaldi"
# from YOUR copy of the Claude extension in Vivaldi, with vos-tabgroups.js loaded first in each part of it (same ID and
# sign-in). Nothing of Anthropic's is in Bento OS. Run by the installer; again only when the store version changed.
# Load it once: vivaldi://extensions > Developer mode > Load unpacked > %LOCALAPPDATA%\Claude for Vivaldi
param([Parameter(Mandatory = $true)][string]$UserData)
$ErrorActionPreference = 'Stop'
try {
  $id = 'fcoeoabgfenejglbffodgkkbkcdhcgfn'; $here = $PSScriptRoot
  $out = Join-Path $env:LOCALAPPDATA 'Claude for Vivaldi'
  $root = Join-Path $UserData "Default\Extensions\$id"
  $src = Get-ChildItem $root -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path (Join-Path $_.FullName 'manifest.json') } |
    Sort-Object { try { [version](($_.Name -split '_')[0]) } catch { [version]'0.0' } } -Descending | Select-Object -First 1
  if (-not $src) { exit 0 }                                                    # (no Claude extension in this Vivaldi)
  $tg = Join-Path $here 'vos-tabgroups.js'
  $sha = [BitConverter]::ToString((New-Object Security.Cryptography.SHA1Managed).ComputeHash([IO.File]::ReadAllBytes($tg))).Replace('-', '').Substring(0, 12)
  $stamp = "$($src.Name) $sha"; $sf = Join-Path $UserData 'VivaldiOS\claude-for-vivaldi.built'
  if ((Test-Path (Join-Path $out 'manifest.json')) -and (Test-Path $sf) -and (Get-Content $sf -Raw).Trim() -eq $stamp) { Write-Host 'Claude for Vivaldi: up to date'; exit 0 }
  $tmp = Join-Path $env:TEMP ('BentoOS-claude-' + [guid]::NewGuid().ToString('N')); $x = Join-Path $tmp 'x'
  try {
    Copy-Item $src.FullName $x -Recurse; Remove-Item (Join-Path $x '_metadata') -Recurse -Force -ErrorAction SilentlyContinue
    Copy-Item $tg (Join-Path $x 'vos-tabgroups.js')
    $utf8 = New-Object Text.UTF8Encoding $false
    $mp = Join-Path $x 'manifest.json'; $m = [IO.File]::ReadAllText($mp, [Text.Encoding]::UTF8) | ConvertFrom-Json
    if (-not $m.key) { throw 'no key: the ID would change' }
    $m.name = 'Claude for Vivaldi'; if ($m.PSObject.Properties['update_url']) { $m.PSObject.Properties.Remove('update_url') }
    [IO.File]::WriteAllText($mp, ($m | ConvertTo-Json -Depth 100), $utf8)
    $swp = Join-Path $x $m.background.service_worker; $s = [IO.File]::ReadAllText($swp, [Text.Encoding]::UTF8)
    if ($s -notmatch 'vos-tabgroups') { $first = if ($m.background.type -eq 'module') { 'import "/vos-tabgroups.js";' } else { 'importScripts("/vos-tabgroups.js");' }; [IO.File]::WriteAllText($swp, "$first`n$s", $utf8) }
    foreach ($h in Get-ChildItem $x -Filter *.html) {
      $t = [IO.File]::ReadAllText($h.FullName, [Text.Encoding]::UTF8); if ($t -match 'vos-tabgroups') { continue }
      $rx = [regex]'(?i)(<head[^>]*>)'
      if ($rx.IsMatch($t)) { $t = $rx.Replace($t, '$1' + "`n    <script src=`"/vos-tabgroups.js`"></script>", 1) } else { $t = "<script src=`"/vos-tabgroups.js`"></script>`n$t" }
      [IO.File]::WriteAllText($h.FullName, $t, $utf8)
    }
    if (Test-Path $out) { Get-ChildItem $out -Force | Remove-Item -Recurse -Force }
    New-Item -ItemType Directory -Force $out | Out-Null; Copy-Item (Join-Path $x '*') $out -Recurse -Force
    New-Item -ItemType Directory -Force (Split-Path $sf) | Out-Null; Set-Content -Path $sf -Value $stamp
    Write-Host "Claude for Vivaldi: ready in $out"
  } finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
} catch { Write-Host "Claude for Vivaldi: not made ($($_.Exception.Message))" }
