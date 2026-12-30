/**
 * The picture half of the story lab: draws the pictures of a story the lab has already written, with production's code
 * (guest portraits, reference plan, Luna direction, generateSeriesImages with the Luna check and Jev). The story text and
 * the portraits are reused, so two runs differ only in what is being compared: the image model, the director's prompt or
 * the picture prompt.
 *
 *   bun --env-file=.env.local run scripts/story-lab/pictures.ts --story Logs/story-lab-2026-12-04/r13/folge-magie-alexadrian \
 *       --name base [--via openrouter] [--image-model bfl:flux@3-image-klein] [--retries 0] [--direction-from <dir>] [--seed s1] [--dry]
 *
 * --retries 0 = first attempts only (the pass rate that drives cost); without it production's redraws run.
 * --steps 8 (FLUX 3 on Runware, billed by computing time; production draws with 16).
 * --direction-from reuses direction.json of another run (same scenes, other model or picture prompt).
 * --via openrouter --second-way: production's way while Runware refuses (same request, same redraw cap).
 * Needs OPENROUTER_API_KEY and RUNWARE_API_KEY. ≈ 2–4 ¢ per story with --retries 0. Only fictional children are sent.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import bibles from '../../backend/story/character-series/series-bibles.json';
import { SERIES_FALLBACK_IMAGE_POLICY, SERIES_IMAGE_MODEL, SERIES_IMAGE_REVIEW_FALLBACK_MODEL, SERIES_IMAGE_REVIEW_MODEL, SERIES_PICTURE_DIRECTION_MODEL, SERIES_POLICY, seriesBudget } from '../../backend/story/character-series/authoring';
import { CHARACTER_SERIES_ENGINE, CHARACTER_SERIES_VERSION } from '../../backend/story/character-series/core';
import { SERIES_LEAD_REFERENCES, seriesLeadCandidate, seriesReferenceAppearance } from '../../backend/story/character-series/identity';
import { directSeriesPictures, generateSeriesImages, SERIES_ART_DIRECTION } from '../../backend/story/character-series/pictures';
import { pictureHasPanels } from '../../backend/story/character-series/panels';
import { prepareSeriesVisualReferences } from '../../backend/story/character-series/visual-references';
import { FLUX3_KLEIN_MODEL, runwareImageModelOptions, runwareReferenceSettings } from '../../backend/ai/runware-image-model-options';
import { withTaleaImageStyle } from '../../backend/ai/image-style';
import { drawFallbackImage, FALLBACK_IMAGE_MODEL, FALLBACK_IMAGE_MODEL_LABEL } from '../../backend/ai/image-fallback';
import { episodeBudget, episodeProductionModels } from '../../backend/story/episode/craft';
import { EPISODE_PIPELINE_ID, runEpisodeTextEngine } from '../../backend/story/episode/engine';
import { directFolgePictures } from '../../backend/story/episode/pictures';
import { guestPortraitCheck, prepareGuestPortraits } from '../../backend/story/episode/guest-portraits';
import { createRunwareCaller } from '../../backend/story/library/images';
import { shortlistCastCandidates, selectRewardArtifacts, toCastCandidate } from '../../backend/story/storybook/cast-selection';
import { buildBrief } from '../../backend/story/storybook/context';
import { normalizeAgeBand } from '../../backend/story/storybook/craft';
import { castAppearance, speciesFromProfile, type VisualEntity } from '../../backend/story/storybook/illustration-stage';
import { isPublishable, type ImageOutcome, type ImageProvider } from '../../backend/story/storybook/images';
import { createOpenRouterJevPort } from '../../backend/story/storybook/jev-openrouter';
import { CostLedger, type StorybookLlm } from '../../backend/story/storybook/llm';
import { withPromptCache } from '../../backend/story/storybook/prompt-cache';
import { extractStorybookChoiceContent, isTruncatedFinishReason, resolveStorybookReasoning } from '../../backend/story/storybook/llm-guards';
import type { StoryPlan, StorybookPage } from '../../backend/story/storybook/types';
import { FAMILIES, scenarioById } from './scenarios';

const args = process.argv.slice(2);
const opt = (name: string, fallback = '') => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const storyDir = resolve(opt('--story'));
const saved = JSON.parse(await readFile(join(storyDir, 'result.json'), 'utf8'));
const scenario = scenarioById(saved.scenario.id);
const root = resolve(opt('--root', 'Logs/picture-lab'));
const seed = opt('--seed', 's1');
const imageModel = opt('--image-model', SERIES_IMAGE_MODEL);
const out = join(root, `${basename(resolve(storyDir, '..'))}-${scenario.id}`, opt('--name', 'base'));
const shared = join(root, `${basename(resolve(storyDir, '..'))}-${scenario.id}`, 'shared');
await mkdir(out, { recursive: true });
await mkdir(shared, { recursive: true });
await mkdir(join(root, 'heroes'), { recursive: true });
const key = process.env.OPENROUTER_API_KEY, runwareKey = process.env.RUNWARE_API_KEY;
if (!key || (!runwareKey && opt('--via') !== 'openrouter')) throw new Error('OPENROUTER_API_KEY and RUNWARE_API_KEY are needed.');

const ledger = new CostLedger();
let count = 0;
/** --direction-effort low|medium: how long the picture director thinks (production: medium). */
const directionEffort = opt('--direction-effort');
const llm: StorybookLlm = async (asked) => {
  const request = directionEffort && asked.stage === 'series-picture-direction' ? { ...asked, effort: directionEffort as typeof asked.effort } : asked;
  const prefix = `${String(++count).padStart(2, '0')}-${request.stage}`;
  const { imageInputs, ...metadata } = request;
  await writeFile(join(out, `${prefix}.request.json`), JSON.stringify({ ...metadata, imageInputCount: imageInputs?.length || 0 }, null, 2));
  const started = Date.now();
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(request.timeoutMs || 180_000),
    body: JSON.stringify(withPromptCache({ model: request.model, max_tokens: request.maxTokens, reasoning: resolveStorybookReasoning(request.model, request.effort, request.role), usage: { include: true }, ...(request.json ? { response_format: { type: 'json_object' } } : {}),
      messages: [{ role: 'system', content: request.json && !/json/i.test(`${request.system}${request.user}`) ? `${request.system}\nAnswer with one JSON object.` : request.system }, { role: 'user', content: imageInputs?.length ? [{ type: 'text', text: request.user }, ...imageInputs.map((url) => ({ type: 'image_url', image_url: { url } }))] : request.user }] }, request.stage)),
  });
  const data: any = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`HTTP ${response.status} ${data?.error?.message || ''}`.slice(0, 300));
  const result = { text: extractStorybookChoiceContent(data.choices?.[0]), modelUsed: data.model || request.model, usage: { prompt: data.usage?.prompt_tokens || 0, completion: data.usage?.completion_tokens || 0, total: data.usage?.total_tokens || 0, costUSD: data.usage?.cost || 0 }, durationMs: Date.now() - started, finishReason: data.choices?.[0]?.finish_reason };
  await writeFile(join(out, `${prefix}.response.json`), JSON.stringify(result, null, 2));
  if (!result.text || isTruncatedFinishReason(result.finishReason)) { ledger.recordCall(`${request.stage}-failed`, result, request.role); throw Object.assign(new Error(`Incomplete response (${result.finishReason})`), { billed: result }); }
  return result;
};

