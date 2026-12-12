# Family server control for Windows. Run through the .cmd files next to this one
# (they bypass PowerShell's script policy, so double-clicking works).
#   install  - start the server automatically when the computer boots (no one has to sign in), in the background, and start it now.
#              Needs administrator: right-click install-autostart.cmd -> Run as administrator
#   remove   - stop and remove the automatic start (also needs administrator)
#   start / stop / restart / status
#   update   - git pull, install, build, restart
param([Parameter(Mandatory = $true)][ValidateSet('install', 'remove', 'start', 'stop', 'restart', 'status', 'update')][string]$Command)

$ErrorActionPreference = 'Stop'
$TaskName = 'BayitServer'
$Port = 8787
$App = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$DataDir = Join-Path $App 'data'
$Log = Join-Path $DataDir 'server.log'

function Say($msg, $color = 'Gray') { Write-Host $msg -ForegroundColor $color }
function Get-Task { Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue }
function Test-Admin {
  ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}
# Runs one command of this script as administrator (Windows shows a "Yes / No" prompt) and waits for it.
function Invoke-Elevated($cmd) {
  Say 'Windows will ask for permission to do this - click Yes.' 'Yellow'
  try {
    $p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -PassThru -WindowStyle Hidden `
      -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" $cmd"
    return $p.ExitCode
  } catch {
    Say 'Administrator permission was not given.' 'Red'
    return 1
  }
}
function Get-ServerPid {
  $c = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { return $c.OwningProcess } else { return $null }
}

function Stop-Server {
  $wasRunning = [bool](Get-ServerPid)
  $t = Get-Task
  if ($t -and $t.State -eq 'Running') {
    # The task ends the server itself - this works without administrator once install gave this user permission.
    try {
      Stop-ScheduledTask -TaskName $TaskName -ErrorAction Stop
      for ($i = 0; $i -lt 10 -and (Get-ServerPid); $i++) { Start-Sleep -Seconds 1 }
    } catch { }
  }
  $id = Get-ServerPid
  if ($id) {
    $p = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($p -and $p.ProcessName -ne 'node') { Say "Port $Port is used by '$($p.ProcessName)' (not node) - not stopping it." 'Yellow'; return }
    try { Stop-Process -Id $id -Force -ErrorAction Stop }
    catch {
      # A server started by the boot task runs in another Windows session: stopping it directly needs administrator.
      if (Test-Admin) { throw }
      Invoke-Elevated 'stop' | Out-Null
    }
    for ($i = 0; $i -lt 6 -and (Get-ServerPid); $i++) { Start-Sleep -Milliseconds 500 }
    if (Get-ServerPid) { Say 'Could not stop the server.' 'Red'; exit 1 }
    Say 'Server stopped.' 'Green'
  }
  elseif ($wasRunning) { Say 'Server stopped.' 'Green' }
  else { Say 'Server was not running.' }
  Start-Sleep -Seconds 1
}

function Start-Server {
  if (Get-ServerPid) { Say "Server is already running on port $Port." 'Yellow'; return }
  if (-not (Test-Path (Join-Path $App 'dist-server\main.js'))) { Say 'Not built yet - run update.cmd first.' 'Red'; exit 1 }
  if (-not (Test-Path (Join-Path $DataDir 'config.json'))) { Say 'Family code not set - run: npm.cmd run setup' 'Red'; exit 1 }
  if (Get-Task) {
    try { Start-ScheduledTask -TaskName $TaskName -ErrorAction Stop }
    catch {
      if (Test-Admin) {
        Say "Could not start the automatic-start task: $($_.Exception.Message)" 'Red'
        exit 1
      }
      Invoke-Elevated 'start' | Out-Null
    }
  }
  else {
    Say 'Automatic start is not installed - starting in a new window instead.' 'Yellow'
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'npm.cmd start' -WorkingDirectory $App
  }
  for ($i = 0; $i -lt 15; $i++) { Start-Sleep -Seconds 1; if (Get-ServerPid) { Say "Server is running: http://localhost:$Port" 'Green'; return } }
  Say "Server did not start. See the log: $Log" 'Red'
}

switch ($Command) {
  'install' {
    if (-not (Test-Admin)) { Say 'Please run this as administrator: right-click install-autostart.cmd -> Run as administrator.' 'Red'; exit 1 }
    $node = (Get-Command node.exe -ErrorAction Stop).Source
    New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
    $me = "$env:USERDOMAIN\$env:USERNAME"
    # With no one signed in the task has no %OneDrive%, so fix the cloud backup folder now, while it is known.
    $backupDir = if ($env:BACKUP_DIR) { $env:BACKUP_DIR } elseif ($env:OneDrive) { Join-Path $env:OneDrive 'BayitBackups' } else { '' }
    # Hidden PowerShell runs serve.ps1: it starts node (output appended to data\server.log) and restarts it
    # if it crashes or stops answering (decision 51).
    $serve = Join-Path $PSScriptRoot 'serve.ps1'
    $backupArg = if ($backupDir) { " -BackupDir `"$backupDir`"" } else { '' }
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$serve`"$backupArg" -WorkingDirectory $App
    # Starts when Windows boots (30 s later, so the network is up) - no one has to sign in.
    # Also at sign-in as a safety net (a second copy never starts: MultipleInstances = IgnoreNew).
    $atBoot = New-ScheduledTaskTrigger -AtStartup
    $atBoot.Delay = 'PT30S'
    $atLogon = New-ScheduledTaskTrigger -AtLogOn -User $me
    # S4U: runs as this user without storing the password, with or without a signed-in session.
    $principal = New-ScheduledTaskPrincipal -UserId $me -LogonType S4U -RunLevel Limited
    # Laptop-friendly: keep running on battery, never time out, restart if it crashes.
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
      -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger @($atBoot, $atLogon) -Settings $settings -Principal $principal `
      -Description 'Bayit family server (port 8787)' -Force | Out-Null
    Say 'Automatic start installed: the server starts by itself when the computer boots, even before anyone signs in.' 'Green'
    # Let this user (not only administrators) start and stop the task, so restart.cmd and update.cmd work without a prompt.
    try {
      $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
      $svc = New-Object -ComObject 'Schedule.Service'
      $svc.Connect()
      $svc.GetFolder('\').GetTask($TaskName).SetSecurityDescriptor("D:(A;;FA;;;BA)(A;;FA;;;SY)(A;;FA;;;$sid)", 0)
    } catch {
      Say "Note: could not give this user permission on the task ($($_.Exception.Message)). Updates will ask for administrator permission." 'Yellow'
    }
    Stop-Server
    Start-Server
    Say 'You can close any old "npm start" window now.' 'Cyan'
  }
  'remove' {
    if (-not (Test-Admin)) { Say 'Please run this as administrator: right-click remove-autostart.cmd -> Run as administrator.' 'Red'; exit 1 }
    Stop-Server
    if (Get-Task) { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false; Say 'Automatic start removed.' 'Green' }
    else { Say 'Automatic start was not installed.' }
  }
  'start' { Start-Server }
  'stop' { Stop-Server }
  'restart' { Stop-Server; Start-Server }
  'status' {
    $t = Get-Task
    Say ("Automatic start: " + $(if ($t) { "installed ($($t.State))" } else { 'not installed' }))
    if ($t) {
      # Boot = starts with the computer. Logon only = the old setup (the server waits for someone to sign in).
      try {
        $kinds = ($t.Triggers | ForEach-Object { $_.CimClass.CimClassName -replace '^MSFT_Task|Trigger$', '' }) -join ' + '
        Say "Starts on: $kinds (runs as $($t.Principal.LogonType))"
        $watch = if ($t.Actions[0].Arguments -match 'serve\.ps1') { 'on (restarts the server if it crashes or stops answering)' } else { 'off - run install-autostart.cmd as administrator to turn it on' }
        Say "Watchdog: $watch"
      } catch { }
    }
    $id = Get-ServerPid
    if ($id) { Say "Server: RUNNING on port $Port (process $id)" 'Green' } else { Say 'Server: NOT RUNNING' 'Red' }
    if (Test-Path $Log) {
      $restarts = @(Select-String -LiteralPath (Join-Path $DataDir 'watchdog.log') -Pattern '(again|restarting)' -ErrorAction SilentlyContinue)
      if ($restarts.Count) { Say "Watchdog restarts so far: $($restarts.Count) (last: $($restarts[-1].Line))" 'Yellow' }
      Say "`n--- last lines of $Log ---"; Get-Content $Log -Tail 15
    }
  }
  'update' {
    Set-Location -LiteralPath $App
    Say 'Downloading the latest version...' 'Cyan'
    git pull
    if ($LASTEXITCODE -ne 0) { Say 'git pull failed - nothing changed, the server keeps running.' 'Red'; exit 1 }
    npm.cmd install --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { Say 'npm install failed - the server keeps running the old version.' 'Red'; exit 1 }
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { Say 'Build failed - the server keeps running the old version.' 'Red'; exit 1 }
    Stop-Server
    Start-Server
    Say 'Updated. Refresh the app on the phones.' 'Green'
  }
}
