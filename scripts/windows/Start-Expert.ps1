param([ValidateSet('native','omx')][string]$Engine='native',[string]$Project=(Get-Location).Path,[ValidateSet('Quick','Standard','Deep','Autonomous')][string]$Mode='Standard',[switch]$Preview)
$ErrorActionPreference='Stop'
$repo=Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
if ($Engine -eq 'omx') {
  if (-not $Project.StartsWith('/home/')) { throw 'OMX requires an explicit Linux project path under /home/.' }
  $argsList=@('-d','Ubuntu-24.04','-u','taewon','--','env','PATH=/home/taewon/.local/bin:/usr/local/bin:/usr/bin:/bin','node','/home/taewon/source/repos/AI-Dev-Environment/scripts/shared/expert.mjs','launch','--engine','omx','--cwd',$Project)
  $argsList += @('--mode',$Mode)
  if ($Preview) { $argsList += '--preview' }
  & wsl.exe @argsList
} else {
  $previousEnv=@{}
  foreach($name in @('PATH','OPENSPEC_TELEMETRY','DO_NOT_TRACK','CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS','CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS')) { $previousEnv[$name]=[Environment]::GetEnvironmentVariable($name,'Process') }
  try {
    . (Join-Path $PSScriptRoot 'Enter-Environment.ps1')
    $argsList=@((Join-Path $repo 'scripts/shared/expert.mjs'),'launch','--engine','native','--cwd',$Project)
    $argsList += @('--mode',$Mode)
    if ($Preview) { $argsList += '--preview' }
    & node @argsList
    $exitCode=$LASTEXITCODE
  } finally {
    foreach($name in $previousEnv.Keys) {
      if ($null -eq $previousEnv[$name]) { Remove-Item -LiteralPath "Env:$name" -ErrorAction SilentlyContinue }
      else { [Environment]::SetEnvironmentVariable($name,$previousEnv[$name],'Process') }
    }
  }
  exit $exitCode
}
exit $LASTEXITCODE
