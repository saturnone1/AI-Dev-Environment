# Dot-source this file for a session-local tool PATH; no global PATH is changed.
$aiDevRepo = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$aiDevDirs = @((Join-Path $aiDevRepo '.tools/core/node_modules/.bin'), (Join-Path $aiDevRepo '.tools/core/node_modules/@ast-grep/cli-win32-x64-msvc'))
foreach ($aiDevName in @('uv.exe','rg.exe','gitleaks.exe','rtk.exe')) {
  $aiDevExe = Get-ChildItem -LiteralPath (Join-Path $aiDevRepo '.tools/binaries') -Filter $aiDevName -File -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($aiDevExe) { $aiDevDirs += $aiDevExe.DirectoryName }
}
$env:PATH = (($aiDevDirs | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -Unique) -join ';') + ';' + $env:PATH
$env:OPENSPEC_TELEMETRY = '0'
$env:DO_NOT_TRACK = '1'
$env:CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS = '1'
$env:CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS = '1'
