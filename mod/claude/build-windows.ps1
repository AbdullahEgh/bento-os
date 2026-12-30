# Bento OS 1.0.439 - CLAUDE FOR VIVALDI (Windows; the Mac twin: build-mac.sh, which says why). Makes "Claude for Vivaldi"
# from the Claude extension, with vos-tabgroups.js loaded first in each part of it (same ID and sign-in). Nothing of
# Anthropic's is in Bento OS. Run by the installer; makes it again only when Claude (or this fix) changed.
# 1.0.451: the newest Claude comes from Google's own Chrome Web Store download, checked (Google's SHA-256 of it, and its
# key is Claude's ID) - no need to add Claude from the store first. Looked for on every install: one small question.
# Load it once: vivaldi://extensions > Developer mode > drop the folder %LOCALAPPDATA%\Claude for Vivaldi on it (or Load
# unpacked). After that it stays up to date by itself: Bento OS reloads it when a newer one was made.
param([Parameter(Mandatory = $true)][string]$UserData)
$ErrorActionPreference = 'Stop'

# a CRX3 (a Chrome extension package): is it <id> (its key gives that ID)? Its zip goes to $zipOut; its key comes back (base64)
function Get-Fields([byte[]]$b, [int]$p, [int]$end) {
  $o = New-Object System.Collections.ArrayList
  while ($p -lt $end) {
    [long]$t = 0; $sh = 0; do { $x = $b[$p]; $p++; $t = $t -bor ([long]($x -band 127) -shl $sh); $sh += 7 } while ($x -band 128)
    $n = $t -shr 3; $w = $t -band 7
    if ($w -eq 2) { [long]$l = 0; $sh = 0; do { $x = $b[$p]; $p++; $l = $l -bor ([long]($x -band 127) -shl $sh); $sh += 7 } while ($x -band 128); [void]$o.Add(@([int]$n, $p, [int]$l)); $p += [int]$l }
    elseif ($w -eq 0) { do { $x = $b[$p]; $p++ } while ($x -band 128) }
    else { throw 'not a CRX3 header' }
  }
  return , $o
}
function ConvertTo-ExtId([byte[]]$b16) { -join ($b16 | ForEach-Object { [char](97 + ($_ -shr 4)); [char](97 + ($_ -band 15)) }) }
function Read-Crx([string]$file, [string]$id, [string]$zipOut) {
  $d = [IO.File]::ReadAllBytes($file)
  if ([Text.Encoding]::ASCII.GetString($d, 0, 4) -ne 'Cr24' -or [BitConverter]::ToUInt32($d, 4) -ne 3) { throw 'not a CRX3' }
  $hl = [int][BitConverter]::ToUInt32($d, 8); $cid = ''; $keys = New-Object System.Collections.ArrayList
  foreach ($f in (Get-Fields $d 12 (12 + $hl))) {
    if ($f[0] -eq 10000) { foreach ($g in (Get-Fields $d $f[1] ($f[1] + $f[2]))) { if ($g[0] -eq 1) { $cid = ConvertTo-ExtId ([byte[]]$d[$g[1]..($g[1] + $g[2] - 1)]) } } }
    elseif ($f[0] -eq 2) { foreach ($g in (Get-Fields $d $f[1] ($f[1] + $f[2]))) { if ($g[0] -eq 1) { [void]$keys.Add([byte[]]$d[$g[1]..($g[1] + $g[2] - 1)]) } } }
  }
  $sha = [Security.Cryptography.SHA256]::Create()
  $key = $keys | Where-Object { (ConvertTo-ExtId ([byte[]]$sha.ComputeHash([byte[]]$_)[0..15])) -eq $id } | Select-Object -First 1
  if (-not $key -or $cid -ne $id) { throw "not $id" }
  $z = New-Object byte[] ($d.Length - 12 - $hl); [Array]::Copy($d, 12 + $hl, $z, 0, $z.Length); [IO.File]::WriteAllBytes($zipOut, $z)
  return [Convert]::ToBase64String([byte[]]$key)
}

# 1.0.639: is this folder whole? Each file its manifest names is there (one missing: Vivaldi says "Failed to load extension")
function Test-Whole([string]$dir) {
  try {
    $m = [IO.File]::ReadAllText((Join-Path $dir 'manifest.json'), [Text.Encoding]::UTF8) | ConvertFrom-Json
    $n = @(@($m.background.service_worker) + @($m.content_scripts | ForEach-Object { $_.js; $_.css }) | Where-Object { $_ })
    foreach ($f in $n) { if (-not (Test-Path -LiteralPath (Join-Path $dir $f.TrimStart('/')) -PathType Leaf)) { return $false } }
    return $n.Count -gt 0
  } catch { return $false }
}

