#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { parseArgs } from 'node:util';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { repoRoot, stateRoot, safePath, backup, sealBackup, atomicWrite, readJson, writeJson, digestFile, inside } from './state.mjs';
import { setToml } from './config.mjs';
import { run, executable, subscriptionEnv } from './process.mjs';
import { prepareOmxSession } from './omx-session.mjs';

export const qualitySkills = ['brainstorming', 'writing-plans', 'test-driven-development',
  'systematic-debugging', 'verification-before-completion', 'using-git-worktrees'];
// OMX's worker parser recognizes --model, but does not consume the -m alias.
export const workerLaunchArgs = '--model gpt-5.6-sol -s workspace-write -a on-request -c agents.enabled=false -c features.multi_agent=false -c features.multi_agent_v2=false';
export function validateOwners({ engine = 'native', output = 'context', nativeActive = false, omxActive = false } = {}) {
  if (!['native', 'omx'].includes(engine)) throw new Error('Unknown orchestrator');
  if (!['context', 'rtk', 'raw'].includes(output)) throw new Error('Exactly one output owner is required');
  if (nativeActive && omxActive || engine === 'omx' && nativeActive || engine === 'native' && omxActive) throw new Error('Native/OMX orchestration conflict');
  return { engine, output };
}
export function duplicateServers(servers) {
  const seen = new Map(), duplicates = [];
  for (const [name, value] of Object.entries(servers)) {
    if (value.enabled === false) continue;
    const key = value.url ? value.url.replace(/\/$/, '') : JSON.stringify([String(value.command || '').replaceAll('\\', '/').toLowerCase(), value.args || []]);
    if (seen.has(key)) duplicates.push([seen.get(key), name]); else seen.set(key, name);
  }
  return duplicates;
}
export async function workspaceLock(workspace, engine, root = stateRoot()) {
  const real = await fs.realpath(workspace);
  const key = createHash('sha256').update(process.platform === 'win32' ? real.toLowerCase() : real).digest('hex');
  const dir = path.join(root, 'workspace-locks'); await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const p = path.join(dir, key + '.json'), token = randomUUID();
  let handle;
  try { handle = await fs.open(p, 'wx', 0o600); }
  catch (e) {
    if (e.code !== 'EEXIST') throw e;
    const current = await readJson(p);
    try { process.kill(current.pid, 0); throw new Error('Workspace already owned by ' + current.engine + ' (PID ' + current.pid + '). Wait for the previous launch to exit; concurrent controllers are blocked.'); }
    catch (error) {
      if (error.code !== 'ESRCH') throw error;
      await fs.rename(p, p + '.stale-' + randomUUID()); handle = await fs.open(p, 'wx', 0o600);
    }
  }
  await handle.writeFile(JSON.stringify({ pid: process.pid, workspace: real, engine, token })); await handle.close();
  return async () => { if ((await readJson(p)).token === token) await fs.unlink(p); };
}
export async function buildQualityBundle() {
  const dest = path.join(repoRoot, 'plugins/expert-workflows');
  await fs.mkdir(path.join(dest, 'skills'), { recursive: true });
  for (const name of qualitySkills) {
    await fs.cp(path.join(repoRoot, '.tools/upstream/superpowers/skills', name), path.join(dest, 'references/superpowers', name), { recursive: true });
    const obsolete = path.resolve(dest, 'skills', name);
    if (!inside(dest, obsolete)) throw new Error('Invalid generated skill path');
    await fs.rm(obsolete, { recursive: true, force: true });
  }
  await atomicWrite(path.join(dest, 'skills/expert-engineering/SKILL.md'), '---\nname: expert-engineering\ndescription: Apply installed Superpowers planning, TDD, debugging, verification and worktree procedures.\n---\n\nLoad only the relevant procedure below. OpenSpec owns requirements; ai-dev-mode owns mode selection; the selected Native/OMX engine alone owns orchestration; ai-cross-review alone owns independent reviews. Do not start a second dispatcher, review loop or browser companion.\n\n' + qualitySkills.map(n => `- ${n}: [procedure](../../references/superpowers/${n}/SKILL.md)`).join('\n') + '\n');
  await fs.copyFile(path.join(repoRoot, '.tools/upstream/superpowers/LICENSE'), path.join(dest, 'UPSTREAM-LICENSE'));
  await writeJson(path.join(dest, 'upstream.json'), { project: 'obra/superpowers', version: '7.0.2', commit: '22f0b463e7a5e579904dd6211a520321035526f7', installedSkills: qualitySkills,
    adaptation: 'Unmodified procedure directories behind one lazy skill gateway; no startup hook, using-superpowers loader, parallel dispatcher or second reviewer.' });
  return { plugin: 'expert-workflows', procedures: qualitySkills };
}
export async function configureExpert({ home = os.homedir(), apply = false } = {}) {
  const configPath = safePath(home, '.codex/config.toml');
  let config = await fs.readFile(configPath, 'utf8');
  const writes = new Map();
  // No auto-approve, hook-trust writes, auth overrides, or unsupported fields.
  const context = path.join(repoRoot, '.tools/context/node_modules/context-mode/server.mjs');
  const serena = path.join(repoRoot, '.tools/upstream/serena/.venv', process.platform === 'win32' ? 'Scripts/serena.exe' : 'bin/serena');
  for (const p of [context, serena]) await fs.access(p);
  const servers = {
    'context-mode': { command: process.execPath, args: [context, '--agent', 'codex'], enabled: true },
    serena: { command: serena, args: ['start-mcp-server', '--context', 'codex', '--project-from-cwd', '--enable-web-dashboard', 'False', '--enable-gui-log-window', 'False', '--open-web-dashboard', 'False'], enabled: true },
    context7: { url: 'https://mcp.context7.com/mcp', enabled: true }
  };
  for (const [name, server] of Object.entries(servers)) for (const [key, value] of Object.entries(server)) config = setToml(config, `mcp_servers.${name}`, key, JSON.stringify(value));
  // Remove the value introduced by this migration; cap only Expert sessions.
  config = config.replace(/^tool_output_token_limit = 3000\r?\n/m, '');
  writes.set('.codex/config.toml', config);
  const python = executable(process.platform === 'win32' ? 'python' : 'python3');
  const parse = await run(python, ['-c', 'import tomllib,json,sys;d=tomllib.loads(sys.stdin.read());print(json.dumps({"servers":d.get("mcp_servers",{}),"plugins":list(d.get("plugins",{}))}))'], { input: config });
  if (parse.code !== 0) throw new Error('Expert TOML invalid');
  const data = JSON.parse(parse.stdout), dup = duplicateServers(data.servers);
  if (dup.length) throw new Error('Duplicate MCP registration: ' + JSON.stringify(dup));
  let overlay = '# CLI-only overlay. Desktop model/apps preferences remain global.\nmodel = "gpt-5.6-sol"\ntool_output_token_limit = 3000\n';
  const keep = new Set(['ai-review@ai-dev-environment', 'expert-workflows@ai-dev-environment']);
  for (const id of data.plugins) if (!keep.has(id)) overlay += `\n[plugins.${JSON.stringify(id)}]\nenabled = false\n`;
  for (const [id, server] of Object.entries(data.servers)) {
    overlay += `\n[mcp_servers.${JSON.stringify(id)}]\n`;
    // Profiles parse each MCP entry independently; even disabled entries need
    // a transport. Do not duplicate credential-bearing env/header fields.
    for (const key of ['command', 'args', 'url']) if (server[key] !== undefined) overlay += `${key} = ${JSON.stringify(server[key])}\n`;
    overlay += `enabled = ${Object.hasOwn(servers, id) ? 'true' : 'false'}\n`;
  }
  writes.set('.codex/expert.config.toml', overlay);
  writes.set('.codex/expert-quick.config.toml', overlay.replace(/^enabled = true$/gm, 'enabled = false'));
  const shim = path.join(repoRoot, 'scripts/shared/omx-safe.mjs');
  if (process.platform === 'win32') {
    writes.set('.local/bin/omx.ps1', `& '${process.execPath.replaceAll("'", "''")}' '${shim.replaceAll("'", "''")}' @args\nexit $LASTEXITCODE\n`);
    writes.set('.local/bin/rtk.ps1', `& '${process.execPath.replaceAll("'", "''")}' '${path.join(repoRoot, 'scripts/shared/tool.mjs').replaceAll("'", "''")}' rtk @args\nexit $LASTEXITCODE\n`);
  }
  const paths = [...writes.keys()];
  if (!apply) return { preview: true, files: paths, servers: Object.keys(servers), duplicateMcp: dup };
  const b = await backup(home, paths);
  try { for (const [rel, body] of writes) await atomicWrite(safePath(home, rel), body); }
  finally { await sealBackup(b); }
  return { configured: true, backupId: b.id, servers: Object.keys(servers), duplicateMcp: dup };
}
export async function launchExpert({ cwd, engine = 'native', prompt, preview = false, mode = 'Standard' } = {}) {
  if (process.env.AI_DEV_REVIEW_DEPTH && process.env.AI_DEV_REVIEW_DEPTH !== '0') throw new Error('Review children cannot start an expert session');
  validateOwners({ engine, nativeActive: process.env.AI_DEV_NATIVE_ACTIVE === '1', omxActive: process.env.AI_DEV_ORCHESTRATOR === 'omx' });
  cwd = path.resolve(cwd || process.cwd());
  if (!['Quick','Standard','Deep','Autonomous'].includes(mode)) throw new Error('Unknown development mode');
  if (engine === 'omx' && process.platform === 'win32') throw new Error('OMX team runtime is configured in Ubuntu WSL. Use Start-Expert.ps1 -Engine omx -Project /home/taewon/source/repos/PROJECT');
  const codex = executable('codex');
  const args = ['-C', cwd, '-a', 'on-request', '-s', 'workspace-write', '-c', `model_reasoning_effort="${mode === 'Quick' ? 'medium' : 'high'}"`];
  args.push('-p', mode === 'Quick' ? 'expert-quick' : 'expert');
  if (engine === 'omx') args.push('-c', 'agents.enabled=false', '-c', 'features.multi_agent=false', '-c', 'features.multi_agent_v2=false');
  args.push(`Use ai-dev-mode in ${mode} mode.${prompt ? '\n' + prompt : ''}`);
  const omx = path.join(os.homedir(), '.local/share/ai-dev-omx/node_modules/oh-my-codex/dist/cli/omx.js');
  const spec = engine === 'native' ? [codex, args] : [process.execPath, [omx, 'launch', '--tmux', ...args]];
  if (preview) return { engine, command: spec[0], args: spec[1], workspace: cwd };
  const release = await workspaceLock(cwd, engine);
  try {
    if (engine === 'omx') {
      const state = await prepareOmxSession(cwd);
      if (state.recovered) console.log('Archived verified-dead OMX session pointer: ' + state.archive);
    }
    const { spawn } = await import('node:child_process');
    const env = subscriptionEnv({ AI_DEV_ORCHESTRATOR: engine, AI_DEV_NATIVE_ACTIVE: engine === 'native' ? '1' : '0',
      CODEX_HOME: path.join(os.homedir(), '.codex'), OMX_AUTO_UPDATE: '0', OMX_TEAM_WORKER_LAUNCH_ARGS: workerLaunchArgs, DO_NOT_TRACK: '1', OPENSPEC_TELEMETRY: '0' });
    const child = spawn(spec[0], spec[1], { cwd, env, stdio: 'inherit', shell: false });
    return await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', code => resolve({ exitCode: code })); });
  } finally { await release(); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { apply: { type: 'boolean' }, cwd: { type: 'string' }, engine: { type: 'string' }, prompt: { type: 'string' }, preview: { type: 'boolean' }, mode: { type: 'string' } } });
    const command = positionals[0];
    const result = command === 'configure' ? await configureExpert(values) : command === 'build' ? await buildQualityBundle()
      : command === 'launch' ? await launchExpert(values) : { commands: ['configure [--apply]', 'build', 'launch --cwd DIR --engine native|omx [--preview]'] };
    console.log(JSON.stringify(result, null, 2));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
