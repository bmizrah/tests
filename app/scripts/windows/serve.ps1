# Keeps the family server up (decision 51). The BayitServer task runs this, hidden.
# It starts node, then checks every minute that the app answers on its port:
#   - node exited (crash)            -> start it again after 5 seconds
#   - no answer 3 checks in a row    -> stuck: stop node and start it again
# Everything node prints goes to data\server.log; every start/restart is noted in data\watchdog.log.
param([string]$BackupDir = '', [int]$Port = 8787, [string]$LogFile = '', [int]$Every = 60)

$ErrorActionPreference = 'Continue'
$App = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Log = if ($LogFile) { $LogFile } else { Join-Path $App 'data\server.log' }
$env:PORT = "$Port"
# node keeps server.log open, so the watchdog notes go to their own file next to it.
$WatchLog = Join-Path (Split-Path -Parent $Log) 'watchdog.log'
$Node = (Get-Command node.exe -ErrorAction Stop).Source
if ($BackupDir) { $env:BACKUP_DIR = $BackupDir }
Set-Location -LiteralPath $App

# The old setup wrote the log as UTF-16, which mixes badly with what node writes now - keep it aside and start a fresh one.
try {
  if (Test-Path -LiteralPath $Log) {
    $head = [IO.File]::ReadAllBytes($Log) | Select-Object -First 2
    if ($head.Count -eq 2 -and $head[0] -eq 0xFF -and $head[1] -eq 0xFE) {
      $old = [IO.Path]::ChangeExtension($Log, $null).TrimEnd('.') + '-old.log'
      Move-Item -LiteralPath $Log -Destination $old -Force
    }
  }
} catch { }

function Note($msg) {
  $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
  try { Add-Content -LiteralPath $WatchLog -Value "[watchdog] $stamp $msg" -Encoding utf8 -ErrorAction Stop } catch { }
}
function Get-ServerPid {
  $c = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { return $c.OwningProcess } else { return $null }
}
function Test-Answers {
  try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/" -UseBasicParsing -TimeoutSec 20
    return $r.StatusCode -lt 500
  } catch { return $false }
}
function Start-Node {
  # cmd appends node's output to the log (Start-Process can only overwrite a file).
  $cmdLine = "`"$Node`" --disable-warning=ExperimentalWarning dist-server/main.js >> `"$Log`" 2>&1"
  # /s + one extra pair of quotes around the whole line: cmd drops exactly those, and keeps the quotes inside.
  return Start-Process -FilePath 'cmd.exe' -ArgumentList '/d', '/s', '/c', "`"$cmdLine`"" -WorkingDirectory $App -WindowStyle Hidden -PassThru
}

# A server that is already up (e.g. started by hand) is left alone; we just watch it.
if (-not (Get-ServerPid)) { Start-Node | Out-Null; Note 'server started' }
$misses = 0
while ($true) {
  Start-Sleep -Seconds $Every
  $id = Get-ServerPid
  if (-not $id) {
    # Give a starting server a moment before calling it gone.
    Start-Sleep -Seconds 10
    if (Get-ServerPid) { continue }
    Note 'server was not running - starting it again'
    Start-Sleep -Seconds 5
    Start-Node | Out-Null
    $misses = 0
    continue
  }
  if (Test-Answers) { $misses = 0; continue }
  $misses++
  if ($misses -lt 3) { continue }
  Note "server stopped answering ($misses checks) - restarting it"
  try { Stop-Process -Id $id -Force -ErrorAction Stop } catch { Note "could not stop process $id - $($_.Exception.Message)" }
  for ($i = 0; $i -lt 10 -and (Get-ServerPid); $i++) { Start-Sleep -Seconds 1 }
  Start-Node | Out-Null
  $misses = 0
}
