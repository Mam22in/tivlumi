[CmdletBinding()]
param([Parameter(Mandatory)][ValidateSet('Configure','Run','Check','Status','Disable')][string]$Action,
 [Parameter(Mandatory)][string]$RecoveryDirectory,
 [ValidateRange(1,168)][int]$EveryHours=24,[ValidateRange(1,365)][int]$Keep=7)
$ErrorActionPreference='Stop'
if($RecoveryDirectory -notmatch '^[A-Za-z]:[\\/]'){throw 'Choose an absolute local recovery directory.'}
$root=[IO.Path]::GetFullPath($RecoveryDirectory)
$work=Join-Path $root 'production-schedule'
$configFile=Join-Path $work 'settings.json'
$secretFile=Join-Path $work 'operator.credential'
$successFile=Join-Path $work 'last-success.txt'
$failureFile=Join-Path $work 'failed.txt'
$archiveRoot=Join-Path $work 'archives'
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$sha=[Security.Cryptography.SHA256]::Create()
try{$id=[BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($work.ToLowerInvariant()+'|'+$identity.User.Value))).Replace('-','').Substring(0,16)}finally{$sha.Dispose()}
$name="CodeSprout production backup $id"
$watch="$name monitor"
function Write-Atomic($file,$value){
 $tmp=$file+'.'+[guid]::NewGuid().ToString('N')+'.tmp'
 try{[IO.File]::WriteAllText($tmp,$value);if([IO.File]::Exists($file)){[IO.File]::Replace($tmp,$file,[System.Management.Automation.Language.NullString]::Value)}else{[IO.File]::Move($tmp,$file)}}finally{if([IO.File]::Exists($tmp)){[IO.File]::Delete($tmp)}}
}
if($Action -eq 'Configure'){
 if(!$env:SPROUT_DATABASE -or !(Test-Path -LiteralPath $env:SPROUT_DATABASE -PathType Leaf)){throw 'Set SPROUT_DATABASE to the existing production database.'}
 $db=(Resolve-Path -LiteralPath $env:SPROUT_DATABASE).Path
 [IO.Directory]::CreateDirectory($work) | Out-Null
 if(Test-Path -LiteralPath $configFile){
  $prior=Get-Content -LiteralPath $configFile -Raw | ConvertFrom-Json
  if($prior.Database -ne $db){throw 'Choose a separate recovery directory for this database.'}
 }
 if(!(Test-Path -LiteralPath $secretFile)){
  $pass=Read-Host 'Archive passphrase (at least 16 characters). Keep a separate copy for recovery' -AsSecureString
  try{
   if($pass.Length -lt 16){throw 'Use at least 16 characters.'}
   $confirm=Read-Host 'Confirm archive passphrase' -AsSecureString
   try{
    $credential=[pscredential]::new('backup',$pass)
    if($credential.GetNetworkCredential().Password -cne ([pscredential]::new('backup',$confirm)).GetNetworkCredential().Password){throw 'Passphrases do not match.'}
    $credential | Export-Clixml -LiteralPath $secretFile
   }finally{$confirm.Dispose()}
  }finally{$pass.Dispose()}
 }
 $node=(Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
 $config=@{Database=$db;EveryHours=$EveryHours;Keep=$Keep;Node=$node;Configured=[datetimeoffset]::UtcNow.ToString('o')}
 Write-Atomic $configFile ($config|ConvertTo-Json)
 $principal=New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive -RunLevel Limited
 $options=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
 foreach($job in @('Run','Check')){
  $hours=if($job -eq 'Run'){$EveryHours}else{1}
  $task=if($job -eq 'Run'){$name}else{$watch}
  $trigger=New-ScheduledTaskTrigger -Once -At ([datetime]::Now.AddMinutes(1)) -RepetitionInterval (New-TimeSpan -Hours $hours)
  $cmd="try { & '"+$PSCommandPath.Replace("'","''")+"' -Action "+$job+" -RecoveryDirectory '"+$root.Replace("'","''")+"'; exit 0 } catch { exit 1 }"
  $encoded=[Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
  $run=New-ScheduledTaskAction -Execute (Get-Command powershell.exe).Source -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand $encoded"
  Register-ScheduledTask -TaskName $task -Trigger $trigger -Principal $principal -Action $run -Settings $options -Force | Out-Null
 }
 Write-Output "Registered $name and its hourly monitor.";return
}
if(!(Test-Path -LiteralPath $configFile)){throw 'Configure this recovery directory first.'}
$config=Get-Content -Raw -LiteralPath $configFile|ConvertFrom-Json
if($Action -eq 'Disable'){foreach($task in @($name,$watch)){Disable-ScheduledTask -TaskName $task | Out-Null};return}
if($Action -eq 'Run'){
 $lock=[IO.File]::Open((Join-Path $work 'run.lock'),'OpenOrCreate','ReadWrite','None')
 try{
  $env:SPROUT_DATABASE=$config.Database
  $credential=Import-Clixml -LiteralPath $secretFile
  $bytes=[Text.Encoding]::UTF8.GetBytes($credential.GetNetworkCredential().Password)
  try{
   $helper=Join-Path $PSScriptRoot 'portable-recovery.cjs'
   $result=[Convert]::ToBase64String($bytes) | & $config.Node $helper Backup - --production $archiveRoot
   if($LASTEXITCODE -ne 0){throw 'Database backup failed.'}
   $archive=($result|ConvertFrom-Json).archive
   [Convert]::ToBase64String($bytes) | & $config.Node $helper Verify $archive --production $archiveRoot | Out-Null
   if($LASTEXITCODE -ne 0){throw 'Archive verification failed.'}
  }finally{[Array]::Clear($bytes,0,$bytes.Length)}
  $dir=[IO.Path]::GetFullPath((Join-Path $archiveRoot 'portable'))
  $old=Get-ChildItem -LiteralPath $dir -File | Where-Object {$_.FullName -ne $archive -and $_.Name -cmatch '^portable-[a-f0-9-]{36}\.sproutpack$' -and -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint)} | Sort-Object LastWriteTimeUtc,Name -Descending
  foreach($f in ($old|Select-Object -Skip ($config.Keep-1))){
   if([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($f.FullName)) -ne $dir){throw 'Unexpected archive location.'}
   Remove-Item -LiteralPath $f.FullName
  }
  Write-Atomic $successFile ([datetimeoffset]::UtcNow.ToString('o'))
  if(Test-Path -LiteralPath $failureFile){Remove-Item -LiteralPath $failureFile}
  Write-Output $archive
 }catch{Write-Atomic $failureFile ([datetimeoffset]::UtcNow.ToString('o'));throw}finally{$lock.Dispose()}
 return
}
$last=if(Test-Path -LiteralPath $successFile){[datetimeoffset]::Parse([IO.File]::ReadAllText($successFile))}
$reference=if($last){$last}else{[datetimeoffset]::Parse($config.Configured)}
$deadline=$reference.AddHours($config.EveryHours).AddMinutes(30)
$failed=Test-Path -LiteralPath $failureFile
$overdue=[datetimeoffset]::UtcNow -gt $deadline
$state=if($failed){'Failed'}elseif($overdue){'Overdue'}elseif($last){'Healthy'}else{'Awaiting first backup'}
if($Action -eq 'Check' -and ($failed -or $overdue)){
 $shell=New-Object -ComObject WScript.Shell
 [void]$shell.Popup("Production backup: $state. Check the schedule and run a verified backup. Recovery directory: $root",60,'CodeSprout backup alert',48)
}
[pscustomobject]@{State=$state;LastVerified=$last;Deadline=$deadline;Overdue=$overdue;Task=$name;Keep=$config.Keep}