/**
 * --via openrouter: the same prompts and the same sheet on OpenRouter's image endpoint, for when no Runware key is at
 * hand. It has FLUX 3 Klein (0.8 ¢) and no FLUX.2 klein 9B, and takes no reference regions: fine for comparing prompts
 * and directions with each other, not for production's pass rate or price.
 */
const viaOpenRouter = opt('--via') === 'openrouter';
const OPENROUTER_IMAGE_MODEL = opt('--openrouter-model', FALLBACK_IMAGE_MODEL);
let drawn = 0;
/** --second-way: exactly what production draws and spends while Runware refuses (backend/ai/image-fallback.ts). */
const secondWay = args.includes('--second-way');
const openRouterProvider: ImageProvider = async (request) => {
  if (secondWay) {
    const result = await drawFallbackImage({ ...request, prompt: withTaleaImageStyle(request.prompt, request.imageStyle).replace(/\s+/g, ' ').trim() }, { apiKey: key });
    if (result.dataUrl) await writeFile(join(out, `attempt-${String(++drawn).padStart(2, '0')}-p${request.page ?? 'x'}.jpg`), await bytes(result.dataUrl));
    return { url: result.dataUrl, costUSD: result.costUSD, ...(result.dataUrl ? {} : { refused: true, httpStatus: result.status }) };
  }
  const square = request.width === request.height;
  const response = await fetch('https://openrouter.ai/api/v1/images', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(180_000),
    body: JSON.stringify({ model: OPENROUTER_IMAGE_MODEL, prompt: withTaleaImageStyle(request.prompt, request.imageStyle).replace(/\s+/g, ' ').trim(), aspect_ratio: square ? '1:1' : '3:2', resolution: '768', output_format: 'jpeg', seed: request.seed,
      ...(request.referenceImages.length ? { input_references: request.referenceImages.map((url) => ({ type: 'image_url', image_url: { url } })) } : {}) }),
  });
  const data: any = await response.json().catch(() => ({}));
  if (!response.ok || !data.data?.[0]) throw new Error(`OpenRouter images ${response.status}: ${JSON.stringify(data.error || data).slice(0, 300)}`);
  const picture = Buffer.from(data.data[0].b64_json, 'base64');
  await writeFile(join(out, `attempt-${String(++drawn).padStart(2, '0')}-p${request.page ?? 'x'}.jpg`), picture);
  return { url: dataUri(picture), costUSD: Number(data.usage?.cost) || 0 };
};
const call = createRunwareCaller(runwareKey || '');
const providerFor = (model: string): ImageProvider => viaOpenRouter ? openRouterProvider : async (request) => {
  const task: Record<string, unknown> = {
    taskType: 'imageInference', taskUUID: crypto.randomUUID(), model, numberResults: 1, outputType: ['URL'], includeCost: true,
    ...runwareImageModelOptions({ model, CFGScale: 4, outputFormat: 'JPEG', ...(opt('--steps') ? { steps: Number(opt('--steps')) } : {}) }),
    width: Math.round(request.width / 64) * 64, height: Math.round(request.height / 64) * 64, seed: request.seed,
    positivePrompt: withTaleaImageStyle(request.prompt, request.imageStyle).replace(/\s+/g, ' ').trim(),
    ...(request.referenceImages.length ? { inputs: { referenceImages: request.referenceImages } } : {}),
    ...runwareReferenceSettings(model, request.referenceRegions, request.referenceImages.length),
  };
  const response = await call(task as any);
  return { url: response.imageURL, costUSD: response.cost };
};
const bytes = async (url: string) => Buffer.from(url.startsWith('data:') ? await (await fetch(url)).arrayBuffer() : await (await fetch(url, { signal: AbortSignal.timeout(30_000) })).arrayBuffer());
const dataUri = (buffer: Buffer) => `data:image/${buffer[0] === 0xff ? 'jpeg' : buffer.subarray(8, 12).toString() === 'WEBP' ? 'webp' : 'png'};base64,${buffer.toString('base64')}`;
const inline = async (path: string) => dataUri(await readFile(path));
/** Pool portraits as production reads them; a missing one leaves the figure without a reference. */
const pooled = async (url: string | undefined) => {
  if (!url) return undefined;
  const source = url.startsWith('bucket://') ? `https://backend-2-production-3de1.up.railway.app/story/image?key=${encodeURIComponent(url.replace(/^bucket:\/\/[^/]+\//, ''))}` : url;
  try { const response = await fetch(source, { signal: AbortSignal.timeout(20_000) }); return response.ok ? dataUri(Buffer.from(await response.arrayBuffer())) : undefined; } catch { return undefined; }
};

