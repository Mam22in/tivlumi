[CmdletBinding()]
param([ValidateRange(1,365)][int]$Keep=7)
$ErrorActionPreference='Stop'
$root=Join-Path $PSScriptRoot 'recovery'
[void][IO.Directory]::CreateDirectory($root)
$lock=[IO.File]::Open((Join-Path $root 'schedule.lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
try {
 $backup=& (Join-Path $PSScriptRoot 'local-recovery.ps1') Backup -Scheduled
 $dir=[IO.Path]::GetFullPath((Join-Path $root 'scheduled-archives'))
 # Read and authenticate the actual saved ciphertext before expiring any older archive.
 $cipher=[IO.File]::ReadAllBytes($backup.Archive)
 $plain=[Security.Cryptography.ProtectedData]::Unprotect($cipher,[Text.Encoding]::UTF8.GetBytes('CodeSprout/local-pilot/backup/v1'),[Security.Cryptography.DataProtectionScope]::CurrentUser)
 try{if($plain.Length -lt 100 -or [Text.Encoding]::ASCII.GetString($plain,0,15) -cne 'SQLite format 3'){throw 'Saved archive verification failed.'}}finally{[Array]::Clear($plain,0,$plain.Length)}
 # Always keep this successful capture, even if the system clock moved backwards.
 $older=@(Get-ChildItem -LiteralPath $dir -File | Where-Object {$_.FullName -ne $backup.Archive -and $_.Name -cmatch '^pilot-[0-9]{8}-[0-9]{6}-[a-f0-9]{32}\.sprout$' -and -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint)} | Sort-Object LastWriteTimeUtc,Name -Descending)
 foreach($f in ($older | Select-Object -Skip ($Keep-1))){
  if([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($f.FullName)) -ne $dir){throw 'Unexpected archive location.'}
  Remove-Item -LiteralPath $f.FullName -ErrorAction Stop
 }
 $backup
}finally{$lock.Dispose()}
