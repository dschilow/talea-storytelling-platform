/** Draws the pictures of a finished story that has none (./story-pictures.ts); the text stays as it is. */
import { api, APIError } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import { ai } from "~encore/clients";
import { avatarDB } from "../avatar/db";
import { storyDB } from "./db";
import type { StoryConfig } from "./generate";
import { loadSeriesHistory, SERIES } from "./character-series/repository";
import { generateStoryStorybookMode } from "./storybook-mode-generation";
import { finishedStoryText, metadataWithPictures, PICTURE_REDRAW_STALE_MS, pictureRedrawBlocker, storyMetadata, type PictureRedraw } from "./story-pictures";

interface RedrawPicturesRequest { id: string }
interface RedrawPicturesResponse {
  /** "drawing": the pictures are on their way; story.get carries metadata.pictureRedraw. */
  state: "drawing";
}

interface StoryRow {
  id: string; user_id: string; primary_profile_id: string | null; title: string; description: string;
  config: string; metadata: string | null; status: string; cover_image_url: string | null;
}

const parsed = (raw: unknown): any => {
  if (typeof raw !== "string") return raw ?? undefined;
  try { return JSON.parse(raw); } catch { return undefined; }
};

export const redrawPictures = api<RedrawPicturesRequest, RedrawPicturesResponse>(
  { expose: true, method: "POST", path: "/story/:id/pictures", auth: true },
  async ({ id }): Promise<RedrawPicturesResponse> => {
    const auth = getAuthData()!;
    const isAdmin = auth.role === "admin";
    const story = await storyDB.queryRow<StoryRow>`
      SELECT id, user_id, primary_profile_id, title, description, config, metadata, status, cover_image_url FROM stories WHERE id = ${id}
    `;
    if (!story || (story.user_id !== auth.userID && !isAdmin)) throw APIError.notFound("Story not found");
    const chapters = await storyDB.queryAll<{ id: string; title: string; content: string; chapter_order: number; image_url: string | null }>`
      SELECT id, title, content, chapter_order, image_url FROM chapters WHERE story_id = ${id} ORDER BY chapter_order ASC
    `;
    const metadata = storyMetadata(story.metadata);
    const blocker = pictureRedrawBlocker({ status: story.status, metadata, hasPictures: Boolean(story.cover_image_url) || chapters.some((chapter) => chapter.image_url), isAdmin });
    if (blocker) throw APIError.failedPrecondition(blocker);
    // Nobody pays for a direction and a reference plan while no provider can draw.
    const route = await ai.imageRoute();
    if (route.reason && !route.fallbackReady) throw APIError.unavailable("Der Bilddienst ist gerade nicht erreichbar. Bitte versucht es später noch einmal.");

    const startedAt = new Date();
    const redraw: PictureRedraw = { state: "drawing", count: (metadata.pictureRedraw?.count || 0) + 1, startedAt: startedAt.toISOString() };
    // The claim is atomic: two taps (or two devices) start one redraw.
    const claimed = await storyDB.queryRow<{ id: string }>`
      UPDATE stories
      SET metadata = jsonb_set(metadata::jsonb, '{pictureRedraw}', ${JSON.stringify(redraw)}::text::jsonb, true)::text
      WHERE id = ${id} AND status = 'complete'
        AND (metadata::jsonb->'pictureRedraw'->>'state' IS DISTINCT FROM 'drawing'
          OR (metadata::jsonb->'pictureRedraw'->>'startedAt')::timestamptz < ${new Date(startedAt.getTime() - PICTURE_REDRAW_STALE_MS)})
      RETURNING id
    `;
    if (!claimed) throw APIError.failedPrecondition("Die Bilder werden gerade gemalt.");

    // One to three minutes: longer than a proxy waits for an answer, so the reader asks story.get for the result.
    void drawPictures(story, chapters, metadata, redraw).catch(async (error) => {
      console.error("[story.pictures] redraw failed:", id, error);
      await finish(id, { ...redraw, state: "failed", finishedAt: new Date().toISOString() });
    }).catch((error) => console.error("[story.pictures] could not record the failed redraw:", id, error));
    return { state: "drawing" };
  },
);

