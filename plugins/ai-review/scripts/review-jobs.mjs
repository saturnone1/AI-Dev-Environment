import { randomUUID } from 'node:crypto';

// In-memory state for this existing stdio MCP connection, not a daemon.
export class ReviewJobs {
  constructor({ maxActive = 4, retained = 16 } = {}) {
    this.jobs = new Map(); this.maxActive = maxActive; this.retained = retained;
  }
  start(work) {
    if ([...this.jobs.values()].filter(j => j.status === 'running').length >= this.maxActive) throw new Error('Four reviews are already active');
    const jobId = randomUUID(), job = { jobId, status: 'running', startedAt: new Date().toISOString() };
    this.jobs.set(jobId, job);
    job.done = Promise.resolve().then(work).then(result => {
      job.status = result.status === 'authentication-required' ? 'failed' : 'completed'; job.result = result;
    }, error => { job.status = 'failed'; job.error = String(error?.message || error); }).finally(() => {
      job.finishedAt = new Date().toISOString();
      const finished = [...this.jobs.values()].filter(j => j.status !== 'running');
      for (const old of finished.slice(0, Math.max(0, finished.length - this.retained))) this.jobs.delete(old.jobId);
    });
    return { status: 'started', jobId, nextTool: 'review_status', pollAfterMs: 15000 };
  }
  async status(jobId, waitMs = 0) {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error('Unknown or expired review job');
    if (!Number.isInteger(waitMs) || waitMs < 0 || waitMs > 20000) throw new Error('waitMs must be 0..20000');
    if (job.status === 'running' && waitMs) {
      let timer;
      try { await Promise.race([job.done, new Promise(resolve => { timer = setTimeout(resolve, waitMs); })]); }
      finally { clearTimeout(timer); }
    }
    const { done, ...snapshot } = job;
    return snapshot;
  }
}
