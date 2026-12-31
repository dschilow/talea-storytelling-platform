/**
 * Cut-paper scenery for the pop-up book, drawn on canvases at run time: no
 * downloads, and every genre stands in its own little world. Each shape gets a
 * light upper rim (the cut edge of the paper) and a soft shadow on the shape
 * behind it, so one sheet reads as several glued layers.
 */
import { normalizeGenreId } from '../../utils/genreLabel';

export type WorldName = 'meadow' | 'forest' | 'castle' | 'sea' | 'town' | 'space' | 'science' | 'post';

export interface WorldPalette {
  far: string;
  mid: string;
  near: string;
  accent: string;
  /** The printed ground on the open pages. */
  page: string;
}

export const WORLDS: Record<WorldName, WorldPalette> = {
  meadow: { far: '#b9cd97', mid: '#86a14d', near: '#54702c', accent: '#d9694a', page: '#dfe3bd' },
  forest: { far: '#9dbfa8', mid: '#4f8268', near: '#28553f', accent: '#e2a02f', page: '#d3dfc6' },
  castle: { far: '#e3b7a4', mid: '#c0655a', near: '#86303f', accent: '#eebb53', page: '#f0d8c6' },
  sea: { far: '#a5cfd0', mid: '#45929d', near: '#1c5a6b', accent: '#ef9f6a', page: '#cfe4e0' },
  town: { far: '#eec594', mid: '#d0744a', near: '#87392a', accent: '#ffd98a', page: '#f3dfc0' },
  science: { far: '#a9bd8a', mid: '#6f8a45', near: '#3f5524', accent: '#ef8d55', page: '#dfe6c4' },
  post: { far: '#e9b184', mid: '#d58457', near: '#7c2d1b', accent: '#efb53f', page: '#f3dfc0' },
  space: { far: '#6f82bd', mid: '#3f5097', near: '#222d60', accent: '#f0b64a', page: '#ced5ea' },
};

const WORLD_OF_GENRE: Record<string, WorldName> = {
  fairy_tales: 'castle', magic: 'castle', fantasy: 'castle', knights: 'castle', bedtime: 'castle', gute_nacht: 'castle',
  adventure: 'sea', ocean: 'sea', pirates: 'sea',
  animals: 'forest', nature: 'forest', dinosaurs: 'forest', mystery: 'forest',
  scifi: 'space', space: 'space',
  modern: 'town', everyday: 'town', friendship: 'town', detective: 'town', christmas: 'town', holidays: 'town',
  funny: 'meadow', sports: 'meadow',
};

export const worldOf = (genre: string | undefined | null): WorldName => WORLD_OF_GENRE[normalizeGenreId(genre)] ?? 'meadow';

/* ── Small tools ──────────────────────────────────────────────────────────── */

type Ctx = CanvasRenderingContext2D;

