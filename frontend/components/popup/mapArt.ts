/**
 * The ground of the fold-out map (screens/Journey): every region is a wash of
 * colour with contour lines, a lake and cut-paper landmarks. Drawn on a canvas
 * per region, and only around the stations and the route, never under them.
 */
import { cloud, disc, fir, house, mix, mound, paper, roundTree, seeded, sheet, tower, tuft } from './paperArt';

type Ctx = CanvasRenderingContext2D;
type Land = 'meadow' | 'forest' | 'coast' | 'mountains' | 'town' | 'desert';

const LANDS: Land[] = ['meadow', 'forest', 'coast', 'mountains', 'town', 'desert'];
const WASH: Record<Land, string> = { meadow: '#b9c97a', forest: '#8fb68e', coast: '#e6cf94', mountains: '#c3b9a4', town: '#e8b98d', desert: '#ecc07a' };

const LAND_WORDS: Array<[Land, RegExp]> = [
  ['coast', /meer|ozean|wasser|see\b|fisch|insel|pirat|küste|fluss/i],
  ['town', /technik|stadt|geschichte|mensch|beruf|maschine|erfind|alltag|sport|musik|kunst/i],
  ['mountains', /berg|stein|vulkan|erde|wetter|weltraum|weltall|planet|eis\b/i],
  ['desert', /wüste|dino|ägypt|pyramid/i],
  ['forest', /wald|baum|bäume|pflanze|natur|märchen|magie/i],
  ['meadow', /tier|wiese|garten|blume|bauernhof|insekt/i],
];

/** A region looks like its name ("Meere" lies on the coast); the others take turns. */
export const landOf = (title: string, index: number): Land =>
  LAND_WORDS.find(([, words]) => words.test(title))?.[0] ?? LANDS[index % LANDS.length];

export interface MapSpot { x: number; y: number }

/** A closed line around a place, a little different in every direction. */
function shore(cx: number, cy: number, rx: number, ry: number, random: () => number, rough = 0.16): Path2D {
  const count = 11;
  const points = Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2;
    const r = 1 - rough / 2 + random() * rough;
    return [cx + Math.cos(angle) * rx * r, cy + Math.sin(angle) * ry * r] as const;
  });
  const path = new Path2D();
  const middle = (a: readonly [number, number], b: readonly [number, number]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
  path.moveTo(...middle(points[count - 1], points[0]));
  points.forEach((point, index) => path.quadraticCurveTo(...point, ...middle(point, points[(index + 1) % count])));
  path.closePath();
  return path;
}

/** Draws a big shape small: rims and lines shrink with it. */
function small(ctx: Ctx, x: number, foot: number, scale: number, draw: () => void) {
  ctx.save();
  ctx.translate(x, foot);
  ctx.scale(scale, scale);
  draw();
  ctx.restore();
}

function mountain(ctx: Ctx, color: string) {
  const rock = new Path2D();
  rock.moveTo(-210, 0); rock.lineTo(-70, -230); rock.lineTo(-38, -196); rock.lineTo(16, -300); rock.lineTo(84, -182); rock.lineTo(112, -206); rock.lineTo(220, 0); rock.closePath();
  paper(ctx, rock, color);
  const snow = new Path2D();
  snow.moveTo(16, -296); snow.lineTo(62, -216); snow.lineTo(36, -232); snow.lineTo(16, -200); snow.lineTo(-6, -230); snow.lineTo(-26, -214); snow.closePath();
  snow.moveTo(-70, -226); snow.lineTo(-46, -200); snow.lineTo(-66, -178); snow.lineTo(-82, -192); snow.lineTo(-98, -178); snow.closePath();
  paper(ctx, snow, '#fffaf0', { rim: 2, foot: 0, cast: false });
}

function cactus(ctx: Ctx) {
  const plant = new Path2D();
  plant.roundRect(-24, -250, 48, 260, 24);
  plant.roundRect(-86, -186, 36, 92, 18); plant.roundRect(-86, -120, 76, 34, 17);
  plant.roundRect(50, -216, 36, 100, 18); plant.roundRect(12, -146, 74, 34, 17);
  paper(ctx, plant, '#6f8a45');
  paper(ctx, disc(0, -254, 17), '#c8553a', { rim: 2, foot: 0 });
}

