param([ValidateSet('Start','Reset','Stop')][string]$Action='Start')
$ErrorActionPreference='Stop'
$entry=(Resolve-Path (Join-Path $PSScriptRoot 'trial.cjs')).Path
$listener=Get-NetTCPConnection -State Listen -LocalPort 4181 -ErrorAction SilentlyContinue
if($listener){
 $proc=Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
 if($proc.Name -ne 'node.exe' -or !$proc.CommandLine.Contains($entry)){throw 'Port 4181 belongs to another application.'}
 if($Action -eq 'Start'){Write-Output 'Trial is already running at http://127.0.0.1:4181/';return}
 Stop-Process -Id $proc.ProcessId
}
if($Action -eq 'Stop'){return}
$job=Start-Process (Get-Command node.exe).Source -ArgumentList ('"'+$entry+'"') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $PSScriptRoot 'trial-error.log') -RedirectStandardOutput (Join-Path $PSScriptRoot 'trial.log')
for($i=0;$i -lt 80;$i++){
 if($job.HasExited){throw (Get-Content (Join-Path $PSScriptRoot 'trial-error.log') -Raw)}
 try{if((Invoke-RestMethod 'http://127.0.0.1:4181/api/health').database -eq 'ready'){Write-Output 'Trial ready at http://127.0.0.1:4181/';return}}catch{}
 Start-Sleep -Milliseconds 250
}
throw 'Trial did not start in time.'
