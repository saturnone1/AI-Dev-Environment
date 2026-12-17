import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { run, subscriptionEnv } from '../scripts/shared/process.mjs';
import { repoRoot } from '../scripts/shared/state.mjs';

test('profile switching preserves unrelated servers and turns off only owned entries', async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-dev-profiles-'));
  t.after(() => fs.rm(temp, { recursive: true }));
  const project = path.join(temp, 'project'); await fs.mkdir(path.join(project, '.codex'), { recursive: true });
  await fs.writeFile(path.join(project, '.codex/config.toml'), '[mcp_servers.personal]\ncommand = "personal"\n');
  await fs.writeFile(path.join(project, '.mcp.json'), '{"mcpServers":{"personal":{"command":"personal"}}}');
  const invoke = async profile => {
    const r = await run(process.execPath, [path.join(repoRoot, 'scripts/shared/profile.mjs'), '--profile', profile, '--cwd', project, '--apply'],
      { env: { ...process.env, AI_DEV_STATE_ROOT: path.join(temp, 'state') } });
    assert.equal(r.code, 0, r.stderr);
  };
  await invoke('docs');
  let d = JSON.parse(await fs.readFile(path.join(project, '.mcp.json'), 'utf8'));
  assert.ok(d.mcpServers.ai_dev_context7); assert.ok(d.mcpServers.personal);
  await invoke('off');
  d = JSON.parse(await fs.readFile(path.join(project, '.mcp.json'), 'utf8'));
  assert.deepEqual(Object.keys(d.mcpServers), ['personal']);
  assert.match(await fs.readFile(path.join(project, '.codex/config.toml'), 'utf8'), /mcp_servers.personal/);
});
test('independent CLI environment keeps sandbox policy and removes desktop routing', () => {
  const env = subscriptionEnv({ CODEX_PERMISSION_PROFILE: ':workspace', CODEX_APP_TOOLS_PIPE_PATH: 'fake-test-pipe', OPENAI_API_KEY: 'fake-test-key' });
  assert.equal(env.CODEX_PERMISSION_PROFILE, ':workspace'); assert.equal(env.CODEX_APP_TOOLS_PIPE_PATH, undefined); assert.equal(env.OPENAI_API_KEY, undefined);
});