async function finish(storyId: string, redraw: PictureRedraw): Promise<void> {
  await storyDB.exec`
    UPDATE stories SET metadata = jsonb_set(metadata::jsonb, '{pictureRedraw}', ${JSON.stringify(redraw)}::text::jsonb, true)::text WHERE id = ${storyId}
  `;
}

async function drawPictures(story: StoryRow, chapters: Array<{ id: string; title: string; content: string; chapter_order: number }>, metadata: Record<string, any>, redraw: PictureRedraw): Promise<void> {
  const config = parsed(story.config) as StoryConfig & { characterSeriesId?: string };
  const avatarIds = Array.isArray(config?.avatarIds) ? config.avatarIds : [];
  const rows = await avatarDB.queryAll<{ id: string; name: string; description: string | null; physical_traits: string | null; personality_traits: string | null; image_url: string | null; visual_profile: string | null; narrative_profile: string | null }>`
    SELECT id, name, description, physical_traits, personality_traits, image_url, visual_profile, narrative_profile FROM avatars WHERE id = ANY(${avatarIds})
  `;
  const heroes = avatarIds.map((avatarId) => rows.find((row) => row.id === avatarId)).filter((row): row is NonNullable<typeof row> => Boolean(row)).map((row) => ({
    id: row.id, name: row.name, age: null, description: row.description || undefined, imageUrl: row.image_url || undefined,
    visualProfile: parsed(row.visual_profile), physicalTraits: parsed(row.physical_traits) || {}, personalityTraits: parsed(row.personality_traits) || {},
    narrativeProfile: parsed(row.narrative_profile),
  }));
  if (!heroes.length || heroes.length !== avatarIds.length) throw new Error("An avatar of this story no longer exists.");

  const bible = SERIES.find((series) => series.id === config.characterSeriesId);
  const episode = Number(metadata.characterSeries?.log?.episode) || undefined;
  const history = bible && story.primary_profile_id ? await loadSeriesHistory(story.user_id, story.primary_profile_id, bible.id).catch(() => []) : [];
  const drawn = await generateStoryStorybookMode({
    config, userId: story.user_id, storyId: story.id, heroes,
    ...(bible ? { characterSeries: { bible, logs: history.filter((log) => !episode || log.episode < episode), ...(episode ? { episodeOverride: episode } : {}) } } : {}),
    finishedText: finishedStoryText({ title: story.title, description: story.description, metadata, seriesId: bible?.id,
      chapters: chapters.map((chapter) => ({ title: chapter.title, content: chapter.content, order: chapter.chapter_order })) }),
  });

  const pictures = drawn.chapters.reduce((sum, chapter) => sum + (chapter.images?.length || (chapter.imageUrl ? 1 : 0)), 0) + (drawn.coverImageUrl ? 1 : 0);
  const done: PictureRedraw = { ...redraw, state: pictures ? "done" : "failed", finishedAt: new Date().toISOString(), pictures,
    costUSD: Number(((drawn.metadata.imageCostUSD || 0) + (drawn.metadata.tokensUsed?.totalCostUSD || 0)).toFixed(6)) };
  if (!pictures) return finish(story.id, done);

  await using tx = await storyDB.begin();
  for (const chapter of drawn.chapters) {
    if (!chapter.imageUrl) continue;
    const images = chapter.images?.length ? JSON.stringify(chapter.images) : null;
    await tx.exec`
      UPDATE chapters SET image_url = ${chapter.imageUrl}, images = (${images}::jsonb #>> '{}')::jsonb
      WHERE story_id = ${story.id} AND chapter_order = ${chapter.order}
    `;
  }
  // The family reads while the pictures are drawn: a reward or a cost booked meanwhile stays in the metadata.
  const current = await tx.queryRow<{ metadata: string | null }>`SELECT metadata FROM stories WHERE id = ${story.id} FOR UPDATE`;
  if (!current) return; // Deleted meanwhile; the transaction is rolled back.
  await tx.exec`
    UPDATE stories SET cover_image_url = ${drawn.coverImageUrl ?? null}, metadata = ${JSON.stringify(metadataWithPictures(storyMetadata(current.metadata), drawn, done))}, updated_at = ${new Date()}
    WHERE id = ${story.id}
  `;
  await tx.commit();
}
