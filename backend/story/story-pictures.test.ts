// @ts-ignore Bun test helpers are runtime-only.
import { describe, expect, test } from 'bun:test';
import { finishedStoryText, MAX_PICTURE_REDRAWS, metadataWithPictures, PICTURE_REDRAW_STALE_MS, pictureRedrawBlocker, storyMetadata } from './story-pictures';

const cast = [{ id: 'new:pip', name: 'Pip', from: 'new', role: 'wonder', species: 'kettle', voice: '', wants: '', comicPattern: 'hums', lookEn: 'a small copper kettle with a round face' }];
const metadata = (extra: Record<string, unknown> = {}) => ({
  pipeline: 'talea-folge-v1', imageCalls: 15, imageCostUSD: 0, imagesGenerated: 0, model: 'writer',
  characterSeriesArt: { state: 'partial', missingChapters: [1, 2], coverMissing: true, approved: 0, planned: 7 },
  episode: { mode: 'one-shot', plan: { cast }, checks: { hard: [], soft: [] }, revised: true, renamed: [] },
  storybook: { plan: { title: 'T', cast: [{ id: 'new:pip', name: 'Pip', role: 'wonder' }], pages: [] }, chosen: 'revision', review: null, imageQa: [] },
  quality: { textStatus: 'passed', imagesReady: false, acceptedImages: 0, imageIssues: [], releaseReady: false, scale: 'kept' },
  ...extra,
});
const ask = (input: Partial<Parameters<typeof pictureRedrawBlocker>[0]> = {}) => pictureRedrawBlocker({ status: 'complete', metadata: metadata(), hasPictures: false, isAdmin: false, ...input });

describe('pictures for a finished story without any (80c6084e)', () => {
  test('only a finished story of the two product lanes that has no picture qualifies', () => {
    expect(ask()).toBeUndefined();
    expect(ask({ status: 'generating' })).toContain('noch nicht fertig');
    expect(ask({ hasPictures: true })).toContain('schon Bilder');
    expect(ask({ metadata: metadata({ pipeline: 'storybook-v2' }) })).toBeDefined();
    expect(ask({ metadata: metadata({ episode: undefined }) })).toBeDefined();
  });
  test('one redraw at a time, a crashed one frees the button, and a family cannot spend without end', () => {
    const now = Date.parse('2026-12-31T12:00:00Z');
    const running = (startedAt: number, count = 1) => metadata({ pictureRedraw: { state: 'drawing', count, startedAt: new Date(startedAt).toISOString() } });
    expect(ask({ metadata: running(now - 60_000), now })).toContain('gerade gemalt');
    expect(ask({ metadata: running(now - PICTURE_REDRAW_STALE_MS - 1000), now })).toBeUndefined();
    const failed = metadata({ pictureRedraw: { state: 'failed', count: MAX_PICTURE_REDRAWS, startedAt: new Date(0).toISOString() } });
    expect(ask({ metadata: failed, now })).toBeDefined();
    expect(ask({ metadata: failed, now, isAdmin: true })).toBeUndefined();
  });
  test('the text comes back exactly as published, chapters in order, with its own new figure', () => {
    const text = finishedStoryText({ title: 'Der Kessel', description: 'd', metadata: metadata(), chapters: [{ title: 'Zwei', content: 'C\n\nD', order: 2 }, { title: 'Eins', content: 'A\n\nB', order: 1 }] });
    expect(text.pages.map(page => [page.order, page.title, page.content, page.paragraphs])).toEqual([[1, 'Eins', 'A\n\nB', ['A', 'B']], [2, 'Zwei', 'C\n\nD', ['C', 'D']]]);
    expect(text.episode.guests).toMatchObject([{ id: 'new:pip', name: 'Pip', physicalDescription: 'a small copper kettle with a round face' }]);
    expect(text.finalChecks.ok).toBe(true);
  });
  test('only the picture facts of the metadata change; the costs add up', () => {
    const redraw = { state: 'done' as const, count: 1, startedAt: 'x', pictures: 7 };
    const merged = metadataWithPictures(metadata({ imageCostUSD: 0.01 }), { metadata: { model: 'other', imageModel: 'openrouter:flux', imagesGenerated: 7, imageCalls: 9, imageCostUSD: 0.072, releaseReady: true,
      characterSeriesArt: { state: 'complete', approved: 7, planned: 7 }, quality: { imagesReady: true, acceptedImages: 7, imageIssues: [], releaseReady: true }, storybook: { imageQa: [1], plan: 'must not replace' } } }, redraw);
    expect(merged).toMatchObject({ model: 'writer', imageModel: 'openrouter:flux', imagesGenerated: 7, imageCalls: 24, imageCostUSD: 0.082, pictureRedraw: redraw, characterSeriesArt: { state: 'complete' } });
    expect(merged.storybook.plan.title).toBe('T');
    expect(merged.storybook.imageQa).toEqual([1]);
    expect(merged.quality).toMatchObject({ scale: 'kept', imagesReady: true, releaseReady: true });
  });
  test('stored metadata is read as text or object, a broken one as empty', () => {
    expect([storyMetadata('{"a":1}'), storyMetadata({ a: 1 }), storyMetadata('{'), storyMetadata(null)]).toEqual([{ a: 1 }, { a: 1 }, {}, {}]);
  });
});
