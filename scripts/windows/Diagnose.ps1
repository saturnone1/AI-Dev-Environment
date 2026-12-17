param([string]$Output)
$ErrorActionPreference = 'Stop'
$repo = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$params = @((Join-Path $repo 'scripts/shared/ai-dev.mjs'), 'diagnose')
if ($Output) { $params += @('--output', $Output) }
& node @params
exit $LASTEXITCODE
