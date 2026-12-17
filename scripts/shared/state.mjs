import fs from 'node:fs/promises';
import { existsSync, lstatSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { run } from './process.mjs';

export const repoRoot = path.resolve(import.meta.dirname, '../..');
export const hash = data => createHash('sha256').update(data).digest('hex');
export const readJson = async p => JSON.parse(await fs.readFile(p, 'utf8'));
export const writeJson = async (p, d) => atomicWrite(p, JSON.stringify(d, null, 2) + '\n');
export function stateRoot() {
  return process.env.AI_DEV_STATE_ROOT || (process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA || os.homedir(), 'AI-Dev-Environment')
    : path.join(os.homedir(), '.local/state/ai-dev-environment'));
}
export function inside(root, target) {
  const rel = path.relative(path.resolve(root), path.resolve(target));
  return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
}
export function safePath(root, rel) {
  if (path.isAbsolute(rel) || !inside(root, path.join(root, rel))) throw new Error('Path escapes managed root');
  const target = path.join(root, rel);
  for (let p = target; inside(root, p); p = path.dirname(p)) {
    if (existsSync(p) && lstatSync(p).isSymbolicLink()) throw new Error('Refusing symlink/reparse managed path: ' + p);
    if (p === path.resolve(root)) break;
  }
  return target;
}
export async function atomicWrite(p, value) {
  await fs.mkdir(path.dirname(p), { recursive: true, mode: 0o700 });
  const tmp = p + '.' + randomUUID() + '.tmp';
  await fs.writeFile(tmp, value, { mode: 0o600 });
  await fs.rename(tmp, p);
}
export async function secureDirectory(p) {
  await fs.mkdir(p, { recursive: true, mode: 0o700 });
  if (process.platform === 'win32') {
    const user = [process.env.USERDOMAIN, process.env.USERNAME].filter(Boolean).join('\\');
    const r = await run('icacls.exe', [p, '/inheritance:r', '/grant:r', user + ':(OI)(CI)F']);
    if (r.code !== 0) throw new Error('Cannot restrict backup ACL: ' + r.stderr);
  } else await fs.chmod(p, 0o700);
}
export async function digestFile(p) {
  try { return hash(await fs.readFile(p)); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
export function credentialPath(rel) {
  const parts = rel.replaceAll('\\', '/').split('/');
  return parts.some(p => /^(?:sessions?|secrets)$/i.test(p)) || parts.some(p =>
    /^(?:\.?credentials(?:[.-]|$)|auth(?:[.-]|$)|\.netrc$|(?:tokens?|oauth|cookies)(?:[._-]|$)|history\.jsonl$)/i.test(p)
    || /\.(?:pem|key|pfx|p12)(?:[.-]|$)/i.test(p));
}
function validateManifest(m, id, root, expectedHome) {
  if (m.version !== 1 || m.id !== id || !path.isAbsolute(m.home) || !Array.isArray(m.entries)) throw new Error('Invalid backup manifest');
  if (path.resolve(m.home) === path.parse(path.resolve(m.home)).root || inside(repoRoot, root) || inside(root, m.home)) throw new Error('Invalid backup home/root boundary');
  if (expectedHome && path.resolve(expectedHome) !== path.resolve(m.home)) throw new Error('Backup home mismatch');
  for (const e of m.entries) {
    if (typeof e.path !== 'string' || credentialPath(e.path)) throw new Error('Credential/session backup prohibited');
    safePath(m.home, e.path);
    for (const k of ['before', 'after']) if (e[k] !== null && !/^[a-f0-9]{64}$/.test(e[k])) throw new Error('Invalid backup file hash');
  }
}
async function saveManifest(m, root) {
  const body = JSON.stringify(m, null, 2) + '\n';
  await atomicWrite(path.join(root, 'backups', m.id, 'manifest.json'), body);
  await writeJson(path.join(root, 'manifest-index', m.id + '.json'), { home: m.home, sha256: hash(body) });
}
export async function indexLegacyBackup(id, { home, root = stateRoot() } = {}) {
  if (!home || !/^[\w.-]+$/.test(id)) throw new Error('Explicit --home and valid backup ID required');
  const dir = safePath(path.join(root, 'backups'), id), m = await readJson(path.join(dir, 'manifest.json'));
  validateManifest(m, id, root, home);
  for (const e of m.entries) if (e.before !== null && await digestFile(safePath(path.join(dir, 'files'), e.path)) !== e.before) throw new Error('Backup hash mismatch: ' + e.path);
  await saveManifest(m, root); return { indexed: id, home: m.home };
}
export async function backup(home, paths, root = stateRoot()) {
  home = path.resolve(home);
  if (inside(repoRoot, root) || inside(root, home)) throw new Error('Backups must be outside repository and cannot contain home');
  await secureDirectory(root);
  const id = new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 8);
  const dir = path.join(root, 'backups', id);
  await secureDirectory(dir);
  const entries = [];
  for (const rel of [...new Set(paths)]) {
    if (credentialPath(rel)) throw new Error('Credential/session backup prohibited');
    const source = safePath(home, rel);
    const before = await digestFile(source);
    if (before !== null) {
      const dest = safePath(path.join(dir, 'files'), rel);
      await atomicWrite(dest, await fs.readFile(source));
    }
    entries.push({ path: rel, before, after: before });
  }
  const manifest = { version: 1, id, home, createdAt: new Date().toISOString(), entries };
  validateManifest(manifest, id, root, home);
  await saveManifest(manifest, root);
  return manifest;
}
export async function sealBackup(manifest, root = stateRoot()) {
  for (const e of manifest.entries) e.after = await digestFile(safePath(manifest.home, e.path));
  await saveManifest(manifest, root);
}
export async function restore(id, { root = stateRoot(), apply = false, home } = {}) {
  if (!/^[\w.-]+$/.test(id)) throw new Error('Invalid backup ID');
  const dir = safePath(path.join(root, 'backups'), id);
  const body = await fs.readFile(path.join(dir, 'manifest.json'), 'utf8');
  const index = await readJson(safePath(path.join(root, 'manifest-index'), id + '.json')).catch(() => { throw new Error('Backup is not indexed; use index-backup --id ID --home EXPECTED_HOME after inspecting the legacy backup'); });
  if (hash(body) !== index.sha256) throw new Error('Backup manifest hash mismatch');
  const m = JSON.parse(body);
  validateManifest(m, id, root, home || index.home);
  const plan = [];
  for (const e of m.entries) {
    const p = safePath(m.home, e.path), current = await digestFile(p);
    if (e.before !== null && await digestFile(safePath(path.join(dir, 'files'), e.path)) !== e.before) throw new Error('Backup hash mismatch: ' + e.path);
    if (current !== e.before && current !== e.after) throw new Error('User changes conflict: ' + e.path);
    plan.push({ path: e.path, action: current === e.before ? 'unchanged' : e.before === null ? 'remove-managed-file' : 'restore' });
  }
  if (!apply) return { id, apply: false, plan };
  const rescue = await backup(m.home, m.entries.map(e => e.path), root);
  // Persist both valid states BEFORE any destination write. If restore fails
  // halfway, the rescue accepts changed and unchanged files for recovery.
  for (const e of rescue.entries) e.after = m.entries.find(source => source.path === e.path).before;
  await saveManifest(rescue, root);
  for (const e of m.entries) {
    const p = safePath(m.home, e.path);
    if (e.before === null) { if (await digestFile(p) !== null) await fs.unlink(p); }
    else await atomicWrite(p, await fs.readFile(safePath(path.join(dir, 'files'), e.path)));
  }
  await sealBackup(rescue, root);
  return { id, apply: true, rescueBackup: rescue.id, plan };
}
