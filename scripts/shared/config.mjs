import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { atomicWrite, backup, sealBackup, repoRoot, safePath, digestFile, readJson } from './state.mjs';
import { executable, run } from './process.mjs';

// Preserve comments, unrelated tables, plugin entries and the user's existing model.
export function setToml(source, table, key, value) {
  let lines = source.replace(/^\uFEFF/, '').split(/\r?\n/);
  let start = table ? lines.findIndex(l => l.trim() === '[' + table + ']') : -1;
  if (table && start < 0) { lines.push('', '[' + table + ']'); start = lines.length - 1; }
  let end = lines.findIndex((l, i) => i > start && /^\s*\[/.test(l));
  if (end < 0) end = lines.length;
  const matcher = new RegExp('^\\s*' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*=');
  const idx = lines.findIndex((l, i) => i > start && i < end && matcher.test(l));
  if (idx < 0) lines.splice(end, 0, key + ' = ' + value); else lines[idx] = key + ' = ' + value;
  return lines.join('\n').replace(/\n*$/, '\n');
}
export function mergeBlock(source, block) {
  const begin = '<!-- AI-DEV-ENVIRONMENT:BEGIN -->', end = '<!-- AI-DEV-ENVIRONMENT:END -->';
  const content = `${begin}\n${block.trim()}\n${end}`;
  if (source.includes(begin)) {
    const a = source.indexOf(begin), b = source.indexOf(end, a);
    if (b < 0) throw new Error('Incomplete managed instruction block');
    return source.slice(0, a) + content + source.slice(b + end.length);
  }
  return source.trimEnd() + (source.trim() ? '\n\n' : '') + content + '\n';
}
async function text(p) { return existsSync(p) ? fs.readFile(p, 'utf8') : ''; }
export function managedHook(command) {
  return { matcher: '.*', hooks: [{ type: 'command', command, timeout: 5 }] };
}
export function mergeHook(settings, command) {
  const d = structuredClone(settings);
  d.hooks ||= {}; d.hooks.PreToolUse ||= [];
  d.hooks.PreToolUse = d.hooks.PreToolUse.filter(group => !group.hooks?.some(h => h.command?.includes('ai-dev-policy.mjs')));
  d.hooks.PreToolUse.push(managedHook(command));
  return d;
}
export async function deploymentPlan(home = os.homedir()) {
  home = path.resolve(home);
  const codexDir = '.codex', claudeDir = '.claude';
  const old = await text(safePath(home, `${codexDir}/config.toml`));
  let cfg = old;
  const values = [ ['', 'model_reasoning_effort', '"high"'], ['', 'approval_policy', '"on-request"'],
    ['', 'sandbox_mode', '"workspace-write"'], ['agents', 'max_concurrent_threads_per_session', '4'],
    ['agents', 'max_depth', '1'], ['features', 'multi_agent', 'true'], ['features', 'multi_agent_v2', 'false'],
    ['agents.ai_dev_reviewer', 'description', '"Read-only reviewer. Cannot delegate or invoke external reviewers."'],
    ['agents.ai_dev_reviewer', 'config_file', '"agents/ai-dev-reviewer.toml"'] ];
  // Do not combine beta permission profiles with legacy sandbox_mode.
  if (/^\s*default_permissions\s*=/m.test(old)) throw new Error('Existing beta permission profile requires explicit migration; no changes applied.');
  for (const [table, key, value] of values) cfg = setToml(cfg, table, key, value);
  const writes = new Map([[`${codexDir}/config.toml`, cfg]]);
  const rulesRel = `${codexDir}/rules/ai-dev.rules`;
  const oldRules = await text(safePath(home, rulesRel));
  if (oldRules && !oldRules.startsWith('# Managed by AI-Dev-Environment.')) throw new Error('Unmanaged ai-dev.rules exists; refusing to overwrite');
  writes.set(rulesRel, await fs.readFile(path.join(repoRoot, 'config/codex/ai-dev.rules'), 'utf8'));
  writes.set(`${codexDir}/agents/ai-dev-reviewer.toml`, await fs.readFile(path.join(repoRoot, 'agents/codex-reviewer.toml'), 'utf8'));
  writes.set(`${claudeDir}/agents/ai-dev-reviewer.md`, await fs.readFile(path.join(repoRoot, 'agents/claude-reviewer.md'), 'utf8'));
  const instruction = 'For software development, use the ai-dev-mode skill (Standard by default). Codex owns implementation; independent reviews are read-only and non-recursive. Respect the active sandbox and existing user authorization. No automatic paid API fallback.';
  const codexInstruction = instruction + (process.platform === 'win32'
    ? '\nCodex Desktop is the primary development interface. Use native in-chat tools, skills and optional Claude review. Do not require a separate CLI/WSL/OMX session or terminal hook trust for Desktop work. Keep CLI-only model/profile constraints separate from Desktop preferences.\n\n' + (await fs.readFile(path.join(repoRoot, 'config/codex/desktop-reporting.md'), 'utf8')).trim() : '');
  writes.set(`${codexDir}/AGENTS.md`, mergeBlock(await text(safePath(home, `${codexDir}/AGENTS.md`)), codexInstruction));
  // Claude references the common development guidance without copying all global Codex instructions.
  writes.set(`${claudeDir}/ai-dev-guidance.md`, instruction + '\n');
  writes.set(`${claudeDir}/CLAUDE.md`, mergeBlock(await text(safePath(home, `${claudeDir}/CLAUDE.md`)), '@ai-dev-guidance.md'));
  const hookRel = 'ai-dev/ai-dev-policy.mjs';
  const script = await fs.readFile(path.join(repoRoot, 'hooks/ai-dev-policy.mjs'), 'utf8');
  for (const dir of [codexDir, claudeDir]) writes.set(`${dir}/${hookRel}`, script);
  const quote = s => '"' + s.replaceAll('\\', '/') + '"';
  const hookCommand = dir => `${quote(process.execPath)} ${quote(path.join(home, dir, hookRel))}`;
  const cHookPath = safePath(home, `${codexDir}/hooks.json`);
  const cHooks = existsSync(cHookPath) ? await readJson(cHookPath) : {};
  writes.set(`${codexDir}/hooks.json`, JSON.stringify(mergeHook(cHooks, hookCommand(codexDir)), null, 2) + '\n');
  const settingsPath = safePath(home, `${claudeDir}/settings.json`);
  const settings = existsSync(settingsPath) ? await readJson(settingsPath) : {};
  settings.permissions ||= {};
  if (!settings.permissions.defaultMode || ['bypassPermissions', 'acceptEdits', 'auto'].includes(settings.permissions.defaultMode)) settings.permissions.defaultMode = 'manual';
  writes.set(`${claudeDir}/settings.json`, JSON.stringify(mergeHook(settings, hookCommand(claudeDir)), null, 2) + '\n');
  for (const name of ['ai-dev-mode', 'ai-cross-review']) {
    const skill = await fs.readFile(path.join(repoRoot, 'skills', name, 'SKILL.md'), 'utf8');
    for (const dir of [codexDir, claudeDir]) writes.set(`${dir}/skills/${name}/SKILL.md`, skill.replaceAll('{{REPO_ROOT}}', repoRoot.replaceAll('\\', '/')));
  }
  const { pathToFileURL } = await import('node:url');
  const launcher = `#!/usr/bin/env node\nimport ${JSON.stringify(pathToFileURL(path.join(repoRoot, 'scripts/shared/ai-dev.mjs')).href)};\n`;
  writes.set('.local/bin/ai-dev.mjs', launcher);
  return { home, writes, changes: await Promise.all([...writes].map(async ([rel, value]) => ({ path: rel, changed: await digestFile(safePath(home, rel)) !== (await import('./state.mjs')).hash(value) }))) };
}
export async function applyConfig({ home = os.homedir(), apply = false, root, model } = {}) {
  const plan = await deploymentPlan(home);
  if (model) {
    const r = await run(executable('codex'), ['debug', 'models']);
    const catalog = JSON.parse(r.stdout).models;
    if (!catalog.some(x => x.slug === model && x.supported_reasoning_levels?.some(e => e.effort === 'high'))) throw new Error('Model/High not present in installed CLI catalog');
    const rel = '.codex/config.toml';
    plan.writes.set(rel, setToml(plan.writes.get(rel), '', 'model', JSON.stringify(model)));
    const change = plan.changes.find(x => x.path === rel);
    change.changed = await digestFile(safePath(plan.home, rel)) !== (await import('./state.mjs')).hash(plan.writes.get(rel));
  }
  if (!apply) return { apply, changes: plan.changes };
  if (plan.changes.every(c => !c.changed)) return { apply: true, backupId: null, changes: plan.changes, note: 'Already configured; no files or backups changed' };
  const cli = executable('codex');
  if (!cli) throw new Error('Codex CLI is required before configuration');
  const version = await run(cli, ['--version']);
  const match = /codex-cli (\d+)\.(\d+)\./.exec(version.stdout);
  if (!match || Number(match[1]) !== 0 || Number(match[2]) < 146) throw new Error('Configuration verified for Codex >=0.146.x; inspect schema before applying to another version');
  const manifest = await backup(plan.home, [...plan.writes.keys()], root);
  try {
    for (const [rel, value] of plan.writes) await atomicWrite(safePath(plan.home, rel), value);
    const configParse = executable(process.platform === 'win32' ? 'python' : 'python3');
    if (!configParse) throw new Error('Python 3.11+ required for TOML verification');
    const r = await run(configParse, ['-c', 'import tomllib,sys;tomllib.load(open(sys.argv[1],"rb"))', path.join(plan.home, '.codex/config.toml')]);
    if (r.code !== 0) throw new Error('TOML validation failed: ' + r.stderr);
    await sealBackup(manifest, root);
    return { apply: true, backupId: manifest.id, changes: plan.changes };
  } catch (e) {
    // No user process can modify newly managed files during this synchronous deployment window.
    for (const entry of manifest.entries) {
      const p = safePath(plan.home, entry.path);
      if (entry.before === null) { if (existsSync(p)) await fs.unlink(p); }
      else await atomicWrite(p, await fs.readFile(path.join(root || (await import('./state.mjs')).stateRoot(), 'backups', manifest.id, 'files', entry.path)));
    }
    throw e;
  }
}
