/**
 * One story of the story lab on the production text engine of its lane, without database, Encore or pictures:
 *
 *   folge   Talea-Folge ("Eigene Geschichte", talea-folge-v1): Sol one-shot + Haiku editorial read + Sol local repairs
 *   series  Figurenabenteuer (character-series-v1): Sol episode + Haiku series editorial + Sol local repairs
 *
 * Models are production's (episodeProductionModels / SERIES_MODELS); only the transport differs: Sol through Codex (or
 * the OpenAI API when the Codex limit is reached), Haiku through Claude Code — never OpenRouter.
 *
 *   bun --env-file=.env.local run scripts/story-lab/run-story.ts --scenario folge-maerchen-noraben --out Logs/story-lab/r0/folge-maerchen-noraben
 *   [--writer openai/gpt-6.2-sol]  another writer for a trial
 *   [--blueprints scripts/story-lab/blueprints]  the writer gets a finished story plan (<scenario>.md) instead of
 *                                  inventing one; everything else stays production's
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { execSync } from 'node:child_process';
import bibles from '../../backend/story/character-series/series-bibles.json';
import { CHARACTER_SERIES_ENGINE, CHARACTER_SERIES_VERSION } from '../../backend/story/character-series/core';
import { SERIES_MODELS, SERIES_POLICY, seriesBudget } from '../../backend/story/character-series/authoring';
import { runCharacterSeriesTextEngine, seriesLlmBudget } from '../../backend/story/character-series/engine';
import { seriesLeadCandidate } from '../../backend/story/character-series/identity';
import { buildBrief } from '../../backend/story/storybook/context';
import { CostLedger } from '../../backend/story/storybook/llm';
import { normalizeAgeBand } from '../../backend/story/storybook/craft';
import { countWords } from '../../backend/story/storybook/checks';
import { selectRewardArtifacts, shortlistCastCandidates, toCastCandidate } from '../../backend/story/storybook/cast-selection';
import { episodeBudget, episodeProductionModels } from '../../backend/story/episode/craft';
import { EPISODE_PIPELINE_ID, runEpisodeTextEngine } from '../../backend/story/episode/engine';
import { createLabLlm, openAiFallbackCount } from './lab-llm';
import { FAMILIES, scenarioById } from './scenarios';

const args = process.argv.slice(2);
const opt = (name: string, fallback = '') => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
/** Production reads continuity beside the editor (character-series/continuity.ts); the lab switches it on per round. */
const continuityRead = process.env.STORY_LAB_CONTINUITY === 'on';
const scenario = scenarioById(opt('--scenario'));
const out = resolve(opt('--out', `Logs/story-lab/adhoc/${scenario.id}`));
const writerOverride = opt('--writer');
await mkdir(out, { recursive: true });

const heroes = FAMILIES[scenario.family];
const band = normalizeAgeBand(scenario.ageGroup);
const seed = `lab-${scenario.id}`;
const pool = JSON.parse(await readFile('exports/character-pool/2026-10-26/talea-characters-2026-10-26-optimiert.json', 'utf8'));
const labLlm = createLabLlm(out);
const blueprintFile = opt('--blueprints') ? join(opt('--blueprints'), `${scenario.id}.md`) : '';
const blueprint = blueprintFile ? await readFile(blueprintFile, 'utf8') : '';
/** Everything the task says about inventing an idea (first line up to FRAME) makes room for the finished plan. */
const withBlueprint = (user: string) => {
  const frame = user.indexOf('\nFRAME:');
  if (!/^TASK: Invent/.test(user) || frame < 0) throw new Error('The one-shot task has changed; adapt withBlueprint.');
  const taken = /^TAKEN NAMES:.*$/m.exec(user)?.[0] || '';
  return `TASK: Write one complete Talea story from the finished BLUEPRINT below — one a child wants to hear again and again and retells the next morning.
The idea is chosen and worked out; do not invent another one. Keep its rule, its big pictures, its running gag, its quiet moment, its brave sentence and its last laugh. You turn it into living scenes: what the figures want from each other, what they say, how they look at it. Leave out a detail rather than rush through it; add no second rule, no extra tool and no technical step. The heroes' nature colours how they talk and act. Give pool figures the blueprint's side roles where they truly fit; the others stay nameless.
Write it like a printed children's book read aloud: flowing paragraphs of two to five sentences; a one-sentence paragraph only for a bang or a punchline.
${taken}

BLUEPRINT:
${blueprint.trim()}
${user.slice(frame)}`;
};
const llm: typeof labLlm = Object.assign((request: Parameters<typeof labLlm>[0]) => labLlm(blueprint && request.stage === 'episode-oneshot' ? { ...request, user: withBlueprint(request.user) } : request), { calls: () => labLlm.calls() });
const ledger = new CostLedger();
const stages: Record<string, unknown> = {};
const observe = async (stage: string, payload: Record<string, unknown>) => {
  stages[`${String(Object.keys(stages).length).padStart(2, '0')}-${stage}`] = payload;
  await writeFile(join(out, `stage-${stage}.json`), JSON.stringify(payload, null, 2)).catch(() => undefined);
};
const git = (() => { try { return { sha: execSync('git rev-parse --short HEAD').toString().trim(), dirty: execSync('git status --porcelain backend/story').toString().trim().split('\n').filter(Boolean).length }; } catch { return null; } })();
const started = Date.now();

