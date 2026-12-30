// @ts-ignore Bun test helpers are runtime-only.
import { describe, expect, test } from 'bun:test';
import { pictureRedrawState, redrawPictures, subscribePictureRedraw } from './pictureRedraw';

const wait = async () => {};

describe('pictures for a finished story', () => {
  test('starts once, survives a lost connection and ends with the pictures', async () => {
    let starts = 0;
    const answers: Array<'drawing' | 'done' | Error> = ['drawing', new Error('offline'), 'done'];
    const phases: string[] = [];
    const stop = subscribePictureRedraw(() => phases.push(pictureRedrawState('a').phase));
    const port = { start: async () => { starts++; }, wait, read: async () => { const next = answers.shift()!; if (next instanceof Error) throw next; return next; } };
    const [first, second] = await Promise.all([redrawPictures('a', port), redrawPictures('a', port)]);
    stop();
    expect([first, second, starts]).toEqual(['done', 'drawing', 1]);
    expect(phases).toEqual(['drawing', 'done']);
  });
  test('a refusal written for families is shown, a technical error is not', async () => {
    await redrawPictures('b', { start: async () => { throw Object.assign(new Error('Diese Geschichte hat schon Bilder.'), { code: 'failed_precondition' }); }, wait, read: async () => 'done' });
    expect(pictureRedrawState('b')).toEqual({ phase: 'failed', message: 'Diese Geschichte hat schon Bilder.' });
    await redrawPictures('c', { start: async () => { throw Object.assign(new Error('relation does not exist'), { code: 'internal' }); }, wait, read: async () => 'done' });
    expect(pictureRedrawState('c').message).toContain('später noch einmal');
  });
  test('a failed redraw frees the button, and a running one is only waited for', async () => {
    let starts = 0;
    const start = async () => { starts++; };
    expect(await redrawPictures('d', { start, wait, read: async () => 'failed' })).toBe('failed');
    expect(await redrawPictures('d', { start, wait, read: async () => 'done' }, true)).toBe('done');
    expect(starts).toBe(1);
  });
});
