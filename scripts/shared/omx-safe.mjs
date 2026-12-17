#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { repoRoot } from './state.mjs';
import { launchExpert, workerLaunchArgs } from './expert.mjs';
const args = process.argv.slice(2);
if (args.some(a => /^(--yolo|--madmax(?:-spark)?|--dangerously-.*|--hotswap|--spark)$/.test(a.split('=')[0]))) throw new Error('Permission bypass, account rotation and unvalidated model lanes are disabled');
const allowed = new Set(['launch','--version','-v','version','--help','-h','help','doctor','capabilities','list',
  'team','status','cancel','trace','state','notepad','project-memory','code-intel','hud','sidecar']);
if (args.length && !allowed.has(args[0])) throw new Error('Use the scoped Expert launcher or reviewed setup script; alternate launchers and auth integrations are not enabled');
const isTeamStart = args[0] === 'team' && !['status','await','resume','shutdown','api','--help'].includes(args[1]);
if (isTeamStart) {
  const count = /^(\d+)(?::[a-z][a-z0-9-]*)?$/i.exec(args[1] || '');
  if (!count) throw new Error('An explicit worker count is required: omx team 1:executor "task"');
  if (+count[1] < 1 || +count[1] > 4) throw new Error('Expert profile permits at most four team workers');
  if (process.env.AI_DEV_ORCHESTRATOR !== 'omx' || process.env.AI_DEV_NATIVE_ACTIVE === '1' || process.env.OMX_TEAM_WORKER ||
      process.env.AI_DEV_REVIEW_DEPTH && process.env.AI_DEV_REVIEW_DEPTH !== '0')
    throw new Error('Start the exclusive Expert OMX session first; native sessions and team workers cannot start a second orchestrator');
}
if (!args.length || args[0] === 'launch' && !args.includes('--help')) {
  if (args.length > 1) throw new Error('Use Start-Expert or expert.mjs launch for scoped launch options');
  try { const result = await launchExpert({ engine: 'omx', cwd: process.cwd() }); process.exitCode = result.exitCode; }
  catch (e) { console.error(e.message); process.exitCode = 1; }
} else {
const cli = process.platform === 'win32' ? path.join(repoRoot, '.tools/orchestration/node_modules/oh-my-codex/dist/cli/omx.js')
  : path.join(os.homedir(), '.local/share/ai-dev-omx/node_modules/oh-my-codex/dist/cli/omx.js');
const env = { ...process.env, CODEX_HOME: path.join(os.homedir(), '.codex'), OMX_AUTO_UPDATE: '0', DO_NOT_TRACK: '1',
  OMX_TEAM_WORKER_LAUNCH_ARGS: workerLaunchArgs };
const child = spawn(process.execPath, [cli, ...args], { env, stdio: 'inherit', shell: false });
child.on('error', e => { console.error(e.message); process.exitCode = 1; });
child.on('close', code => { process.exitCode = code ?? 1; });
}
