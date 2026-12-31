// @ts-ignore Bun test helpers are runtime-only.
import { describe, expect, test } from 'bun:test';
import { labelBox, overlap, placeLabels, type LabelBody } from './labelPlaces';

const area = { left: 0, top: 0, right: 390, bottom: 700 };
const world = (id: string, x: number, y: number, side: LabelBody['side'] = 'bottom'): LabelBody => ({ id, x, y, r: 14, w: 90, h: 24, side });

describe('names on the star chart', () => {
  test('a name with room stays below its world', () => {
    expect(placeLabels([world('a', 200, 300)], area).get('a')).toEqual({ side: 'bottom', hidden: false });
  });

  test('two worlds side by side never print one name over the other', () => {
    const bodies = [world('a', 180, 300), world('b', 215, 312)];
    const places = placeLabels(bodies, area);
    const [a, b] = bodies.map((body) => labelBox(body, places.get(body.id)!.side));
    expect(overlap(a, b)).toBe(0);
    expect([...places.values()].some((place) => place.hidden)).toBe(false);
  });

  test('names leave the edge and open sheets', () => {
    expect(placeLabels([world('a', 200, 690)], area).get('a')!.side).toBe('top');
    const sheet = { left: 0, right: 390, top: 320, bottom: 700 };
    expect(placeLabels([world('a', 200, 300)], area, [sheet]).get('a')!.side).toBe('top');
  });

  test('a name keeps its side while both places are free', () => {
    expect(placeLabels([world('a', 200, 300, 'top')], area).get('a')!.side).toBe('top');
  });
});
