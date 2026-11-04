[CmdletBinding()]
param([ValidateSet('Configure','Status','RunNow','Disable')][string]$Action='Configure',
 [ValidateSet('Hourly','Daily','Weekly')][string]$Frequency='Daily',
 [ValidateRange(1,23)][int]$EveryHours=6,[ValidatePattern('^([01][0-9]|2[0-3]):[0-5][0-9]$')][string]$At='18:00',
 [DayOfWeek]$Day='Friday',[ValidateRange(1,365)][int]$Keep=7)
$ErrorActionPreference='Stop'
if($PSBoundParameters.Count -eq 0){
 $choice=Read-Host 'Frequency: Daily, Weekly, or Hourly [Daily]'
 if($choice){$Frequency=$choice}
 if($Frequency -eq 'Hourly'){$answer=Read-Host 'Hours between backups [6]';if($answer){$EveryHours=[int]$answer}}
 else{$answer=Read-Host 'Local time in HH:mm [18:00]';if($answer){$At=$answer}}
 if($Frequency -eq 'Weekly'){$answer=Read-Host 'Day of week [Friday]';if($answer){$Day=$answer}}
 $answer=Read-Host 'Recent scheduled copies to keep (1-365) [7]';if($answer){$Keep=[int]$answer}
}
$who=[Security.Principal.WindowsIdentity]::GetCurrent()
$hash=[Security.Cryptography.SHA256]::Create()
try{$key=[BitConverter]::ToString($hash.ComputeHash([Text.Encoding]::UTF8.GetBytes($PSScriptRoot.ToLowerInvariant()+'|'+$who.User.Value))).Replace('-','').Substring(0,12)}finally{$hash.Dispose()}
$name="CodeSprout local backup $key"
$existing=Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
if($Action -eq 'Status'){
 if(!$existing){Write-Output 'No local backup schedule configured.';return}
 $info=Get-ScheduledTaskInfo -TaskName $name
 [PSCustomObject]@{Task=$name;State=$existing.State;Schedule=$existing.Description;NextRun=$info.NextRunTime;LastRun=$info.LastRunTime;LastResult=$info.LastTaskResult};return
}
if($Action -eq 'Disable'){if($existing){Disable-ScheduledTask -TaskName $name | Out-Null};Write-Output 'Schedule disabled. Saved archives are unchanged.';return}
if($Action -eq 'RunNow'){if(!$existing -or $existing.State -eq 'Disabled'){throw 'Configure an enabled schedule first.'};Start-ScheduledTask -TaskName $name;Write-Output 'Backup requested. Use Status to see the result.';return}
$runner=Join-Path $PSScriptRoot 'run-scheduled-backup.ps1'
$nodeDir=Split-Path -Parent (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
# Pin the Node directory so scheduler PATH differences do not break the backup.
$command="`$env:Path='"+$nodeDir.Replace("'","''")+";'+`$env:Path; try { & '"+$runner.Replace("'","''")+"' -Keep "+$Keep+" | Out-Null; exit 0 } catch { exit 1 }"
$encoded=[Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($command))
$taskAction=New-ScheduledTaskAction -Execute (Get-Command powershell.exe -CommandType Application | Select-Object -First 1).Source -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand $encoded" -WorkingDirectory $PSScriptRoot
$time=[datetime]::Today.Add([timespan]::ParseExact($At,'hh\:mm',[Globalization.CultureInfo]::InvariantCulture))
switch($Frequency){
 Hourly {$trigger=New-ScheduledTaskTrigger -Once -At ([datetime]::Now.AddMinutes(1)) -RepetitionInterval (New-TimeSpan -Hours $EveryHours);$label="Every $EveryHours hour(s)"}
 Daily {$trigger=New-ScheduledTaskTrigger -Daily -At $time;$label="Daily at $At"}
 Weekly {$trigger=New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Day -At $time;$label="Weekly on $Day at $At"}
}
$principal=New-ScheduledTaskPrincipal -UserId $who.Name -LogonType Interactive -RunLevel Limited
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName $name -Action $taskAction -Trigger $trigger -Principal $principal -Settings $settings -Description "$label (Windows local time); keep $Keep scheduled archives." -Force | Out-Null
& $PSCommandPath Status
