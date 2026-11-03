$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$nodeDirectory = 'C:\Program Files\nodejs'
if (Test-Path -LiteralPath "$nodeDirectory\node.exe") { $env:Path = "$nodeDirectory;" + $env:Path }
node scripts/run-framework.mjs dev