try {
  $id = 'fcoeoabgfenejglbffodgkkbkcdhcgfn'; $here = $PSScriptRoot
  $out = Join-Path $env:LOCALAPPDATA 'Claude for Vivaldi'
  $utf8 = New-Object Text.UTF8Encoding $false
  $vn = { param($n) try { [version](($n -split '_')[0]) } catch { [version]'0.0' } }
  # the copy of Claude in this Vivaldi (from the store), if there is one
  $src = Get-ChildItem (Join-Path $UserData "Default\Extensions\$id") -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Whole $_.FullName } |
    Sort-Object { & $vn $_.Name } -Descending | Select-Object -First 1
  # the newest Claude from the Chrome Web Store, kept in Vivaldi's folder (the newest only)
  $dl = Join-Path $UserData 'VivaldiOS\claude-store'; New-Item -ItemType Directory -Force $dl | Out-Null
  $kept = { Get-ChildItem $dl -Directory | Where-Object { $_.Name -match '^[0-9.]+$' -and (Test-Whole $_.FullName) } | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1 }
  $have = [version]'0.0'; if ($src) { $have = & $vn $src.Name }; $k0 = & $kept; if ($k0 -and [version]$k0.Name -gt $have) { $have = [version]$k0.Name }
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $wc = New-Object Net.WebClient; $wc.Headers['User-Agent'] = 'BentoOS'
    $x = $wc.DownloadString("https://clients2.google.com/service/update2/crx?response=updatecheck&acceptformat=crx3&prodversion=145.0.0.0&x=id%3D$id%26v%3D0.0.0%26uc")
    $u = [regex]::Match($x, 'codebase="([^"]+)"').Groups[1].Value; $h = [regex]::Match($x, 'hash_sha256="([0-9a-f]+)"').Groups[1].Value
    $v = [regex]::Match($x, '<updatecheck[^>]*\sversion="([0-9.]+)"').Groups[1].Value   # (1.0.474: Claude's version - not the XML header's version="1.0")
    if ($u -like 'https://*' -and $h -and $v -and [version]$v -gt $have) {
      $t2 = Join-Path $env:TEMP ('BentoOS-crx-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory $t2 | Out-Null
      try {
        $crx = Join-Path $t2 'c.crx'; $wc.DownloadFile($u, $crx)
        if ((Get-FileHash -LiteralPath $crx -Algorithm SHA256).Hash.ToLower() -ne $h) { throw "Google's fingerprint does not match" }
        $key = Read-Crx $crx $id (Join-Path $t2 'c.zip')
        Expand-Archive -LiteralPath (Join-Path $t2 'c.zip') -DestinationPath (Join-Path $t2 'x') -Force
        $mp = Join-Path $t2 'x\manifest.json'; $m = [IO.File]::ReadAllText($mp, [Text.Encoding]::UTF8) | ConvertFrom-Json
        if (-not $m.key) { $m | Add-Member -NotePropertyName key -NotePropertyValue $key; [IO.File]::WriteAllText($mp, ($m | ConvertTo-Json -Depth 100), $utf8) }
        Get-ChildItem $dl -Directory | Remove-Item -Recurse -Force
        Move-Item (Join-Path $t2 'x') (Join-Path $dl $v)
        Write-Host "Claude ${v}: downloaded from the Chrome Web Store"
      } finally { Remove-Item $t2 -Recurse -Force -ErrorAction SilentlyContinue }
    }
  } catch { Write-Host "Claude: the Chrome Web Store download did not work ($($_.Exception.Message)) - next install again" }
  $k1 = & $kept
  $from = $null; $name = ''
  if ($src) { $from = $src.FullName; $name = $src.Name }
  if ($k1 -and (-not $src -or [version]$k1.Name -ge (& $vn $src.Name))) { $from = $k1.FullName; $name = $k1.Name }
  if (-not $from) { Write-Host 'Claude for Vivaldi: Claude could not be downloaded (no internet?) - next time'; exit 0 }

  $tg = Join-Path $here 'vos-tabgroups.js'
  $sha1 = [BitConverter]::ToString((New-Object Security.Cryptography.SHA1Managed).ComputeHash([IO.File]::ReadAllBytes($tg))).Replace('-', '').Substring(0, 12)
  $stamp = "$name $sha1"; $sf = Join-Path $UserData 'VivaldiOS\claude-for-vivaldi.built'
  if ((Test-Whole $out) -and (Test-Path $sf) -and (Get-Content $sf -Raw).Trim() -eq $stamp) { Write-Host 'Claude for Vivaldi: up to date'; exit 0 }
  $tmp = Join-Path $env:TEMP ('BentoOS-claude-' + [guid]::NewGuid().ToString('N')); $x = Join-Path $tmp 'x'
  try {
    New-Item -ItemType Directory -Force $tmp | Out-Null
    Copy-Item $from $x -Recurse; Remove-Item (Join-Path $x '_metadata') -Recurse -Force -ErrorAction SilentlyContinue
    Copy-Item $tg (Join-Path $x 'vos-tabgroups.js')
    $mp = Join-Path $x 'manifest.json'; $m = [IO.File]::ReadAllText($mp, [Text.Encoding]::UTF8) | ConvertFrom-Json
    if (-not $m.key) { throw 'no key: the ID would change' }
    $m.name = 'Claude for Vivaldi'; if ($m.PSObject.Properties['update_url']) { $m.PSObject.Properties.Remove('update_url') }
    if ($m.externally_connectable) {                                  # 1.0.466: Bento OS's window may tell it which desktop each tab is on
      $vv = 'mpognobbkildjkofajifpdfhcoklimli'; $ids = @($m.externally_connectable.ids | Where-Object { $_ })
      if ($ids -notcontains $vv) { $m.externally_connectable | Add-Member -Force -NotePropertyName ids -NotePropertyValue @($ids + $vv) } }
    foreach ($cs in @($m.content_scripts | Where-Object { $_ -and $_.js })) { if (@($cs.js) -notcontains 'vos-tabgroups.js') { $cs.js = @('vos-tabgroups.js') + @($cs.js) } }   # 1.0.506: its pages' scripts too
    [IO.File]::WriteAllText($mp, ($m | ConvertTo-Json -Depth 100), $utf8)
    $swp = Join-Path $x $m.background.service_worker; $s = [IO.File]::ReadAllText($swp, [Text.Encoding]::UTF8)
    if ($s -notmatch 'vos-tabgroups') { $first = if ($m.background.type -eq 'module') { 'import "/vos-tabgroups.js";' } else { 'importScripts("/vos-tabgroups.js");' }; [IO.File]::WriteAllText($swp, "$first`n$s", $utf8) }
    foreach ($hf in Get-ChildItem $x -Filter *.html) {
      $t = [IO.File]::ReadAllText($hf.FullName, [Text.Encoding]::UTF8); if ($t -match 'vos-tabgroups') { continue }
      $rx = [regex]'(?i)(<head[^>]*>)'
      if ($rx.IsMatch($t)) { $t = $rx.Replace($t, '$1' + "`n    <script src=`"/vos-tabgroups.js`"></script>", 1) } else { $t = "<script src=`"/vos-tabgroups.js`"></script>`n$t" }
      [IO.File]::WriteAllText($hf.FullName, $t, $utf8)
    }
    # 1.0.493: Claude lets a chat use only its group's tabs, and only the chat that MADE the group (another chat - another desktop -
    # gets its own tab alone). With "all tabs" on (the fix's ALL), its tab list is every open tab, new ones too, for every chat
    foreach ($jf in Get-ChildItem $x -Filter *.js -Recurse) {
      $t = [IO.File]::ReadAllText($jf.FullName, [Text.Encoding]::UTF8)
      if (-not ($t.Contains('async getValidTabIds(') -or $t.Contains('async isTabInSameGroup(') -or $t.Contains('TabContext(') -or $t.Contains('isInClaudesGroup(') -or $t.Contains('get_sidepanel_host_info') -or $t.Contains('.title??"",'))) { continue }
      $t = ([regex]'async getValidTabIds\((\w+)\)\{(?!if\(globalThis)').Replace($t, '$&if(globalThis.__vosAll)try{return(await chrome.tabs.query({})).filter(x=>x.id!=null&&x.id>=0).map(x=>x.id)}catch(_){}', 1)
      $t = ([regex]'async isTabInSameGroup\((\w+),(\w+)\)\{(?!if\(globalThis)').Replace($t, '$&if(globalThis.__vosAll)return!0;', 1)
      # 1.0.497: Work mode's tab group (session / MCP) = every open tab too (vos-tabgroups.js __vosAllCtx)
      $t = ([regex]'async getOrCreateSessionTabContext\((\w+),(\w+)\)\{(?!if\(globalThis)').Replace($t, '$&if(globalThis.__vosAllCtx)try{const _r=await globalThis.__vosAllCtx(this,"session");if(_r)return _r}catch(_){}', 1)
      $t = ([regex]'async getOrCreateMcpTabContext\((\w+)\)\{(?!if\(globalThis)').Replace($t, '$&if(globalThis.__vosAllCtx)try{const _r=await globalThis.__vosAllCtx(this,"mcp");if(_r)return _r}catch(_){}', 1)
      # 1.0.499: the claude.ai chat in the panel (cowork iframe): createIsolatedGroup's "only this tab" check is skipped with __vosAll
      $t = ([regex]'if\(1!==(\w+)\.memberTabs\.length\|\|([^;]*?)\)throw new Error\(`createIsolatedGroup').Replace($t, 'if(!globalThis.__vosAll&&(1!==$1.memberTabs.length||$2))throw new Error(`createIsolatedGroup', 1)
      # 1.0.501: each tab in Claude's tab list also says its window, desktop, active, pinned, audible, asleep, last used
      $t = ([regex]'return\{id:([\w$]+),title:([\w$]+)\.title\|\|"Untitled",url:\2\.url\|\|""\}').Replace($t, 'return globalThis.__vosTab?globalThis.__vosTab($2,$1):{id:$1,title:$2.title||"Untitled",url:$2.url||""}', 1)
      $t = ([regex]'shared:([\w$]+)\.shared\}\)\)\}').Replace($t, 'shared:$1.shared,...globalThis.__vosPick?.($1)}))}', 1)
      # 1.0.503: "Share this tab?": with every tab in Claude's one group, no tab could be offered and claude.ai's Share click was dropped
      $t = ([regex]'(?<!__vosAll&&)(?<![\w.$])([\w$]+)\.isInClaudesGroup\(([\w$]+)\.id\)').Replace($t, '(!globalThis.__vosAll&&$1.isInClaudesGroup($2.id))')
      $t = ([regex]'(async getSharedTabIds\((\w+)\)\{[^}]*?)(?<!__vosAll\?!1:)this\.isInClaudesGroup\((\w+)\)\.catch\(\(\)=>!0\)').Replace($t, '$1(globalThis.__vosAll?!1:this.isInClaudesGroup($3).catch(()=>!0))', 1)
      # 1.0.504: Claude pinned as an app (its chat page in a tab, ?vosApp=1): answered as its side panel
      $t = ([regex]'(get_sidepanel_host_info"===\w+\.type\)try\{const (\w+)=void 0===(\w+)\.tab)(?!\|\|)').Replace($t, '$1||!!globalThis.__vosAppTab?.($3)', 1)
      $t = ([regex]'if\(void 0!==(\w+)\.tab\|\|!(\w+)\(\1\.origin\)\)return void (\w+)\(\{ok:!1,error:"Action not allowed').Replace($t, 'if((void 0!==$1.tab&&!globalThis.__vosAppTab?.($1))||!$2($1.origin))return void $3({ok:!1,error:"Action not allowed', 1)
      # 1.0.562: a chat that opens is told of one tab; its title now says how many are open
      $t = ([regex]'return\{tabId:([\w$]+),title:([\w$]+\(([\w$]+)\.title\?\?"",\3\.url\?\?""\)),url:').Replace($t, 'return{tabId:$1,title:(globalThis.__vosHow||String)($2,$1),url:', 1)
      [IO.File]::WriteAllText($jf.FullName, $t, $utf8)
    }
    # 1.0.610: over the old files, and only then the ones this version no longer has go (the folder was emptied first: a
    # Vivaldi that started just then came up without Claude for Vivaldi)
    New-Item -ItemType Directory -Force $out | Out-Null; 
    # 1.0.639: the manifest last, when all it names is there (stopped half-way, the version before it still loads)
    if (-not (Test-Whole $x)) { throw 'a file is missing' }
    Get-ChildItem $x -Force | Where-Object { $_.Name -ne 'manifest.json' } | Copy-Item -Destination $out -Recurse -Force
    Copy-Item (Join-Path $x 'manifest.json') $out -Force
    if (-not (Test-Whole $out)) { Remove-Item $sf -Force -ErrorAction SilentlyContinue; throw 'a file could not be saved' }
    $xl = (Get-Item $x).FullName.Length; $new = @{}; Get-ChildItem $x -Recurse -File -Force | ForEach-Object { $new[$_.FullName.Substring($xl)] = 1 }
    $ol = (Get-Item $out).FullName.Length; Get-ChildItem $out -Recurse -File -Force | Where-Object { -not $new.ContainsKey($_.FullName.Substring($ol)) } | Remove-Item -Force -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Force (Split-Path $sf) | Out-Null; Set-Content -Path $sf -Value $stamp
    Write-Host "Claude for Vivaldi $($m.version): ready in $out"
  } finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
} catch { Write-Host "Claude for Vivaldi: not made ($($_.Exception.Message))" }
