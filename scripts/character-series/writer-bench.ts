/**
 * Writer benchmark for the Figurenabenteuer text pipeline (character-series-v1, episode 1, fictional Nora and Ben).
 * Only the writer changes: the draft (`series-author`) and the writer's local repairs (`series-local-repair*`) go to the
 * chosen model and provider; the editorial review stays production's (Haiku 5.5 via OpenRouter). Brief and seed are the
 * same for every model of a series, so every writer receives the identical prompt. No pictures, no database writes.
 *
 *   bun --env-file=.env.local run scripts/character-series/writer-bench.ts --series tilda-tueftel \
 *     --label sol-6.2 --provider codex --writer gpt-6.2-sol --out Logs/writer-bench-2026-12-04/tilda-tueftel/sol-6.2/run-1
 *
 * Providers: openrouter (OPENROUTER_API_KEY, model id as on OpenRouter), codex (ChatGPT subscription via the Codex
 * desktop CLI, CODEX_BIN), claude (Claude subscription via the Claude Code CLI, CLAUDE_BIN; never an API key).
 * Subscription runs report a list-price equivalent so the costs stay comparable.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import bibles from '../../backend/story/character-series/series-bibles.json';
import { CHARACTER_SERIES_ENGINE, CHARACTER_SERIES_VERSION } from '../../backend/story/character-series/core';
import { SERIES_MODELS, SERIES_POLICY, seriesBudget } from '../../backend/story/character-series/authoring';
import { runCharacterSeriesTextEngine, seriesLlmBudget } from '../../backend/story/character-series/engine';
import { buildBrief } from '../../backend/story/storybook/context';
import { CostLedger, type LlmCallResult, type LlmRequest, type StorybookLlm } from '../../backend/story/storybook/llm';
import { resolveStorybookReasoning, isTruncatedFinishReason } from '../../backend/story/storybook/llm-guards';
import { callOpenRouter, callSubscription } from './bench-llm';
import { toCastCandidate } from '../../backend/story/storybook/cast-selection';
import { seriesLeadCandidate } from '../../backend/story/character-series/identity';

const args = process.argv.slice(2);
const opt = (name: string, fallback = '') => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const seriesId = opt('--series', 'tilda-tueftel');
const label = opt('--label');
const provider = opt('--provider', 'openrouter') as 'openrouter' | 'codex' | 'claude';
const writer = opt('--writer');
if (!label || !writer || !['openrouter', 'codex', 'claude'].includes(provider)) throw new Error('Use --label, --writer and --provider openrouter|codex|claude.');
const out = resolve(opt('--out', `Logs/writer-bench/${seriesId}/${label}/run-1`));
const bible = bibles.find(b => b.id === seriesId);
if (!bible) throw new Error('Unknown series.');
await mkdir(out, { recursive: true });
const key = process.env.OPENROUTER_API_KEY || process.env.OpenRouterAPIKey;
if (!key) throw new Error('No OpenRouter key available.');
const pool = JSON.parse(await readFile('exports/character-pool/2026-10-26/talea-characters-2026-10-26-optimiert.json', 'utf8'));
const lead = toCastCandidate(pool.find((r: any) => r.id === bible.characterId))!;
// The same fictional children as every Figurenwelt pilot (scripts/character-series/pilot-v2.ts); pictures are not drawn.
const avatars = [
  { id: 'fictional-nora', name: 'Nora', age: 8, description: 'Neugierig, praktisch, manchmal vorschnell. Plant gern und muss Ben zu Wort kommen lassen.', imageUrl: '', appearance: 'human girl, brown hair in short pigtails, large round red glasses, yellow raincoat over green striped shirt, blue jeans, red shoes' },
  { id: 'fictional-ben', name: 'Ben', age: 7, description: 'Beobachtet genau, stellt kurze Fragen, trockener Humor. Möchte mitentscheiden.', imageUrl: '', appearance: 'human boy, brown skin, short tightly curled dark hair, blue hoodie, orange reflective vest, blue jeans, yellow rubber boots' },
];
const config: any = { avatarIds: avatars.map(a => a.id), storybookMode: true, storybookEngine: CHARACTER_SERIES_ENGINE, characterSeriesVersion: CHARACTER_SERIES_VERSION, characterSeriesId: seriesId, genre: 'adventure', setting: 'mountain', ageGroup: '6-8', length: 'medium', language: 'de', humorLevel: 2, suspenseLevel: 2, requireHappyEnd: true, avatarIsHero: false };
const brief = buildBrief({ config, band: '6-8', budget: seriesBudget(config.length, '6-8'), heroes: avatars, candidates: [seriesLeadCandidate(lead)], artifacts: [], seed: `series-v2-${seriesId}-1` });
brief.characterSeries = { bible, logs: [] };

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
let count = 0;
const writerStages: { stage: string; provider: string; model: string; seconds: number; costUSD: number; costKind: string; tokens: Record<string, number> }[] = [];

// --writer-reasoning off|low|medium: a screening override for a writer whose family the production mapping treats wrongly
// (MiniMax M4 demands reasoning, Mistral Large 4 thought past the draft's token limit). Production runs without it.
const writerReasoning = opt('--writer-reasoning');
async function openRouter(request: LlmRequest): Promise<LlmCallResult> {
  const override = request.role === 'writer' && writerReasoning ? (writerReasoning === 'off' ? { enabled: false, exclude: true } : { effort: writerReasoning, exclude: true }) : undefined;
  const result = await callOpenRouter({ ...request, effort: request.effort || 'none', reasoning: override ?? resolveStorybookReasoning(request.model, request.effort, request.role) });
  if (!result.text || isTruncatedFinishReason(result.finishReason)) throw Object.assign(new Error(`Incomplete model response (${result.finishReason}).`), { billed: result });
  return result;
}

const rawLlm: StorybookLlm = async request => {
  const prefix = `${String(++count).padStart(2, '0')}-${request.stage}`;
  const isWriter = request.role === 'writer';
  const routed = isWriter ? { ...request, model: writer } : request;
  await writeFile(join(out, prefix + '.request.json'), JSON.stringify({ ...routed, provider: isWriter ? provider : 'openrouter', systemSha: sha(routed.system), userSha: sha(routed.user) }, null, 2));
  console.log(`[${label}/${seriesId}] ${request.stage} · ${isWriter ? `${provider}:${writer}` : request.model}`);
  try {
    const result = isWriter && provider !== 'openrouter' ? await callSubscription(provider, { ...routed, effort: routed.effort || 'low' }, join(out, prefix + '.cli')) : await openRouter(routed);
    await writeFile(join(out, prefix + '.response.json'), JSON.stringify(result, null, 2));
    if (isWriter) writerStages.push({ stage: request.stage, provider, model: result.modelUsed, seconds: Math.round(result.durationMs / 1000), costUSD: result.usage.costUSD, costKind: provider === 'openrouter' ? 'billed' : 'list-price-equivalent', tokens: { prompt: result.usage.prompt, completion: result.usage.completion } });
    return result;
  } catch (error) {
    await writeFile(join(out, prefix + '.error.json'), JSON.stringify({ error: String(error) }, null, 2));
    throw error;
  }
};
// Production's call cap and retries; the spend stop is lifted so an expensive writer still finishes (reported below).
const llm = seriesLlmBudget(rawLlm, 'medium', { ...SERIES_POLICY, llmStopAfterUSD: 2, longLlmStopAfterUSD: 2 });
const ledger = new CostLedger();
const started = Date.now();
const findings: Record<string, unknown> = {};
try {
  const result = await runCharacterSeriesTextEngine({ brief, llm, ledger, models: { ...SERIES_MODELS, writer },
    observe: async (stage, payload) => { if (/findings|rejected|applied|skipped|unreadable|unsupported|corrected|complete/.test(stage)) findings[stage + '#' + Object.keys(findings).length] = payload; await writeFile(join(out, 'stage-' + stage + '.json'), JSON.stringify(payload, null, 2)); } });
  const totals = ledger.totals();
  const writerCost = writerStages.reduce((s, w) => s + w.costUSD, 0);
  const report = { seriesId, label, provider, writer, writerReasoning: writerReasoning || undefined, engine: CHARACTER_SERIES_ENGINE, version: CHARACTER_SERIES_VERSION, status: 'passed', seconds: Math.round((Date.now() - started) / 1000), title: result.title, description: result.description,
    pages: result.pages.map(p => ({ order: p.order, title: p.title, content: p.content })), chosen: result.chosen, revised: result.episode.revised, textQuality: result.textQuality, guests: result.episode.guests.map(g => g.name),
    writerStages, findings, stages: ledger.all(), costs: { ...totals, writerUSD: writerCost, editorUSD: totals.costUSD - writerCost, fitsProductionTextBudget: totals.costUSD <= SERIES_POLICY.llmStopAfterUSD } };
  await writeFile(join(out, 'result.json'), JSON.stringify(report, null, 2));
  await writeFile(join(out, 'story.md'), `# ${result.title}\n\n${result.description}\n\n${result.pages.map(p => `## ${p.title}\n\n${p.content}`).join('\n\n')}\n`);
  console.log(JSON.stringify({ label, seriesId, status: 'passed', title: result.title, seconds: report.seconds, costUSD: totals.costUSD, writerUSD: writerCost }));
} catch (error) {
  const totals = ledger.totals();
  await writeFile(join(out, 'failure.json'), JSON.stringify({ seriesId, label, provider, writer, status: 'failed', error: String(error), seconds: Math.round((Date.now() - started) / 1000), writerStages, findings, stages: ledger.all(), costs: totals }, null, 2));
  console.log(JSON.stringify({ label, seriesId, status: 'failed', error: String(error).slice(0, 300) }));
  process.exitCode = 1;
}
