#!/usr/bin/env node
// Minimal stdio MCP adapter: no network listener, shell tool or write/delegation tool.
import readline from 'node:readline';
import { review } from './review.mjs';
import { ReviewJobs } from './review-jobs.mjs';
const jobs = new ReviewJobs();
const connectionAbort = new AbortController();
const tools = [
  { name: 'review_changes', description: 'Start an independent read-only review and immediately return a jobId. Fetch its result with review_status. Requires original requirements and actual test evidence as absolute paths. Never call from a review child.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      cwd: { type: 'string' }, requirements: { type: 'string' }, tests: { type: 'string' },
      base: { type: 'string', default: 'HEAD' }, reviewer: { type: 'string', enum: ['claude', 'codex'] },
      round: { type: 'integer', minimum: 0, maximum: 2 }, dryRun: { type: 'boolean' },
      claudeModel: { type: 'string', enum: ['sonnet','opus'] }, claudeEffort: { type: 'string', enum: ['medium','high'] }
    }, required: ['cwd', 'requirements', 'tests', 'reviewer'] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true } },
  { name: 'review_status', description: 'Get a review job result. waitMs up to 20000 avoids frequent polling. Results live only in this MCP connection and are not session logs.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { jobId: { type: 'string' }, waitMs: { type: 'integer', minimum: 0, maximum: 20000 } }, required: ['jobId'] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: 'review_policy', description: 'Return enforced local review limits without invoking a model.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }
];
function reply(id, result, error) { process.stdout.write(JSON.stringify(error ? { jsonrpc: '2.0', id, error } : { jsonrpc: '2.0', id, result }) + '\n'); }
const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of input) {
  let m;
  try {
    if (Buffer.byteLength(line) > 100000) throw new Error('MCP message exceeds limit');
    m = JSON.parse(line);
    if (m.id === undefined) continue;
    if (m.method === 'initialize') reply(m.id, { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'ai-dev-review', version: '1.0.5' } });
    else if (m.method === 'ping') reply(m.id, {});
    else if (m.method === 'tools/list') reply(m.id, { tools });
    else if (m.method === 'tools/call') {
      const { name, arguments: args = {} } = m.params || {}; let result;
      if (name === 'review_policy') result = { readOnly: true, recursion: false, maxFixReviewRounds: 2, maxReviewProcesses: 4, timeoutMs: 600000, asynchronous: true, defaultClaudeModel: 'sonnet', defaultClaudeEffort: 'medium', paidApiFallback: false };
      else if (name === 'review_status') {
        if (Object.keys(args).some(k => !['jobId','waitMs'].includes(k)) || typeof args.jobId !== 'string') throw new Error('Invalid status arguments');
        result = await jobs.status(args.jobId, args.waitMs);
      }
      else if (name === 'review_changes') {
        const allowed = new Set(['cwd', 'requirements', 'tests', 'base', 'reviewer', 'round', 'dryRun','claudeModel','claudeEffort']);
        if (Object.keys(args).some(k => !allowed.has(k))) throw new Error('Unknown review argument');
        if (!['claude', 'codex'].includes(args.reviewer)) throw new Error('Invalid reviewer');
        if (args.claudeModel !== undefined && (!['sonnet','opus'].includes(args.claudeModel) || args.reviewer !== 'claude')) throw new Error('Invalid Claude model');
        if (args.claudeEffort !== undefined && (!['medium','high'].includes(args.claudeEffort) || args.reviewer !== 'claude')) throw new Error('Invalid Claude effort');
        const work = () => review({ ...args, model: args.claudeModel, effort: args.claudeEffort, signal: connectionAbort.signal, 'dry-run': args.dryRun });
        result = args.dryRun ? await work() : jobs.start(work);
      } else throw new Error('Unknown tool');
      reply(m.id, { content: [{ type: 'text', text: JSON.stringify(result) }], isError: ['authentication-required','failed'].includes(result.status) });
    } else reply(m.id, undefined, { code: -32601, message: 'Method not found' });
  } catch (e) { if (m?.id !== undefined) reply(m.id, undefined, { code: -32602, message: e.message }); }
}
// Cancel both preflight and the actual subprocesses owned by this connection.
connectionAbort.abort();