/** The lab's fictional children: two published Originals children under other names, the rest drawn once and kept. */
const HERO_FILES: Record<string, string> = {
  'fictional-nora': 'frontend/public/library/series/bruno-der-flunkerfisch/characters/ella.webp',
  'fictional-ben': 'frontend/public/library/series/die-monster-muellabfuhr/characters/jona.webp',
};
let setupCostUSD = 0;
const heroes: VisualEntity[] = await Promise.all(FAMILIES[scenario.family].map(async (hero) => {
  const look = String((hero.visualProfile.consistentDescriptors as string[])[0]);
  const file = HERO_FILES[hero.id] || join(root, 'heroes', `${hero.id}.jpg`);
  if (!existsSync(file)) {
    const drawn = await providerFor('bfl:flux@3-image-klein')({ prompt: `Character reference picture: ${look}, ${hero.age} years old. The whole figure is visible in a calm natural standing pose, three-quarter view, centered with space around it, alone on a plain pure white background.`, negativePrompt: '', referenceImages: [], width: 768, height: 768, seed: 4711 + hero.age } as any);
    setupCostUSD += drawn.costUSD || 0;
    await writeFile(file, await bytes(drawn.url!));
  }
  return { id: hero.id, name: hero.name, kind: 'character', role: 'hero', species: 'human', isHuman: true, appearance: look, referenceContext: `${hero.age} years old, ${look.split(',').slice(0, 2).join(',')}`, forbidden: [], referenceUrl: await inline(file) } as VisualEntity;
}));