function boat(ctx: Ctx) {
  const sail = new Path2D();
  sail.moveTo(6, -210); sail.quadraticCurveTo(110, -130, 106, -46); sail.lineTo(6, -46); sail.closePath();
  sail.moveTo(-10, -180); sail.lineTo(-10, -46); sail.lineTo(-78, -46); sail.closePath();
  paper(ctx, sail, '#fffaf0');
  const hull = new Path2D();
  hull.moveTo(-104, -34); hull.lineTo(122, -34); hull.quadraticCurveTo(104, 16, 66, 18); hull.lineTo(-60, 18); hull.quadraticCurveTo(-94, 14, -104, -34); hull.closePath();
  paper(ctx, hull, '#b3492e');
}

/** One landmark; `size` is its height on the map. */
function landmark(ctx: Ctx, land: Land, kind: number, x: number, foot: number, size: number, random: () => number) {
  const s = size / 300;
  const green = kind % 2 ? '#7d9440' : '#95a951';
  small(ctx, x, foot, s, () => {
    if (land === 'forest') { paper(ctx, kind % 4 === 3 ? roundTree(0, 0, 300) : fir(0, 0, 300), kind % 2 ? '#3f7257' : '#5a8d6c'); return; }
    if (land === 'mountains') { if (kind % 3 === 2) paper(ctx, fir(0, 0, 250), '#4d7a5c'); else mountain(ctx, kind % 2 ? '#8d8374' : '#a4957f'); return; }
    if (land === 'town') { if (kind % 4 === 1) tower(ctx, 0, 0, 104, 190, '#e9a982', '#a53c2b', '#efb53f'); else if (kind % 4 === 3) paper(ctx, roundTree(0, 0, 270), green); else house(ctx, -75, 0, 150, 150, kind % 2 ? '#f0cf9f' : '#d9825a', '#87392a', '#ffe7ad', kind % 4 === 2); return; }
    if (land === 'desert') { if (kind % 3 === 0) cactus(ctx); else if (kind % 3 === 1) paper(ctx, mound(-230, 230, -120, 14), kind % 2 ? '#dba65a' : '#e3b46c'); else paper(ctx, tuft(0, 0, 150, random), '#a08a3c'); return; }
    if (land === 'coast') { if (kind % 3 === 2) paper(ctx, tuft(0, 0, 170, random), '#8b9a43'); else paper(ctx, roundTree(0, 0, 280), green); return; }
    if (kind % 5 === 4) house(ctx, -70, 0, 140, 130, '#fff1d6', '#b3492e', '#ffdf98', false); else paper(ctx, roundTree(0, 0, 300), green);
  });
}

