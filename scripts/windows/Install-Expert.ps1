param([switch]$Apply)
$ErrorActionPreference='Stop'
$repo=Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
if (-not $Apply) { Write-Host 'Expert: backup, pinned Context Mode/OMX, Superpowers procedures, semantic MCP and conflict checks. Use -Apply.'; exit 0 }
& node (Join-Path $repo 'scripts/shared/ai-dev.mjs') backup
if ($LASTEXITCODE -ne 0) { throw 'Backup failed' }
foreach ($profile in @('context','orchestration')) {
  & node (Join-Path $repo 'scripts/shared/provision.mjs') install $profile
  if ($LASTEXITCODE -ne 0) { throw "Install failed: $profile" }
}
& node (Join-Path $repo 'scripts/shared/context-compat.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Context Mode hook compatibility check failed' }
& node (Join-Path $repo 'scripts/shared/serena-deps.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Serena language-server dependencies failed' }
& node (Join-Path $repo 'scripts/shared/provision.mjs') rtk
if ($LASTEXITCODE -ne 0) { throw 'RTK checksum-verified installation failed' }
& node (Join-Path $repo 'scripts/shared/expert.mjs') build
if ($LASTEXITCODE -ne 0) { throw 'Pinned Superpowers source required; run provision vendor obra/superpowers' }
& codex plugin marketplace add $repo --json
if ($LASTEXITCODE -ne 0) { throw 'Codex marketplace registration failed' }
& codex plugin add expert-workflows@ai-dev-environment --json
if ($LASTEXITCODE -ne 0) { throw 'Codex plugin registration failed' }
& claude plugin marketplace add $repo
if ($LASTEXITCODE -ne 0) { throw 'Claude marketplace registration failed' }
& claude plugin install expert-workflows@ai-dev-environment
if ($LASTEXITCODE -ne 0) { throw 'Claude procedure plugin failed' }
& claude plugin marketplace add (Join-Path $repo '.tools/context/node_modules/context-mode')
if ($LASTEXITCODE -ne 0) { throw 'Context Mode marketplace registration failed' }
& claude plugin install context-mode@context-mode
if ($LASTEXITCODE -ne 0) { throw 'Claude Context Mode plugin failed' }
& node (Join-Path $repo 'scripts/shared/context-compat.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Installed Context Mode hook compatibility check failed' }
& node (Join-Path $repo 'scripts/shared/ai-dev.mjs') configure --apply
if ($LASTEXITCODE -ne 0) { throw 'Core settings failed' }
& node (Join-Path $repo 'scripts/shared/expert.mjs') configure --apply
if ($LASTEXITCODE -ne 0) { throw 'Expert configuration conflict; inspect reported duplicate' }
