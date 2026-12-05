/**
 * Calibration: the same blind grading as judge.ts, applied to hand-written Talea Originals episodes (the editor's
 * quality anchor). Results stay apart from the lab rounds: <root>/calibration/{mapping.json,<judge>/<id>.json}.
 *
 *   bun scripts/story-lab/judge-originals.ts --judge opus [--episodes bruno-der-flunkerfisch.s1e1,...]
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';
import { labCall } from './lab-llm';
import { CRITERIA, JUDGE_SYSTEM, quoteNorm } from './judge-common';
import { parseJsonObject } from '../../backend/story/storybook/llm';

const args = process.argv.slice(2);
const opt = (name: string, fallback = '') => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const root = resolve(opt('--root', 'Logs/story-lab-2026-12-04'));
const judgeId = opt('--judge', 'opus');
const concurrency = Number(opt('--concurrency', '3'));
const JUDGES: Record<string, string> = { sol: 'openai/gpt-6.2-sol', opus: 'anthropic/claude-opus-5-5' };
if (!JUDGES[judgeId]) throw new Error('Use --judge sol|opus.');
const DEFAULT_EPISODES = ['bruno-der-flunkerfisch.s1e1', 'bruno-der-flunkerfisch.s1e4', 'bruno-der-flunkerfisch.s1e5', 'bruno-der-flunkerfisch.s1e8',
  'die-monster-muellabfuhr.s1e1', 'die-monster-muellabfuhr.s1e4', 'die-monster-muellabfuhr.s1e6', 'die-monster-muellabfuhr.s1e9'];
const episodes = opt('--episodes', DEFAULT_EPISODES.join(',')).split(',');
const seedDir = resolve('backend/story/library/seed');
const dir = join(root, 'calibration');
await mkdir(join(dir, judgeId), { recursive: true });
const mappingFile = join(dir, 'mapping.json');
const mapping: Record<string, { episode: string }> = existsSync(mappingFile) ? JSON.parse(await readFile(mappingFile, 'utf8')) : {};
const known = new Set(Object.values(mapping).map((m) => m.episode));
for (const episode of episodes) {
  if (known.has(episode)) continue;
  let id: string;
  do { id = 'S' + randomBytes(3).toString('hex').toUpperCase(); } while (mapping[id]);
  mapping[id] = { episode };
}
await writeFile(mappingFile, JSON.stringify(mapping, null, 2));

async function material(episode: string) {
  const [seriesId] = episode.split('.');
  const e = JSON.parse(await readFile(join(seedDir, 'episodes', `${episode}.json`), 'utf8'));
  const bible = JSON.parse(await readFile(join(seedDir, 'series', `${seriesId}.bible.json`), 'utf8'));
  const context = [
    `ALTERSSTUFE: ${bible.series.ageBand} Jahre (Vorlesegeschichte).`,
    `SERIE, Folge ${e.episode}: Eine Vorleseserie mit festen Figuren. Serie: ${bible.series.logline}`,
  ].join('\n');
  const story = `TITEL: ${e.title}\n\n${e.chapters.map((c: any, i: number) => `KAPITEL ${i + 1}: ${c.title}\n${c.text}`).join('\n\n')}`;
  return { context, story };
}

async function grade(id: string, episode: string) {
  const { context, story } = await material(episode);
  const user = `${context}\n\nGESCHICHTE ${id}:\n${story}`;
  let last = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await labCall({ system: JUDGE_SYSTEM, user, model: JUDGES[judgeId], effort: 'medium', json: true, maxTokens: 16000, timeoutMs: 900_000 }, `calib-${judgeId}-${id}`);
      const data = parseJsonObject<any>(response.text);
      if (!data?.scores || CRITERIA.some((c) => typeof data.scores[c] !== 'number') || typeof data.gesamtnote !== 'number' || typeof data.kinderbuchnaehe !== 'number') throw new Error('Unreadable grading: ' + response.text.slice(0, 200));
      const source = quoteNorm(story);
      const found = (q: unknown) => typeof q === 'string' && source.includes(quoteNorm(q).replace(/^"|"$/g, '').split(/\s*(?:\.\.\.|…)\s*/)[0].slice(0, 50));
      const graded = { id, episode, judge: judgeId, model: response.modelUsed, words: story.split(/\s+/).length, ...data,
        unterschiede: (data.unterschiede || []).map((u: any) => ({ ...u, zitatGefunden: found(u?.zitat) })),
        ki_spuren: (data.ki_spuren || []).map((u: any) => ({ ...u, zitatGefunden: found(u?.zitat) })),
        seconds: Math.round(response.durationMs / 1000) };
      await writeFile(join(dir, judgeId, `${id}.json`), JSON.stringify(graded, null, 2));
      console.log(`${judgeId} ${id} ${episode} → ${data.gesamtnote} (Nähe ${data.kinderbuchnaehe})`);
      return;
    } catch (error) { last = String(error); }
  }
  await writeFile(join(dir, judgeId, `${id}.error.json`), JSON.stringify({ id, episode, error: last }, null, 2));
  console.log(`${judgeId} ${id} ${episode} FAILED ${last.slice(0, 200)}`);
}

const pending = Object.entries(mapping).filter(([id, m]) => episodes.includes(m.episode) && !existsSync(join(dir, judgeId, `${id}.json`))).sort(() => Math.random() - 0.5);
console.log(JSON.stringify({ judge: judgeId, pending: pending.length }));
const queue = [...pending];
await Promise.all(Array.from({ length: Math.max(1, concurrency) }, async () => { for (let next = queue.shift(); next; next = queue.shift()) await grade(next[0], next[1].episode); }));
