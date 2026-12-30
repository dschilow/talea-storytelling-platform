/**
 * Storybook Mode Story Generation (storybook-v2) — the Bilderbuch-Modus.
 *
 * An independent generation lane; it does not import or modify the dev-mode,
 * standard or book-workshop engines. This file is the Encore adapter: it loads
 * what the story needs from the database, runs the pure engine in
 * ./storybook/engine.ts, illustrates the result and records side effects.
 *
 * The lane, in one line per stage (models in ./storybook/llm.ts):
 *
 *   casting      pool shortlist + artifact per wizard (brought = mandatory)
 *   concept      3 pitches on 3 proven picture-book engines        gpt-6-luna
 *   plan         strongest pitch → page plan                       gpt-6-luna
 *   draft        the story                                         wizard model
 *   review       cold read, 0-10 against real picture books        other family
 *   revision     whole story once more with every note             wizard model
 *   final-ab     draft vs revision, blind                          other family
 *   illustration one action shot per page, ≤3 characters           gpt-6-luna
 *   images       per-page identity sheet + vision check + 1 retry  runware + luna
 *   development  trait growth with a reason from the text          gpt-6-luna
 *
 * Why it was rebuilt (storybook-v1, measured): premises came from a bank whose
 * variation axes swapped objects independently and produced incoherent
 * situations; one model wrote, judged and line-edited; a connective quota made
 * the prose stiff; the page images used one sprite of the whole cast, which is
 * how children grew animal ears.
 */

import { createHash } from "crypto";
import { ai } from "~encore/clients";
import { storyDB } from "./db";
import { publishWithTimeout } from "../helpers/pubsubTimeout";
import { logTopic } from "../log/logger";
import { resolveImageUrlForClient, resolveImageUrlForProxyAccess } from "../helpers/bucket-storage";
import { buildArtifactImageUrlForClient } from "../helpers/image-proxy";
import { recordStoryArtifact } from "./artifact-matcher";
import { recordBroughtArtifact } from "./artifact-treasury";
import { normalizeAgeBand, resolveLengthBudget } from "./storybook/craft";
import { buildBrief } from "./storybook/context";
import { loadArtifactOptions, loadCastCandidates, recordCastUsage } from "./storybook/casting";
import { loadPoolRows } from "./storybook/casting";
import type { TextEngineResult } from "./storybook/engine";
import { toCastCandidate } from "./storybook/cast-selection";
import { QUALITY_SERIES_ENGINE, QUALITY_SERIES_MODELS, QUALITY_SERIES_POLICY, isCharacterSeriesEngine } from "./character-series-quality/profile";
import { directQualitySeriesPictures } from "./character-series-quality/direction";
import { runQualitySeriesTextEngine } from "./character-series-quality/text";
import { generateQualitySeriesImages } from "./character-series-quality/images";
import { CHARACTER_SERIES_ENGINE } from "./character-series/core";
import { SERIES_FALLBACK_IMAGE_POLICY, SERIES_MODELS, SERIES_POLICY, SERIES_IMAGE_MODEL, SERIES_IMAGE_REVIEW_MODEL, SERIES_IMAGE_REVIEW_FALLBACK_MODEL, SERIES_PICTURE_DIRECTION_MODEL, seriesBudget } from "./character-series/authoring";
import { SERIES_NARRATIVES } from "./character-series/narrative";
import { runCharacterSeriesTextEngine, seriesLlmBudget } from "./character-series/engine";
import { continuityReadEnabled } from "./character-series/continuity";
import { StorybookSafetyBlock } from "./storybook/llm-guards";
import { directSeriesPictures, generateSeriesImages, SERIES_ART_DIRECTION } from "./character-series/pictures";
import { seriesAvatarAppearance, seriesAvatarReferenceContext, seriesLeadCandidate, seriesLeadReference, seriesReferenceAppearance } from "./character-series/identity";
import { prepareSeriesVisualReferences } from "./character-series/visual-references";
import { seriesCraftMemory } from "./character-series/variety";
import { pictureHasPanels } from "./character-series/panels";
import { loadSeriesVisualReferences } from "./character-series/repository";
import { loadHeroMemories, loadStorybookHistory } from "./storybook/history";
import { CostLedger, resolveStorybookModels } from "./storybook/llm";
import { createOpenRouterStorybookLlm } from "./storybook/llm-openrouter";
import { runStorybookTextEngine, STORYBOOK_PIPELINE_ID } from "./storybook/engine";
import { runWonderTextEngine, WONDER_PIPELINE_ID } from "./wonder/engine";
import { wonderBudget } from "./wonder/library";
import { EPISODE_PIPELINE_ID, resolveEpisodeMode, resolveEpisodeServiceTier, runEpisodeTextEngine } from "./episode/engine";
import { episodeBudget, episodeProductionLlm, episodeProductionModels } from "./episode/craft";
import { chapterPictures, coverStandIn, directFolgePictures, type EpisodeDirection } from "./episode/pictures";
import { guestPortraitCheck, prepareGuestPortraits } from "./episode/guest-portraits";
import type { EpisodeResult } from "./episode/types";
import { castAppearance, describeReferenceLooks, heroAppearance, runDirectorStage, speciesFromProfile, type VisualEntity } from "./storybook/illustration-stage";
import { generateStorybookImages, isPublishable, publishableImageUrl, type ImageProvider, type StorybookImagesResult } from "./storybook/images";
import { createOpenRouterJevPort } from "./storybook/jev-openrouter";
import { resolveOpenRouterApiKey } from "./openrouter-generation";
import { storybookQuality } from "./storybook/quality";
import { runDevelopmentStage } from "./storybook/developments";
import { learningGoal } from "./storybook/learning";
import { artifactHeadToken, countWords } from "./storybook/checks";
import { createStorybookImageProvider } from "./storybook/image-provider";
import { FALLBACK_IMAGE_MODEL_LABEL } from "../ai/image-fallback";
import { FLUX3_KLEIN_MODEL } from "../ai/runware-image-model-options";
import type { CastCandidate, StorybookGeneratedStory, StorybookGenerationInput } from "./storybook/types";

