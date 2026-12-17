#!/usr/bin/env node
// Public documentation query only; never sends repository content or credentials.
let id = 0;
async function rpc(method, params) {
  const r = await fetch('https://mcp.context7.com/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }), signal: AbortSignal.timeout(30000)
  });
  const s = await r.text(); if (!r.ok) throw new Error('Context7 HTTP ' + r.status + ': ' + s.slice(0, 300));
  const line = s.startsWith('data:') || s.includes('\ndata:') ? s.split('\n').filter(x => x.startsWith('data:')).at(-1).slice(5).trim() : s;
  const data = JSON.parse(line); if (data.error) throw new Error(data.error.message); return data.result;
}
try {
  await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'ai-dev-verifier', version: '1.0.0' } });
  const tools = await rpc('tools/list', {});
  const tool = tools.tools.find(t => /resolve.library.id/.test(t.name)); if (!tool) throw new Error('Library resolver absent');
  const result = await rpc('tools/call', { name: tool.name, arguments: { libraryName: 'react', query: 'React useState official documentation' } });
  if (result.isError) throw new Error(JSON.stringify(result.content));
  console.log(JSON.stringify({ passed: true, tool: tool.name, result: result.content?.map(c => c.text).join('\n').slice(0, 500) }, null, 2));
} catch (e) { console.error(e.message); process.exitCode = 1; }
