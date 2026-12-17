import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { backup, restore, sealBackup, digestFile, safePath, atomicWrite, credentialPath } from '../scripts/shared/state.mjs';
import { setToml, mergeBlock, mergeHook, deploymentPlan } from '../scripts/shared/config.mjs';
import { assertReviewParent, reviewArgs, preparePacket } from '../scripts/shared/review.mjs';
import { decision } from '../hooks/ai-dev-policy.mjs';
import { executable, run } from '../scripts/shared/process.mjs';

test('TOML merge preserves model, plugins, comments and project overrides; is idempotent', () => {
  const source = '# keep\nmodel = "personal"\nsandbox_mode = "danger-full-access"\n[plugins."email@personal"]\nenabled = true\n';
  const first = setToml(setToml(source, '', 'sandbox_mode', '"workspace-write"'), 'agents', 'max_depth', '1');
  assert.match(first, /model = "personal"/); assert.match(first, /# keep/); assert.match(first, /\[plugins\."email@personal"\]\nenabled = true/);
  assert.equal(setToml(first, 'agents', 'max_depth', '1'), first);
});
test('managed instructions preserve user prose', () => {
  const a = mergeBlock('User rules\n', 'Managed');
  assert.equal(mergeBlock(a, 'Managed'), a);
  assert.match(mergeBlock(a, 'New'), /^User rules/);
  assert.throws(() => mergeBlock('<!-- AI-DEV-ENVIRONMENT:BEGIN -->', 'x'));
});
test('hook merge preserves unrelated handlers and does not duplicate managed hook', () => {
  const d = { hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: 'existing' }] }] }, model: 'personal' };
  const x = mergeHook(mergeHook(d, 'node ai-dev-policy.mjs'), 'node ai-dev-policy.mjs');
  assert.equal(x.hooks.PreToolUse.length, 2); assert.equal(x.model, 'personal');
});
test('restore verifies hash, preserves user changes, and creates rescue backup', async t => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-dev-test-'));
  t.after(() => fs.rm(tmp, { recursive: true }));
  const home = path.join(tmp, 'home'), root = path.join(tmp, 'state');
  await atomicWrite(path.join(home, '.codex/config.toml'), 'original');
  const m = await backup(home, ['.codex/config.toml', '.codex/new.txt'], root);
  await atomicWrite(path.join(home, '.codex/config.toml'), 'installed');
  await atomicWrite(path.join(home, '.codex/new.txt'), 'managed');
  await sealBackup(m, root);
  await atomicWrite(path.join(home, '.codex/config.toml'), 'user-edit');
  await assert.rejects(restore(m.id, { root, apply: true }), /conflict/);
  assert.equal(await fs.readFile(path.join(home, '.codex/config.toml'), 'utf8'), 'user-edit');
  await atomicWrite(path.join(home, '.codex/config.toml'), 'installed');
  const result = await restore(m.id, { root, apply: true });
  assert.ok(result.rescueBackup); assert.equal(await fs.readFile(path.join(home, '.codex/config.toml'), 'utf8'), 'original');
  assert.equal(await digestFile(path.join(home, '.codex/new.txt')), null);
  await atomicWrite(path.join(root, 'backups', m.id, 'files/.codex/config.toml'), 'corrupted');
  await assert.rejects(restore(m.id, { root }), /hash mismatch/);
});
test('path traversal, credentials and symlinks rejected', async t => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-dev-test-'));
  t.after(() => fs.rm(tmp, { recursive: true }));
  assert.throws(() => safePath(tmp, '../escape'));
  await assert.rejects(backup(path.join(tmp, 'home'), ['.codex/auth.json'], path.join(tmp, 'state')), /prohibited/);
  await fs.mkdir(path.join(tmp, 'outside')); await fs.symlink(path.join(tmp, 'outside'), path.join(tmp, 'link'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => safePath(tmp, 'link/file'), /symlink/);
});
test('review recursion, retry limits, API routing and orchestration conflicts rejected', () => {
  assert.throws(() => assertReviewParent({ AI_DEV_REVIEW_DEPTH: '1' }), /Recursive/);
  assert.throws(() => assertReviewParent({}, 3), /two/);
  assert.throws(() => assertReviewParent({ ANTHROPIC_API_KEY: 'fake-test-key' }), /routing/);
  assert.throws(() => assertReviewParent({ AI_DEV_ORCHESTRATOR: 'omx', AI_DEV_NATIVE_ACTIVE: '1' }), /conflict/);
  assert.doesNotThrow(() => assertReviewParent({}, 2));
});
test('review launch removes tools and customization; no permission bypass', () => {
  const a = reviewArgs('claude', {});
  assert.equal(a[a.indexOf('--tools') + 1], ''); assert.ok(a.includes('--safe-mode')); assert.ok(a.includes('--strict-mcp-config'));
  assert.ok(!a.some(s => s.includes('dangerously')));
  const c = reviewArgs('codex', { schemaFile: 'schema', resultFile: 'result', work: 'work' });
  assert.ok(c.includes('--ignore-user-config')); assert.ok(c.includes('read-only')); assert.ok(c.includes('shell_tool'));
});
test('review hooks block shell, edits, MCP and nested agents', () => {
  for (const tool of ['Bash', 'PowerShell', 'Edit', 'Write', 'Agent', 'spawn_agent', 'mcp__claude__review']) {
    assert.equal(decision({ tool_name: tool }, { AI_DEV_REVIEW_DEPTH: '1' }).hookSpecificOutput.permissionDecision, 'deny');
  }
  assert.deepEqual(decision({ tool_name: 'Read' }, { AI_DEV_REVIEW_DEPTH: '1' }), {});
  assert.equal(decision({ tool_name: 'Bash', tool_input: { command: 'claude --dangerously-skip-permissions' } }, {}).hookSpecificOutput.permissionDecision, 'deny');
});
test('packet includes untracked changes and requirements without reading auth/session files', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-dev-packet-'));
  t.after(() => fs.rm(dir, { recursive: true }));
  const g = async args => { const r = await run(executable('git'), args, { cwd: dir }); assert.equal(r.code, 0, r.stderr); };
  await g(['init', '-b', 'test']); await fs.writeFile(path.join(dir, 'x.js'), 'export const x=1;');
  await g(['add', 'x.js']); await g(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'fixture']);
  await fs.writeFile(path.join(dir, 'x.js'), 'export const x=2;');
  await fs.writeFile(path.join(dir, 'new.js'), 'new content');
  const req = path.join(dir, 'requirements.md'), tests = path.join(dir, 'tests.md');
  await fs.writeFile(req, 'original requirement'); await fs.writeFile(tests, 'test passed');
  const p = await preparePacket({ cwd: dir, requirements: req, tests });
  assert.match(p.packet, /original requirement/); assert.match(p.packet, /new content/); assert.match(p.packet, /x=2/);
  await fs.writeFile(path.join(dir, '.env'), 'SECRET=fake');
  await assert.rejects(preparePacket({ cwd: dir, requirements: req, tests }), /secret/);
});
test('deployment preview touches no files and preserves user Claude settings', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-dev-config-'));
  t.after(() => fs.rm(dir, { recursive: true }));
  await atomicWrite(path.join(dir, '.claude/settings.json'), JSON.stringify({ model: 'user-model', theme: 'dark' }));
  const a = await deploymentPlan(dir);
  assert.equal(JSON.parse(a.writes.get('.claude/settings.json')).model, 'user-model');
  await assert.rejects(fs.access(path.join(dir, '.codex/config.toml')));
});
test('restore rejects manifest destination and hash changes', async t => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-dev-manifest-'));
  t.after(() => fs.rm(tmp, { recursive: true }));
  const home = path.join(tmp, 'home'), root = path.join(tmp, 'state');
  await atomicWrite(path.join(home, 'settings.txt'), 'original');
  const m = await backup(home, ['settings.txt'], root);
  m.home = path.join(tmp, 'other');
  await fs.writeFile(path.join(root, 'backups', m.id, 'manifest.json'), JSON.stringify(m));
  await assert.rejects(restore(m.id, { root }), /manifest hash mismatch/);
});
test('rescue backup remains usable after a partially failed restore', async t => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-dev-partial-'));
  t.after(() => fs.rm(tmp, { recursive: true }));
  const home = path.join(tmp, 'home'), root = path.join(tmp, 'state');
  for (const name of ['first.txt', 'second.txt']) await atomicWrite(path.join(home, name), 'original');
  const m = await backup(home, ['first.txt', 'second.txt'], root);
  for (const name of ['first.txt', 'second.txt']) await atomicWrite(path.join(home, name), 'installed');
  await sealBackup(m, root);
  const realRename = fs.rename;
  let fault = true;
  fs.rename = async (from, to) => {
    if (to === path.join(home, 'second.txt') && fault) { fault = false; throw new Error('simulated mid-restore failure'); }
    return realRename(from, to);
  };
  try { await assert.rejects(restore(m.id, { root, apply: true }), /simulated/); }
  finally { fs.rename = realRename; }
  assert.equal(await fs.readFile(path.join(home, 'first.txt'), 'utf8'), 'original');
  const rescue = (await fs.readdir(path.join(root, 'backups'))).find(x => x !== m.id);
  await restore(rescue, { root, apply: true });
  for (const name of ['first.txt', 'second.txt']) assert.equal(await fs.readFile(path.join(home, name), 'utf8'), 'installed');
});
test('credential exclusions cover alternate filenames and key files', () => {
  for (const p of ['credentials.json', '.credentials.json', 'auth.json.old', '.netrc', 'oauth-token.json', 'token.json', 'cookies.sqlite', 'tls/private.pem', 'private.key', 'sessions/log.jsonl']) assert.equal(credentialPath(p), true, p);
  assert.equal(credentialPath('.claude/settings.json'), false);
});
test('review evidence cannot point to a credential file', async () => {
  await assert.rejects(preparePacket({ cwd: process.cwd(), requirements: path.resolve('auth.json'), tests: path.resolve('test-results.md') }), /cannot be used as review evidence/);
});
