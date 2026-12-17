#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';

export async function loadOmxSessionApi() {
  const root = path.join(os.homedir(), '.local/share/ai-dev-omx/node_modules/oh-my-codex');
  const pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json')));
  if (pkg.version !== '0.22.35') throw new Error('Unexpected OMX version; session recovery refused');
  return import(pathToFileURL(path.join(root, 'dist/hooks/session.js')));
}

export async function prepareOmxSession(cwd, api) {
  api ||= await loadOmxSessionApi();
  const context = api.resolveSessionPointerContext(cwd);
  const pointer = await api.readSessionPointer(context);
  if (pointer.status === 'absent') return { ready: true, recovered: false };
  // Do not delete uncertain, live, reused, foreign or malformed state. The
  // upstream recovery transaction rechecks liveness, authority and exact bytes.
  if (pointer.status !== 'stale-dead') throw new Error(`OMX session pointer is ${pointer.status}; preserved. Run omx doctor before starting another controller.`);
  const recovery = await api.recoverDeadSessionPointer(cwd);
  if (!recovery.recovered || recovery.status !== 'recovered') throw new Error(`OMX pointer recovery refused (${recovery.status}): ${recovery.reason}`);
  const after = await api.readSessionPointer(context);
  if (after.status !== 'absent') throw new Error('OMX pointer changed after recovery; launch stopped');
  return { ready: true, recovered: true, archive: recovery.quarantinePath };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(await prepareOmxSession(path.resolve(process.argv[2] || process.cwd())), null, 2)); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
