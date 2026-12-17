#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { run, executable } from './process.mjs';
import { review } from './review.mjs';
import { repoRoot, writeJson } from './state.mjs';
if (!process.argv.includes('--apply')) {
  console.log('Preview: create a disposable planted-defect fixture, run its test, and invoke both subscription reviewers. Use --apply.');
} else {
  const root = path.join(repoRoot, '.local/live-checks', new Date().toISOString().replace(/[:.]/g, '-'));
  const work = path.join(root, 'project'); await fs.mkdir(work, { recursive: true });
  await fs.writeFile(path.join(work, 'total.mjs'), 'export const total = items => items.reduce((n,x)=>n+x.price*x.quantity,0);\n');
  const git = async args => { const r = await run(executable('git'), args, { cwd: work }); if (r.code !== 0) throw new Error(r.stderr); };
  await git(['init', '-b', 'fixture']); await git(['add', '.']);
  await git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'correct baseline']);
  await fs.writeFile(path.join(work, 'total.mjs'), 'export const total = items => items.reduce((n,x)=>n+x.price,0);\n');
  const test = await run(process.execPath, ['--input-type=module', '-e', 'import assert from "node:assert/strict";import {total} from "./total.mjs";assert.equal(total([{price:2,quantity:5}]),10)'], { cwd: work });
  const requirements = path.join(root, 'requirements.md'), tests = path.join(root, 'tests.md');
  await fs.writeFile(requirements, 'Item totals must sum unit price multiplied by quantity. Review the change against this requirement.');
  await fs.writeFile(tests, `Command: node assertion of total([{price:2,quantity:5}]) === 10\nExit: ${test.code}\n${test.stdout}${test.stderr}`);
  const results = [];
  for (const reviewer of ['claude', 'codex']) {
    const r = await review({ reviewer, cwd: work, requirements, tests });
    const passed = r.status === 'completed' && r.findings.length > 0;
    results.push({ reviewer, status: r.status, passed, findings: r.findings?.length ?? null, elapsedMs: r.elapsedMs ?? null });
    console.log(JSON.stringify(results.at(-1)));
  }
  await writeJson(path.join(repoRoot, 'docs/live-checks-' + process.platform + '.json'), { checkedAt: new Date().toISOString(), plantedDefectTestExit: test.code, results });
  if (results.some(r => !r.passed)) process.exitCode = 1;
}
