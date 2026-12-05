/**
 * Runs the writer-benchmark matrix (models × series × runs) in three lanes: OpenRouter, Codex and Claude Code each with
 * their own concurrency. A finished run is skipped; a failure caused by infrastructure (subscription limit, network,
 * 429/5xx) is tried again, a model failure stays as data.
 *
 *   bun --env-file=.env.local run scripts/character-series/writer-bench-matrix.ts --root Logs/writer-bench-2026-12-04 [--only label,label] [--series a,b] [--runs 2]
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name: string, fallback = '') => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const root = resolve(opt('--root', 'Logs/writer-bench-2026-12-04'));
const runs = Number(opt('--runs', '2'));
const series = opt('--series', 'tilda-tueftel,kapitaen-blubbert,nebelfee').split(',');
const only = opt('--only') ? opt('--only').split(',') : undefined;
export const WRITERS = [
  { label: 'sol-6.2', provider: 'codex', writer: 'gpt-6.2-sol' },
  { label: 'sol-6.1', provider: 'codex', writer: 'gpt-6.1-sol' },
  { label: 'opus-5.5', provider: 'claude', writer: 'claude-opus-5-5' },
  { label: 'sonnet-5.5', provider: 'claude', writer: 'claude-sonnet-5-5' },
  { label: 'gemini-4-neon', provider: 'openrouter', writer: 'google/gemini-4-neon' },
  { label: 'gemini-4-hydrogen', provider: 'openrouter', writer: 'google/gemini-4-hydrogen' },
  { label: 'haiku-5.5', provider: 'openrouter', writer: 'anthropic/claude-haiku-5.5' },
  { label: 'qwen4-max', provider: 'openrouter', writer: 'qwen/qwen4-max' },
  { label: 'terra-6.1', provider: 'openrouter', writer: 'openai/gpt-6.1-terra' },
  { label: 'minimax-m4', provider: 'openrouter', writer: 'minimax/minimax-m4', extra: ['--writer-reasoning', 'low'] },
  { label: 'mistral-large-4', provider: 'openrouter', writer: 'mistralai/mistral-large-4-0', extra: ['--writer-reasoning', 'off'] },
];
const LANES: Record<string, number> = { openrouter: Number(opt('--or', '5')), codex: Number(opt('--codex', '2')), claude: Number(opt('--claude', '2')) };
const INFRA = /codex exec failed|claude -p (failed|returned no JSON)|usage limit|rate limit|HTTP (429|5\d\d)|fetch failed|ECONNRESET|socket|timed? ?out|aborted|capacity/i;

type Job = { label: string; provider: string; writer: string; extra?: string[]; seriesId: string; run: number; dir: string };
const jobs: Job[] = [];
for (const w of WRITERS.filter(w => !only || only.includes(w.label)))
  for (let run = 1; run <= runs; run++)
    for (const seriesId of series) jobs.push({ ...w, seriesId, run, dir: join(root, seriesId, w.label, `run-${run}`) });

const done = (j: Job) => existsSync(join(j.dir, 'result.json'));
const modelFailure = (j: Job) => {
  const f = join(j.dir, 'failure.json');
  if (!existsSync(f)) return false;
  return !INFRA.test(JSON.parse(readFileSync(f, 'utf8')).error || '');
};
const log = join(root, 'matrix.log');
await mkdir(root, { recursive: true });
const say = async (line: string) => { console.log(line); await appendFile(log, `${new Date().toISOString()} ${line}\n`); };

async function run(job: Job) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (done(job) || modelFailure(job)) return;
    await mkdir(job.dir, { recursive: true });
    const proc = Bun.spawn(['bun', 'run', 'scripts/character-series/writer-bench.ts', '--series', job.seriesId, '--label', job.label, '--provider', job.provider, '--writer', job.writer, '--out', job.dir, ...(job.extra || [])],
      { cwd: resolve(import.meta.dir, '../..'), env: process.env, stdout: 'pipe', stderr: 'pipe' });
    const [stdout, stderr] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
    await writeFile(join(job.dir, `run.attempt-${attempt}.log`), stdout + '\n--- stderr ---\n' + stderr);
    const last = stdout.trim().split(/\r?\n/).at(-1) || stderr.trim().split(/\r?\n/).at(-1) || '';
    await say(`${job.label} ${job.seriesId} run-${job.run} attempt ${attempt}: ${last.slice(0, 220)}`);
    if (done(job) || modelFailure(job)) return;
    await new Promise(r => setTimeout(r, 30_000 * attempt)); // infrastructure: wait, then once more
  }
}

const pending = jobs.filter(j => !done(j) && !modelFailure(j));
await say(`matrix: ${jobs.length} jobs, ${pending.length} pending`);
await Promise.all(Object.entries(LANES).map(async ([lane, width]) => {
  const queue = pending.filter(j => j.provider === lane);
  await Promise.all(Array.from({ length: Math.max(1, width) }, async () => { for (let next = queue.shift(); next; next = queue.shift()) await run(next); }));
}));
const summary = jobs.map(j => ({ label: j.label, seriesId: j.seriesId, run: j.run, status: done(j) ? 'passed' : existsSync(join(j.dir, 'failure.json')) ? 'failed' : 'missing' }));
await say(`matrix finished: ${summary.filter(s => s.status === 'passed').length} passed, ${summary.filter(s => s.status === 'failed').length} failed, ${summary.filter(s => s.status === 'missing').length} missing`);
