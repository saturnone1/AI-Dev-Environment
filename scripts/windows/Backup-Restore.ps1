param([ValidateSet('backup','backups','restore')][string]$Action = 'backups', [string]$Id, [switch]$Apply)
$repo = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$params = @((Join-Path $repo 'scripts/shared/ai-dev.mjs'), $Action)
if ($Id) { $params += @('--id', $Id) }
if ($Apply) { $params += '--apply' }
& node @params
exit $LASTEXITCODE
