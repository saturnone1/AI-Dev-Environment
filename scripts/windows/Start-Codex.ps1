param([ValidateSet("Quick","Standard","Deep","Autonomous")][string]$Mode="Standard",[string]$Project=(Get-Location).Path)
& (Join-Path $PSScriptRoot "Start-Expert.ps1") -Engine native -Project $Project -Mode $Mode
exit $LASTEXITCODE
