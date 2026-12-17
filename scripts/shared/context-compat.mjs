#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { repoRoot, backup, sealBackup } from './state.mjs';

// Context Mode 2.2.7 ships Gemini's default hook path alongside an explicit
// Claude hook path. Claude auto-discovers the default too, rejecting its events.
export function isGeminiDefault(data) {
  const keys = Object.keys(data.hooks || {});
  return keys.length === 4 && keys.every(k => ['AfterTool', 'BeforeAgent', 'BeforeTool', 'PreCompress'].includes(k)) &&
    keys.every(k => data.hooks[k].length > 0 && data.hooks[k].every(g => g.hooks?.length > 0 &&
      g.hooks.every(h => h.type === 'command' && h.command?.endsWith('--agent gemini'))));
}
export async function contextCompat({ home = os.homedir(), source = path.join(repoRoot, '.tools/context/node_modules/context-mode') } = {}) {
  const roots = [source, path.join(home, '.claude/plugins/cache/context-mode/context-mode/2.2.7')];
  const edits = [];
  for (const root of roots) {
    const file = path.join(root, 'hooks/hooks.json');
    const body = await fs.readFile(file, 'utf8').catch(e => { if (e.code === 'ENOENT') return null; throw e; });
    if (body === null) continue;
    if (!isGeminiDefault(JSON.parse(body))) throw new Error('Unrecognized default hooks; refusing to modify: ' + file);
    const manifest = JSON.parse(await fs.readFile(path.join(root, '.claude-plugin/plugin.json'), 'utf8'));
    if (manifest.version !== '2.2.7' || manifest.hooks !== './hooks/claude-code.json') throw new Error('Unrecognized plugin version or Claude hook path');
    await fs.access(path.join(root, 'hooks/claude-code.json'));
    const disabled = path.join(root, 'hooks/gemini-default.json.disabled');
    try { await fs.access(disabled); throw new Error('Compatibility backup already exists; inspect manually'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    edits.push({ file, disabled });
  }
  if (!edits.length) return { alreadyCompatible: true };
  const b = await backup(home, edits.flatMap(e => [e.file, e.disabled]).map(p => path.relative(home, p)));
  try { for (const e of edits) await fs.rename(e.file, e.disabled); }
  finally { await sealBackup(b); }
  return { patched: edits.length, backupId: b.id, preservedClaudeHooks: true };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(await contextCompat())); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
