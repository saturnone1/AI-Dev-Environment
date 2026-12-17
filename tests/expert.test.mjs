import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { validateOwners, duplicateServers, workspaceLock, qualitySkills, workerLaunchArgs } from '../scripts/shared/expert.mjs';
import { pathToFileURL } from 'node:url';
import { isGeminiDefault } from '../scripts/shared/context-compat.mjs';
import { spawnSync } from 'node:child_process';
import { prepareOmxSession } from '../scripts/shared/omx-session.mjs';

test('OMX preflight preserves live, uncertain and foreign pointers; archives only verified dead state', async () => {
  let recovered = 0, status = 'identity-indeterminate';
  const api = {
    resolveSessionPointerContext: cwd => ({ cwd }),
    readSessionPointer: async () => ({ status }),
    recoverDeadSessionPointer: async () => { recovered++; status = 'absent'; return { recovered: true, status: 'recovered', quarantinePath: '/archive/session.json' }; }
  };
  for (const s of ['usable','identity-indeterminate','foreign-cwd','malformed']) {
    status = s; await assert.rejects(prepareOmxSession('/workspace',api), /preserved/);
  }
  assert.equal(recovered,0);
  status = 'stale-dead'; const result = await prepareOmxSession('/workspace',api);
  assert.equal(recovered,1); assert.equal(result.archive,'/archive/session.json');
  assert.equal((await prepareOmxSession('/workspace',api)).recovered,false);
});

test('OMX recovery refusal or a concurrent replacement prevents launching', async () => {
  const api = { resolveSessionPointerContext: () => ({}), readSessionPointer: async () => ({status:'stale-dead'}),
    recoverDeadSessionPointer: async () => ({ recovered:false,status:'reused',reason:'PID reused' }) };
  await assert.rejects(prepareOmxSession('/workspace',api), /reused/);
  api.recoverDeadSessionPointer = async () => ({ recovered:true,status:'recovered' });
  await assert.rejects(prepareOmxSession('/workspace',api), /changed after recovery/);
});

test('installed OMX parser selects exactly one subscription-compatible worker model', async t => {
  const root = process.platform === 'win32' ? path.resolve(import.meta.dirname, '../.tools/orchestration') : path.join(os.homedir(), '.local/share/ai-dev-omx');
  const file = path.join(root, 'node_modules/oh-my-codex/dist/team/model-contract.js');
  try { await fs.access(file); } catch(e) { if(e.code === 'ENOENT') { t.skip('Pinned OMX not installed'); return; } throw e; }
  const { resolveTeamWorkerLaunchArgs } = await import(pathToFileURL(file));
  const args = resolveTeamWorkerLaunchArgs({ existingRaw: workerLaunchArgs, fallbackModel: 'gpt-6.2-sol', honorRoleModel: true });
  assert.equal(args.filter(x => x === '--model').length, 1);
  assert.equal(args[args.indexOf('--model') + 1], 'gpt-5.6-sol');
  assert.ok(!args.includes('-m'));
  assert.equal(args[args.indexOf('--ask-for-approval') + 1], 'on-request');
  assert.equal(args[args.indexOf('--sandbox') + 1], 'workspace-write');
});

test('OMX entrypoint rejects excessive workers and unselected or nested controllers before spawning', () => {
  const cli = path.resolve(import.meta.dirname, '../scripts/shared/omx-safe.mjs');
  for (const [args, env, marker] of [
    [['team','5:executor','test'], {}, 'at most four'],
    [['team','5','test'], {}, 'at most four'],
    [['team','test'], {}, 'explicit worker count'],
    [['team','1:executor','test'], { AI_DEV_ORCHESTRATOR: 'native' }, 'exclusive Expert OMX'],
    [['team','1:executor','test'], { AI_DEV_ORCHESTRATOR: 'omx', AI_DEV_REVIEW_DEPTH: '1' }, 'exclusive Expert OMX'],
    [['--yolo'], {}, 'Permission bypass'],
    [['launch','--yolo=true'], {}, 'Permission bypass'],
    [['exec','test'], {}, 'alternate launchers']
  ]) {
    const result = spawnSync(process.execPath, [cli,...args], { env: { ...process.env,...env }, encoding: 'utf8' });
    assert.notEqual(result.status, 0); assert.ok(result.stderr.includes(marker));
  }
});

test('Claude compatibility repair accepts only the known Gemini event set', () => {
  const hook = [{ hooks: [{ type: 'command', command: 'node hook.mjs --agent gemini' }] }];
  const hooks = Object.fromEntries(['AfterTool','BeforeAgent','BeforeTool','PreCompress'].map(k => [k, hook]));
  assert.equal(isGeminiDefault({ hooks }), true);
  assert.equal(isGeminiDefault({ hooks: { ...hooks, PreToolUse: hook } }), false);
  assert.equal(isGeminiDefault({ hooks: { ...hooks, AfterTool: [{ hooks: [{ type: 'command', command: 'node user-hook.mjs' }] }] } }), false);
});

test('expert permits one orchestrator and one output owner', () => {
  assert.throws(() => validateOwners({ engine: 'omx', nativeActive: true }), /conflict/);
  assert.throws(() => validateOwners({ engine: 'native', omxActive: true }), /conflict/);
  assert.throws(() => validateOwners({ output: 'rtk+context' }), /one output owner/);
  assert.deepEqual(validateOwners({ engine: 'omx', output: 'context' }), { engine: 'omx', output: 'context' });
});
test('duplicate MCP aliases are detected without rejecting disabled alternatives', () => {
  assert.equal(duplicateServers({ a: { command: 'node', args: ['server.mjs'] }, b: { command: 'node', args: ['server.mjs'] } }).length, 1);
  assert.equal(duplicateServers({ a: { url: 'https://example.invalid/mcp/' }, b: { url: 'https://example.invalid/mcp', enabled: false } }).length, 0);
});
test('workspace lock prevents a second controller and releases cleanly', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'expert-lock-'));
  t.after(() => fs.rm(dir, { recursive: true }));
  const project = path.join(dir, 'project'); await fs.mkdir(project);
  const release = await workspaceLock(project, 'native', path.join(dir, 'state'));
  await assert.rejects(workspaceLock(project, 'omx', path.join(dir, 'state')), /already owned/);
  await release(); const release2 = await workspaceLock(project, 'omx', path.join(dir, 'state')); await release2();
});
test('quality bundle has no competing dispatcher or reviewer', () => {
  for (const name of ['subagent-driven-development', 'dispatching-parallel-agents', 'using-superpowers', 'requesting-code-review']) assert.ok(!qualitySkills.includes(name));
  assert.ok(qualitySkills.includes('test-driven-development')); assert.ok(qualitySkills.includes('systematic-debugging'));
});
