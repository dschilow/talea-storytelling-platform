/**
 * Blind single grading of story-lab stories against PUBLISHED children's books: one call per story and judge, eleven
 * craft criteria, how close the text comes to a real children's book, the three differences that most clearly separate
 * it from one (each with an exact quote and a fix), generic machine phrases, logic and language errors.
 * Story ids are random and shared by all rounds (judging/mapping.json); a judge never sees round or pipeline version.
 *
 *   bun --env-file=.env.local run scripts/story-lab/judge.ts --rounds r0,r1 --judge sol [--concurrency 3]
 *
 * Judges: sol (gpt-6.2-sol via Codex, OpenAI API on its limit), opus (claude-opus-5-5 via Claude Code).
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { parseJsonObject } from '../../backend/story/storybook/llm';
import { labCall } from './lab-llm';
import { SCENARIOS, scenarioById } from './scenarios';
import { CRITERIA, JUDGE_SYSTEM, quoteNorm, storyContext, storyText } from './judge-common';

const args = process.argv.slice(2);
const opt = (name: string, fallback = '') => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const root = resolve(opt('--root', 'Logs/story-lab-2026-12-04'));
const rounds = opt('--rounds', 'r0').split(',');
const judgeId = opt('--judge', 'sol');
const concurrency = Number(opt('--concurrency', '3'));
const JUDGES: Record<string, string> = { sol: 'openai/gpt-6.2-sol', opus: 'anthropic/claude-opus-5-5' };
if (!JUDGES[judgeId]) throw new Error('Use --judge sol|opus.');
const judgingDir = join(root, 'judging');
await mkdir(join(judgingDir, judgeId), { recursive: true });
const mappingFile = join(judgingDir, 'mapping.json');
const mapping: Record<string, { round: string; scenario: string }> = existsSync(mappingFile) ? JSON.parse(await readFile(mappingFile, 'utf8')) : {};
const known = new Set(Object.values(mapping).map((m) => `${m.round}/${m.scenario}`));
for (const round of rounds) {
  for (const scenario of SCENARIOS) {
    const file = join(root, round, scenario.id, 'result.json');
    if (!existsSync(file) || known.has(`${round}/${scenario.id}`)) continue;
    let id: string;
    do { id = 'S' + randomBytes(3).toString('hex').toUpperCase(); } while (mapping[id]);
    mapping[id] = { round, scenario: scenario.id };
  }
}
await writeFile(mappingFile, JSON.stringify(mapping, null, 2));
const pending = Object.entries(mapping).filter(([id, m]) => rounds.includes(m.round) && !existsSync(join(judgingDir, judgeId, `${id}.json`))).sort(() => Math.random() - 0.5);
console.log(JSON.stringify({ judge: judgeId, stories: Object.keys(mapping).length, pending: pending.length }));

async function grade(id: string, entry: { round: string; scenario: string }) {
  const r = JSON.parse(await readFile(join(root, entry.round, entry.scenario, 'result.json'), 'utf8'));
  const story = storyText(r);
  const user = `${storyContext(scenarioById(entry.scenario))}\n\nGESCHICHTE ${id}:\n${story}`;
  let last = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await labCall({ system: JUDGE_SYSTEM, user, model: JUDGES[judgeId], effort: 'medium', json: true, maxTokens: 16000, timeoutMs: 900_000 }, `judge-${judgeId}-${id}`);
      const data = parseJsonObject<any>(response.text);
      if (!data?.scores || CRITERIA.some((c) => typeof data.scores[c] !== 'number') || typeof data.gesamtnote !== 'number' || typeof data.kinderbuchnaehe !== 'number') throw new Error('Unreadable grading: ' + response.text.slice(0, 200));
      const source = quoteNorm(story);
      const found = (q: unknown) => typeof q === 'string' && source.includes(quoteNorm(q).replace(/^"|"$/g, '').split(/\s*(?:\.\.\.|…)\s*/)[0].slice(0, 50));
      const graded = { id, judge: judgeId, model: response.modelUsed, ...data,
        unterschiede: (data.unterschiede || []).map((u: any) => ({ ...u, zitatGefunden: found(u?.zitat) })),
        ki_spuren: (data.ki_spuren || []).map((u: any) => ({ ...u, zitatGefunden: found(u?.zitat) })),
        seconds: Math.round(response.durationMs / 1000) };
      await writeFile(join(judgingDir, judgeId, `${id}.json`), JSON.stringify(graded, null, 2));
      console.log(`${judgeId} ${id} → ${data.gesamtnote} (Nähe ${data.kinderbuchnaehe})`);
      return;
    } catch (error) { last = String(error); }
  }
  await writeFile(join(judgingDir, judgeId, `${id}.error.json`), JSON.stringify({ id, error: last }, null, 2));
  console.log(`${judgeId} ${id} FAILED ${last.slice(0, 200)}`);
}

const queue = [...pending];
await Promise.all(Array.from({ length: Math.max(1, concurrency) }, async () => { for (let next = queue.shift(); next; next = queue.shift()) await grade(next[0], next[1]); }));
