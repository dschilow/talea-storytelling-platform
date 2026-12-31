/**
 * labelPlaces.ts - puts every name on the star chart where it can be read:
 * below its world, or above, right or left of it when another name, another
 * world or an open sheet is in the way.
 */

export type LabelSide = 'bottom' | 'top' | 'right' | 'left';

export interface LabelBody {
  id: string;
  /** Centre and radius of the world on screen. */
  x: number;
  y: number;
  r: number;
  /** Size of the name. */
  w: number;
  h: number;
  side: LabelSide;
}

export interface Box { left: number; top: number; right: number; bottom: number }

export interface LabelPlace { side: LabelSide; hidden: boolean }

const SIDES: LabelSide[] = ['bottom', 'top', 'right', 'left'];
const GAP = 6;
/** A name only moves when the new place is clearly better: no flicker. */
const STAY_BONUS = 140;

export function labelBox(body: LabelBody, side: LabelSide): Box {
  const { x, y, r, w, h } = body;
  if (side === 'bottom') return { left: x - w / 2, right: x + w / 2, top: y + r + GAP, bottom: y + r + GAP + h };
  if (side === 'top') return { left: x - w / 2, right: x + w / 2, top: y - r - GAP - h, bottom: y - r - GAP };
  if (side === 'right') return { left: x + r + GAP, right: x + r + GAP + w, top: y - h / 2, bottom: y + h / 2 };
  return { left: x - r - GAP - w, right: x - r - GAP, top: y - h / 2, bottom: y + h / 2 };
}

export function overlap(a: Box, b: Box): number {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

export function placeLabels(bodies: LabelBody[], area: Box, obstacles: Box[] = []): Map<string, LabelPlace> {
  const placed: Box[] = [];
  const result = new Map<string, LabelPlace>();
  // The nearest worlds are lowest on screen; they choose first.
  for (const body of [...bodies].sort((a, b) => b.y - a.y)) {
    const size = Math.max(1, body.w * body.h);
    let best: { side: LabelSide; box: Box; cost: number; blocked: number } | null = null;
    for (const [rank, side] of SIDES.entries()) {
      const box = labelBox(body, side);
      const names = placed.reduce((sum, other) => sum + overlap(box, other), 0);
      const sheets = obstacles.reduce((sum, other) => sum + overlap(box, other), 0);
      const worlds = bodies.reduce((sum, other) => (other.id === body.id ? sum : sum + overlap(box, { left: other.x - other.r, right: other.x + other.r, top: other.y - other.r, bottom: other.y + other.r })), 0);
      const outside = size - overlap(box, area);
      const blocked = names + sheets + outside;
      const cost = blocked * 4 + worlds + rank * 40 - (side === body.side ? STAY_BONUS : 0);
      if (!best || cost < best.cost) best = { side, box, cost, blocked };
    }
    const hidden = best!.blocked > size * 0.2;
    if (!hidden) placed.push(best!.box);
    result.set(body.id, { side: best!.side, hidden });
  }
  return result;
}

/** Reads the names from the page, places them and writes the result back. */
export function arrangeLabels(root: HTMLElement) {
  const frame = root.getBoundingClientRect();
  if (frame.width === 0) return;
  const labels = [...root.querySelectorAll<HTMLElement>('[data-cosmos-label]')];
  const bodies = labels.map((label): LabelBody => {
    const anchor = (label.parentElement ?? label).getBoundingClientRect();
    return {
      id: label.dataset.cosmosLabel!,
      x: anchor.left,
      y: anchor.top,
      r: Number(label.dataset.r ?? 0),
      w: label.offsetWidth,
      h: label.offsetHeight,
      side: (label.dataset.side as LabelSide | undefined) ?? 'bottom',
    };
  });
  const obstacles = [...document.querySelectorAll<HTMLElement>('[data-cosmos-sheet]')].map((sheet) => sheet.getBoundingClientRect());
  const edge = 10;
  const places = placeLabels(bodies, { left: frame.left + edge, right: frame.right - edge, top: frame.top + edge, bottom: frame.bottom - edge }, obstacles);
  labels.forEach((label, index) => {
    const place = places.get(bodies[index].id)!;
    if (label.dataset.side !== place.side) label.dataset.side = place.side;
    label.toggleAttribute('data-away', place.hidden);
  });
}