export { STORYBOOK_PIPELINE_ID };
export type { StorybookGenerationInput, StorybookGeneratedStory, StorybookHero } from "./storybook/types";

/**
 * FLUX.2 [klein] 4B (runware:400@4), 4 steps, 1024², acceleration high, CFG 4. Switched from the 9B
 * (runware:400@2) on 2026-10-15 after scripts/image-bench (1,298 pictures, docs/bild-modelle-benchmark-
 * 2026-10-15.de.md): across all runs 90 % usable vs 85 % for the 9B (not significant), ~0.13 ¢ vs ~0.19 ¢
 * per picture. The A/B of 2026-09-29 (14/16 vs 7/16 clean for the 9B) ran on an older prompt and sheet
 * pipeline and is not reproduced by the current one. Override: TALEA_STORYBOOK_IMAGE_MODEL (set it to
 * runware:400@2 to go back).
 */
export const IMAGE_MODEL = process.env.TALEA_STORYBOOK_IMAGE_MODEL || "runware:400@4";


function stableSeed(input: StorybookGenerationInput): string {
  return createHash("sha256")
    .update([input.storyId || "", input.userId || "", input.heroes.map((hero) => hero.name).join("|"), input.config.genre || "", input.config.setting || ""].join("::"))
    .digest("hex")
    .slice(0, 16);
}

async function logStage(storyId: string | undefined, stage: string, payload: Record<string, unknown>, pipeline: string = STORYBOOK_PIPELINE_ID): Promise<void> {
  try {
    await publishWithTimeout(logTopic as any, {
      source: "storybook-generation-stage",
      timestamp: new Date(),
      request: { pipeline, stage, storyId },
      response: payload,
      metadata: { pipeline, stage, storyId },
    });
  } catch {
    // Logging must never take generation down.
  }
}

function pageTitle(language: string | undefined, order: number): string {
  const lang = String(language || "de").toLowerCase();
  if (lang.startsWith("en")) return `Page ${order}`;
  if (lang.startsWith("fr")) return `Page ${order}`;
  if (lang.startsWith("es")) return `Página ${order}`;
  if (lang.startsWith("it")) return `Pagina ${order}`;
  if (lang.startsWith("nl")) return `Pagina ${order}`;
  if (lang.startsWith("ru")) return `Страница ${order}`;
  return `Seite ${order}`;
}

/** Runware through the ai service; stored URL for the story, readable URL for the vision check. */
export function encoreImageProvider(storyId: string | undefined, model = IMAGE_MODEL): ImageProvider {
  // Prefer direct storage for vision/editing; if signing fails, the existing proxy is still worth a try.
  return createStorybookImageProvider({ storyId, model, generateImage: request => ai.generateImage(request), resolveForVision: async url => await readableReference(url) || await resolveImageUrlForClient(url) });
}

export async function readableReference(imageUrl: string | undefined): Promise<string | undefined> {
  if (!imageUrl) return undefined;
  try {
    // Model references are read server-side. Do not fetch our own public image proxy:
    // f346d2d6 lost six of seven pictures when that proxy returned HTTP 500 for the avatars.
    const resolved = await resolveImageUrlForProxyAccess(imageUrl);
    return resolved && /^(https?:|data:image\/)/i.test(resolved) ? resolved : undefined;
  } catch {
    return undefined;
  }
}

