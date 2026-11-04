[CmdletBinding()]
param([ValidateSet('Backup','Restore','List')][string]$Action='Backup',[string]$BackupId,[switch]$Scheduled)
$ErrorActionPreference='Stop'
$root=Join-Path $PSScriptRoot 'recovery'
$archives=if($Scheduled){Join-Path $root 'scheduled-archives'}else{Join-Path $root 'archives'}
$restored=Join-Path $root 'restored'
foreach($folder in @($root,$archives,$restored)){[void][IO.Directory]::CreateDirectory($folder)}
if($Action -eq 'List'){Get-ChildItem -LiteralPath $archives -Filter '*.sprout' | Sort-Object Name -Descending | Select-Object BaseName,Length,LastWriteTime;return}
Add-Type -AssemblyName System.Security
$entropy=[Text.Encoding]::UTF8.GetBytes('CodeSprout/local-pilot/backup/v1')
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
$token=[Guid]::NewGuid().ToString('N')
$stage=Join-Path $root ("stage-"+$token+".sqlite")
$helper=Join-Path $PSScriptRoot 'recovery.cjs'
try {
 if($Action -eq 'Backup'){
  $live=Join-Path $PSScriptRoot 'data/pilot.sqlite'
  if(-not [IO.File]::Exists($live)){throw 'No pilot database found.'}
  $summary=& node $helper capture $live $stage
  if($LASTEXITCODE -ne 0){throw 'Backup could not be verified.'}
  $bytes=[IO.File]::ReadAllBytes($stage)
  $sealed=[Security.Cryptography.ProtectedData]::Protect($bytes,$entropy,$scope)
  $id='pilot-'+[datetime]::UtcNow.ToString('yyyyMMdd-HHmmss')+'-'+$token
  $archive=Join-Path $archives ($id+'.sprout')
  $partial=Join-Path $archives ($id+'.partial')
  [IO.File]::WriteAllBytes($partial,$sealed)
  [IO.File]::Move($partial,$archive)
  [PSCustomObject]@{Action='Backup';BackupId=$id;Archive=$archive;Verified=$summary}
 }else{
  if($BackupId -cnotmatch '^pilot-[0-9]{8}-[0-9]{6}-[a-f0-9]{32}$'){throw 'Choose a BackupId from List.'}
  $archive=Join-Path $archives ($BackupId+'.sprout')
  $sealed=[IO.File]::ReadAllBytes($archive)
  $bytes=[Security.Cryptography.ProtectedData]::Unprotect($sealed,$entropy,$scope)
  [IO.File]::WriteAllBytes($stage,$bytes)
  $summary=& node $helper verify $stage
  if($LASTEXITCODE -ne 0){throw 'Restore verification failed.'}
  $copy=Join-Path $restored ($BackupId+'-'+$token+'.sqlite')
  [IO.File]::Move($stage,$copy)
  [PSCustomObject]@{Action='Restore';BackupId=$BackupId;RestoredCopy=$copy;Verified=$summary}
 }
}finally{
 foreach($suffix in @('','-wal','-shm','-journal')){$candidate=$stage+$suffix;if([IO.File]::Exists($candidate)){[IO.File]::Delete($candidate)}}
 if($partial -and [IO.File]::Exists($partial)){[IO.File]::Delete($partial)}
}
