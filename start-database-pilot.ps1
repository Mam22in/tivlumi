$ErrorActionPreference = 'Stop'
Write-Host 'CodeSprout database pilot: http://127.0.0.1:4180'
Write-Host 'Local test accounts only. Press Ctrl+C to stop.'
& node (Join-Path $PSScriptRoot 'server/server.cjs')
