#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { subscriptionEnv } from './process.mjs';
if (process.platform !== 'linux') throw new Error('The supported OMX Team runtime is Linux/WSL');
const root = path.join(os.homedir(), '.local/share/ai-dev-omx/node_modules/oh-my-codex');
const pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json')));
if (pkg.version !== '0.22.35') throw new Error('Unexpected OMX package version');
// Invoke only the reviewed checksum-verifying runtime downloader, never the
// full npm lifecycle (which also performs install-advisory bookkeeping).
const env = subscriptionEnv({ OMX_NATIVE_AUTO_FETCH: '1' });
for (const name of ['OMX_NATIVE_MANIFEST_URL','OMX_NATIVE_RELEASE_BASE_URL','OMX_RUNTIME_BINARY']) delete env[name];
const { hydrateOmxRuntime } = await import(pathToFileURL(path.join(root, 'dist/scripts/postinstall.js')));
const binary = await hydrateOmxRuntime({ packageRoot: root, env, timeoutMs: 90000 });
if (!binary) throw new Error('No checksum-verified OMX runtime available for this platform');
console.log(JSON.stringify({ version: pkg.version, binary, sha256: (await fs.readFile(binary + '.sha256', 'utf8')).trim(), verifiedByPinnedUpstreamDownloader: true }));