const band = normalizeAgeBand(scenario.ageGroup);
const labSeed = `lab-${scenario.id}`;
const pool = JSON.parse(await readFile('exports/character-pool/2026-10-26/talea-characters-2026-10-26-optimiert.json', 'utf8'));
const pages: StorybookPage[] = saved.pages.map((page: any) => ({ ...page, paragraphs: page.content.split(/\n\n/) }));
const briefHeroes = FAMILIES[scenario.family] as any;
let entities: VisualEntity[];
let guestIds: string[] = [];
let plan: StoryPlan | undefined;
let brief: ReturnType<typeof buildBrief>;
if (scenario.lane === 'series') {
  const bible = (bibles as any[]).find((b) => b.id === scenario.seriesId);
  const lead = toCastCandidate(pool.find((row: any) => row.id === bible.characterId))!;
  const config: any = { avatarIds: briefHeroes.map((h: any) => h.id), storybookMode: true, storybookEngine: CHARACTER_SERIES_ENGINE, characterSeriesVersion: CHARACTER_SERIES_VERSION, characterSeriesId: bible.id, genre: scenario.genre, setting: scenario.setting, ageGroup: scenario.ageGroup, length: scenario.length, language: 'de', humorLevel: scenario.humorLevel, suspenseLevel: scenario.suspenseLevel, requireHappyEnd: true, avatarIsHero: false };
  brief = buildBrief({ config, band, budget: seriesBudget(scenario.length, band), heroes: briefHeroes, candidates: [seriesLeadCandidate(lead)], artifacts: [], seed: labSeed });
  brief.characterSeries = { bible, logs: [], ...(scenario.episode && scenario.episode > 1 ? { episodeOverride: scenario.episode } : {}) } as any;
  entities = [
    { id: bible.characterId, name: bible.characterName, kind: 'character', role: 'cast', ...speciesFromProfile(lead.visualProfile, lead.species), appearance: seriesReferenceAppearance(castAppearance(lead.visualProfile, lead.physicalDescription)), forbidden: [], referenceUrl: await inline('frontend/public' + SERIES_LEAD_REFERENCES[bible.id]) } as VisualEntity,
    ...heroes,
  ];
} else {
  const candidates = shortlistCastCandidates({ rows: pool, genre: scenario.genre, setting: scenario.setting, band, excludeNames: new Set(briefHeroes.map((h: any) => h.name.toLocaleLowerCase('de-DE'))), seed: labSeed, limit: 6 });
  const artifacts = selectRewardArtifacts({ rows: JSON.parse(await readFile('Logs/talea-artifacts-2026-04-27T11-18-00-036Z.json', 'utf8')), genre: scenario.genre, excludeIds: new Set(), seed: labSeed, language: 'de' });
  const config: any = { avatarIds: briefHeroes.map((h: any) => h.id), storybookMode: true, storybookEngine: EPISODE_PIPELINE_ID, genre: scenario.genre, setting: scenario.setting, ageGroup: scenario.ageGroup, length: scenario.length, language: 'de', humorLevel: scenario.humorLevel, suspenseLevel: scenario.suspenseLevel, requireHappyEnd: true, avatarIsHero: true };
  brief = buildBrief({ config, band, budget: episodeBudget(scenario.length, band), heroes: briefHeroes, candidates, artifacts, seed: labSeed });
  // The one-shot answer again through the engine, free: its header becomes the plan and the new figures.
  const draft = JSON.parse(await readFile(join(storyDir, '01-episode-oneshot.response.json'), 'utf8'));
  const replay: StorybookLlm = async () => ({ ...draft, usage: { prompt: 0, completion: 0, total: 0, costUSD: 0 } });
  const text = await runEpisodeTextEngine({ llm: replay, brief, models: episodeProductionModels(), ledger: new CostLedger(), options: { mode: 'one-shot', editorialReview: false } });
  plan = text.plan;
  guestIds = text.episode.guests.map((guest) => guest.id);
  const members = plan.cast.map((member) => candidates.find((c) => c.id === member.id) || text.episode.guests.find((g) => g.id === member.id)).filter(Boolean) as typeof candidates;
  entities = [...heroes, ...(await Promise.all(members.map(async (member) => ({ id: member.id, name: member.name, kind: 'character' as const, role: 'cast' as const, ...speciesFromProfile(member.visualProfile, member.species),
    appearance: seriesReferenceAppearance(castAppearance(member.visualProfile, member.physicalDescription)), forbidden: [], referenceUrl: await pooled((member as any).imageUrl) } as VisualEntity))))];
}

