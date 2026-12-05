/**
 * One round of the story lab: every scenario (or --only a,b) once, each in its own process, `--parallel` at a time.
 * A finished scenario is skipped; an infrastructure failure (CLI, network, limit) is tried once more, a pipeline
 * failure stays as data (failure.json).
 *
 *   bun --env-file=.env.local run scripts/story-lab/round.ts --round r0 [--only id,id] [--parallel 3] [--writer-folge openai/gpt-6.2-sol]
 */
import { existsSync, readFileSync } from 'node:fs';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { SCENARIOS } from './scenarios';

const args = process.argv.slice(2);
const opt = (name: string, fallback = '') => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const roundId = opt('--round');
if (!roundId) throw new Error('Use --round <id>.');
const root = resolve(opt('--root', 'Logs/story-lab-2026-12-04'), roundId);
const only = opt('--only') ? opt('--only').split(',') : undefined;
const parallel = Number(opt('--parallel', '3'));
const writerFolge = opt('--writer-folge');
const writerSeries = opt('--writer-series');
const INFRA = /codex exec failed|claude -p (failed|returned no JSON)|usage limit|rate limit|HTTP (429|5\d\d)|fetch failed|ECONNRESET|socket|timed? ?out|aborted|capacity|Incomplete model response \(empty\)/i;

const jobs = SCENARIOS.filter((s) => !only || only.includes(s.id));
await mkdir(root, { recursive: true });
const log = join(root, 'round.log');
const say = async (line: string) => { console.log(line); await appendFile(log, `${new Date().toISOString()} ${line}\n`); };
const done = (id: string) => existsSync(join(root, id, 'result.json'));
const modelFailure = (id: string) => {
  const file = join(root, id, 'failure.json');
  return existsSync(file) && !INFRA.test(JSON.parse(readFileSync(file, 'utf8')).error || '');
};

async function run(id: string, lane: string) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (done(id) || modelFailure(id)) return;
    const dir = join(root, id);
    await mkdir(dir, { recursive: true });
    const writer = lane === 'folge' ? writerFolge : writerSeries;
    const proc = Bun.spawn(['bun', '--env-file=.env.local', 'run', 'scripts/story-lab/run-story.ts', '--scenario', id, '--out', dir, ...(writer ? ['--writer', writer] : [])],
      { cwd: resolve(import.meta.dir, '../..'), env: process.env, stdout: 'pipe', stderr: 'pipe' });
    const [stdout, stderr] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
    await writeFile(join(dir, `run.attempt-${attempt}.log`), `${stdout}\n--- stderr ---\n${stderr}`);
    const last = stdout.trim().split(/\r?\n/).at(-1) || stderr.trim().split(/\r?\n/).at(-1) || '';
    await say(`${roundId} ${id} attempt ${attempt}: ${last.slice(0, 260)}`);
    if (done(id) || modelFailure(id)) return;
    await new Promise((r) => setTimeout(r, 20_000));
  }
}

await say(`round ${roundId}: ${jobs.length} scenarios, ${jobs.filter((j) => !done(j.id)).length} pending, parallel ${parallel}`);
const queue = jobs.filter((j) => !done(j.id) && !modelFailure(j.id));
await Promise.all(Array.from({ length: Math.max(1, parallel) }, async () => { for (let next = queue.shift(); next; next = queue.shift()) await run(next.id, next.lane); }));
const summary = jobs.map((j) => ({ id: j.id, status: done(j.id) ? 'passed' : existsSync(join(root, j.id, 'failure.json')) ? 'failed' : 'missing' }));
await say(`round ${roundId} finished: ${summary.filter((s) => s.status === 'passed').length} passed, ${summary.filter((s) => s.status === 'failed').length} failed, ${summary.filter((s) => s.status === 'missing').length} missing`);
