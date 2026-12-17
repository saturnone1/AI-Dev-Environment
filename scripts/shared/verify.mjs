#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { repoRoot, writeJson, hash } from './state.mjs';
import { run, executable } from './process.mjs';
import { toolCommand } from './tool.mjs';
import { mcpSmoke } from './mcp-smoke.mjs';
const results = [];
async function check(name, fn) {
  try { const detail = await fn(); results.push({ name, status: 'passed', detail }); }
  catch (e) { results.push({ name, status: 'failed', detail: e.message }); }
}
for (const tool of ['ast-grep', 'rg', 'uv', 'gitleaks', 'lefthook', 'openspec', 'ccusage']) {
  await check(tool + ' executable', async () => {
    const cmd = await toolCommand(tool, tool === 'gitleaks' || tool === 'lefthook' ? ['version'] : ['--version']);
    const r = await run(...cmd, { timeout: 20000, env: { ...process.env, DO_NOT_TRACK: '1', OPENSPEC_TELEMETRY: '0' } });
    if (r.code !== 0) throw new Error(r.stderr); return r.stdout.trim().split('\n')[0];
  });
}
if (process.platform === 'win32') await check('RTK OSS checksum and executable', async () => {
  const lock = JSON.parse(await fs.readFile(path.join(repoRoot, 'manifests/rtk.lock.json')));
  const archive = path.join(repoRoot, '.tools/downloads', new URL(lock.url).pathname.split('/').at(-1));
  if (hash(await fs.readFile(archive)) !== lock.sha256) throw new Error('RTK archive checksum mismatch');
  const r = await run(...await toolCommand('rtk', ['--version']));
  if (r.code !== 0 || !r.stdout.includes(lock.version.replace(/^v/, ''))) throw new Error('RTK executable version mismatch');
  return 'official pinned archive SHA-256 matches; ' + r.stdout.trim();
});
await check('review MCP real tool call', async () => {
  const r = await mcpSmoke(process.execPath, [path.join(repoRoot, 'scripts/shared/review-mcp.mjs')], 'review_policy');
  return { toolCount: r.toolCount, invoked: r.tool };
});
await check('plugin source bundle matches maintained source', async () => {
  for (const name of ['review-mcp.mjs', 'review-jobs.mjs', 'review.mjs', 'state.mjs', 'process.mjs']) {
    const a = await fs.readFile(path.join(repoRoot, 'scripts/shared', name)), b = await fs.readFile(path.join(repoRoot, 'plugins/ai-review/scripts', name));
    if (hash(a) !== hash(b)) throw new Error('Rebuild plugin bundle: ' + name);
  }
  return '5 source hashes match';
});
await check('hook actual subprocess denies mutation in review', async () => {
  const r = await run(process.execPath, [path.join(repoRoot, 'hooks/ai-dev-policy.mjs')], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'echo should-not-run' } }), env: { ...process.env, AI_DEV_REVIEW_DEPTH: '1' } });
  if (r.code !== 0 || JSON.parse(r.stdout).hookSpecificOutput.permissionDecision !== 'deny') throw new Error('Hook denial not observed');
  return 'denied';
});
await check('native execution policy prompts for remote push', async () => {
  const r = await run(executable('codex'), ['execpolicy', 'check', '--rules', path.join(repoRoot, 'config/codex/ai-dev.rules'), '--', 'git', 'push', '--dry-run']);
  if (r.code !== 0 || JSON.parse(r.stdout).decision !== 'prompt') throw new Error('Native push approval rule not applied');
  return 'prompt; no push executed';
});
await check('separate worktrees preserve independent changes', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-dev-worktree-'));
  const main = path.join(dir, 'main'), a = path.join(dir, 'a'), b = path.join(dir, 'b'); await fs.mkdir(main);
  const git = async (cwd, args) => { const r = await run(executable('git'), args, { cwd }); if (r.code !== 0) throw new Error(r.stderr); return r; };
  try {
    await git(main, ['init', '-b', 'fixture']); await fs.writeFile(path.join(main, 'base.txt'), 'base'); await git(main, ['add', '.']);
    await git(main, ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'fixture']);
    await git(main, ['worktree', 'add', '-b', 'codex/a', a]); await git(main, ['worktree', 'add', '-b', 'codex/b', b]);
    await fs.writeFile(path.join(a, 'base.txt'), 'a'); await fs.writeFile(path.join(b, 'base.txt'), 'b');
    if (await fs.readFile(path.join(main, 'base.txt'), 'utf8') !== 'base') throw new Error('Main checkout changed');
    if (await fs.readFile(path.join(a, 'base.txt'), 'utf8') !== 'a' || await fs.readFile(path.join(b, 'base.txt'), 'utf8') !== 'b') throw new Error('Worktree isolation failed');
    return '2 independent branches/worktrees; main unchanged';
  } finally {
    // These are disposable verification fixtures only, not user worktrees.
    if (path.dirname(dir) === os.tmpdir() && path.basename(dir).startsWith('ai-dev-worktree-')) await fs.rm(dir, { recursive: true });
  }
});
await writeJson(path.join(repoRoot, 'docs/verification-results.json'), { date: new Date().toISOString(), results });
for (const r of results) console.log(`${r.status.toUpperCase()} ${r.name}: ${typeof r.detail === 'string' ? r.detail : JSON.stringify(r.detail)}`);
if (results.some(r => r.status === 'failed')) process.exitCode = 1;
