import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReviewJobs } from '../scripts/shared/review-jobs.mjs';
import { review, reviewArgs } from '../scripts/shared/review.mjs';
import { mcpSmoke } from '../scripts/shared/mcp-smoke.mjs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { run } from '../scripts/shared/process.mjs';

test('disconnect abort stops an actual running subprocess and prevents a pre-aborted spawn', async () => {
  const controller=new AbortController();let pid;
  const result=await run(process.execPath,['-e','console.log(process.pid);setInterval(()=>{},1000)'],{
    signal:controller.signal,timeout:15000,onStdout:data=>{pid=Number(String(data).trim());controller.abort();}
  });
  assert.equal(result.aborted,true);assert.ok(pid>0);
  assert.throws(()=>process.kill(pid,0));
  await assert.rejects(run('must-not-run',[],{signal:controller.signal}),/aborted before spawn/);
});

test('real MCP start/status protocol reports a failed preflight without invoking a model', async () => {
  const missing = path.join(os.tmpdir(), 'ai-dev-missing-' + randomUUID());
  const r = await mcpSmoke(process.execPath,[path.resolve(import.meta.dirname,'../scripts/shared/review-mcp.mjs')],
    'review_changes',{cwd:missing,requirements:path.join(missing,'requirements.md'),tests:path.join(missing,'tests.md'),reviewer:'claude'},
    {verify:async({request,result,tools})=>{
      const start=JSON.parse(result.content[0].text);assert.equal(start.status,'started');
      assert.ok(tools.some(t=>t.name==='review_status'));
      const response=await request('tools/call',{name:'review_status',arguments:{jobId:start.jobId,waitMs:1000}});
      const status=JSON.parse(response.content[0].text);assert.equal(status.status,'failed');assert.ok(status.error);
      return status.status;
    }});
  assert.equal(r.followUp,'failed');
});

test('long review returns a job before completion and status receives the eventual result', async () => {
  const jobs = new ReviewJobs(); let complete;
  const request = jobs.start(() => new Promise(resolve => { complete = resolve; }));
  assert.equal(request.status,'started');
  assert.equal((await jobs.status(request.jobId)).status,'running');
  complete({status:'completed',findings:[],limitations:[]});
  const result = await jobs.status(request.jobId,1000);
  assert.equal(result.status,'completed'); assert.deepEqual(result.result.findings,[]);
});

test('job failures, unknown handles and bounded waits are explicit', async () => {
  const jobs = new ReviewJobs();const r=jobs.start(async()=>{throw new Error('provider unavailable');});
  const result=await jobs.status(r.jobId,1000);
  assert.equal(result.status,'failed');assert.match(result.error,/provider unavailable/);
  await assert.rejects(jobs.status('unknown'),/Unknown/);
  await assert.rejects(jobs.status(r.jobId,300000),/0..20000/);
});

test('the fifth active review is rejected and completion releases capacity', async () => {
  const jobs=new ReviewJobs();let complete;
  const first=jobs.start(()=>new Promise(resolve=>{complete=resolve;}));
  for(let i=0;i<3;i++)jobs.start(()=>new Promise(()=>{}));
  assert.throws(()=>jobs.start(async()=>({})),/Four reviews/);
  await Promise.resolve();complete({status:'completed'});await jobs.status(first.jobId,1000);
  assert.equal(jobs.start(async()=>({status:'completed'})).status,'started');
});

test('review is cancelled before packet/auth/model work and Claude defaults stay isolated', async () => {
  await assert.rejects(review({cancelled:()=>true}),/connection closed/);
  const args=reviewArgs('claude',{});
  assert.equal(args[args.indexOf('--model')+1],'sonnet');
  assert.equal(args[args.indexOf('--effort')+1],'medium');
  assert.equal(args[args.indexOf('--tools')+1],'');assert.ok(args.includes('--safe-mode'));
});