try {
  let result;
  let models;
  if (scenario.lane === 'series') {
    const bible = (bibles as any[]).find((b) => b.id === scenario.seriesId);
    if (!bible) throw new Error(`Unknown series ${scenario.seriesId}`);
    const lead = toCastCandidate(pool.find((row: any) => row.id === bible.characterId))!;
    const config: any = { avatarIds: heroes.map((h) => h.id), storybookMode: true, storybookEngine: CHARACTER_SERIES_ENGINE, characterSeriesVersion: CHARACTER_SERIES_VERSION, characterSeriesId: bible.id,
      genre: scenario.genre, setting: scenario.setting, ageGroup: scenario.ageGroup, length: scenario.length, language: 'de', humorLevel: scenario.humorLevel, suspenseLevel: scenario.suspenseLevel, requireHappyEnd: true, avatarIsHero: false };
    const brief = buildBrief({ config, band, budget: seriesBudget(scenario.length, band), heroes: heroes as any, candidates: [seriesLeadCandidate(lead)], artifacts: [], seed });
    brief.characterSeries = { bible, logs: [], ...(scenario.episode && scenario.episode > 1 ? { episodeOverride: scenario.episode } : {}) } as any;
    models = { ...SERIES_MODELS, ...(writerOverride ? { writer: writerOverride } : {}) };
    // Production's call cap and retries; the spend stop is lifted (subscription calls report list-price estimates).
    const bounded = seriesLlmBudget(llm, scenario.length, { ...SERIES_POLICY, llmStopAfterUSD: 5, longLlmStopAfterUSD: 5 });
    result = await runCharacterSeriesTextEngine({ brief, llm: bounded, ledger, models, observe, options: { continuityRead } });
  } else {
    const rows = pool;
    const artifactRows = JSON.parse(await readFile('Logs/talea-artifacts-2026-04-27T11-18-00-036Z.json', 'utf8'));
    const candidates = shortlistCastCandidates({ rows, genre: scenario.genre, setting: scenario.setting, band, excludeNames: new Set(heroes.map((h) => h.name.toLocaleLowerCase('de-DE'))), seed, limit: 6 });
    const artifacts = selectRewardArtifacts({ rows: artifactRows, genre: scenario.genre, excludeIds: new Set(), seed, language: 'de' });
    const config: any = { avatarIds: heroes.map((h) => h.id), storybookMode: true, storybookEngine: EPISODE_PIPELINE_ID, genre: scenario.genre, setting: scenario.setting, ageGroup: scenario.ageGroup, length: scenario.length,
      language: 'de', humorLevel: scenario.humorLevel, suspenseLevel: scenario.suspenseLevel, requireHappyEnd: true, avatarIsHero: true };
    const brief = buildBrief({ config, band, budget: episodeBudget(scenario.length, band), heroes: heroes as any, candidates, artifacts, seed });
    models = { ...episodeProductionModels(), ...(writerOverride ? { writer: writerOverride } : {}) };
    result = await runEpisodeTextEngine({ llm, brief, models, ledger, observe, options: { mode: 'one-shot', editorialReview: true, continuityRead } });
    // The engine carries on without its editorial read when that call fails. A CLI limit is no story result
    // (round r2 lost its editorial to the Claude 5-hour limit): fail as infrastructure so the round tries again.
    const skipped = Object.entries(stages).find(([key, payload]) => /editorial.*failed/.test(key) && /claude -p|codex exec|usage limit|rate limit|hit your .*limit/i.test(JSON.stringify(payload)));
    if (skipped) throw new Error(`editorial read skipped by infrastructure: ${JSON.stringify(skipped[1]).slice(0, 400)}`);
    await writeFile(join(out, 'cast.json'), JSON.stringify({ candidates: candidates.map((c) => c.name), artifacts: artifacts.map((a: any) => a.name), cast: result.episode.plan.cast }, null, 2));
  }
  const words = result.pages.map((page) => countWords(page.content));
  const report = {
    scenario, status: 'passed', git, models, seconds: Math.round((Date.now() - started) / 1000), title: result.title, description: result.description,
    pages: result.pages.map((p) => ({ order: p.order, title: p.title, content: p.content })), words, totalWords: words.reduce((a, b) => a + b, 0),
    chosen: result.chosen, revised: result.episode.revised, textQuality: result.textQuality, header: { rule: result.plan.worldRule, cast: result.episode.plan.cast.map((c) => `${c.name} (${c.from}, ${c.role})`) },
    calls: llm.calls(), openAiFallbacks: openAiFallbackCount(), costs: ledger.totals(), stages,
  };
  await writeFile(join(out, 'result.json'), JSON.stringify(report, null, 2));
  await writeFile(join(out, 'story.md'), `# ${result.title}\n\n_${result.description}_\n\n${result.pages.map((p) => `## ${p.title}\n\n${p.content}`).join('\n\n')}\n`);
  console.log(JSON.stringify({ scenario: scenario.id, status: 'passed', title: result.title, words: report.totalWords, seconds: report.seconds, calls: report.calls.length }));
} catch (error) {
  // Message first: a stack can come without it, and round.ts reads the message to tell a CLI limit from a model failure.
  const text = `${(error as Error)?.message || error}\n${(error as Error)?.stack || ''}`;
  await writeFile(join(out, 'failure.json'), JSON.stringify({ scenario, status: 'failed', git, error: text.slice(0, 2000), seconds: Math.round((Date.now() - started) / 1000), calls: llm.calls(), stages }, null, 2));
  console.log(JSON.stringify({ scenario: scenario.id, status: 'failed', error: String((error as Error)?.message || error).slice(0, 300) }));
  process.exitCode = 1;
}
