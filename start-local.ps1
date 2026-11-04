$ErrorActionPreference = 'Stop'
$siteDirectory = Join-Path $PSScriptRoot 'dist'
$pythonPath = 'C:\Users\mamin\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe'
Write-Host 'CodeSprout local preview: http://127.0.0.1:4174'
Write-Host 'Press Ctrl+C to stop. No login or publishing required.'
& $pythonPath -m http.server 4174 --bind 127.0.0.1 --directory $siteDirectory
