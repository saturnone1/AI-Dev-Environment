[CmdletBinding(SupportsShouldProcess)]
param([ValidateSet('core','semantic','context','web','omx-lab')][string]$Profile = 'core', [switch]$Apply, [switch]$InstallWSL)
$ErrorActionPreference = 'Stop'
$repo = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$cli = Join-Path $repo 'scripts/shared/ai-dev.mjs'
$provision = Join-Path $repo 'scripts/shared/provision.mjs'
if (-not $Apply -or $WhatIfPreference) {
  & node $cli configure
  Write-Host "Preview only. Profile: $Profile. Use -Apply to install. WSL installation: $InstallWSL"
  exit $LASTEXITCODE
}
if ($PSCmdlet.ShouldProcess('Personal AI development environment', "Install $Profile")) {
  if ($Profile -eq 'core') {
    & node $cli backup
    if ($LASTEXITCODE -ne 0) { throw 'Backup failed' }
    & node $provision install core
    if ($LASTEXITCODE -ne 0) { throw 'Core package install failed' }
    & node $provision binaries
    if ($LASTEXITCODE -ne 0) { throw 'Verified binary install failed' }
    & node $cli configure --apply
    if ($LASTEXITCODE -ne 0) { throw 'Configuration failed; inspect rollback result' }
  } elseif ($Profile -in 'context','web') {
    & node $provision install $Profile
    if ($LASTEXITCODE -ne 0) { throw 'Profile installation failed' }
    Write-Host 'Installed without activation. Use config/mcp profile examples in the target project.'
  } elseif ($Profile -eq 'semantic') {
    & node $provision vendor oraios/serena
    if ($LASTEXITCODE -ne 0) { throw 'Pinned Serena checkout failed' }
    Write-Host 'Source downloaded without execution. Use the semantic profile after reviewing docs/security-review.md.'
  } else { throw 'OMX is WSL lab-only. Use scripts/wsl/install.sh --profile omx-lab --apply.' }
  if ($InstallWSL) {
    & wsl.exe --install --distribution Ubuntu-24.04 --no-launch
    if ($LASTEXITCODE -ne 0) { throw 'WSL installation requires host attention' }
  }
}
