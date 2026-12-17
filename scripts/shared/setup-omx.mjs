#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { repoRoot, backup, sealBackup, atomicWrite, digestFile, writeJson } from './state.mjs';
import { setToml } from './config.mjs';
import { run, subscriptionEnv } from './process.mjs';
if (process.platform === 'win32') throw new Error('Configure the supported OMX team runtime in WSL');
const cwd = path.resolve(process.argv[2] || repoRoot);
if (!cwd.startsWith('/home/') || cwd === os.homedir()) throw new Error('An explicit project under /home is required');
const rels = new Set(['AGENTS.md', '.codex/config.toml', '.codex/hooks.json', '.omx/setup-scope.json', '.omx/hud-config.json']);
async function walk(dir, out) { for (const e of await fs.readdir(path.join(cwd, dir), { withFileTypes: true }).catch(() => [])) {
  if (e.isSymbolicLink()) throw new Error('Managed OMX setup refuses symlinks');
  if (e.isDirectory()) await walk(dir + '/' + e.name, out); else out.add(dir + '/' + e.name);
} }
await walk('.codex', rels); await walk('.agents', rels);
const b = await backup(cwd, [...rels]);
const old = await fs.readFile(path.join(cwd, 'AGENTS.md'), 'utf8').catch(() => '');
const base = old.replace(/\n<!-- AI-DEV-OMX:BEGIN -->[\s\S]*?<!-- AI-DEV-OMX:END -->\n?/g, '');
const cli = path.join(os.homedir(), '.local/share/ai-dev-omx/node_modules/oh-my-codex/dist/cli/omx.js');
const result = await run(process.execPath, [cli, 'setup', '--scope', 'project', '--legacy', '--merge-agents', '--no-mcp'],
  { cwd, env: subscriptionEnv({ OMX_AUTO_UPDATE: '0', DO_NOT_TRACK: '1' }), timeout: 120000 });
if (result.code !== 0) throw new Error(result.stderr + result.stdout.slice(-1000));
await atomicWrite(path.join(cwd, '.omx/upstream-guidance.md'), await fs.readFile(path.join(cwd, 'AGENTS.md')));
await atomicWrite(path.join(cwd, 'AGENTS.md'), base.trimEnd() + '\n\n<!-- AI-DEV-OMX:BEGIN -->\nOMX is available in this WSL project. In OMX sessions it owns orchestration; native delegation must be disabled. Use omx team for durable parallel work only when useful, with at most 4 workers and independent worktrees. Load .omx/upstream-guidance.md only for relevant OMX workflows. Superpowers owns development procedures, OpenSpec owns requirements, and ai-cross-review owns independent review. No duplicate controllers, output compression, permission bypasses or paid fallback.\n<!-- AI-DEV-OMX:END -->\n');
let cfg = await fs.readFile(path.join(cwd, '.codex/config.toml'), 'utf8');
// Stock setup writes self-trust hashes. Remove only its project hook hashes;
// official hook review remains required, never simulate user approval.
let drop = false;
cfg = cfg.split('\n').filter(l => { if (/^\s*\[/.test(l)) drop = /^\s*\[hooks\.state\./.test(l); return !drop; }).join('\n');
for (const [table, key, value] of [ ['', 'model', '"gpt-5.6-sol"'], ['', 'model_reasoning_effort', '"high"'],
  ['', 'approval_policy', '"on-request"'], ['', 'sandbox_mode', '"workspace-write"'],
  ['', 'developer_instructions', '"OMX owns this session when selected; native delegation must be disabled for OMX Team. Load detailed workflow guidance on demand. Keep tool output focused and use one compression owner."'],
  ['agents', 'max_concurrent_threads_per_session', '4'], ['agents', 'max_depth', '1'] ]) cfg = setToml(cfg, table, key, value);
await atomicWrite(path.join(cwd, '.codex/config.toml'), cfg);
const after = new Set(); await walk('.codex', after); await walk('.agents', after);
for (const rel of [...after, '.omx/upstream-guidance.md']) if (!b.entries.some(e => e.path === rel)) b.entries.push({ path: rel, before: null, after: await digestFile(path.join(cwd, rel)) });
await sealBackup(b);
await writeJson(path.join(cwd, '.omx/ai-dev-expert.json'), { version: '0.22.35', setup: 'project', hooksAutoTrusted: false,
  orchestratorSelection: 'exclusive launcher', rawGuidance: '.omx/upstream-guidance.md', backupId: b.id });
console.log(JSON.stringify({ configured: true, version: '0.22.35', backupId: b.id, project: cwd, automaticHookTrust: false }));
