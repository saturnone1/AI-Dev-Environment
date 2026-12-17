#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { parseArgs } from 'node:util';
import { repoRoot, backup, sealBackup, safePath, atomicWrite, readJson } from './state.mjs';
import { toolCommand } from './tool.mjs';
import { run, executable } from './process.mjs';
const { values } = parseArgs({ options: { profile: { type: 'string', default: 'off' }, cwd: { type: 'string' }, apply: { type: 'boolean' } } });
const supported = ['off', 'semantic', 'context', 'docs', 'web', 'web-debug'];
if (!supported.includes(values.profile)) throw new Error('Unsupported profile: ' + supported.join(', '));
const servers = {};
if (values.profile === 'docs') servers.ai_dev_context7 = { type: 'http', url: 'https://mcp.context7.com/mcp' };
else if (values.profile !== 'off') {
  let cmd;
  if (values.profile === 'semantic') cmd = [path.join(repoRoot, '.tools/upstream/serena/.venv', process.platform === 'win32' ? 'Scripts/serena.exe' : 'bin/serena'),
    ['start-mcp-server', '--context', 'codex', '--project', path.resolve(values.cwd || process.cwd()), '--enable-web-dashboard', 'False', '--enable-gui-log-window', 'False', '--open-web-dashboard', 'False']];
  if (values.profile === 'context') cmd = await toolCommand('context-mode', ['server', '--agent', 'codex']);
  if (values.profile === 'web') cmd = await toolCommand('playwright', ['--browser', 'chrome', '--isolated']);
  if (values.profile === 'web-debug') cmd = await toolCommand('devtools', ['--isolated', '--no-usage-statistics', '--no-performance-crux']);
  servers['ai_dev_' + values.profile.replace('-', '_')] = { command: cmd[0], args: cmd[1],
    env: { DO_NOT_TRACK: '1', CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS: '1', CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS: '1' } };
}
const target = path.resolve(values.cwd || process.cwd());
// Do not start a second instance of a capability now owned globally by Expert.
const globalConfig = await fs.readFile(path.join(os.homedir(), '.codex/config.toml'), 'utf8').catch(() => '');
const canonical = { semantic: 'serena', context: 'context-mode', docs: 'context7' }[values.profile];
let alreadyGlobal = false;
if (canonical && globalConfig) {
  const parsed = await run(executable(process.platform === 'win32' ? 'python' : 'python3'),
    ['-c', 'import tomllib,sys; s=tomllib.loads(sys.stdin.read()).get("mcp_servers",{}).get(sys.argv[1],{}); print("yes" if s and s.get("enabled",True) else "no")', canonical], { input: globalConfig });
  if (parsed.code !== 0) throw new Error('Cannot safely determine global MCP ownership: invalid TOML');
  alreadyGlobal = parsed.stdout.trim() === 'yes';
}
const codexServers = alreadyGlobal ? {} : servers;
const claudeSettings = await readJson(path.join(os.homedir(), '.claude/settings.json')).catch(() => ({}));
const claudeServers = values.profile === 'context' && claudeSettings.enabledPlugins?.['context-mode@context-mode'] ? {} : servers;
const codexPath = safePath(target, '.codex/config.toml'), claudePath = safePath(target, '.mcp.json');
let oldCodex = await fs.readFile(codexPath, 'utf8').catch(e => { if (e.code === 'ENOENT') return ''; throw e; });
const oldClaude = await readJson(claudePath).catch(e => { if (e.code === 'ENOENT') return {}; throw e; });
// Only remove tables owned by this renderer, retaining every unrelated section.
let removing = false;
let nextCodex = oldCodex.split(/\r?\n/).filter(line => {
  if (/^\s*\[/.test(line)) removing = /^\s*\[mcp_servers\.ai_dev_/.test(line);
  return !removing;
}).join('\n').trimEnd();
oldClaude.mcpServers ||= {};
for (const name of Object.keys(oldClaude.mcpServers)) if (name.startsWith('ai_dev_')) delete oldClaude.mcpServers[name];
for (const [name, config] of Object.entries(claudeServers)) oldClaude.mcpServers[name] = config;
for (const [name, config] of Object.entries(codexServers)) {
  nextCodex += `\n\n[mcp_servers.${name}]\n`;
  for (const [key, value] of Object.entries(config)) {
    if (key === 'type') continue;
    if (key === 'env') nextCodex += `[mcp_servers.${name}.env]\n` + Object.entries(value).map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join('\n') + '\n';
    else nextCodex += `${key} = ${JSON.stringify(value)}\n`;
  }
}
if (!values.apply) console.log(JSON.stringify({ preview: true, target, profile: values.profile, codexServers, claudeServers, reusesGlobalCodexCapability: !!alreadyGlobal, note: 'Project trust and tool approval still apply. off removes only renderer-owned registrations.' }, null, 2));
else {
  const b = await backup(target, ['.codex/config.toml', '.mcp.json']);
  await atomicWrite(codexPath, nextCodex.trim() + '\n'); await atomicWrite(claudePath, JSON.stringify(oldClaude, null, 2) + '\n'); await sealBackup(b);
  console.log(JSON.stringify({ applied: true, profile: values.profile, backupId: b.id, serverNames: Object.keys(servers) }, null, 2));
}