export function drawRegion({ width, height, land, seed, stations, route, scale }: {
  width: number;
  height: number;
  land: Land;
  seed: string;
  stations: MapSpot[];
  /** Points along the route; nothing stands on it. */
  route: MapSpot[];
  scale: number;
}): HTMLCanvasElement {
  const { canvas, ctx } = sheet(width, height, scale);
  const random = seeded(seed);
  const wash = WASH[land];

  // The wash: water colour gathers at its edge.
  const margin = Math.max(9, width * 0.018);
  const edge = new Path2D();
  const border = (y: number, phase: number) => (x: number) => y + Math.sin(x / width * 7 + phase) * 13 + Math.sin(x / width * 17 + phase * 2) * 6;
  const above = border(34, random() * 6);
  const below = border(height - 24, random() * 6);
  edge.moveTo(margin, above(margin));
  for (let x = margin; x <= width - margin; x += 12) edge.lineTo(x, above(x));
  edge.lineTo(width - margin, below(width - margin));
  for (let x = width - margin; x >= margin; x -= 12) edge.lineTo(x, below(x));
  edge.closePath();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = wash;
  ctx.fill(edge);
  ctx.globalAlpha = 0.42;
  ctx.strokeStyle = mix(wash, '#7a4a1c', 0.4);
  ctx.lineWidth = 2.5;
  ctx.stroke(edge);
  ctx.save();
  ctx.clip(edge);
  ctx.globalAlpha = 0.22;
  for (let index = 0; index < 6; index += 1) { ctx.fillStyle = index % 2 ? '#fffdf0' : mix(wash, '#8a5a24', 0.25); ctx.fill(shore(random() * width, random() * height, width * (0.16 + random() * 0.16), height * 0.1, random, 0.4)); }
  // Contour lines, as on a hiking map.
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#8a5a2c';
  for (const [hx, hy] of [[random() < 0.5 ? 0.14 : 0.86, 0.3], [random() < 0.5 ? 0.12 : 0.88, 0.74]] as const) {
    for (let ring = 1; ring < 6; ring += 1) ctx.stroke(shore(width * hx, height * hy, ring * width * 0.052, ring * 25, random, 0.12));
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  const stationRoom = Math.min(120, width * 0.2);
  const routeRoom = Math.min(58, width * 0.085);
  const taken: Array<{ x: number; y: number; r: number }> = [];
  const free = (x: number, y: number, r: number) =>
    !stations.some((spot) => Math.abs(spot.x - x) < stationRoom + r * 0.7 && y > spot.y - 72 && y - r * 2 < spot.y + 112)
    && !route.some((spot) => Math.hypot(spot.x - x, spot.y - (y - r * 0.6)) < routeRoom + r * 0.8)
    && !taken.some((spot) => Math.hypot(spot.x - x, spot.y - y) < (spot.r + r) * 0.86)
    && y - r * 2 > 118;

  // A lake with a boat, a bay on the coast: where there is room for it.
  const lake = Math.min(width * (land === 'coast' ? 0.24 : 0.16), 190);
  if (land !== 'desert' && land !== 'town') {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const x = width * (random() < 0.5 ? 0.14 + random() * 0.1 : 0.76 + random() * 0.1);
      const y = height * (0.22 + random() * 0.6);
      if (!free(x, y + lake * 0.3, lake * 0.72)) continue;
      paper(ctx, shore(x, y, lake * 1.1, lake * 0.62, random), '#f6e3b4', { rim: 1.5, foot: 0.04 });
      paper(ctx, shore(x, y, lake * 0.96, lake * 0.5, random), '#6fb0b8', { rim: 2, foot: 0.04, cast: false });
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.lineWidth = 2;
      for (let index = 0; index < 5; index += 1) {
        const wx = x + (random() - 0.5) * lake * 1.2;
        const wy = y + (random() - 0.5) * lake * 0.6;
        ctx.beginPath(); ctx.moveTo(wx - 10, wy); ctx.quadraticCurveTo(wx - 5, wy - 5, wx, wy); ctx.quadraticCurveTo(wx + 5, wy - 5, wx + 10, wy); ctx.stroke();
      }
      small(ctx, x + lake * 0.1, y + lake * 0.1, lake / 520, () => boat(ctx));
      taken.push({ x, y: y + lake * 0.3, r: lake });
      break;
    }
  }

  const marks: Array<{ x: number; y: number; size: number; kind: number }> = [];
  const wanted = Math.round((width * height) / 26_000);
  for (let attempt = 0; attempt < 420 && marks.length < wanted; attempt += 1) {
    const size = (land === 'mountains' ? 92 : 78) * (0.72 + random() * 0.5) * Math.min(1, 0.62 + width / 1500);
    const x = width * (0.05 + random() * 0.9);
    const y = 130 + random() * (height - 150);
    const r = size * (land === 'mountains' ? 0.62 : 0.42);
    if (!free(x, y, r)) continue;
    taken.push({ x, y, r });
    marks.push({ x, y, size, kind: marks.length });
  }
  marks.sort((a, b) => a.y - b.y).forEach((mark) => landmark(ctx, land, mark.kind, mark.x, mark.y, mark.size, random));
  for (let index = 0; index < 2; index += 1) {
    ctx.globalAlpha = 0.92;
    paper(ctx, cloud(width * (index ? 0.88 : 0.1), height * (0.12 + random() * 0.8), 44), '#fffdf6', { rim: 1, foot: 0.03 });
  }
  return canvas;
}
