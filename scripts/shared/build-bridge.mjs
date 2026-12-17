import fs from 'node:fs/promises';
import path from 'node:path';
import { repoRoot, hash, writeJson } from './state.mjs';
const files = ['review-mcp.mjs', 'review-jobs.mjs', 'review.mjs', 'process.mjs', 'state.mjs'];
const dest = path.join(repoRoot, 'plugins/ai-review/scripts');
await fs.mkdir(dest, { recursive: true });
const hashes = {};
for (const file of files) {
  const bytes = await fs.readFile(path.join(repoRoot, 'scripts/shared', file));
  await fs.writeFile(path.join(dest, file), bytes); hashes[file] = hash(bytes);
}
await writeJson(path.join(repoRoot, 'plugins/ai-review/bundle.json'), { generated: true, source: 'scripts/shared', sha256: hashes });
console.log('Built self-contained review MCP plugin');
