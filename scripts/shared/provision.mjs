#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { repoRoot, writeJson, readJson, hash } from './state.mjs';
import { npmCommand, run, executable } from './process.mjs';

const mode = process.argv[2] || 'preview';
const selected = process.argv[3] || 'core';
const catalog = await readJson(path.join(repoRoot, 'manifests/tools.json'));
async function json(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'AI-Dev-Environment' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json();
}
async function download(url, dest, expected) {
  if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error('A pinned SHA256 digest is required');
  const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error('Download failed: ' + r.status);
  const bytes = Buffer.from(await r.arrayBuffer());
  if (hash(bytes) !== expected) throw new Error('Downloaded SHA256 mismatch: ' + url);
  await fs.mkdir(path.dirname(dest), { recursive: true }); await fs.writeFile(dest, bytes);
}
async function binaryLock() {
  const projects = [ ['astral-sh/uv', 'uv-x86_64-pc-windows-msvc.zip'],
    ['BurntSushi/ripgrep', /ripgrep-.*-x86_64-pc-windows-msvc\.zip$/],
    ['gitleaks/gitleaks', /gitleaks_.*_windows_x64\.zip$/] ];
  const lock = [];
  for (const [repo, pattern] of projects) {
    const page = await fetch(`https://github.com/${repo}/releases/latest`, { signal: AbortSignal.timeout(30000) });
    if (!page.ok) throw new Error('Cannot resolve official release: ' + repo);
    const version = page.url.split('/').at(-1);
    const assets = await (await fetch(`https://github.com/${repo}/releases/expanded_assets/${version}`)).text();
    const urls = [...assets.matchAll(/href="([^\"]+\/releases\/download\/[^\"]+)"/g)].map(m => 'https://github.com' + m[1]);
    const url = urls.find(u => typeof pattern === 'string' ? u.endsWith('/' + pattern) : pattern.test(u.split('/').at(-1)));
    if (!url) throw new Error('Release asset missing: ' + repo);
    const name = url.split('/').at(-1);
    const checksumUrl = urls.find(u => u === url + '.sha256') || urls.find(u => u.endsWith('_checksums.txt'));
    if (!checksumUrl) throw new Error('Official checksum file missing: ' + repo);
    const response = await fetch(checksumUrl); if (!response.ok) throw new Error('Checksum download failed');
    const checksums = await response.text();
    const line = checksums.split('\n').find(l => l.includes(name)) || (checksumUrl === url + '.sha256' ? checksums.trim() : '');
    const sha256 = /\b[a-f0-9]{64}\b/i.exec(line)?.[0] || (checksumUrl === url + '.sha256' ? /\b[a-f0-9]{64}\b/i.exec(checksums)?.[0] : null);
    if (!sha256) throw new Error('Cannot parse checksum: ' + repo);
    lock.push({ repo, version, name, url, checksumUrl, sha256 });
  }
  await writeJson(path.join(repoRoot, 'manifests/binaries.lock.json'), lock);
  return lock;
}
async function sourcesLock() {
  const results = [];
  for (const item of catalog.sources) {
    try {
      const d = await json(`https://api.github.com/repos/${item.repo}`);
      const c = await json(`https://api.github.com/repos/${d.full_name}/commits/${d.default_branch}`);
      const r = await fetch(`https://raw.githubusercontent.com/${d.full_name}/${c.sha}/README.md`, { signal: AbortSignal.timeout(20000) });
      const readme = r.ok ? await r.text() : '';
      results.push({ ...item, repo: d.full_name, url: d.html_url, commit: c.sha, archived: d.archived,
        license: d.license?.spdx_id || 'inspect-individual-files', readmeSha256: hash(readme),
        reviewedAt: new Date().toISOString(), reviewScope: 'metadata-and-install-guide; executable-source-audit-required-before-enabling' });
    } catch (e) {
      const remote = await run(executable('git'), ['ls-remote', `https://github.com/${item.repo}.git`, 'HEAD'], { timeout: 30000 });
      const commit = /^([a-f0-9]{40})\s/.exec(remote.stdout)?.[1];
      if (commit) results.push({ ...item, url: `https://github.com/${item.repo}`, commit, reviewedAt: new Date().toISOString(),
        reviewScope: 'git-head-pin; executable-source-audit-required-before-enabling', apiMetadataUnavailable: true });
      else results.push({ ...item, error: e.message, policy: 'disabled-until-source-resolved' });
    }
  }
  await writeJson(path.join(repoRoot, 'manifests/sources.lock.json'), results); return results;
}
async function installNpm(profile) {
  if (!catalog[profile] || !['core', 'context', 'web', 'orchestration'].includes(profile)) throw new Error('Unknown npm profile');
  const dest = path.join(repoRoot, '.tools', profile); await fs.mkdir(dest, { recursive: true });
  await writeJson(path.join(dest, 'package.json'), { name: `ai-dev-${profile}-tools`, version: '1.0.0', private: true, dependencies: catalog[profile] });
  const frozen = path.join(repoRoot, 'manifests', `${profile}.package-lock.json`);
  let npmAction = 'install';
  try {
    const lock = await readJson(frozen);
    const sorted = obj => JSON.stringify(Object.entries(obj || {}).sort());
    if (sorted(lock.packages?.['']?.dependencies) !== sorted(catalog[profile])) throw new Error('Pinned lockfile does not match tool manifest');
    await fs.copyFile(frozen, path.join(dest, 'package-lock.json')); npmAction = 'ci';
  } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const r = await run(...npmCommand([npmAction, '--prefix', dest, '--ignore-scripts', '--registry=' + catalog.registry,
    '--fetch-retries=0', '--fetch-timeout=30000', '--no-fund', '--no-audit']), { timeout: 300000 });
  if (r.code !== 0) throw new Error(r.stderr);
  // Lock contains npm integrity hashes. Keep reproducible dependencies in the repository.
  await fs.copyFile(path.join(dest, 'package-lock.json'), path.join(repoRoot, 'manifests', `${profile}.package-lock.json`));
  return { profile, installed: true, lifecycleScriptsExecuted: false, output: r.stdout.trim() };
}
async function installBinaries(entries) {
  if (process.platform !== 'win32') throw new Error('Use WSL installer for Linux binaries');
  const lock = entries || await readJson(path.join(repoRoot, 'manifests/binaries.lock.json'));
  const results = [];
  for (const entry of lock) {
    const dest = path.join(repoRoot, '.tools/downloads', entry.name);
    await download(entry.url, dest, entry.sha256);
    const output = path.join(repoRoot, '.tools/binaries', entry.repo.split('/')[1]);
    await fs.mkdir(output, { recursive: true });
    // Windows tar handles zip without invoking a shell or executing installer scripts.
    const r = await run('tar.exe', ['-xf', dest, '-C', output]);
    if (r.code !== 0) throw new Error('Archive extraction failed: ' + r.stderr);
    results.push({ ...entry, installedAt: output });
  }
  return results;
}
async function vendor(repo) {
  const lock = await readJson(path.join(repoRoot, 'manifests/sources.lock.json'));
  const item = lock.find(x => x.repo.toLowerCase() === repo.toLowerCase());
  if (!item?.commit) throw new Error('Pinned source not found');
  const dest = path.join(repoRoot, '.tools/upstream', repo.split('/')[1]);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  try { await fs.access(path.join(dest, '.git')); }
  catch {
    const clone = await run(executable('git'), ['clone', '--filter=blob:none', '--no-checkout', item.url + '.git', dest], { timeout: 180000 });
    if (clone.code !== 0) throw new Error(clone.stderr);
  }
  const r = await run(executable('git'), ['-c', 'core.hooksPath=/dev/null', 'checkout', '--detach', item.commit], { cwd: dest, timeout: 180000 });
  if (r.code !== 0) throw new Error(r.stderr);
  return { source: item.url, commit: item.commit, path: dest, executed: false };
}
try {
  let result;
  if (mode === 'lock-sources') result = await sourcesLock();
  else if (mode === 'lock-binaries') result = await binaryLock();
  else if (mode === 'install') result = await installNpm(selected);
  else if (mode === 'binaries') result = await installBinaries();
  else if (mode === 'rtk') {
    const item = await readJson(path.join(repoRoot, 'manifests/rtk.lock.json'));
    result = await installBinaries([{ repo: 'rtk-ai/rtk', version: item.version, url: item.url,
      sha256: item.sha256, name: new URL(item.url).pathname.split('/').at(-1) }]);
  }
  else if (mode === 'vendor') result = await vendor(selected);
  else result = { available: ['lock-sources', 'lock-binaries', 'install core|web|context', 'binaries (Windows)', 'vendor owner/repo'], default: 'preview', note: 'No install or source execution in preview' };
  console.log(JSON.stringify(result, null, 2));
} catch (e) { console.error(e.message); process.exitCode = 1; }
