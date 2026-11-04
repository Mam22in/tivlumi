# Use real encrypted captures and local settings; capture task registration and alert output in memory.
param([switch]$TestWindowsTask)
$ErrorActionPreference='Stop'
$dir=Join-Path ([IO.Path]::GetTempPath()) ('sprout-schedule-'+[guid]::NewGuid())
$runner=Join-Path $PSScriptRoot 'production-backup-schedule.ps1'
$env:SPROUT_DATABASE=Join-Path $dir 'production.sqlite'
Import-Module ScheduledTasks
$registered=@{};$disabled=@{};$capture=@{alert=''}
function Read-Host {param($Prompt,[switch]$AsSecureString) ConvertTo-SecureString $phrase -AsPlainText -Force}
if(!$TestWindowsTask){
function Register-ScheduledTask {param($TaskName,$Trigger,$Principal,$Action,$Settings,[switch]$Force) $registered[$TaskName]=$Action}
function Disable-ScheduledTask {param($TaskName) $disabled[$TaskName]=$true}
}
function New-Object {param($ComObject) if($ComObject -ne 'WScript.Shell'){throw 'Unexpected COM object'};$shell=[pscustomobject]@{};$shell|Add-Member ScriptMethod Popup {param($msg,$time,$title,$flags) $capture.alert=$msg;return 1};return $shell}
try{
 [void][IO.Directory]::CreateDirectory($dir)
 $phrase=[guid]::NewGuid().ToString()
 $env:QA_SERVER=$PSScriptRoot
 node -e "const fs=require('fs'),p=require('path'),db=new(require('node:sqlite').DatabaseSync)(process.env.SPROUT_DATABASE);db.exec(fs.readFileSync(p.join(process.env.QA_SERVER,'schema.sql'),'utf8'));db.exec('PRAGMA application_id='+require(p.join(process.env.QA_SERVER,'production.cjs')).applicationId);db.close()"
 if($LASTEXITCODE){throw 'Fixture creation failed'}
 & $runner Configure -RecoveryDirectory $dir -EveryHours 3 -Keep 1
 if($TestWindowsTask){
  $task=(& $runner Status -RecoveryDirectory $dir).Task
  Start-ScheduledTask -TaskName $task
  for($i=0;$i -lt 45;$i++){
   Start-Sleep -Seconds 1
   if((Get-ScheduledTask -TaskName $task).State -ne 'Running' -and (& $runner Status -RecoveryDirectory $dir).State -eq 'Healthy'){break}
  }
  if((& $runner Status -RecoveryDirectory $dir).State -ne 'Healthy' -or (Get-ScheduledTaskInfo -TaskName $task).LastTaskResult -ne 0){throw 'Windows scheduled task did not complete successfully.'}
  Write-Output 'PASS: Windows Task Scheduler launched and verified a production backup.'
  return
 }
 if($registered.Count -ne 2){throw 'Missing scheduled action'}
 $first=& $runner Run -RecoveryDirectory $dir
 $second=& $runner Run -RecoveryDirectory $dir
 if((Test-Path -LiteralPath $first) -or !(Test-Path -LiteralPath $second)){throw 'Retention failed'}
 if((& $runner Status -RecoveryDirectory $dir).State -ne 'Healthy'){throw 'Missing healthy status'}
 $work=Join-Path $dir 'production-schedule'
 [IO.File]::WriteAllText((Join-Path $work 'last-success.txt'),[datetimeoffset]::UtcNow.AddHours(-4).ToString('o'))
 if((& $runner Check -RecoveryDirectory $dir).State -ne 'Overdue' -or $capture.alert -notlike '*Overdue*'){throw 'Missing overdue alert'}
 $moved=Join-Path $dir 'held.sqlite'
 Move-Item -LiteralPath $env:SPROUT_DATABASE -Destination $moved
 $didFail=$false
 try{& $runner Run -RecoveryDirectory $dir}catch{$didFail=$true}
 if(!$didFail -or !(Test-Path -LiteralPath $second) -or (& $runner Check -RecoveryDirectory $dir).State -ne 'Failed' -or $capture.alert -notlike '*Failed*'){throw 'Missing failure alert or archive'}
 Move-Item -LiteralPath $moved -Destination $env:SPROUT_DATABASE
 & $runner Run -RecoveryDirectory $dir | Out-Null
 if((& $runner Status -RecoveryDirectory $dir).State -ne 'Healthy'){throw 'Backup did not recover'}
 & $runner Disable -RecoveryDirectory $dir
 if($disabled.Count -ne 2){throw 'Did not disable both tasks'}
 'PASS: two task definitions, verified encrypted backups, retention, overdue/failure alerts, recovery and disable.'
}finally{
 if($TestWindowsTask -and (Test-Path -LiteralPath (Join-Path $dir 'production-schedule/settings.json'))){
  $task=(& $runner Status -RecoveryDirectory $dir).Task
  foreach($n in @($task,"$task monitor")){if(Get-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue){Unregister-ScheduledTask -TaskName $n -Confirm:$false}}
 }
 $resolved=[IO.Path]::GetFullPath($dir)
 if([IO.Path]::GetDirectoryName($resolved) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and [IO.Path]::GetFileName($resolved) -match '^sprout-schedule-[0-9a-f-]{36}$'){Remove-Item -LiteralPath $resolved -Recurse -Force}
}
