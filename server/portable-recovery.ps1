[CmdletBinding()]
param([Parameter(Mandatory)][ValidateSet('Backup','Restore')][string]$Action,[string]$Archive,[switch]$Production,[string]$RecoveryDirectory)
$ErrorActionPreference='Stop'
if($Action -eq 'Restore'){
 if(-not $Archive){throw 'Specify -Archive with a local .sproutpack file.'}
 $Archive=(Resolve-Path -LiteralPath $Archive).Path
}
if($Production -and (-not $RecoveryDirectory -or -not [IO.Path]::IsPathRooted($RecoveryDirectory))){throw 'Use -RecoveryDirectory with an absolute private directory.'}
if(-not $Production -and $RecoveryDirectory){throw '-RecoveryDirectory requires -Production.'}
function Get-PassBytes([string]$Label){
 $secret=Read-Host $Label -AsSecureString
 $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
 try{return ,([Text.Encoding]::UTF8.GetBytes([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)))}
 finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr);$secret.Dispose()}
}
$bytes=Get-PassBytes 'Portable archive passphrase (at least 16 characters for a new backup)'
try{
 if($Action -eq 'Backup'){
  $again=Get-PassBytes 'Confirm passphrase'
  try{if([Convert]::ToBase64String($again) -cne [Convert]::ToBase64String($bytes)){throw 'Passphrases do not match.'}}finally{[Array]::Clear($again,0,$again.Length)}
 }
 $helper=Join-Path $PSScriptRoot 'portable-recovery.cjs'
 $nodeArgs=@($helper,$Action)
 if($Production){
  # Use an explicit placeholder for Backup so Windows PowerShell preserves the argument positions.
  $archiveArg=if($Action -eq 'Backup'){'-'}else{$Archive}
  $nodeArgs+=@($archiveArg,'--production',$RecoveryDirectory)
 }elseif($Archive){$nodeArgs+=$Archive}
 [Convert]::ToBase64String($bytes) | & node @nodeArgs
 if($LASTEXITCODE -ne 0){throw 'Portable recovery operation did not complete.'}
}finally{[Array]::Clear($bytes,0,$bytes.Length)}
