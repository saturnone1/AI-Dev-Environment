import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export function executable(name, env = process.env) {
  if (path.isAbsolute(name)) return existsSync(name) ? name : null;
  const suffixes = process.platform === 'win32' ? ['', '.exe', '.com'] : [''];
  for (const dir of (env.PATH || env.Path || '').split(path.delimiter)) {
    for (const suffix of suffixes) {
      const p = path.join(dir, name + suffix);
      if (existsSync(p)) return p;
    }
  }
  return null;
}

export function subscriptionEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  // Independent CLI processes must not route tool calls into the desktop parent's
  // chat/workspace. Retain all sandbox/permission policy variables unchanged.
  for (const key of ['CODEX_APP_TOOLS_PIPE_PATH', 'CODEX_APP_RUNTIME_CLI_PATH', 'CODEX_THREAD_ID',
    'CODEX_SESSION_ID', 'CODEX_TOOL_CALL_ID', 'CODEX_TASK_WORKSPACE_VERIFYING_IDENTITY',
    'CODEX_INTERNAL_ORIGINATOR_OVERRIDE', 'CODEX_CI']) delete env[key];
  for (const key of ['OPENAI_API_KEY', 'OPENAI_BASE_URL', 'ANTHROPIC_API_KEY',
    'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_USE_BEDROCK',
    'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY']) delete env[key];
  return env;
}

export function stopTree(child) {
  if (!child.pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  } else {
    try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
  }
}

export function run(command, args = [], { cwd, env = process.env, input, timeout = 60000, limit = 2_000_000, onStdout, onStderr, signal } = {}) {
  if (signal?.aborted) return Promise.reject(new Error('Process aborted before spawn'));
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const child = spawn(command, args, { cwd, env, shell: false, windowsHide: true,
      detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', timedOut = false, overflow = false, aborted = false;
    const append = (target, data) => {
      const s = data.toString();
      if (stdout.length + stderr.length + s.length > limit) { overflow = true; stopTree(child); return; }
      if (target === 'stdout') stdout += s; else stderr += s;
    };
    child.stdout.on('data', d => { append('stdout', d); if (onStdout) onStdout(d); });
    child.stderr.on('data', d => { append('stderr', d); if (onStderr) onStderr(d); });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
    const timer = setTimeout(() => { timedOut = true; stopTree(child); }, timeout);
    const cancel = () => { aborted = true; stopTree(child); };
    process.once('SIGINT', cancel); process.once('SIGTERM', cancel);
    signal?.addEventListener('abort', cancel, { once: true });
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort',cancel); process.removeListener('SIGINT', cancel); process.removeListener('SIGTERM', cancel); };
    child.once('error', e => { cleanup(); reject(e); });
    child.once('close', code => { cleanup(); resolve({ code, stdout, stderr, timedOut, overflow, aborted, elapsedMs: Math.round(performance.now() - start) }); });
  });
}

export function npmCommand(args) {
  const cli = path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
  if (existsSync(cli)) return [process.execPath, [cli, ...args]];
  const npm = executable('npm');
  if (!npm) throw new Error('npm executable not found; install Node.js with npm.');
  return [npm, args];
}
