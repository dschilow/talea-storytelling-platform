/**
 * Pictures for a finished story that has none.
 *
 * Story 80c6084e ("Die Aufräummaschine hat Hunger", 2026-12-29) was written, paid and published while the image provider
 * refused every request. Its text is fine; only the pictures are missing, and nothing could add them afterwards. These
 * are the decisions and the rebuilding of the text, free of Encore; ./story-pictures-api.ts runs them.
 */
import { CHARACTER_SERIES_ENGINE } from "./character-series/core";
import { seriesGuestCandidates } from "./character-series/engine";
import { EPISODE_PIPELINE_ID, guestsOf } from "./episode/engine";
import type { EpisodeResult } from "./episode/types";
import type { StorybookGeneratedStory } from "./storybook/types";

/** One retry after a redraw that also came back empty; every redraw is paid (≈ 2–8 ¢). */
export const MAX_PICTURE_REDRAWS = 2;
/** A redraw takes one to three minutes; after this a crashed one no longer blocks the button. */
export const PICTURE_REDRAW_STALE_MS = 12 * 60_000;

export interface PictureRedraw {
  state: "drawing" | "done" | "failed";
  count: number;
  startedAt: string;
  finishedAt?: string;
  pictures?: number;
  costUSD?: number;
}

export function storyMetadata(raw: unknown): Record<string, any> {
  if (typeof raw === "string") { try { return JSON.parse(raw) || {}; } catch { return {}; } }
  return raw && typeof raw === "object" ? raw as Record<string, any> : {};
}

/** Why a story's pictures cannot be drawn now; undefined when they can. */
export function pictureRedrawBlocker(input: { status: string; metadata: Record<string, any>; hasPictures: boolean; isAdmin: boolean; now?: number }): string | undefined {
  const { metadata } = input;
  if (input.status !== "complete") return "Die Geschichte ist noch nicht fertig.";
  if (![EPISODE_PIPELINE_ID, CHARACTER_SERIES_ENGINE].includes(metadata.pipeline) || !metadata.storybook?.plan?.cast || !metadata.episode?.plan?.cast) {
    return "Für diese Geschichte können keine Bilder nachgemalt werden.";
  }
  if (input.hasPictures) return "Diese Geschichte hat schon Bilder.";
  const redraw = metadata.pictureRedraw as PictureRedraw | undefined;
  if (redraw?.state === "drawing" && (input.now ?? Date.now()) - Date.parse(redraw.startedAt) < PICTURE_REDRAW_STALE_MS) return "Die Bilder werden gerade gemalt.";
  if (!input.isAdmin && (redraw?.count || 0) >= MAX_PICTURE_REDRAWS) return "Die Bilder konnten leider nicht gemalt werden. Bitte meldet euch bei uns.";
  return undefined;
}

/** The published text as the text engine would have returned it; the picture stage needs nothing else. */
export function finishedStoryText(input: {
  title: string; description: string; chapters: Array<{ title: string; content: string; order: number }>; metadata: Record<string, any>; seriesId?: string;
}): EpisodeResult {
  const { metadata } = input;
  const plan = metadata.episode.plan as EpisodeResult["episode"]["plan"];
  return {
    title: input.title,
    description: input.description,
    pages: [...input.chapters].sort((a, b) => a.order - b.order).map((chapter) => ({
      order: chapter.order, title: chapter.title, content: chapter.content, paragraphs: chapter.content.split(/\n\n/),
    })),
    plan: metadata.storybook.plan,
    pitches: [], engineIds: [metadata.pipeline], review: null, pairwise: null, chosen: metadata.storybook.chosen === "revision" ? "revision" : "draft",
    finalChecks: { ok: true, hard: [], soft: [] }, benchmarkScore: null, draftScore: null, planRepaired: false, draftRetried: false,
    ...(metadata.storybook.textQuality ? { textQuality: metadata.storybook.textQuality } : {}),
    episode: {
      plan,
      guests: input.seriesId ? seriesGuestCandidates(plan, input.seriesId) : guestsOf(plan),
      checks: metadata.episode.checks || { hard: [], soft: [] },
      revised: Boolean(metadata.episode.revised),
      mode: metadata.episode.mode === "two-step" ? "two-step" : "one-shot",
      renamed: metadata.episode.renamed || [],
    },
  } as EpisodeResult;
}

/** The story's metadata after its pictures arrived: only what describes the pictures changes. */
export function metadataWithPictures(metadata: Record<string, any>, drawn: Pick<StorybookGeneratedStory, "metadata">, redraw: PictureRedraw): Record<string, any> {
  const fresh = drawn.metadata as Record<string, any>;
  const keys = ["characterSeriesArt", "characterSeriesReferences", "characterSeriesReferenceResults", "imageModel", "imagesGenerated", "releaseReady"];
  return {
    ...metadata,
    ...Object.fromEntries(keys.filter((key) => fresh[key] !== undefined).map((key) => [key, fresh[key]])),
    imageCalls: (metadata.imageCalls || 0) + (fresh.imageCalls || 0),
    imageCostUSD: Number(((metadata.imageCostUSD || 0) + (fresh.imageCostUSD || 0)).toFixed(6)),
    ...(metadata.quality && fresh.quality ? { quality: { ...metadata.quality, imagesReady: fresh.quality.imagesReady, acceptedImages: fresh.quality.acceptedImages, imageIssues: fresh.quality.imageIssues, releaseReady: fresh.quality.releaseReady } } : {}),
    storybook: { ...metadata.storybook, imageQa: fresh.storybook?.imageQa, imageRegenerations: fresh.storybook?.imageRegenerations, guestPortraits: fresh.storybook?.guestPortraits },
    pictureRedraw: redraw,
  };
}