// Portraits and object references are drawn once per story and shared by every run.
const readable = async (url: string) => dataUri(await bytes(url));
const sharedFile = join(shared, 'entities.json');
let reservedCalls = 0;
if (existsSync(sharedFile)) {
  const cached = JSON.parse(await readFile(sharedFile, 'utf8'));
  entities = cached.entities; reservedCalls = cached.calls;
} else {
  const provider = providerFor(SERIES_IMAGE_MODEL);
  const portraits = guestIds.length ? await prepareGuestPortraits({ entities, guestIds, provider, seed: labSeed, readableReference: readable, portraitStyle: SERIES_ART_DIRECTION, check: guestPortraitCheck(llm, SERIES_IMAGE_REVIEW_MODEL, (response) => ledger.recordCall('guest-portrait-check', response, 'support')) })
    : { entities, portraits: [], calls: 0, costUSD: 0 };
  const references = await prepareSeriesVisualReferences({ pages, entities: portraits.entities, llm, model: SERIES_PICTURE_DIRECTION_MODEL, provider, seed: labSeed, readableReference: readable, recordCall: (response) => ledger.recordCall('series-visual-reference-plan', response, 'support') });
  entities = references.entities;
  reservedCalls = portraits.calls + references.calls;
  setupCostUSD += portraits.costUSD + references.costUSD;
  await writeFile(sharedFile, JSON.stringify({ entities, calls: reservedCalls }));
  for (const entity of entities) if (entity.referenceUrl) await writeFile(join(shared, `portrait-${entity.name.replace(/[^\p{L}\d]+/gu, '_')}.jpg`), await bytes(entity.referenceUrl));
}