const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
export function mix(a: string, b: string, t: number): string {
  const out = [1, 3, 5].map((at) => Math.round(channel(a, at) + (channel(b, at) - channel(a, at)) * t));
  return `#${out.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

/** Repeatable randomness: the same story always gets the same trees. */
export function seeded(text: string): () => number {
  let state = 2166136261;
  for (let index = 0; index < text.length; index += 1) state = Math.imul(state ^ text.charCodeAt(index), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The size a sheet is drawn in, whatever the number of pixels behind it. */
const SIZE = new WeakMap<Ctx, { width: number; height: number }>();
const sizeOf = (ctx: Ctx) => SIZE.get(ctx) ?? ctx.canvas;

export function sheet(width: number, height: number, scale = 1): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d')!;
  SIZE.set(ctx, { width, height });
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return { canvas, ctx };
}

/** One piece of paper: rim light on its upper edges, a shade towards its foot. */
export function paper(ctx: Ctx, path: Path2D, color: string, options: { rim?: number; foot?: number; cast?: boolean } = {}) {
  const { rim = 4, foot = 0.2, cast = true } = options;
  const { height } = sizeOf(ctx);
  ctx.save();
  if (cast) {
    ctx.shadowColor = 'rgba(30, 16, 8, 0.42)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 7;
  }
  ctx.fillStyle = mix(color, '#ffffff', 0.46);
  ctx.fill(path);
  ctx.restore();
  ctx.save();
  ctx.clip(path);
  ctx.translate(0, rim);
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, mix(color, '#ffffff', 0.05));
  shade.addColorStop(1, mix(color, '#1c0f08', foot));
  ctx.fillStyle = shade;
  ctx.fill(path);
  ctx.restore();
}

/** Fibres: multiplied over everything that has been cut, never outside of it. */
function grain(ctx: Ctx, random: () => number) {
  const { width, height } = sizeOf(ctx);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (let index = 0; index < (width * height) / 900; index += 1) {
    const x = random() * width;
    const y = random() * height;
    const length = 3 + random() * 9;
    const turn = random() * Math.PI;
    ctx.strokeStyle = random() > 0.5 ? 'rgba(255, 255, 255, 0.055)' : 'rgba(40, 20, 8, 0.05)';
    ctx.lineWidth = 1 + random();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(turn) * length, y + Math.sin(turn) * length);
    ctx.stroke();
  }
  ctx.restore();
}

/* ── Shapes ───────────────────────────────────────────────────────────────── */

function hill(width: number, height: number, base: number, amp: number, random: () => number, waves = 2): Path2D {
  const path = new Path2D();
  const phase = random() * Math.PI * 2;
  path.moveTo(0, height);
  for (let x = 0; x <= width; x += 8) {
    const t = x / width;
    const y = base - Math.sin(t * Math.PI * waves + phase) * amp - Math.sin(t * Math.PI * waves * 2.3 + phase * 1.7) * amp * 0.35;
    path.lineTo(x, y);
  }
  path.lineTo(width, height);
  path.closePath();
  return path;
}

/** A hill that begins and ends on its own, so no sheet stops at a straight cut. */
export function mound(from: number, to: number, top: number, foot: number): Path2D {
  const path = new Path2D();
  const w = to - from;
  path.moveTo(from, foot);
  path.bezierCurveTo(from + w * 0.06, top + (foot - top) * 0.3, from + w * 0.2, top, from + w * 0.42, top + (foot - top) * 0.05);
  path.bezierCurveTo(from + w * 0.6, top + (foot - top) * 0.1, from + w * 0.66, top - (foot - top) * 0.06, from + w * 0.8, top + (foot - top) * 0.12);
  path.bezierCurveTo(from + w * 0.93, top + (foot - top) * 0.3, to, top + (foot - top) * 0.7, to, foot);
  path.closePath();
  return path;
}

/** One outline around a row of discs, clockwise over their tops. */
function lumps(path: Path2D, discs: ReadonlyArray<readonly [number, number, number]>, from: number, to: number) {
  let start = from;
  discs.forEach(([x, y, r], index) => {
    const next = discs[index + 1];
    if (!next) { path.arc(x, y, r, start, to); return; }
    const [nx, ny, nr] = next;
    const gap = Math.hypot(nx - x, ny - y);
    const along = (gap * gap + r * r - nr * nr) / (2 * gap);
    const up = Math.sqrt(Math.max(0, r * r - along * along));
    const px = x + ((nx - x) * along) / gap + ((ny - y) * up) / gap;
    const py = y + ((ny - y) * along) / gap - ((nx - x) * up) / gap;
    path.arc(x, y, r, start, Math.atan2(py - y, px - x));
    start = Math.atan2(py - ny, px - nx);
  });
  path.closePath();
}

export function cloud(x: number, y: number, size: number): Path2D {
  const path = new Path2D();
  const at = (dx: number, lift: number, r: number) => [x + size * dx, y + size * (0.14 - lift), size * r] as const;
  lumps(path, [at(-0.78, 0.2, 0.2), at(-0.38, 0.36, 0.33), at(0.12, 0.5, 0.41), at(0.52, 0.3, 0.29), at(0.84, 0.17, 0.17)], Math.PI / 2, Math.PI / 2);
  return path;
}

export function fir(x: number, foot: number, height: number): Path2D {
  const path = new Path2D();
  const half = height * 0.27;
  path.moveTo(x, foot - height);
  const tiers = 4;
  for (let tier = 1; tier <= tiers; tier += 1) {
    const y = foot - height + (height * 0.9 * tier) / tiers;
    const w = half * (0.36 + (0.64 * tier) / tiers);
    path.quadraticCurveTo(x + w * 0.5, y - height * 0.07, x + w, y);
    if (tier < tiers) path.lineTo(x + w * 0.46, y - height * 0.025);
  }
  path.lineTo(x + height * 0.035, foot - height * 0.1);
  path.lineTo(x + height * 0.035, foot + 20);
  path.lineTo(x - height * 0.035, foot + 20);
  path.lineTo(x - height * 0.035, foot - height * 0.1);
  for (let tier = tiers; tier >= 1; tier -= 1) {
    const y = foot - height + (height * 0.9 * tier) / tiers;
    const w = half * (0.36 + (0.64 * tier) / tiers);
    path.lineTo(x - w, y);
    const above = tier > 1 ? half * (0.36 + (0.64 * (tier - 1)) / tiers) * 0.46 : 0;
    const yAbove = tier > 1 ? foot - height + (height * 0.9 * (tier - 1)) / tiers - height * 0.025 : foot - height;
    path.quadraticCurveTo(x - w * 0.5, y - height * 0.07, x - above, yAbove);
  }
  path.closePath();
  return path;
}

export function roundTree(x: number, foot: number, height: number): Path2D {
  const path = new Path2D();
  const trunk = height * 0.032;
  const at = (dx: number, up: number, r: number) => [x + height * dx, foot - height * up, height * r] as const;
  lumps(path, [at(-0.14, 0.5, 0.15), at(-0.19, 0.67, 0.135), at(-0.02, 0.83, 0.17), at(0.17, 0.7, 0.14), at(0.15, 0.52, 0.155)], Math.PI * 0.32, Math.PI * 0.68);
  path.moveTo(x - trunk, foot - height * 0.42);
  path.lineTo(x + trunk, foot - height * 0.42);
  path.quadraticCurveTo(x + trunk, foot - height * 0.2, x + trunk * 1.5, foot + 20);
  path.lineTo(x - trunk * 1.5, foot + 20);
  path.closePath();
  return path;
}

function star(x: number, y: number, r: number, points = 5, inner = 0.46, turn = 0): Path2D {
  const path = new Path2D();
  for (let index = 0; index < points * 2; index += 1) {
    const radius = index % 2 ? r * inner : r;
    const angle = turn - Math.PI / 2 + (index * Math.PI) / points;
    path[index ? 'lineTo' : 'moveTo'](x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  path.closePath();
  return path;
}

export function disc(x: number, y: number, r: number): Path2D {
  const path = new Path2D();
  path.arc(x, y, r, 0, Math.PI * 2);
  return path;
}

/** A tuft of blades growing out of one point. */
export function tuft(x: number, foot: number, height: number, random: () => number): Path2D {
  const path = new Path2D();
  const blades = 5 + Math.floor(random() * 3);
  for (let index = 0; index < blades; index += 1) {
    const lean = ((index - (blades - 1) / 2) / blades) * height * 1.15;
    const h = height * (0.62 + random() * 0.38);
    const w = height * 0.055;
    path.moveTo(x + lean * 0.16 - w, foot);
    path.quadraticCurveTo(x + lean * 0.24 - w * 0.4, foot - h * 0.6, x + lean, foot - h);
    path.quadraticCurveTo(x + lean * 0.42 + w * 0.9, foot - h * 0.52, x + lean * 0.16 + w, foot);
    path.closePath();
  }
  return path;
}

function flower(ctx: Ctx, x: number, foot: number, height: number, color: string, stem: string) {
  ctx.strokeStyle = stem;
  ctx.lineWidth = Math.max(3, height * 0.05);
  ctx.beginPath();
  ctx.moveTo(x, foot);
  ctx.quadraticCurveTo(x + height * 0.05, foot - height * 0.5, x, foot - height);
  ctx.stroke();
  const petals = new Path2D();
  const r = height * 0.17;
  for (let index = 0; index < 6; index += 1) {
    const angle = (index / 6) * Math.PI * 2;
    petals.moveTo(x, foot - height);
    petals.arc(x + Math.cos(angle) * r, foot - height + Math.sin(angle) * r, r * 0.66, 0, Math.PI * 2);
  }
  paper(ctx, petals, color, { rim: 2, foot: 0 });
  paper(ctx, disc(x, foot - height, r * 0.6), '#fff1cc', { rim: 1, foot: 0, cast: false });
}

export function house(ctx: Ctx, x: number, foot: number, w: number, h: number, wall: string, roof: string, light: string, stepped: boolean) {
  const body = new Path2D();
  body.rect(x, foot - h, w, h + 30);
  const top = new Path2D();
  const over = w * 0.07;
  if (stepped) {
    const steps = 4;
    top.moveTo(x - over, foot - h + 4);
    for (let s = 0; s < steps; s += 1) {
      const px = x + (w / 2) * (s / steps);
      const py = foot - h - ((s + 1) * w * 0.62) / steps;
      top.lineTo(px, py + (w * 0.62) / steps);
      top.lineTo(px, py);
    }
    top.lineTo(x + w / 2 + w / 2 / steps, foot - h - w * 0.62);
    for (let s = steps - 1; s >= 0; s -= 1) {
      const px = x + w - (w / 2) * (s / steps);
      const py = foot - h - ((s + 1) * w * 0.62) / steps;
      top.lineTo(px, py);
      top.lineTo(px, py + (w * 0.62) / steps);
    }
    top.lineTo(x + w + over, foot - h + 4);
  } else {
    top.moveTo(x - over, foot - h + 6);
    top.lineTo(x + w / 2, foot - h - w * 0.72);
    top.lineTo(x + w + over, foot - h + 6);
  }
  top.closePath();
  const chimney = new Path2D();
  chimney.rect(x + w * 0.68, foot - h - w * 0.66, w * 0.14, w * 0.5);
  if (!stepped) paper(ctx, chimney, roof, { rim: 3 });
  paper(ctx, body, wall, { rim: 0 });
  paper(ctx, top, stepped ? wall : roof, { rim: 4 });
  const cols = w > 150 ? 3 : 2;
  const rows = Math.max(1, Math.floor(h / 105));
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const pane = new Path2D();
      const pw = (w / cols) * 0.46;
      const px = x + (w / cols) * (col + 0.5) - pw / 2;
      const py = foot - h + 26 + row * 100;
      pane.moveTo(px, py + pw * 1.35);
      pane.lineTo(px, py + pw * 0.4);
      pane.quadraticCurveTo(px + pw / 2, py - pw * 0.18, px + pw, py + pw * 0.4);
      pane.lineTo(px + pw, py + pw * 1.35);
      pane.closePath();
      ctx.fillStyle = light;
      ctx.fill(pane);
      ctx.strokeStyle = mix(wall, '#1c0f08', 0.45);
      ctx.lineWidth = 4;
      ctx.stroke(pane);
      ctx.beginPath();
      ctx.moveTo(px + pw / 2, py);
      ctx.lineTo(px + pw / 2, py + pw * 1.35);
      ctx.moveTo(px, py + pw * 0.66);
      ctx.lineTo(px + pw, py + pw * 0.66);
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
}

export function tower(ctx: Ctx, x: number, foot: number, w: number, h: number, wall: string, roof: string, flag: string) {
  const cone = new Path2D();
  cone.moveTo(x - w * 0.68, foot - h + 6);
  cone.quadraticCurveTo(x - w * 0.12, foot - h - w * 0.7, x, foot - h - w * 1.7);
  cone.quadraticCurveTo(x + w * 0.12, foot - h - w * 0.7, x + w * 0.68, foot - h + 6);
  cone.closePath();
  const body = new Path2D();
  body.rect(x - w / 2, foot - h, w, h + 30);
  ctx.strokeStyle = mix(roof, '#1c0f08', 0.3);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, foot - h - w * 1.65);
  ctx.lineTo(x, foot - h - w * 2.25);
  ctx.stroke();
  const pennant = new Path2D();
  pennant.moveTo(x, foot - h - w * 2.25);
  pennant.quadraticCurveTo(x + w * 0.45, foot - h - w * 2.3, x + w * 0.72, foot - h - w * 2.06);
  pennant.quadraticCurveTo(x + w * 0.4, foot - h - w * 2.02, x, foot - h - w * 1.88);
  pennant.closePath();
  paper(ctx, pennant, flag, { rim: 2, foot: 0 });
  paper(ctx, body, wall, { rim: 0 });
  paper(ctx, cone, roof);
  const pane = new Path2D();
  const pw = w * 0.26;
  pane.moveTo(x - pw / 2, foot - h + w * 0.95);
  pane.lineTo(x - pw / 2, foot - h + w * 0.48);
  pane.arc(x, foot - h + w * 0.48, pw / 2, Math.PI, 0);
  pane.lineTo(x + pw / 2, foot - h + w * 0.95);
  pane.closePath();
  ctx.fillStyle = '#ffdf98';
  ctx.fill(pane);
}

function wave(width: number, height: number, crest: number, length: number, amp: number, shift: number): Path2D {
  const path = new Path2D();
  path.moveTo(-length, height);
  path.lineTo(-length, crest);
  for (let x = -length + shift; x < width + length; x += length) {
    // A curl that leans over, then runs down into the next one.
    path.bezierCurveTo(x + length * 0.2, crest + amp * 0.5, x + length * 0.42, crest - amp * 0.4, x + length * 0.55, crest - amp);
    path.bezierCurveTo(x + length * 0.78, crest - amp * 1.35, x + length * 0.98, crest - amp * 0.5, x + length * 0.82, crest - amp * 0.12);
    path.bezierCurveTo(x + length * 0.84, crest - amp * 0.3, x + length * 0.7, crest - amp * 0.42, x + length * 0.7, crest - amp * 0.05);
    path.bezierCurveTo(x + length * 0.72, crest + amp * 0.35, x + length * 0.9, crest + amp * 0.4, x + length, crest);
  }
  path.lineTo(width + length, height);
  path.closePath();
  return path;
}

/* ── The sheets of a spread ───────────────────────────────────────────────── */

export const BACK = { width: 1800, height: 1200 };
export const FRONT = { width: 1800, height: 300 };

export interface DrawOptions {
  /** Pixels per drawing unit; 1 = a canvas 1800 wide. */
  scale?: number;
  /** Other colours for the same shapes, e.g. a town at night. */
  palette?: WorldPalette;
}

/** The ends of a strip run out in a curve instead of stopping at a straight cut. */
function taper(ctx: Ctx, reach: number, from: number) {
  const { width: W, height: H } = sizeOf(ctx);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (const side of [0, 1]) {
    ctx.save();
    if (side) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.beginPath();
    ctx.moveTo(-4, from);
    ctx.lineTo(reach, from);
    ctx.bezierCurveTo(reach * 0.62, from + (H - from) * 0.12, reach * 0.3, from + (H - from) * 0.42, 0, H - 6);
    ctx.lineTo(-4, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * The big silhouette behind the picture. The picture covers the middle (about
 * 26 % to 74 %, up to three quarters of the height), so everything worth seeing
 * stands at the sides or looks over the top.
 */
export function drawBack(world: WorldName, seed: string, options: DrawOptions = {}): HTMLCanvasElement {
  const { width: W, height: H } = BACK;
  const { canvas, ctx } = sheet(W, H, options.scale);
  const random = seeded(`${seed}-back`);
  const { far, mid, near, accent } = options.palette ?? WORLDS[world];
  const cream = '#fff6e4';

  if (world === 'space') {
    paper(ctx, disc(W * 0.5, H * 0.78, H * 0.7), mix(mid, far, 0.3), { foot: 0.3 });
    paper(ctx, disc(W * 0.5, H * 0.82, H * 0.58), mid, { foot: 0.3 });
    for (const [x, y, r] of [[0.33, 0.17, 26], [0.45, 0.08, 40], [0.62, 0.14, 22], [0.71, 0.24, 30], [0.27, 0.32, 18]] as const) paper(ctx, star(W * x, H * y, r), cream, { rim: 2, foot: 0 });
    const ring = new Path2D();
    ring.ellipse(W * 0.16, H * 0.36, 214, 52, -0.3, 0, Math.PI * 2);
    ring.ellipse(W * 0.16, H * 0.36, 166, 30, -0.3, 0, Math.PI * 2, true);
    paper(ctx, disc(W * 0.16, H * 0.36, 118), accent);
    paper(ctx, ring, cream, { rim: 3 });
    paper(ctx, disc(W * 0.87, H * 0.3, 104), '#d9694a');
    for (const [x, y, r] of [[0.895, 0.26, 24], [0.85, 0.335, 17], [0.88, 0.36, 10]] as const) paper(ctx, disc(W * x, H * y, r), '#b8492e', { rim: 0, cast: false });
    const flame = new Path2D();
    flame.moveTo(W * 0.838, H * 0.79); flame.quadraticCurveTo(W * 0.834, H * 0.88, W * 0.86, H * 0.93); flame.quadraticCurveTo(W * 0.886, H * 0.88, W * 0.882, H * 0.79); flame.closePath();
    paper(ctx, flame, accent, { rim: 2, foot: 0 });
    const fins = new Path2D();
    fins.moveTo(W * 0.8, H * 0.82); fins.quadraticCurveTo(W * 0.8, H * 0.7, W * 0.84, H * 0.66); fins.lineTo(W * 0.88, H * 0.66); fins.quadraticCurveTo(W * 0.92, H * 0.7, W * 0.92, H * 0.82); fins.lineTo(W * 0.86, H * 0.76); fins.closePath();
    paper(ctx, fins, '#d9694a');
    const hull = new Path2D();
    hull.moveTo(W * 0.86, H * 0.45); hull.bezierCurveTo(W * 0.905, H * 0.55, W * 0.905, H * 0.7, W * 0.885, H * 0.8); hull.lineTo(W * 0.835, H * 0.8); hull.bezierCurveTo(W * 0.815, H * 0.7, W * 0.815, H * 0.55, W * 0.86, H * 0.45); hull.closePath();
    paper(ctx, hull, cream);
    paper(ctx, disc(W * 0.86, H * 0.62, 26), near, { rim: 2, foot: 0 });
    paper(ctx, disc(W * 0.86, H * 0.62, 17), '#a5cfd0', { rim: 2, foot: 0, cast: false });
    paper(ctx, hill(W, H, H * 0.89, 30, random, 3), near);
  } else if (world === 'sea') {
    paper(ctx, disc(W * 0.5, H * 0.62, H * 0.6), accent, { foot: 0.05 });
    paper(ctx, disc(W * 0.5, H * 0.62, H * 0.5), mix(accent, '#fff3d8', 0.42), { foot: 0 });
    for (const [x, y, s] of [[0.13, 0.33, 180], [0.86, 0.24, 200], [0.62, 0.1, 110]] as const) paper(ctx, cloud(W * x, H * y, s), cream, { foot: 0.06 });
    const mast = new Path2D();
    mast.rect(W * 0.142, H * 0.44, 9, H * 0.36);
    paper(ctx, mast, '#6a4a35', { rim: 0 });
    const sail = new Path2D();
    sail.moveTo(W * 0.153, H * 0.455); sail.quadraticCurveTo(W * 0.23, H * 0.6, W * 0.232, H * 0.745); sail.lineTo(W * 0.153, H * 0.745); sail.closePath();
    const jib = new Path2D();
    jib.moveTo(W * 0.138, H * 0.49); jib.quadraticCurveTo(W * 0.086, H * 0.64, W * 0.078, H * 0.745); jib.lineTo(W * 0.138, H * 0.745); jib.closePath();
    paper(ctx, jib, cream); paper(ctx, sail, '#d9694a');
    const hull = new Path2D();
    hull.moveTo(W * 0.058, H * 0.77); hull.lineTo(W * 0.245, H * 0.77); hull.quadraticCurveTo(W * 0.226, H * 0.86, W * 0.19, H * 0.9); hull.lineTo(W * 0.1, H * 0.9); hull.quadraticCurveTo(W * 0.07, H * 0.86, W * 0.058, H * 0.77); hull.closePath();
    paper(ctx, hull, '#7c3524');
    // A lighthouse on its rock.
    const rock = new Path2D();
    rock.moveTo(W * 0.76, H); rock.quadraticCurveTo(W * 0.78, H * 0.78, W * 0.83, H * 0.76); rock.lineTo(W * 0.92, H * 0.77); rock.quadraticCurveTo(W * 0.97, H * 0.82, W * 0.98, H); rock.closePath();
    paper(ctx, rock, '#7c8f85');
    const light = new Path2D();
    light.moveTo(W * 0.845, H * 0.78); light.lineTo(W * 0.858, H * 0.44); light.lineTo(W * 0.898, H * 0.44); light.lineTo(W * 0.911, H * 0.78); light.closePath();
    paper(ctx, light, cream);
    ctx.save(); ctx.clip(light); ctx.fillStyle = '#c8553a';
    for (const y of [0.5, 0.62, 0.74]) ctx.fillRect(W * 0.83, H * y, W * 0.1, H * 0.058);
    ctx.restore();
    const lamp = new Path2D(); lamp.rect(W * 0.862, H * 0.385, W * 0.032, H * 0.058);
    paper(ctx, lamp, '#ffdf98', { rim: 0, foot: 0 });
    const cap = new Path2D(); cap.moveTo(W * 0.852, H * 0.39); cap.lineTo(W * 0.878, H * 0.33); cap.lineTo(W * 0.904, H * 0.39); cap.closePath();
    paper(ctx, cap, '#7c3524');
    paper(ctx, wave(W, H, H * 0.85, 236, 50, 40), mid);
    paper(ctx, wave(W, H, H * 0.93, 270, 52, -70), near);
  } else if (world === 'castle') {
    paper(ctx, disc(W * 0.7, H * 0.17, 132), accent, { foot: 0 });
    for (const [x, y, s] of [[0.83, 0.23, 160], [0.2, 0.2, 170]] as const) paper(ctx, cloud(W * x, H * y, s), cream, { foot: 0.06 });
    for (const [x, y, r] of [[0.33, 0.1, 24], [0.47, 0.06, 32], [0.58, 0.12, 18]] as const) paper(ctx, star(W * x, H * y, r), accent, { rim: 2, foot: 0 });
    const wall = new Path2D();
    wall.moveTo(W * 0.1, H); wall.lineTo(W * 0.1, H * 0.62);
    for (let x = W * 0.1; x < W * 0.89; x += 58) { wall.lineTo(x, H * 0.585); wall.lineTo(x + 31, H * 0.585); wall.lineTo(x + 31, H * 0.625); wall.lineTo(x + 58, H * 0.625); }
    wall.lineTo(W * 0.9, H); wall.closePath();
    paper(ctx, wall, mix(far, mid, 0.34));
    for (const [x, w, h] of [[0.235, 130, 700], [0.77, 122, 640], [0.115, 150, 440], [0.885, 156, 480]] as const) tower(ctx, W * x, H * 0.95, w, h, far, mid, accent);
    paper(ctx, hill(W, H, H * 0.9, 26, random, 2), near);
  } else if (world === 'science') {
    paper(ctx, disc(W * 0.36, H * 0.24, 128), '#ffd98a', { foot: 0 });
    const ring = new Path2D();
    ring.ellipse(W * 0.58, H * 0.17, 128, 30, -0.3, 0, Math.PI * 2);
    ring.ellipse(W * 0.58, H * 0.17, 98, 17, -0.3, 0, Math.PI * 2, true);
    paper(ctx, disc(W * 0.58, H * 0.17, 68), accent);
    paper(ctx, ring, cream, { rim: 3 });
    // A volcano with its cloud.
    for (const [x, y, r] of [[0.8, 0.21, 72], [0.845, 0.15, 88], [0.89, 0.22, 62], [0.823, 0.3, 40]] as const) paper(ctx, disc(W * x, H * y, r), cream, { foot: 0.08 });
    const volcano = new Path2D();
    volcano.moveTo(W * 0.63, H * 0.97); volcano.bezierCurveTo(W * 0.74, H * 0.82, W * 0.765, H * 0.5, W * 0.785, H * 0.38);
    volcano.quadraticCurveTo(W * 0.82, H * 0.42, W * 0.86, H * 0.38); volcano.bezierCurveTo(W * 0.88, H * 0.52, W * 0.9, H * 0.82, W * 0.99, H * 0.97); volcano.closePath();
    paper(ctx, volcano, mid);
    const lava = new Path2D();
    lava.moveTo(W * 0.785, H * 0.38); lava.quadraticCurveTo(W * 0.82, H * 0.42, W * 0.86, H * 0.38);
    lava.bezierCurveTo(W * 0.866, H * 0.46, W * 0.858, H * 0.5, W * 0.85, H * 0.5); lava.quadraticCurveTo(W * 0.838, H * 0.47, W * 0.834, H * 0.56);
    lava.quadraticCurveTo(W * 0.829, H * 0.66, W * 0.818, H * 0.62); lava.quadraticCurveTo(W * 0.814, H * 0.5, W * 0.802, H * 0.5); lava.quadraticCurveTo(W * 0.78, H * 0.52, W * 0.785, H * 0.38); lava.closePath();
    paper(ctx, lava, accent, { rim: 3, foot: 0 });
    paper(ctx, mound(W * 0.03, W * 0.8, H * 0.7, H), far);
    // The long-necked one.
    const dino = new Path2D();
    dino.moveTo(W * 0.075, H * 0.9);
    dino.bezierCurveTo(W * 0.12, H * 0.86, W * 0.15, H * 0.68, W * 0.23, H * 0.66);
    dino.bezierCurveTo(W * 0.29, H * 0.645, W * 0.312, H * 0.6, W * 0.33, H * 0.5);
    dino.bezierCurveTo(W * 0.342, H * 0.42, W * 0.352, H * 0.35, W * 0.39, H * 0.34);
    dino.bezierCurveTo(W * 0.42, H * 0.335, W * 0.446, H * 0.37, W * 0.448, H * 0.4);
    dino.bezierCurveTo(W * 0.447, H * 0.43, W * 0.41, H * 0.425, W * 0.393, H * 0.42);
    dino.bezierCurveTo(W * 0.375, H * 0.45, W * 0.386, H * 0.6, W * 0.368, H * 0.72);
    dino.bezierCurveTo(W * 0.362, H * 0.78, W * 0.352, H * 0.82, W * 0.352, H * 0.96);
    dino.lineTo(W * 0.316, H * 0.96); dino.quadraticCurveTo(W * 0.316, H * 0.86, W * 0.306, H * 0.845);
    dino.quadraticCurveTo(W * 0.27, H * 0.87, W * 0.236, H * 0.85); dino.quadraticCurveTo(W * 0.226, H * 0.88, W * 0.226, H * 0.96);
    dino.lineTo(W * 0.19, H * 0.96); dino.quadraticCurveTo(W * 0.194, H * 0.86, W * 0.18, H * 0.82);
    dino.bezierCurveTo(W * 0.15, H * 0.85, W * 0.12, H * 0.91, W * 0.075, H * 0.9); dino.closePath();
    paper(ctx, dino, '#5b8f86');
    paper(ctx, disc(W * 0.41, H * 0.376, 8), '#1c2a22', { rim: 0, foot: 0, cast: false });
    for (const [x, y, r] of [[0.22, 0.72, 15], [0.255, 0.695, 20], [0.295, 0.7, 14], [0.27, 0.755, 11]] as const) paper(ctx, disc(W * x, H * y, r), '#86b3a5', { rim: 0, foot: 0, cast: false });
    for (const [x, h] of [[0.52, 300], [0.6, 380], [0.045, 250]] as const) paper(ctx, fir(W * x, H * 0.95, h), mix(mid, near, 0.5));
    paper(ctx, hill(W, H, H * 0.92, 22, random, 2.2), near);
  } else if (world === 'post') {
    for (const [x, y, s] of [[0.2, 0.2, 150], [0.62, 0.13, 120]] as const) paper(ctx, cloud(W * x, H * y, s), cream, { foot: 0.06 });
    paper(ctx, mound(W * 0.03, W * 0.7, H * 0.6, H), far);
    paper(ctx, mound(W * 0.36, W * 0.99, H * 0.68, H), mid);
    for (const [x, h] of [[0.11, 330], [0.19, 250], [0.93, 300]] as const) paper(ctx, roundTree(W * x, H * 0.95, h), '#8b9a43');
    // The mailbox on its post, a letter still looking out.
    const post = new Path2D();
    post.rect(W * 0.735, H * 0.62, W * 0.03, H * 0.34);
    paper(ctx, post, '#8a5a34');
    const letter = (x: number, y: number, w: number, turn: number) => {
      ctx.save(); ctx.translate(W * x, H * y); ctx.rotate(turn);
      const h = w * 0.66;
      const envelope = new Path2D(); envelope.rect(-w / 2, -h / 2, w, h); paper(ctx, envelope, cream, { rim: 2, foot: 0.05 });
      ctx.strokeStyle = 'rgba(112, 62, 30, 0.42)'; ctx.lineWidth = Math.max(2, w * 0.02);
      ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(0, h * 0.1); ctx.lineTo(w / 2, -h / 2); ctx.stroke();
      paper(ctx, disc(0, h * 0.08, w * 0.09), '#c8492e', { rim: 1, foot: 0, cast: false });
      ctx.restore();
    };
    letter(0.655, 0.4, 170, 0.2);
    const box = new Path2D();
    box.moveTo(W * 0.63, H * 0.66); box.lineTo(W * 0.63, H * 0.42); box.quadraticCurveTo(W * 0.63, H * 0.27, W * 0.7, H * 0.27);
    box.lineTo(W * 0.83, H * 0.27); box.quadraticCurveTo(W * 0.885, H * 0.27, W * 0.885, H * 0.42); box.lineTo(W * 0.885, H * 0.66); box.closePath();
    paper(ctx, box, accent);
    const door = new Path2D();
    door.moveTo(W * 0.63, H * 0.66); door.lineTo(W * 0.63, H * 0.42); door.bezierCurveTo(W * 0.635, H * 0.22, W * 0.765, H * 0.22, W * 0.77, H * 0.42); door.lineTo(W * 0.77, H * 0.66); door.closePath();
    paper(ctx, door, mix(accent, '#8a4a10', 0.14));
    const slot = new Path2D(); slot.roundRect(W * 0.652, H * 0.4, W * 0.096, H * 0.03, 8);
    paper(ctx, slot, '#4a2412', { rim: 0, foot: 0, cast: false });
    letter(0.7, 0.53, 92, -0.05);
    const flag = new Path2D();
    flag.rect(W * 0.838, H * 0.16, W * 0.011, H * 0.3); flag.rect(W * 0.838, H * 0.16, W * 0.062, H * 0.095);
    paper(ctx, flag, '#c8492e', { rim: 2 });
    // The carrier pigeon.
    const tail = new Path2D();
    tail.moveTo(W * 0.3, H * 0.4); tail.lineTo(W * 0.215, H * 0.36); tail.lineTo(W * 0.226, H * 0.415); tail.lineTo(W * 0.205, H * 0.455); tail.lineTo(W * 0.31, H * 0.465); tail.closePath();
    paper(ctx, tail, '#9fb4b6');
    const bird = new Path2D();
    bird.moveTo(W * 0.27, H * 0.41); bird.bezierCurveTo(W * 0.31, H * 0.34, W * 0.38, H * 0.37, W * 0.4, H * 0.31);
    bird.bezierCurveTo(W * 0.41, H * 0.25, W * 0.462, H * 0.25, W * 0.468, H * 0.31); bird.bezierCurveTo(W * 0.47, H * 0.42, W * 0.41, H * 0.52, W * 0.34, H * 0.5);
    bird.bezierCurveTo(W * 0.3, H * 0.49, W * 0.28, H * 0.46, W * 0.27, H * 0.41); bird.closePath();
    const beak = new Path2D(); beak.moveTo(W * 0.464, H * 0.29); beak.lineTo(W * 0.497, H * 0.318); beak.lineTo(W * 0.466, H * 0.335); beak.closePath();
    paper(ctx, beak, accent, { rim: 2 });
    paper(ctx, bird, '#c9d6d2');
    const wing = new Path2D();
    wing.moveTo(W * 0.39, H * 0.4); wing.bezierCurveTo(W * 0.38, H * 0.26, W * 0.33, H * 0.17, W * 0.262, H * 0.15); wing.bezierCurveTo(W * 0.268, H * 0.25, W * 0.28, H * 0.4, W * 0.335, H * 0.435); wing.closePath();
    paper(ctx, wing, '#9fb4b6');
    paper(ctx, disc(W * 0.442, H * 0.295, 8), '#2a2420', { rim: 0, foot: 0, cast: false });
    ctx.strokeStyle = '#7c2d1b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(W * 0.49, H * 0.322); ctx.lineTo(W * 0.482, H * 0.4); ctx.stroke();
    letter(0.482, 0.45, 112, 0.1);
    paper(ctx, hill(W, H, H * 0.93, 20, random, 2.2), near);
  } else if (world === 'town') {
    paper(ctx, disc(W * 0.68, H * 0.16, 116), '#fff1cc', { foot: 0 });
    for (const [x, y, s] of [[0.24, 0.17, 170], [0.8, 0.22, 130]] as const) paper(ctx, cloud(W * x, H * y, s), cream, { foot: 0.06 });
    const row: Array<[number, number, number, string, boolean]> = [
      [0.2, 250, 0.6, mix(mid, far, 0.4), false], [0.68, 250, 0.64, mix(far, '#ffffff', 0.25), true], [0.4, 330, 0.5, mid, false],
      [0.068, 236, 0.44, far, true], [0.815, 232, 0.42, mid, false],
    ];
    for (const [x, w, h, wall, stepped] of row) house(ctx, W * x, H * 0.97, w, H * h, wall, near, accent, stepped);
    paper(ctx, hill(W, H, H * 0.95, 12, random, 2), near);
  } else {
    const trees = world === 'forest';
    paper(ctx, disc(W * (trees ? 0.68 : 0.32), H * 0.19, 140), trees ? '#ffe3a3' : options.palette ? '#fff1c9' : '#f3b64f', { foot: 0 });
    for (const [x, y, s] of [[trees ? 0.22 : 0.78, 0.2, 190], [trees ? 0.84 : 0.13, 0.28, 120]] as const) paper(ctx, cloud(W * x, H * y, s), cream, { foot: 0.06 });
    paper(ctx, mound(W * 0.05, W * 0.95, H * 0.46, H), far);
    const places = [0.33, 0.5, 0.66, 0.26, 0.76, 0.18, 0.845, 0.11, 0.905];
    places.forEach((x, index) => {
      const height = H * (index < 3 ? 0.62 : index < 5 ? 0.6 + random() * 0.12 : index < 7 ? 0.46 + random() * 0.1 : 0.3 + random() * 0.07);
      const make = trees && index % 4 !== 3 ? fir : roundTree;
      paper(ctx, make(W * x, H * 0.92, height), index % 2 ? mid : mix(mid, far, 0.42));
    });
    paper(ctx, hill(W, H, H * 0.91, 24, random, 2.4), near);
  }
  // Water runs out in a long curve; trees and houses stand on a ground whose ends are round.
  if (world === 'sea') taper(ctx, W * 0.09, H * 0.74);
  else taper(ctx, W * 0.06, H * 0.88);
  grain(ctx, random);
  return canvas;
}

/** The low strip in front of the picture. */
export function drawFront(world: WorldName, seed: string, options: DrawOptions = {}): HTMLCanvasElement {
  const { width: W, height: H } = FRONT;
  const { canvas, ctx } = sheet(W, H, options.scale);
  const random = seeded(`${seed}-front`);
  const { far, mid, near, accent } = options.palette ?? WORLDS[world];
  const deep = mix(near, '#0d0a08', 0.16);
  /** Low in front of the picture, high at the sides. */
  const swell = (t: number) => 0.55 + 0.45 * Math.abs(t * 2 - 1) ** 1.4;

  if (world === 'sea') {
    paper(ctx, wave(W, H, H * 0.6, 215, 66, 20), mix(mid, far, 0.35), { rim: 5 });
    paper(ctx, wave(W, H, H * 0.84, 260, 62, -100), near, { rim: 5 });
  } else if (world === 'space') {
    paper(ctx, hill(W, H, H * 0.68, 26, random, 3.2), far, { rim: 5 });
    for (let index = 0; index < 8; index += 1) {
      const pit = new Path2D();
      pit.ellipse(W * (0.07 + index * 0.123), H * (0.84 + random() * 0.08), 34 + random() * 30, 9 + random() * 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = mix(far, '#141c40', 0.42);
      ctx.fill(pit);
    }
  } else if (world === 'town') {
    for (let index = 0; index < 15; index += 1) paper(ctx, disc(W * (index / 14), H * 0.92, (66 + random() * 40) * swell(index / 14) * 1.2), index % 2 ? '#7f9a45' : '#5f7a33', { rim: 4 });
    const fence = new Path2D();
    for (let x = 60; x < W - 60; x += 48) { fence.moveTo(x, H); fence.lineTo(x, H * 0.68); fence.lineTo(x + 13, H * 0.6); fence.lineTo(x + 26, H * 0.68); fence.lineTo(x + 26, H); fence.closePath(); }
    fence.rect(60, H * 0.78, W - 120, 14);
    paper(ctx, fence, '#fff6e4', { rim: 0, foot: 0.12 });
  } else {
    paper(ctx, hill(W, H, H * 0.78, 14, random, 3), mix(mid, near, 0.4), { rim: 4 });
    for (let index = 0; index < 19; index += 1) paper(ctx, tuft(W * (index / 18) + (random() - 0.5) * 40, H * 0.95, (120 + random() * 110) * swell(index / 18), random), index % 3 ? near : deep, { rim: 3 });
    const petals = world === 'castle' ? [accent, '#fff1e0', '#e58b7a'] : [accent, '#fff6e4', '#e9b04a'];
    for (let index = 0; index < 10; index += 1) flower(ctx, W * (0.07 + index * 0.096) + (random() - 0.5) * 60, H * 0.95, (120 + random() * 80) * swell(0.07 + index * 0.096), petals[index % 3], deep);
    paper(ctx, hill(W, H, H * 0.93, 7, random, 5), deep, { rim: 4 });
  }
  taper(ctx, W * 0.1, 0);
  grain(ctx, random);
  return canvas;
}

/* ── The pages the scenery stands on ──────────────────────────────────────── */

export interface PagePrint { title?: string; text?: string; folio?: number; /** Print that is read in passing. */ large?: boolean }

const PAGE = { width: 900, height: 1200 };

export function drawPage(world: WorldName, side: 'left' | 'right', print: PagePrint, seed: string): HTMLCanvasElement {
  const { width: W, height: H } = PAGE;
  const { canvas, ctx } = sheet(W, H);
  const random = seeded(`${seed}-${side}`);
  const { page, mid, near } = WORLDS[world];
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(0, 0, W, H);

  // The ground, printed like a wide wash that runs over both pages and fades towards the reader.
  const wash = ctx.createLinearGradient(0, 0, 0, H);
  wash.addColorStop(0, mix(page, mid, 0.3));
  wash.addColorStop(0.42, page);
  wash.addColorStop(0.74, mix(page, '#fffaf0', 0.6));
  wash.addColorStop(0.92, '#fffaf0');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = mix(page, near, 0.34);
  ctx.lineWidth = 3;
  for (let index = 0; index < 46; index += 1) {
    const x = random() * W;
    const y = 40 + random() * H * 0.56;
    ctx.globalAlpha = 0.5 * (1 - y / (H * 0.66));
    ctx.beginPath();
    if (world === 'sea') { ctx.moveTo(x - 26, y); ctx.quadraticCurveTo(x - 13, y - 11, x, y); ctx.quadraticCurveTo(x + 13, y + 11, x + 26, y); }
    else if (world === 'space') ctx.arc(x, y, 3 + random() * 11, 0, Math.PI * 2);
    else if (world === 'town') ctx.rect(x, y, 44, 18);
    else { ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 2, y - 12, x - 6, y - 24); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 4, y - 12, x + 9, y - 20); }
    ctx.stroke();
  }
  ctx.restore();

  if (print.large) {
    // Read in passing: a big title on the left page, the first sentences on the right one, clear of the ribbon.
    ctx.fillStyle = '#3e281f';
    ctx.textBaseline = 'alphabetic';
    if (print.title) {
      // Set as large as the longest word allows: "Monster-Müllabfuhr" has nowhere to break.
      ctx.font = `90px "Young Serif", Georgia, serif`;
      const longest = Math.max(...print.title.split(/\s+/).map((word) => ctx.measureText(word).width));
      const size = Math.min(90, Math.floor((90 * (W - 150)) / longest));
      ctx.font = `${size}px "Young Serif", Georgia, serif`;
      const width = balanced(ctx, print.title, W - 150);
      lines(ctx, print.title, 84, H * (ctx.measureText(print.title).width > width ? 0.75 : 0.79), width, size + 4, 2);
    }
    if (print.text) {
      ctx.font = `45px Literata, Georgia, serif`;
      ctx.fillStyle = '#4f382b';
      lines(ctx, print.text, 262, H * 0.71, W - 262 - 64, 61, 5);
    }
  } else if (print.title || print.text) {
    const margin = 92;
    ctx.fillStyle = '#3e281f';
    ctx.textBaseline = 'alphabetic';
    let y = H * 0.72;
    if (print.title) {
      ctx.font = `58px "Young Serif", Georgia, serif`;
      y = lines(ctx, print.title, margin, y, balanced(ctx, print.title, W - margin * 2), 64, 2) + 22;
    }
    if (print.text) {
      ctx.font = `31px Literata, Georgia, serif`;
      ctx.fillStyle = '#6a4f41';
      lines(ctx, print.text, margin, y + 30, W - margin * 2, 46, 4);
    }
  }
  if (print.folio) {
    ctx.fillStyle = '#8c7161';
    ctx.font = `28px "Young Serif", Georgia, serif`;
    ctx.textAlign = side === 'left' ? 'left' : 'right';
    ctx.fillText(String(print.folio), side === 'left' ? 60 : W - 60, H - 46);
    ctx.textAlign = 'left';
  }

  // The paper dips into the gutter.
  const gutter = ctx.createLinearGradient(side === 'left' ? W : 0, 0, side === 'left' ? W * 0.74 : W * 0.26, 0);
  gutter.addColorStop(0, 'rgba(74, 44, 26, 0.5)');
  gutter.addColorStop(0.16, 'rgba(74, 44, 26, 0.2)');
  gutter.addColorStop(1, 'rgba(74, 44, 26, 0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(0, 0, W, H);
  grain(ctx, random);
  return canvas;
}

/** The narrowest measure that needs no more lines: no single word is left over. */
function balanced(ctx: Ctx, text: string, width: number): number {
  const total = ctx.measureText(text).width;
  if (total <= width || total > width * 2) return width;
  const words = text.split(/\s+/);
  let best = width;
  for (let split = 1; split < words.length; split += 1) {
    const widest = Math.max(ctx.measureText(words.slice(0, split).join(' ')).width, ctx.measureText(words.slice(split).join(' ')).width);
    if (widest < best) best = widest;
  }
  return best + 1;
}

function lines(ctx: Ctx, text: string, x: number, y: number, width: number, leading: number, max: number): number {
  const words = text.split(/\s+/);
  let line = '';
  let count = 0;
  for (let index = 0; index < words.length; index += 1) {
    const next = line ? `${line} ${words[index]}` : words[index];
    if (ctx.measureText(next).width <= width || !line) { line = next; continue; }
    if (count === max - 1) { ctx.fillText(`${line.replace(/[\s,.;:–-]+$/, '')} …`, x, y); return y; }
    ctx.fillText(line, x, y);
    y += leading;
    count += 1;
    line = words[index];
  }
  if (line) ctx.fillText(line, x, y);
  return y;
}
