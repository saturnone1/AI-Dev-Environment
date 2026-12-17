#!/usr/bin/env node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { applyConfig } from './config.mjs';
import { stateRoot, backup, restore, repoRoot, writeJson, safePath, indexLegacyBackup } from './state.mjs';
import { run, executable } from './process.mjs';
import { review } from './review.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  apply: { type: 'boolean' }, home: { type: 'string' }, id: { type: 'string' },
  reviewer: { type: 'string' }, requirements: { type: 'string' }, tests: { type: 'string' },
  base: { type: 'string' }, cwd: { type: 'string' }, round: { type: 'string' },
  'dry-run': { type: 'boolean' }, help: { type: 'boolean' }, output: { type: 'string' }, model: { type: 'string' }
} });
async function diagnose() {
  const tools = {};
  for (const [name, args] of Object.entries({ git: ['--version'], node: ['--version'], python: ['--version'], uv: ['--version'],
    codex: ['--version'], claude: ['--version'], dotnet: ['--list-sdks'], rg: ['--version'] })) {
    const bin = executable(name); tools[name] = { installed: !!bin, source: bin };
    if (bin) { const r = await run(bin, args, { timeout: 15000 }); tools[name].version = r.stdout.trim().split('\n').slice(0, 4).join('\n'); }
  }
  const auth = {};
  for (const [name, args] of [['codex', ['login', 'status']], ['claude', ['auth', 'status']]]) {
    const bin = executable(name); if (!bin) continue;
    const r = await run(bin, args, { timeout: 20000 });
    auth[name] = name === 'codex' ? { loggedIn: /Logged in using ChatGPT/.test(r.stdout + r.stderr), method: 'official CLI status' }
      : (() => { try { const d = JSON.parse(r.stdout); return { loggedIn: d.loggedIn, authMethod: d.authMethod, provider: d.apiProvider }; } catch { return { loggedIn: false }; } })();
  }
  const npm = (await import('./process.mjs')).npmCommand(['config', 'get', 'registry']);
  const r = await run(...npm);
  return { checkedAt: new Date().toISOString(), platform: process.platform, node: process.version, tools, auth,
    npmRegistry: r.stdout.trim(), warnings: ['Private report contains local executable paths. Do not commit raw diagnostics.'] };
}
async function initProject(target, apply) {
  if (!target) throw new Error('init-project requires --cwd');
  const mapping = { 'AGENTS.md': 'AGENTS.md', 'CLAUDE.md': 'CLAUDE.md', 'docs/architecture.md': 'architecture.md',
    'docs/decisions.md': 'decisions.md', 'docs/status.md': 'status.md' };
  const plan = [];
  for (const [dest, src] of Object.entries(mapping)) {
    const p = safePath(target, dest);
    try { await fs.access(p); plan.push({ path: dest, action: 'preserve-existing' }); }
    catch { plan.push({ path: dest, action: 'create' }); if (apply) { await fs.mkdir(path.dirname(p), { recursive: true }); await fs.copyFile(path.join(repoRoot, 'templates', src), p, 1); } }
  }
  return { apply, plan };
}
try {
  const command = positionals[0]; let result;
  if (values.help || !command) {
    console.log('ai-dev commands:\n  diagnose [--output FILE]\n  configure [--home DIR] [--apply]\n  backup [--home DIR]\n  backups\n  restore --id ID [--home DIR] [--apply]\n  review --reviewer claude|codex --requirements FILE --tests FILE [--base HEAD] [--cwd DIR] [--round 0|1|2] [--dry-run]\n  init-project --cwd DIR [--apply]\nDefault: preview. Backups and private data: ' + stateRoot());
  } else {
    switch (command) {
      case 'configure': result = await applyConfig(values); break;
      case 'diagnose': result = await diagnose(); break;
      case 'backups': result = await fs.readdir(path.join(stateRoot(), 'backups')).catch(() => []); break;
      case 'backup': {
        const home = values.home || os.homedir();
        const files = ['.codex/config.toml', '.codex/AGENTS.md', '.codex/hooks.json', '.claude/settings.json', '.claude/CLAUDE.md',
          '.claude/plugins/known_marketplaces.json', '.claude/plugins/installed_plugins.json'];
        async function walk(rel) { for (const e of await fs.readdir(safePath(home, rel), { withFileTypes: true }).catch(() => [])) {
          if (e.isSymbolicLink()) throw new Error('Backup refuses symlinks');
          const p = rel + '/' + e.name; if (e.isDirectory()) await walk(p); else if (e.isFile()) files.push(p);
        } }
        for (const dir of ['.codex/agents', '.codex/rules', '.claude/agents', '.claude/skills']) await walk(dir);
        for (const e of await fs.readdir(safePath(home, '.codex/skills'), { withFileTypes: true }).catch(() => [])) if (e.isDirectory() && e.name !== '.system') await walk('.codex/skills/' + e.name);
        result = await backup(home, files); break;
      }
      case 'restore': result = await restore(values.id, values); break;
      case 'index-backup': result = await indexLegacyBackup(values.id, values); break;
      case 'review': result = await review(values); if (result.status === 'authentication-required') process.exitCode = 3; break;
      case 'init-project': result = await initProject(values.cwd, values.apply); break;
      default: throw new Error('Unknown command: ' + command);
    }
    if (values.output) await writeJson(path.resolve(values.output), result);
    console.log(JSON.stringify(result, null, 2));
  }
} catch (e) { console.error(e.message); process.exitCode = 1; }
