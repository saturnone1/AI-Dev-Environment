#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { existsSync } from 'node:fs';
import { repoRoot } from './state.mjs';
import { run, executable } from './process.mjs';

async function find(root, name) {
  for (const e of await fs.readdir(root, { withFileTypes: true }).catch(() => [])) {
    const p = path.join(root, e.name);
    if (e.isFile() && e.name.toLowerCase() === name.toLowerCase()) return p;
    if (e.isDirectory()) { const found = await find(p, name); if (found) return found; }
  }
  return null;
}
export async function toolCommand(name, args = []) {
  if (name === 'omx' && process.platform !== 'win32') return [process.execPath, [path.join(os.homedir(), '.local/share/ai-dev-omx/node_modules/oh-my-codex/dist/cli/omx.js'), ...args]];
  const ext = process.platform === 'win32' ? '.exe' : '';
  if (['rg', 'uv', 'uvx', 'gitleaks', 'rtk'].includes(name)) {
    const own = await find(path.join(repoRoot, '.tools/binaries'), name + ext);
    const bin = own || executable(name);
    if (!bin) throw new Error(name + ' not installed');
    return [bin, args];
  }
  if (name === 'ast-grep') {
    const platform = process.platform === 'win32' ? 'win32-x64-msvc' : 'linux-x64-gnu';
    const own = path.join(repoRoot, '.tools/core/node_modules/@ast-grep/cli-' + platform, name + ext);
    if (!existsSync(own)) throw new Error('ast-grep native package missing'); return [own, args];
  }
  if (name === 'lefthook') {
    const own = await find(path.join(repoRoot, '.tools/core/node_modules'), 'lefthook' + ext);
    if (own) return [own, args];
  }
  const packages = {
    openspec: ['core', '@fission-ai/openspec', 'bin/openspec.js'],
    ccusage: ['core', 'ccusage', 'src/cli.js'],
    lefthook: ['core', 'lefthook', 'bin/index.js'],
    playwright: ['web', '@playwright/mcp', 'cli.js'],
    devtools: ['web', 'chrome-devtools-mcp', 'out/Default/gen/src/bin/chrome-devtools-mcp.js'],
    'context-mode': ['context', 'context-mode', 'cli.mjs']
    ,omx: ['orchestration', 'oh-my-codex', 'dist/cli/omx.js']
  };
  const spec = packages[name]; if (!spec) throw new Error('Unknown managed tool: ' + name);
  const entry = path.join(repoRoot, '.tools', spec[0], 'node_modules', spec[1], spec[2]);
  if (!existsSync(entry)) throw new Error(`${name} profile not installed`);
  return [process.execPath, [entry, ...args]];
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  try {
    const cmd = await toolCommand(process.argv[2], process.argv.slice(3));
    const r = await run(...cmd, { timeout: 300000, limit: 8000000, env: { ...process.env,
      OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1', CCUSAGE_NO_TELEMETRY: '1',
      CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS: '1', CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS: '1' } });
    process.stdout.write(r.stdout); process.stderr.write(r.stderr); process.exitCode = r.code ?? 1;
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