const directionFile = opt('--direction-from') ? join(resolve(opt('--direction-from')), 'direction.json') : '';
const directed = directionFile ? JSON.parse(await readFile(directionFile, 'utf8')) : await (async () => {
  const input = { llm, model: SERIES_PICTURE_DIRECTION_MODEL, brief, title: saved.title, pages, entities, imageModel: viaOpenRouter && /flux-3/.test(OPENROUTER_IMAGE_MODEL) ? FLUX3_KLEIN_MODEL : imageModel };
  const direction = scenario.lane === 'series' ? await directSeriesPictures(input) : await directFolgePictures({ ...input, plan: plan! });
  ledger.recordCall('series-picture-direction', direction.director.call!, 'support');
  if (direction.director.repairCall) ledger.recordCall('series-picture-plan-repair', direction.director.repairCall, 'support');
  return { illustrations: direction.illustrations, slots: direction.slots, pages: direction.pages, repairReasons: direction.director.repairReasons };
})();
await writeFile(join(out, 'direction.json'), JSON.stringify(directed, null, 2));
if (args.includes('--dry')) { console.log(JSON.stringify([directed.illustrations.cover, ...directed.illustrations.pages].map((s: any) => ({ page: s.page, onStage: s.onStage, beat: s.visualBeat, scene: s.scene })), null, 1)); process.exit(0); }

const retries = args.includes('--retries') ? Number(opt('--retries')) : SERIES_POLICY.imageRetries;
const images = await generateSeriesImages({
  illustrations: directed.illustrations, entities, provider: providerFor(imageModel), imageModel: secondWay ? FALLBACK_IMAGE_MODEL_LABEL : imageModel, seed: `${labSeed}:${seed}`, llm,
  visionModel: SERIES_IMAGE_REVIEW_MODEL, visionFallbackModel: SERIES_IMAGE_REVIEW_FALLBACK_MODEL,
  pageTexts: Object.fromEntries(directed.pages.map((page: any) => [page.order, page.content])),
  chapterByPage: Object.fromEntries(directed.slots.map((slot: any, index: number) => [index + 1, slot.chapter])),
  reservedImageCalls: reservedCalls, panelCheck: pictureHasPanels, jev: createOpenRouterJevPort(() => key),
  policy: secondWay ? SERIES_FALLBACK_IMAGE_POLICY : { ...SERIES_POLICY, imageRetries: retries },
});
images.qaCalls.forEach((response, index) => ledger.recordCall(`image-qa-${index + 1}`, response, 'support'));
images.jevCalls?.forEach((response, index) => ledger.recordCall(`image-jev-${index + 1}`, response, 'support'));
const outcomes = [images.cover!, ...images.pages.values()] as ImageOutcome[];
const rows = [];
for (const outcome of outcomes) {
  const name = outcome.page === 0 ? 'cover' : `bild-${outcome.page}`;
  const attempts = (outcome.history || []).filter((h) => h.url);
  await writeFile(join(out, `prompt-${name}.txt`), outcome.prompt || '');
  if (outcome.url) await writeFile(join(out, `${name}.jpg`), await bytes(outcome.url));
  rows.push({ page: outcome.page, status: outcome.status, publishable: isPublishable(outcome), first: attempts[0]?.status, attempts: outcome.attempts, notes: outcome.history?.map((h) => ({ kind: h.kind, status: h.status, notes: h.notes })) });
}
const totals = ledger.totals();
const report = { story: saved.title, scenario: scenario.id, imageModel: viaOpenRouter ? `openrouter:${OPENROUTER_IMAGE_MODEL}` : imageModel, retries, seed, firstPassed: rows.filter((r) => r.first === 'passed').length, printed: rows.filter((r) => r.publishable).length, planned: rows.length, imageCalls: images.imageCalls,
  cents: { images: +(images.imageCostUSD * 100).toFixed(2), perImage: +(images.imageCostUSD * 100 / Math.max(1, images.imageCalls)).toFixed(3), llm: +(totals.costUSD * 100).toFixed(2), setup: +(setupCostUSD * 100).toFixed(2) }, rows };
await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, rows: rows.map((r) => `${r.page}:${r.status}${r.attempts > 1 ? `(${r.attempts})` : ''}`).join(' ') }));
