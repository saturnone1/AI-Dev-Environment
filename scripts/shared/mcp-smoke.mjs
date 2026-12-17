#!/usr/bin/env node
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import path from 'node:path';
import { stopTree } from './process.mjs';
export async function mcpSmoke(command, args, tool, toolArgs = {}, { timeout = 30000, cwd, verify } = {}) {
  const child = spawn(command, args, { cwd, shell: false, windowsHide: true, detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, DO_NOT_TRACK: '1', CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS: '1', CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS: '1' } });
  let seq = 0, stderr = ''; const pending = new Map();
  child.stdin.on('error', () => {});
  child.stderr.on('data', d => { stderr = (stderr + d).slice(-2000); });
  const lines = readline.createInterface({ input: child.stdout });
  lines.on('line', line => { try { const d = JSON.parse(line); if (pending.has(d.id)) { const { resolve, reject, timer } = pending.get(d.id); pending.delete(d.id); clearTimeout(timer); if (d.error) reject(new Error(d.error.message)); else resolve(d.result); } } catch {} });
  child.on('error', e => { for (const v of pending.values()) { clearTimeout(v.timer); v.reject(e); } pending.clear(); });
  child.on('close', code => { for (const v of pending.values()) { clearTimeout(v.timer); v.reject(new Error('MCP exited ' + code + ': ' + stderr)); } pending.clear(); });
  const request = (method, params) => new Promise((resolve, reject) => {
    const id = ++seq; const timer = setTimeout(() => { pending.delete(id); reject(new Error('MCP timeout: ' + method + ': ' + stderr)); }, timeout);
    pending.set(id, { resolve, reject, timer }); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  try {
    await request('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'ai-dev-verifier', version: '1.0.0' } });
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const list = await request('tools/list', {});
    if (!list.tools.some(t => t.name === tool)) throw new Error('Expected MCP tool absent: ' + tool);
    const result = await request('tools/call', { name: tool, arguments: toolArgs });
    if (result.isError) throw new Error('MCP tool returned error: ' + JSON.stringify(result.content).slice(0, 1500));
    const followUp = verify ? await verify({ request, result, tools: list.tools }) : undefined;
    return { passed: true, toolCount: list.tools.length, tool, result, ...(verify ? { followUp } : {}) };
  } finally { lines.close(); child.stdin.end(); stopTree(child); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  try { console.log(JSON.stringify(await mcpSmoke(process.execPath, [path.join(import.meta.dirname, 'review-mcp.mjs')], 'review_policy'), null, 2)); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
