// @ts-ignore Bun test helpers are runtime-only.
import { describe, expect, test } from 'bun:test';
import { createImageRouteState, drawFallbackImage, fallbackImageBody, FALLBACK_IMAGE_MODEL, isImageProviderOutage, nearestAspectRatio } from './image-fallback';

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const picture = { data: [{ b64_json: 'AAAA', media_type: 'image/jpeg' }], usage: { cost: 0.008 } };

describe('the second way to a picture', () => {
  test('a refused key, an empty account and an outage open it; a bad request or an answered call does not', () => {
    expect([401, 402, 403, 429, 500, 503, 0].every(isImageProviderOutage)).toBe(true);
    expect([200, 400, 404, 422].some(isImageProviderOutage)).toBe(false);
  });

  test('a refused key is remembered for ten minutes, then Runware is asked again', () => {
    let now = 1_000;
    const state = createImageRouteState(() => now);
    expect(state.runwareDown()).toBe(false);
    state.refused(401);
    expect(state.runwareDown()).toBe(true);
    expect(state.reason()).toBe('HTTP 401');
    now += 9 * 60_000;
    expect(state.runwareDown()).toBe(true);
    now += 2 * 60_000;
    expect(state.runwareDown()).toBe(false);
    expect(state.reason()).toBe('');
  });

  test('a rate limit never closes Runware for the other pictures, a server error only briefly', () => {
    let now = 0;
    const state = createImageRouteState(() => now);
    state.refused(429);
    expect(state.runwareDown()).toBe(false);
    state.refused(503);
    expect(state.runwareDown()).toBe(true);
    now += 3 * 60_000;
    expect(state.runwareDown()).toBe(false);
    state.refused(503);
    state.answered();
    expect(state.runwareDown()).toBe(false);
  });

  test('the request carries prompt, sheet, seed and the nearest format, and plain names instead of region tokens', () => {
    const body: any = fallbackImageBody({ prompt: '<seriesfigure1> hugs <seriesfigure2>.', width: 1216, height: 832, seed: 7,
      referenceImages: ['data:image/jpeg;base64,AA==', ''], referenceRegions: [{ id: 'seriesfigure1', description: 'Nora' }, { id: 'seriesfigure2', description: 'Teddy' }] });
    expect(body).toMatchObject({ model: FALLBACK_IMAGE_MODEL, prompt: 'Nora hugs Teddy.', aspect_ratio: '3:2', resolution: '768', seed: 7 });
    expect(body.input_references).toEqual([{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AA==' } }]);
    expect([nearestAspectRatio(1024, 1024), nearestAspectRatio(832, 1216), nearestAspectRatio(1280, 720)]).toEqual(['1:1', '2:3', '16:9']);
  });

  test('it returns the picture with its real price', async () => {
    const drawn = await drawFallbackImage({ prompt: 'scene' }, { apiKey: 'k', fetcher: (async () => answer(200, picture)) as any });
    expect(drawn).toEqual({ dataUrl: 'data:image/jpeg;base64,AAAA', status: 200, costUSD: 0.008 });
  });

  test('a busy endpoint is asked once more, a refusal is not, and nothing throws', async () => {
    let calls = 0;
    const busy = await drawFallbackImage({ prompt: 'scene' }, { apiKey: 'k', retryDelayMs: 0, fetcher: (async () => (++calls === 1 ? answer(503, {}) : answer(200, picture))) as any });
    expect([calls, Boolean(busy.dataUrl)]).toEqual([2, true]);
    calls = 0;
    const refused = await drawFallbackImage({ prompt: 'scene' }, { apiKey: 'k', retryDelayMs: 0, fetcher: (async () => { calls++; return answer(402, { error: { message: 'no credit' } }); }) as any });
    expect([calls, refused.dataUrl, refused.status, refused.error]).toEqual([1, undefined, 402, 'no credit']);
    const unreachable = await drawFallbackImage({ prompt: 'scene' }, { apiKey: 'k', retryDelayMs: 0, fetcher: (async () => { throw new TypeError('fetch failed'); }) as any });
    expect([unreachable.dataUrl, unreachable.status]).toEqual([undefined, 0]);
  });
});