export async function generateStoryStorybookMode(input: StorybookGenerationInput): Promise<StorybookGeneratedStory> {
  const startedAt = Date.now();
  const { config } = input;
  const wonderMode = config.storybookEngine === WONDER_PIPELINE_ID;
  // Talea-Folge: the Originals' method for the family's own heroes (chapters with titles, like wonder).
  const qualitySeriesMode = config.storybookEngine === QUALITY_SERIES_ENGINE;
  const seriesMode = isCharacterSeriesEngine(config.storybookEngine);
  const seriesPolicy = qualitySeriesMode ? QUALITY_SERIES_POLICY : SERIES_POLICY;
  const episodeMode = config.storybookEngine === EPISODE_PIPELINE_ID || seriesMode;
  // Talea-Folge proper (not a series episode): since 2026-11-04 its pictures are made like the Figurenabenteuer's —
  // FLUX.2 klein 9B KV, Luna direction from exact quotes, Luna check with Jev (was FLUX 3 Klein with Terra: "Die Brücke
  // spielt weiter" 2.5 ¢ pictures + 3.9 ¢ checks + 1.3 ¢ direction, Merlin drawn as a boy in "Der Kram läuft hinterher").
  const folgeMode = episodeMode && !seriesMode;
  const imageModel = episodeMode ? SERIES_IMAGE_MODEL : IMAGE_MODEL;
  const chapterMode = wonderMode || episodeMode;
  const pipelineId = qualitySeriesMode ? QUALITY_SERIES_ENGINE : seriesMode ? CHARACTER_SERIES_ENGINE : episodeMode ? EPISODE_PIPELINE_ID : wonderMode ? WONDER_PIPELINE_ID : STORYBOOK_PIPELINE_ID;
  const ledger = new CostLedger();
  const resolved = resolveStorybookModels(config, { critic: process.env.TALEA_STORYBOOK_CRITIC_MODEL || undefined });
  const models = qualitySeriesMode ? QUALITY_SERIES_MODELS : seriesMode ? SERIES_MODELS : episodeMode ? episodeProductionModels() : resolved;
  const band = normalizeAgeBand(config.ageGroup);
  const budget = seriesMode ? seriesBudget(config.length, band) : episodeMode ? episodeBudget(config.length, band) : wonderMode ? wonderBudget(config.length, band) : resolveLengthBudget(config.length, band);
  const seed = stableSeed(input);
  const avatarIds = input.heroes.map((hero) => String(hero.id || "")).filter(Boolean);

  // -------------------------------------------------------------------------
  // 0) Everything the story is built from, loaded in parallel.
  // -------------------------------------------------------------------------
  const [history, heroMemories, initialCandidates, artifacts] = await Promise.all([
    loadStorybookHistory({ userId: input.userId, currentStoryId: input.storyId }),
    loadHeroMemories(avatarIds),
    loadCastCandidates({
      enabled: !seriesMode && config.useCharacterPool !== false,
      preferLead: episodeMode && config.avatarIsHero === false,
      genre: config.genre,
      setting: config.setting,
      band,
      excludeNames: new Set(input.heroes.map((hero) => hero.name.toLocaleLowerCase("de-DE"))),
      seed,
    }),
    loadArtifactOptions({ avatarIds, brought: config.broughtArtifact, genre: config.genre, language: config.language, seed }),
  ]);

  let candidates = initialCandidates;
  if (seriesMode) {
    if (!input.characterSeries) throw new Error("Die Figurenserie und ihre Fortsetzung fehlen.");
    const leadRow = (await loadPoolRows()).find((row) => String(row.id) === input.characterSeries!.bible.characterId);
    const lead = leadRow ? toCastCandidate(leadRow) : null;
    if (!lead) throw new Error("Die Hauptfigur dieser Serie ist im aktiven Figurenpool nicht verfügbar.");
    const narrative = SERIES_NARRATIVES[input.characterSeries.bible.id];
    if (!narrative) throw new Error("Diese Figurenwelt hat noch keinen überarbeiteten Serienplan.");
    candidates = [seriesLeadCandidate(lead)];
  } else if (input.finishedText) {
    // The finished story names its cast; today's shortlist may hold other figures.
    const cast = new Set(input.finishedText.plan.cast.map((member) => member.id));
    candidates = (await loadPoolRows()).filter((row) => cast.has(String(row.id))).map(toCastCandidate).filter((candidate): candidate is CastCandidate => Boolean(candidate));
  }

  const brief = buildBrief({
    config,
    band,
    budget,
    heroes: input.heroes,
    candidates,
    artifacts,
    recentStories: history.recentStories,
    recentEngineIds: history.recentEngineIds,
    heroMemories,
    blockedTerms: input.blockedTerms,
    seed,
  });
  if (input.characterSeries) brief.characterSeries = input.characterSeries;

  await logStage(input.storyId, "premise-and-cast", {
    models,
    band,
    budget,
    candidates: candidates.map((candidate) => ({ id: candidate.id, name: candidate.name, species: candidate.species, hasImage: Boolean(candidate.imageUrl) })),
    artifacts: artifacts.map((artifact) => ({ id: artifact.id, name: artifact.name, brought: Boolean(artifact.broughtBy) })),
    recentStories: history.recentStories.length,
  }, pipelineId);

  const openRouterLlm = createOpenRouterStorybookLlm({
    singleAttempt: seriesMode,
    onFailedAttempt: (request, billed, error) => {
      if (billed) ledger.recordCall(`${request.stage}-failed`, billed, request.role);
      // Why a call had to be repeated (flex refused, empty, truncated): "Der Riese hinterm Teig" paid 5.9 ¢ instead of
      // 2.7 ¢ for its text after a flex call died in 1.9 s, and nothing in the story's log said why.
      void logStage(input.storyId, "llm-attempt-failed", {
        stage: request.stage,
        model: request.model,
        tier: request.serviceTier || "standard",
        billed: Boolean(billed),
        ...(error instanceof StorybookSafetyBlock ? { code: error.code, providerReason: error.reason } : {}),
        message: String((error as Error)?.message || error).slice(0, 300),
      }, pipelineId);
    },
  });
  // Flex covers every episode LLM call (including character-series), and retries keep the same model.
  const productionLlm = episodeMode ? episodeProductionLlm(openRouterLlm, resolveEpisodeServiceTier()) : openRouterLlm;
  const llm = seriesMode ? seriesLlmBudget(productionLlm, config.length, seriesPolicy) : productionLlm;

  // -------------------------------------------------------------------------
  // While the text is written, the picture side gets ready.
  // -------------------------------------------------------------------------
  // Story 5e583e1e (Talea-Folge, 223 s): after Sol's 111 s the pictures waited another 9 s for the looks read off the
  // portraits. The writer casts from these candidates, so their looks are read while it writes and the read after the
  // text finds them cached (for 24 h, so mostly only after a deploy). A candidate it leaves out costs ≈ 1,100 input
  // tokens: 0.01 ¢ on Luna, 0.05–0.1 ¢ on Terra.
  const heroEntity = async (hero: (typeof brief.heroes)[number]): Promise<VisualEntity> => {
    const { species, isHuman } = speciesFromProfile(hero.visualProfile, "human");
    return {
      id: hero.id,
      name: hero.name,
      kind: "character",
      role: "hero",
      species,
      isHuman,
      appearance: episodeMode ? seriesAvatarAppearance(hero) : heroAppearance(hero.visualProfile, ""),
      ...(episodeMode ? { referenceContext: seriesAvatarReferenceContext(hero) } : {}),
      forbidden: Array.isArray(hero.visualProfile?.forbiddenFeatures) ? hero.visualProfile.forbiddenFeatures.map(String) : [],
      referenceUrl: await readableReference(hero.imageUrl),
      referenceKey: hero.imageUrl,
    };
  };
  // The series lead is drawn from its clean series portrait; the pool portrait's workbench, ships and pipe went into
  // the scenes (story e83e44e2). Until the frontend serves the portrait, the pool portrait stays.
  const seriesLead = seriesMode && brief.characterSeries
    ? { id: brief.characterSeries.bible.characterId, reference: seriesLeadReference(brief.characterSeries.bible.id) }
    : undefined;
  const castEntity = async (member: CastCandidate): Promise<VisualEntity> => {
    const { species, isHuman } = speciesFromProfile(member.visualProfile, member.species);
    return {
      id: member.id,
      name: member.name,
      kind: "character",
      role: "cast",
      species,
      isHuman,
      appearance: episodeMode ? seriesReferenceAppearance(castAppearance(member.visualProfile, member.physicalDescription)) : castAppearance(member.visualProfile, member.physicalDescription),
      forbidden: [],
      referenceUrl: (seriesLead?.id === member.id && await seriesLead.reference) || await readableReference(member.imageUrl),
      referenceKey: member.imageUrl,
    };
  };
  const heroEntities = Promise.all(brief.heroes.map(heroEntity));
  const poolEntities = Promise.all(candidates.map(castEntity));
  // The looks reader (FLUX 3's logo paint-out) is not needed by FLUX.2 klein: the series never ran it (Terra, 0.7 ¢).
  const looksWarmUp = episodeMode ? Promise.resolve() : Promise.all([heroEntities, poolEntities])
    .then(([heroes, pool]) => describeReferenceLooks(llm, [...heroes, ...pool], models.support))
    .then((looks) => { if (looks.call) ledger.recordCall("reference-looks", looks.call, "support"); })
    .catch(() => undefined);

  // -------------------------------------------------------------------------
  // 1) Text: concept → plan → draft → review → revision → final A/B.
  // -------------------------------------------------------------------------
  const text: TextEngineResult = input.finishedText ?? await (qualitySeriesMode ? runQualitySeriesTextEngine : seriesMode ? runCharacterSeriesTextEngine : episodeMode ? runEpisodeTextEngine : wonderMode ? runWonderTextEngine : runStorybookTextEngine)({
    llm,
    brief,
    models,
    ledger,
    observe: (stage, payload) => logStage(input.storyId, stage, payload, pipelineId),
    // Sol plans silently and writes in one call. The separate Terra plan and editorial review (two-step, 987896c)
    // cost 1.4 ¢ more per story for the same writer (0ee9af53: 15.3 ¢); TALEA_EPISODE_MODE=two-step brings them back.
    // A second Haiku read keeps a ledger of places, objects and owners (character-series/continuity.ts, ≈ 0.3 ¢);
    // TALEA_CONTINUITY_READ=off switches it off.
    ...(episodeMode && !seriesMode ? { options: { mode: resolveEpisodeMode(), editorialReview: true, serviceTier: resolveEpisodeServiceTier(), continuityRead: continuityReadEnabled() } }
      : seriesMode ? { options: { continuityRead: continuityReadEnabled() } } : {}),
  });
  if (seriesMode && (!text.finalChecks.ok || text.textQuality?.status === "failed")) {
    throw new Error("Die Folge konnte die erzählerischen Mindestprüfungen nicht bestehen. Der Serienstand bleibt unverändert.");
  }
  if (seriesMode && input.storyId && input.userId && !input.finishedText) {
    const checkpoint = { textDraft: { savedAt: new Date().toISOString(), pipeline: pipelineId, stage: "text-ready",
      result: text, models, costs: ledger.totals() } };
    // The legacy metadata column is TEXT; cast only for the atomic JSON merge.
    const saved = await storyDB.queryRow<{ id: string }>`
      UPDATE stories
      SET metadata = jsonb_set(
        COALESCE(NULLIF(metadata::jsonb, 'null'::jsonb), '{}'::jsonb),
        '{seriesAdmin}',
        COALESCE(NULLIF(metadata::jsonb->'seriesAdmin', 'null'::jsonb), '{}'::jsonb) || ${JSON.stringify(checkpoint)}::jsonb,
        true
      )::text, updated_at = ${new Date()}
      WHERE id = ${input.storyId} AND user_id = ${input.userId} AND status = 'generating'
      RETURNING id
    `;
    if (!saved) throw new Error("Der geprüfte Geschichtentext konnte vor der Bildplanung nicht gesichert werden.");
  }
  const wonder = "wonder" in text ? (text as import("./wonder/types").WonderResult).wonder : undefined;
  const episode = "episode" in text ? (text as EpisodeResult).episode : undefined;
  const guests = wonder?.guests || episode?.guests || [];
  const { plan, pages } = text;
  const learning = learningGoal(config);

  // -------------------------------------------------------------------------
  // 2) Illustration direction, then images and developments in parallel.
  // -------------------------------------------------------------------------
  const castInStory = plan.cast
    .map((member) => candidates.find((candidate) => candidate.id === member.id) || guests.find(candidate => candidate.id === member.id))
    .filter((candidate): candidate is NonNullable<typeof candidate> => Boolean(candidate));
  const artifactOption = plan.artifact ? artifacts.find((artifact) => artifact.id === plan.artifact!.id) : undefined;

  const textDoneAt = Date.now();
  const poolById = new Map((await poolEntities).map((entity) => [entity.id, entity]));
  const entities: VisualEntity[] = [
    ...await heroEntities,
    ...await Promise.all(castInStory.map((member) => poolById.get(member.id) ?? castEntity(member))),
  ];
  if (artifactOption && plan.artifact) {
    entities.push({
      id: `artifact:${artifactOption.id}`,
      name: artifactOption.name,
      kind: "artifact",
      role: "artifact",
      species: "object",
      isHuman: false,
      appearance: artifactOption.visualKeywords.join(", ") || artifactOption.nameEn || artifactOption.name,
      forbidden: [],
      referenceUrl: await readableReference(artifactOption.imageUrl),
    });
  }

  // Everyone with a portrait was read while the text was written: this finds the looks cached (a call only when the
  // warm-up failed or the writer brought a figure it did not know).
  await looksWarmUp;
  const known = episodeMode ? { entities, call: undefined } : await describeReferenceLooks(llm, entities, models.support);
  if (seriesMode) await logStage(input.storyId, 'series-avatar-references', {
    avatars: entities.filter(e => e.role === 'hero').map(e => ({ id: e.id, hasReference: Boolean(e.referenceUrl), sourceFingerprint: e.referenceKey ? createHash('sha256').update(e.referenceKey).digest('hex').slice(0, 12) : undefined })),
  }, pipelineId);
  if (known.call) ledger.recordCall("reference-looks", known.call, "support");

  // Source-grounded recurring objects and incidental supporting people need the same design in every chapter.
  // Resolve their references BEFORE direction: only then can the director select those subjects for the pictures.
  const previousVisuals = seriesMode && brief.characterSeries
    ? await loadSeriesVisualReferences(input.userId, brief.characterSeries.logs
        .filter(log => !brief.characterSeries!.episodeOverride || log.episode < brief.characterSeries!.episodeOverride).map(log => log.storyId))
    : [];
  const seriesVisuals = seriesMode ? await prepareSeriesVisualReferences({
    pages, entities: known.entities, existing: previousVisuals, llm, model: SERIES_PICTURE_DIRECTION_MODEL,
    provider: encoreImageProvider(input.storyId, imageModel), seed, readableReference,
    recordCall: call => ledger.recordCall('series-visual-reference-plan', call, 'support'),
  }) : undefined;
  const directedEntities = seriesVisuals?.entities ?? known.entities;
  if (seriesVisuals) await logStage(input.storyId, 'series-visual-references', {
    references: seriesVisuals.portraits, calls: seriesVisuals.calls, costUSD: seriesVisuals.costUSD,
  }, pipelineId);

  // A new, story-local figure (the wonder) has no pool image. Its portrait is drawn from the writer's look first, then
  // the series' reference plan gives the story's recurring objects and side figures a design of their own: the
  // direction may only cast what has a portrait, so both come before it (≈ 3 s + ≈ 10 s).
  const folgeVisuals = folgeMode ? await (async () => {
    const provider = encoreImageProvider(input.storyId, imageModel);
    const check = guestPortraitCheck(llm, SERIES_IMAGE_REVIEW_MODEL, (call) => ledger.recordCall("guest-portrait-check", call, "support"));
    const portraits = await prepareGuestPortraits({ entities: known.entities, guestIds: guests.map((guest) => guest.id), provider, seed, readableReference, portraitStyle: SERIES_ART_DIRECTION, check })
      .catch((err) => {
        console.warn("[storybook] guest portraits failed, the guests are drawn from their text look:", (err as Error)?.message || err);
        return { entities: known.entities, portraits: [], calls: 0, costUSD: 0 };
      });
    const references = await prepareSeriesVisualReferences({
      pages, entities: portraits.entities, llm, model: SERIES_PICTURE_DIRECTION_MODEL, provider, seed, readableReference,
      recordCall: (call) => ledger.recordCall("series-visual-reference-plan", call, "support"),
    });
    return {
      entities: references.entities,
      portraits: [...portraits.portraits, ...references.portraits] as Array<{ id: string; name: string; url?: string; status: string }>,
      calls: portraits.calls + references.calls,
      costUSD: Number((portraits.costUSD + references.costUSD).toFixed(6)),
    };
  })() : undefined;
  // Who paints this story's scenes. Asked here, after the portraits: a refused key or an empty account has shown by now.
  // FLUX 3 Klein on the second way gets the rich captions it was measured with (paintsRichScenes) and its own redraw cap.
  const imageRoute = await ai.imageRoute().catch(() => undefined);
  const secondWay = imageRoute?.route === "openrouter";
  const painter = secondWay ? FALLBACK_IMAGE_MODEL_LABEL : imageModel;
  const directedFor = secondWay ? { imageModel: FLUX3_KLEIN_MODEL } : {};
  if (imageRoute?.reason) await logStage(input.storyId, "image-provider-refused", { provider: "runware", reason: imageRoute.reason, painter, fallbackReady: imageRoute.fallbackReady }, pipelineId);
  const guestPortraits = folgeVisuals ?? seriesVisuals ?? { entities: known.entities, portraits: [], calls: 0, costUSD: 0 };
  // Talea-Folge and the character series draw two pictures per chapter, each after the paragraph it shows, and every
  // acting figure at least once (the chapter book's picture machinery, ./episode/pictures.ts). Every other lane: one
  // picture per page.
  const directing: Promise<EpisodeDirection | undefined> = seriesMode
    ? (qualitySeriesMode ? directQualitySeriesPictures : directSeriesPictures)({ llm, model: SERIES_PICTURE_DIRECTION_MODEL, brief, title: text.title, pages, plan, entities: directedEntities, ...directedFor,
        observe: (stage, payload) => logStage(input.storyId, stage, payload, pipelineId) })
    : folgeMode
    ? directFolgePictures({ llm, model: SERIES_PICTURE_DIRECTION_MODEL, brief, title: text.title, pages, plan, entities: guestPortraits.entities, ...directedFor,
        observe: (stage, payload) => logStage(input.storyId, stage, payload, pipelineId) }).catch((err) => {
        if (err instanceof StorybookSafetyBlock) throw err;
        console.warn("[storybook] chapter pictures could not be directed, one picture per chapter instead:", (err as Error)?.message || err);
        return undefined;
      })
    : Promise.resolve(undefined);
  const direction = await directing;
  if (episodeMode) await logStage(input.storyId, "guest-portraits", {
    portraits: guestPortraits.portraits, calls: guestPortraits.calls, costUSD: guestPortraits.costUSD,
  }, pipelineId);
  const pictureEntities = guestPortraits.entities;
  const director = direction?.director ?? await runDirectorStage(llm, { brief, title: text.title, pages, plan, entities: pictureEntities }, models.support);
  if (director.call) ledger.recordCall("illustration-direction", director.call, "support");
  if (director.repairCall) ledger.recordCall("illustration-plan-repair", director.repairCall, "support");
  const illustrations = direction?.illustrations ?? director.illustrations;
  // The pages the picture stage sees: the reading segments in Talea-Folge, the story's pages elsewhere.
  const picturePages = direction?.pages ?? pages;
  const directedAt = Date.now();
  await logStage(input.storyId, "illustration-plan", {
    illustrations,
    ...(director.repairReasons?.length ? { repairReasons: director.repairReasons } : {}),
    ...(direction ? { placed: direction.placed, pictures: direction.notes, castPresence: direction.changes, figuresWithoutPicture: direction.unplaced } : {}),
  }, pipelineId);

  const emptyImages: StorybookImagesResult = { pages: new Map(), imagesGenerated: 0, imageCalls: 0, imageCostUSD: 0, qaCalls: [], regenerated: [] };
  const [images, development] = await Promise.all([
    (episodeMode ? (qualitySeriesMode ? generateQualitySeriesImages : generateSeriesImages)({
      illustrations, entities: pictureEntities, provider: encoreImageProvider(input.storyId, imageModel), imageModel: painter, seed, llm,
      ...(secondWay && !qualitySeriesMode ? { policy: SERIES_FALLBACK_IMAGE_POLICY } : {}),
      imageStyle: config.imageStyle,
      visionModel: SERIES_IMAGE_REVIEW_MODEL, visionFallbackModel: SERIES_IMAGE_REVIEW_FALLBACK_MODEL, pageTexts: Object.fromEntries(picturePages.map(page => [page.order, page.content])),
      chapterByPage: direction ? Object.fromEntries(direction.slots.map((slot, index) => [index + 1, slot.chapter])) : undefined,
      reservedImageCalls: guestPortraits.calls,
      panelCheck: pictureHasPanels,
      jev: process.env.TALEA_STORYBOOK_IMAGE_QA === "off" ? undefined : createOpenRouterJevPort(resolveOpenRouterApiKey),
    }) : generateStorybookImages({
      illustrations,
      entities: pictureEntities,
      provider: encoreImageProvider(input.storyId, imageModel),
      seed,
      llm,
      concurrency: 8,
      // TALEA_STORYBOOK_PARALLEL_REDRAW=off: redraw and heroes-only attempt one after another again. The spare costs a
      // picture (0.12 ¢) and a vision read whenever the redraw passes, so it is drawn only when the crowd is the trouble
      // (crowdTrouble in storybook/images.ts); it saves ≈ 15 s whenever the redraw fails.
      parallelRedraw: process.env.TALEA_STORYBOOK_PARALLEL_REDRAW !== "off",
      redrawLooseScene: true,
      visionModel: process.env.TALEA_STORYBOOK_IMAGE_QA === "off" ? undefined : models.support,
      fallbackVisionModel: models.critic,
      jev: process.env.TALEA_STORYBOOK_IMAGE_QA === "off" ? undefined : createOpenRouterJevPort(resolveOpenRouterApiKey),
      pageTexts: Object.fromEntries(picturePages.map((page) => [page.order, page.content])),
      historical: !["modern", "scifi"].includes(config.genre || "") && ["fantasy", "medieval", "castle"].includes(config.setting || ""),
    })).catch((err): StorybookImagesResult => {
      console.warn("[storybook] image stage failed:", err);
      return emptyImages;
    }),
    input.finishedText ? Promise.resolve({ developments: [], call: undefined }) : runDevelopmentStage(llm, { heroes: brief.heroes, title: text.title, pages, learning: { goal: learning, core: plan.learningCore } }, models.support),
  ]);
  const imagesDoneAt = Date.now();
  images.qaCalls.forEach((call, index) => ledger.recordCall(`image-qa-${index + 1}`, call, "support"));
  images.jevCalls?.forEach((call, index) => ledger.recordCall(`image-jev-${index + 1}`, call, "support"));
  if (development.call) ledger.recordCall("avatar-development", development.call, "support");
  if (seriesMode && (images.cover?.status !== "passed" || illustrations.pages.some(shot => images.pages.get(shot.page)?.status !== "passed"))) {
    await logStage(input.storyId, "series-images-rejected", { imageCalls: images.imageCalls, imageCostUSD: images.imageCostUSD, policy: seriesPolicy, outcomes: [images.cover, ...images.pages.values()] }, pipelineId);
  }

  // -------------------------------------------------------------------------
  // 3) Side effects: pool rotation, artifact economy.
  // -------------------------------------------------------------------------
  if (!input.finishedText) await recordCastUsage(input.storyId, castInStory.filter(member => candidates.some(candidate => candidate.id === member.id)).map((member) => member.id));

  let pendingArtifact: StorybookGeneratedStory["pendingArtifact"];
  if (plan.artifact && artifactOption && input.storyId && !input.finishedText) {
    const head = artifactHeadToken(artifactOption.name);
    const pagesWithArtifact = pages.filter((page) => head.length >= 3 && page.content.toLocaleLowerCase("de-DE").includes(head)).map((page) => page.order);
    try {
      if (artifactOption.broughtBy) {
        // Mitnehmen-Loop: journal entry + level track, never a new artifact.
        await recordBroughtArtifact({ storyId: input.storyId, artifactId: artifactOption.id, avatarId: artifactOption.broughtBy, chapterCount: pages.length });
      } else if (pagesWithArtifact.length > 0) {
        // Awarded only when the prose really contains it; otherwise the
        // reader gets the shard fallback from the treasury economy.
        const discoveryChapter = pagesWithArtifact[0];
        const usageChapter = pagesWithArtifact.find((page) => page >= plan.artifact!.usePage) ?? pagesWithArtifact[pagesWithArtifact.length - 1];
        await recordStoryArtifact(input.storyId, artifactOption.id, discoveryChapter, usageChapter);
        pendingArtifact = {
          id: artifactOption.id,
          name: artifactOption.name,
          nameEn: artifactOption.nameEn,
          description: artifactOption.description,
          category: artifactOption.category,
          rarity: artifactOption.rarity,
          storyRole: artifactOption.rule,
          visualKeywords: artifactOption.visualKeywords,
          emoji: artifactOption.emoji,
          imageUrl: await buildArtifactImageUrlForClient(artifactOption.id, artifactOption.imageUrl),
          discoveryChapter,
          usageChapter,
          locked: true,
        };
      }
    } catch (err) {
      console.warn("[storybook] could not record the story artifact:", err);
    }
  }

  // -------------------------------------------------------------------------
  // 4) Assemble.
  // -------------------------------------------------------------------------
  const totals = ledger.totals();
  const wordCount = pages.reduce((sum, page) => sum + countWords(page.content), 0);
  const durationMs = Date.now() - startedAt;
  // Where the wait goes (story 5e583e1e had to be read off log timestamps): text includes casting and loading.
  const timingsMs = { text: textDoneAt - startedAt, pictureDirection: directedAt - textDoneAt, images: imagesDoneAt - directedAt, finish: Date.now() - imagesDoneAt };
  const measuredQuality = storybookQuality(text, images, picturePages.map((page) => page.order));
  // Keep the paid manuscript readable, but a partly illustrated book is not a release-ready edition.
  const quality = qualitySeriesMode ? { ...measuredQuality, releaseReady: measuredQuality.releaseReady && (images as any).bookReview?.status === "passed" } : measuredQuality;
  // Both episode lanes use the same picture delivery contract and the reader/PDF's partial-art notice.
  const characterSeriesArt = episodeMode ? {
    state: measuredQuality.imagesReady ? 'complete' : 'partial',
    // A picture whose check found only a neighbouring instant of its scene ("flawed") is printed and counts as delivered.
    missingChapters: [...new Set(illustrations.pages.filter(shot => !isPublishable(images.pages.get(shot.page))).map(shot => direction?.slots[shot.page - 1]?.chapter ?? shot.page))],
    coverMissing: !isPublishable(images.cover),
    approved: measuredQuality.acceptedImages,
    planned: illustrations.pages.length + 1,
  } : undefined;
  const { releaseReady } = quality;
  // Talea-Folge: the delivered pictures of every chapter, each with the paragraph it follows.
  const pictures = direction ? chapterPictures(direction, images.pages) : [];
  const chapters: StorybookGeneratedStory["chapters"] = pages.map((page) => {
    if (direction) {
      const own = pictures.filter((picture) => picture.chapter === page.order);
      return {
        id: `folge-${page.order}`,
        title: page.title,
        content: page.content,
        order: page.order,
        imageUrl: own[0]?.url,
        imagePrompt: own[0]?.prompt,
        imageModel: own[0] ? painter : undefined,
        ...(own.length ? { images: own.map((picture) => ({ url: picture.url, afterParagraph: picture.afterParagraph })) } : {}),
      };
    }
    const image = images.pages.get(page.order);
    return {
      id: `${episodeMode ? "folge" : wonderMode ? "wonder" : "storybook"}-${page.order}`,
      title: chapterMode ? page.title : pageTitle(config.language, page.order),
      content: page.content,
      order: page.order,
      imageUrl: publishableImageUrl(image),
      imagePrompt: image?.prompt,
      imageModel: publishableImageUrl(image) ? painter : undefined,
    };
  });

  const metadata: Record<string, any> = {
    pipeline: pipelineId,
    generationMode: pipelineId,
    ...(episodeMode ? { characterSeriesArt } : {}),
    ...(seriesMode ? { characterSeriesLogCandidate: episode?.seriesLogCandidate, characterSeriesCraft: seriesCraftMemory(pages), characterSeriesPolicy: seriesPolicy,
      ...(qualitySeriesMode ? { characterSeriesImageSelections: (images as any).selections, characterSeriesBookReview: (images as any).bookReview } : {}),
      characterSeriesReferences: seriesVisuals?.assets.map(({ referenceUrl: _transportUrl, ...asset }) => asset),
      characterSeriesReferenceResults: seriesVisuals?.portraits } : {}),
    ...(wonder ? { wonder } : {}),
    ...(episode ? { episode: { mode: episode.mode, plan: episode.plan, checks: episode.checks, revised: episode.revised, renamed: episode.renamed } } : {}),
    model: models.writer,
    storyModel: models.writer,
    supportModel: models.support,
    criticModel: models.critic,
    processingTime: durationMs,
    timingsMs,
    displayMode: "reading_pages",
    imageModel: painter,
    imagesGenerated: images.imagesGenerated,
    imageCalls: images.imageCalls + guestPortraits.calls,
    imageCostUSD: Number((images.imageCostUSD + guestPortraits.costUSD).toFixed(6)),
    tokensUsed: { prompt: totals.prompt, completion: totals.completion, total: totals.total, totalCostUSD: totals.costUSD, modelUsed: models.writer },
    devModeStages: ledger.all(),
    releaseReady,
    // The shared field every pipeline writes: the story list and the
    // participants dialog show the cast from here (they were missing for
    // Bilderbuch stories, 2026-09-28).
    characterPoolUsed: castInStory.filter(member => candidates.some(candidate => candidate.id === member.id)).map((member) => ({ characterId: member.id, characterName: member.name })),
    // Learning mode (2026-10-17): what the story set out to teach, what the writer committed to, what the read found.
    ...(learning ? { learning: { ...learning, core: plan.learningCore || null, read: text.review?.ledger?.learning ?? null } } : {}),
    quality: {
      ...quality,
      benchmarkScore: text.benchmarkScore,
      draftScore: text.draftScore,
      scale: episodeMode ? "Deterministic checks only; no numeric quality claim" : wonderMode ? "Evidence-based editorial review; no numeric quality claim" : "0-10 vs. published top picture books",
      releaseReady,
    },
    storybook: {
      engine: plan.engine,
      logline: plan.logline,
      band,
      pages: pages.length,
      wordCount,
      llmCalls: totals.calls,
      chosen: text.chosen,
      planRepaired: text.planRepaired,
      draftRetried: text.draftRetried,
      benchmarkScore: text.benchmarkScore,
      draftScore: text.draftScore,
      review: text.review,
      textQuality: text.textQuality,
      pairwise: text.pairwise,
      castUsed: castInStory.map((member) => ({ id: member.id, name: member.name })),
      ...(episodeMode ? { guestPortraits: guestPortraits.portraits } : {}),
      artifact: plan.artifact ? { ...plan.artifact, awarded: Boolean(pendingArtifact) } : null,
      hardIssues: text.finalChecks.hard.map((issue) => issue.message),
      softIssues: text.finalChecks.soft.map((issue) => issue.message),
      imageRegenerations: images.regenerated,
      imageQa: [...images.pages.values(), ...(images.cover ? [images.cover] : [])].map((outcome) => ({
        page: outcome.page,
        ...(direction && outcome.page > 0 ? { chapter: direction.slots[outcome.page - 1]?.chapter, afterParagraph: direction.placed[outcome.page - 1]?.afterParagraph } : {}),
        attempts: outcome.attempts,
        severity: outcome.severity,
        status: outcome.status,
        vignette: outcome.vignette || undefined,
        referenceLevel: outcome.referenceLevel,
        errors: outcome.errors,
        qa: outcome.qa,
      })),
      pitches: text.pitches.map((pitch) => ({ engine: pitch.engine, title: pitch.title, logline: pitch.logline })),
      plan,
    },
  };

  const imageOutcomes = [...(images.cover ? [images.cover] : []), ...images.pages.values()];
  // Story c2ff7f42 shipped without a cover. A book always has one: when the
  // cover itself failed, the first clean page picture with figures stands in.
  // Talea-Folge: a picture of the first half of the story, never the resolution of the last chapter
  // ("Der Riese hinterm Teig": the cover was chapter 3's picture).
  const standInPicture = direction ? coverStandIn(pictures, brief.heroes.map((hero) => String(hero.id))) : undefined;
  const pageStandIn = pages
    .map((page) => images.pages.get(page.order))
    .find((outcome) => outcome?.status === "passed" && !outcome.vignette && outcome.url);
  const coverImageUrl = publishableImageUrl(images.cover) || (direction ? standInPicture?.url : pageStandIn?.url);
  await logStage(input.storyId, "complete", {
    title: text.title,
    imagesMissing: direction
      ? direction.slots.filter((_, index) => !publishableImageUrl(images.pages.get(index + 1))).map((slot) => `${slot.chapter}.${slot.part + 1}`)
      : pages.filter((page) => !publishableImageUrl(images.pages.get(page.order))).map((page) => page.order),
    coverMissing: !publishableImageUrl(images.cover),
    coverFromPage: !publishableImageUrl(images.cover) ? (direction ? standInPicture?.chapter : pageStandIn?.page) : undefined,
    ...(direction ? { pictures: pictures.length, figuresWithoutPicture: direction.unplaced } : {}),
    imageDeliveryIssues: imageOutcomes.filter((outcome) => outcome.errors?.length).map((outcome) => ({ page: outcome.page, referenceLevel: outcome.referenceLevel, errors: outcome.errors })),
    pages: pages.length,
    wordCount,
    llmCalls: totals.calls,
    textCostUSD: totals.costUSD,
    imageCostUSD: Number((images.imageCostUSD + guestPortraits.costUSD).toFixed(6)),
    totalCostUSD: Number((totals.costUSD + images.imageCostUSD + guestPortraits.costUSD).toFixed(6)),
    benchmarkScore: text.benchmarkScore,
    draftScore: text.draftScore,
    chosen: text.chosen,
    releaseReady,
    quality,
    textQuality: text.textQuality,
    // Every attempt with its reason and picture: story 26fdd23f lost the cover and two pages after ten calls, and the
    // log kept only the last verdict.
    imageQa: imageOutcomes.map(({ page, status, severity, attempts, qa, vignette, history }) => ({ page, status, severity, attempts, ...(vignette ? { vignette } : {}), qa, ...(history?.length ? { history } : {}) })),
    // The checks are booked with the text calls (textCostUSD); this is their share, next to the picture calls.
    imageCalls: images.imageCalls + guestPortraits.calls,
    imageCheckCostUSD: Number(images.qaCalls.reduce((sum, call) => sum + (call.usage?.costUSD || 0), 0).toFixed(6)),
    durationMs,
    timingsMs,
  }, pipelineId);

  return {
    title: text.title,
    description: text.description,
    coverImageUrl,
    displayMode: "reading_pages",
    chapters,
    avatarDevelopments: development.developments,
    pendingArtifact,
    metadata,
  };
}
