import fs from 'node:fs/promises';
import path from 'node:path';
import { repoRoot, writeJson } from './state.mjs';
import { mcpSmoke } from './mcp-smoke.mjs';
import { run, executable } from './process.mjs';
import { toolCommand } from './tool.mjs';
const lines = Array.from({ length: 15000 }, (_, i) => `INFO item=${i} build stage completed successfully; no actionable change`);
lines.splice(123, 0, 'ERROR SENTINEL_A: missing dependency'); lines.splice(8000, 0, 'ERROR SENTINEL_B: timeout');
const raw = lines.join('\n'), file = path.join(repoRoot, '.local/expert-log-fixture.log'); await fs.writeFile(file, raw);
const context = await mcpSmoke(process.execPath, [path.join(repoRoot, '.tools/context/node_modules/context-mode/server.mjs'), '--agent', 'codex'], 'ctx_execute', {
  language: 'javascript', code: `const s=require('fs').readFileSync(${JSON.stringify(file)},'utf8').split('\\n');console.log(JSON.stringify({lines:s.length,errors:s.filter(x=>x.startsWith('ERROR'))}));`, intent: 'Report the error lines and total line count without dumping the log'
});
const reduced = context.result.content.map(c => c.text || '').join('\n');
if (!reduced.includes('SENTINEL_A') || !reduced.includes('SENTINEL_B')) throw new Error('Context compression lost a diagnostic');
const rawTests = await run(process.execPath, ['--test', 'tests/expert.test.mjs'], { cwd: repoRoot });
const compact = await run(...await toolCommand('rtk', ['test', process.execPath, '--test', 'tests/expert.test.mjs']), { cwd: repoRoot });
if (rawTests.code !== 0 || compact.code !== 0) throw new Error('Test compression smoke failed');
const negative = await run(...await toolCommand('rtk', ['test', process.execPath, '-e', 'console.error("SENTINEL_TEST_FAILURE");process.exit(7)']), { cwd: repoRoot });
if (negative.code === 0 || !(negative.stdout + negative.stderr).includes('SENTINEL_TEST_FAILURE')) throw new Error('RTK lost a test failure');
await fs.writeFile(path.join(repoRoot, '.local/token-measure-raw.txt'), raw);
await fs.writeFile(path.join(repoRoot, '.local/token-measure-reduced.txt'), reduced);
const result = { measuredAt: new Date().toISOString(), contextMode: { rawBytes: Buffer.byteLength(raw), reducedBytes: Buffer.byteLength(reduced),
  outputBytesSavedPercent: +(100 * (1 - Buffer.byteLength(reduced) / Buffer.byteLength(raw))).toFixed(3), bothErrorMarkersPreserved: true },
  rtk: { rawTestBytes: Buffer.byteLength(rawTests.stdout + rawTests.stderr), compressedTestBytes: Buffer.byteLength(compact.stdout + compact.stderr), failurePreserved: true },
  limits: ['Measured local tool output, not subscription billing or full-task model tokens.', 'RTK and Context Mode were tested on separate outputs, never stacked.'] };
await writeJson(path.join(repoRoot, 'docs/expert-token-measurements.json'), result); console.log(JSON.stringify(result, null, 2));
