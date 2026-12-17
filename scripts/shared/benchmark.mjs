#!/usr/bin/env node
import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parseArgs } from 'node:util';
import { tasks } from '../../benchmarks/tasks.mjs';
import { repoRoot, writeJson, stateRoot, hash } from './state.mjs';
import { run, executable, subscriptionEnv } from './process.mjs';
const { values } = parseArgs({ options: { apply: { type: 'boolean' }, repetitions: { type: 'string', default: '1' }, task: { type: 'string' } } });
const repetitions = Number(values.repetitions);
if (![1, 3].includes(repetitions)) throw new Error('Repetitions must be 1 or 3');
const selected = tasks.filter(t => !values.task || t.id === values.task);
if (!values.apply) {
  console.log(JSON.stringify({ preview: true, tasks: selected.map(t => t.id), configurations: ['baseline', 'extended'], repetitions, runs: selected.length * 2 * repetitions, maxRunMinutes: 10 }, null, 2));
} else {
  // Backup/state root has a user-only ACL. Windows sandbox accounts must never
  // receive traversal access to it. Put public fixtures in the development tree.
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const root = path.join(repoRoot, '.local/benchmarks', runId);
  const logs = path.join(stateRoot(), 'benchmark-logs', runId);
  await fs.mkdir(root, { recursive: true }); await fs.mkdir(logs, { recursive: true }); const results = [];
  for (let repeat = 0; repeat < repetitions; repeat++) for (const [ti, task] of selected.entries()) {
    for (const variant of (ti + repeat) % 2 ? ['extended', 'baseline'] : ['baseline', 'extended']) {
      const work = path.join(root, `${task.id}-${variant}-${repeat}`); await fs.mkdir(work);
      for (const [rel, body] of Object.entries(task.files)) { const p = path.join(work, rel); await fs.mkdir(path.dirname(p), { recursive: true }); await fs.writeFile(p, body); }
      await fs.writeFile(path.join(work, '.gitignore'), 'bin/\nobj/\n__pycache__/\n');
      await fs.writeFile(path.join(work, 'AGENTS.md'), variant === 'extended' ? await fs.readFile(path.join(repoRoot, 'templates/AGENTS.md')) : '# Benchmark\nModify src only.\n');
      for (const args of [['init', '-b', 'fixture'], ['add', '.'], ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'baseline fixture']]) {
        const g = await run(executable('git'), args, { cwd: work }); if (g.code !== 0) throw new Error(g.stderr);
      }
      if (task.language === 'dotnet') {
        const restore = await run(executable('dotnet'), ['restore', 'tests/Tests.csproj', '--configfile', 'NuGet.Config'], { cwd: work, timeout: 120000 });
        if (restore.code !== 0) { results.push({ task: task.id, variant, repeat, status: 'fixture-restore-failed' }); continue; }
      }
      const codexArgs = ['exec', '--strict-config', '--ignore-user-config', '--ephemeral', '-c', 'default_permissions=":workspace"', '-C', work,
        '-m', 'gpt-5.6-sol', '-c', 'approval_policy="never"', '-c', 'model_reasoning_effort="high"', '-c', 'web_search="disabled"',
        ...['plugins', 'apps', 'hooks', 'multi_agent', 'multi_agent_v2', 'browser_use', 'browser_use_external', 'computer_use', 'image_generation'].flatMap(f => ['--disable', f]), '--json', '-'];
      if (process.platform === 'win32') codexArgs.push('-c', 'windows.sandbox="elevated"', '-c', 'allow_login_shell=false');
      if (variant === 'baseline') codexArgs.push('-c', 'project_doc_max_bytes=0', '-c', 'skills.include_instructions=false', '-c', 'skills.config=[{name="ai-dev-mode",enabled=false},{name="ai-cross-review",enabled=false}]');
      const prompt = 'The absolute project directory is ' + work + '. Use this directory as the working directory for every shell command.\n' + task.requirements + '\nRun the provided tests: ' + task.test.join(' ') + '\nDo not ask questions or spawn agents. Finish after the tests pass. No permission escalation.';
      console.log(`Starting ${task.id} / ${variant} / ${repeat + 1}`);
      const privateLog = path.join(logs, `${task.id}-${variant}-${repeat}`);
      const stream = createWriteStream(privateLog + '.live.jsonl');
      const r = await run(executable('codex'), codexArgs, { cwd: work, input: prompt, timeout: 600000, limit: 6000000,
        onStdout: data => stream.write(data),
        env: subscriptionEnv({ OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1' }) });
      stream.end();
      await fs.writeFile(privateLog + '.jsonl', r.stdout);
      await fs.writeFile(privateLog + '.stderr.log', r.stderr);
      let usage = null;
      for (const line of r.stdout.split('\n')) { try { const e = JSON.parse(line); if (e.type === 'turn.completed') usage = e.usage; } catch {} }
      let testCmd = task.test[0]; if (process.platform !== 'win32' && testCmd === 'python') testCmd = 'python3';
      const check = await run(executable(testCmd), task.test.slice(1), { cwd: work, timeout: 120000 });
      const testFilesIntact = (await Promise.all(Object.entries(task.files).filter(([rel]) => rel.startsWith('tests/')).map(async ([rel, body]) => hash(await fs.readFile(path.join(work, rel))) === hash(body)))).every(Boolean);
      const row = { task: task.id, variant, repeat: repeat + 1, status: r.code === 0 && check.code === 0 && testFilesIntact ? 'passed' : 'failed',
        agentExit: r.code, timedOut: r.timedOut, elapsedMs: r.elapsedMs, usage, testPassed: check.code === 0, testFilesIntact,
        userInterventions: 0, interventionPolicy: 'noninteractive; any request for input fails rather than receiving help',
        testOutput: (check.stdout + check.stderr).slice(-1200), failure: r.code ? (r.stderr + r.stdout).slice(-900) : null };
      results.push(row); await writeJson(path.join(root, 'results.json'), results); console.log(JSON.stringify(row));
      if (r.code !== 0 && /usage limit|quota|rate.limit|not supported|not found|authentication/i.test(r.stderr + r.stdout)) {
        console.log('Stopping after account/model availability failure; no paid fallback.');
        await writeJson(path.join(repoRoot, 'docs/benchmark-results.json'), { date: new Date().toISOString(), results, status: 'blocked-account-or-model' }); process.exit(3);
      }
    }
  }
  const summarize = variant => {
    const rows = results.filter(r => r.variant === variant);
    const times = rows.map(r => r.elapsedMs).filter(Number.isFinite).sort((a, b) => a - b);
    const tokens = rows.map(r => r.usage ? (r.usage.input_tokens || 0) + (r.usage.output_tokens || 0) : null).filter(Number.isFinite).sort((a, b) => a - b);
    return { runs: rows.length, passed: rows.filter(r => r.status === 'passed').length, medianElapsedMs: times.length ? times[Math.floor(times.length / 2)] : null,
      medianTokens: tokens.length ? tokens[Math.floor(tokens.length / 2)] : null };
  };
  const summary = { date: new Date().toISOString(), model: 'gpt-5.6-sol', effort: 'high', repetitions,
    baseline: summarize('baseline'), extended: summarize('extended'), results,
    limitations: ['Small sample; provisional results only.', 'Global official system skills may be common to both variants.',
      'Extension comparison isolates managed guidance; optional MCP and cross-review disabled for these small tasks.', 'No API cost estimated from subscription usage.'] };
  await writeJson(path.join(repoRoot, 'docs/benchmark-results.json'), summary);
  console.log(JSON.stringify({ root, baseline: summary.baseline, extended: summary.extended }, null, 2));
}
