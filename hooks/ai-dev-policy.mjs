#!/usr/bin/env node
// Supplementary guard. Sandbox/tool capability limits are the enforcement boundary.
import fs from 'node:fs';
import path from 'node:path';
export function decision(event, env = process.env) {
  const tool = String(event.tool_name || event.toolName || '');
  if (Number(env.AI_DEV_REVIEW_DEPTH || 0) > 0 && !/^(Read|Glob|Grep)$/.test(tool)) {
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny',
      permissionDecisionReason: 'Review children may only read/search and cannot delegate or execute commands.' } };
  }
  let input = event.tool_input || {};
  if (typeof input === 'string') { try { input = JSON.parse(input); } catch { input = { command: input }; } }
  const raw = input.command || input.cmd || input.argv || '';
  const command = Array.isArray(raw) ? raw.join(' ') : String(raw);
  if (/dangerously-(?:skip-permissions|bypass)/i.test(command)) {
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny',
      permissionDecisionReason: 'Permission bypass is prohibited in this development environment.' } };
  }
  return {};
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  try {
    const event = JSON.parse(fs.readFileSync(0, 'utf8'));
    const result = decision(event);
    if (process.env.AI_DEV_HOOK_AUDIT) fs.appendFileSync(process.env.AI_DEV_HOOK_AUDIT, JSON.stringify({ eventKeys: Object.keys(event), tool: event.tool_name, inputType: typeof event.tool_input, inputKeys: typeof event.tool_input === 'object' ? Object.keys(event.tool_input || {}) : [], decision: result.hookSpecificOutput?.permissionDecision || 'none' }) + '\n');
    process.stdout.write(JSON.stringify(result) + '\n');
  }
  catch { process.stderr.write('Invalid hook input\n'); process.exitCode = 2; }
}
