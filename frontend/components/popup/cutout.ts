/**
 * Turns a generated figure on plain paper into a die-cut paper figure with a
 * white border, like the ones you press out of a cardboard sheet. The plain
 * background is found by flooding in from the edges, so white socks or eyes
 * inside the figure stay. A photo has no plain background: the result is null
 * and the caller shows the picture whole.
 */
/**
 * Loads a picture so that its pixels may be read. The browser may still hold a
 * copy fetched without CORS by an ordinary <img>; then it is fetched once more.
 */
export function loadImage(url: string): Promise<HTMLImageElement> {
  const open = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image'));
    image.src = src;
  });
  return open(url).catch(async () => {
    const response = await fetch(url, { cache: 'reload' });
    if (!response.ok) throw new Error('image');
    const local = URL.createObjectURL(await response.blob());
    try { return await open(local); } finally { URL.revokeObjectURL(local); }
  });
}

export interface Cutout { canvas: HTMLCanvasElement; width: number; height: number }

const SIZE = 560;

export function cutFigure(image: CanvasImageSource & { width: number; height: number }, size = SIZE, edge = 15): Cutout | null {
  const border = Math.round((size / SIZE) * edge);
  const scale = size / Math.max(image.width, image.height);
  const w = Math.round(image.width * scale);
  const h = Math.round(image.height * scale);
  const source = document.createElement('canvas');
  source.width = w;
  source.height = h;
  const ctx = source.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h);
  const { data } = pixels;

  // The paper colour: the average along the upper edge and the upper sides.
  const rim: number[] = [];
  for (let x = 0; x < w; x += 2) rim.push(x + w * 2);
  for (let y = 0; y < h * 0.6; y += 2) rim.push(y * w + 2, y * w + w - 3);
  const paper = [0, 0, 0];
  for (const at of rim) for (let c = 0; c < 3; c += 1) paper[c] += data[at * 4 + c] / rim.length;
  const off = (at: number) => Math.abs(data[at * 4] - paper[0]) + Math.abs(data[at * 4 + 1] - paper[1]) + Math.abs(data[at * 4 + 2] - paper[2]);
  if (rim.filter((at) => off(at) > 60).length > rim.length * 0.12) return null;

  const outside = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  const push = (at: number) => { if (!outside[at] && off(at) < 46) { outside[at] = 1; queue[tail++] = at; } };
  for (let x = 0; x < w; x += 1) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y += 1) { push(y * w); push(y * w + w - 1); }
  while (head < tail) {
    const at = queue[head++];
    const x = at % w;
    if (x > 0) push(at - 1);
    if (x < w - 1) push(at + 1);
    if (at >= w) push(at - w);
    if (at < w * (h - 1)) push(at + w);
  }
  const share = tail / (w * h);
  if (share < 0.22 || share > 0.96) return null;

  sweepShadow();
  dropSpecks();

  let left = w, right = 0, top = h, bottom = 0;
  for (let y = 0; y < h; y += 1) {
    let count = 0;
    for (let x = 0; x < w; x += 1) {
      const at = y * w + x;
      if (outside[at]) { data[at * 4 + 3] = 0; continue; }
      count += 1;
      if (x < left) left = x;
      if (x > right) right = x;
    }
    if (count > 3) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  }
  /**
   * The painted shadow on the ground belongs to the paper, not to the figure: from
   * the background it may be entered over soft steps only, so outlines stop it.
   */
  function sweepShadow() {
    let first = 0;
    let last = 0;
    for (let at = 0; at < outside.length; at += 1) if (!outside[at]) { first = Math.floor(at / w); break; }
    for (let at = outside.length - 1; at >= 0; at -= 1) if (!outside[at]) { last = Math.floor(at / w); break; }
    const from = Math.round(last - (last - first) * 0.17) * w;
    const tone = (at: number, c: number) => data[at * 4 + c] / Math.max(1, paper[c]);
    const isPale = (at: number) => {
      const r = tone(at, 0); const g = tone(at, 1); const b = tone(at, 2);
      return Math.min(r, g, b) > 0.5 && Math.max(r, g, b) - Math.min(r, g, b) < 0.19;
    };
    const isShade = (at: number, before: number) => {
      if (!isPale(at)) return false;
      const r = tone(at, 0); const g = tone(at, 1); const b = tone(at, 2);
      return Math.abs(r - tone(before, 0)) + Math.abs(g - tone(before, 1)) + Math.abs(b - tone(before, 2)) < 0.2;
    };
    let head = 0;
    let tail = 0;
    for (let at = from; at < outside.length; at += 1) if (outside[at]) queue[tail++] = at;
    const step = (at: number, before: number) => { if (at >= from && at < outside.length && !outside[at] && isShade(at, before)) { outside[at] = 1; queue[tail++] = at; } };
    while (head < tail) {
      const at = queue[head++];
      const x = at % w;
      if (x > 0) step(at - 1, at);
      if (x < w - 1) step(at + 1, at);
      step(at - w, at);
      step(at + w, at);
    }
    // What is left of its brush strokes crumbles from the rim inwards.
    const around = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    for (let round = 0; round < 14; round += 1) {
      const gone: number[] = [];
      for (let at = from + 1; at < outside.length - w - 1; at += 1) {
        if (outside[at] || !isPale(at)) continue;
        let open = 0;
        for (const by of around) open += outside[at + by];
        if (open >= 3) gone.push(at);
      }
      if (!gone.length) break;
      for (const at of gone) outside[at] = 1;
    }
  }

  /** Splashes of ink beside the figure would each get a border of their own. */
  function dropSpecks() {
    const seen = new Uint8Array(outside);
    const islands: Array<[number, number]> = [];
    let tail = 0;
    for (let start = 0; start < seen.length; start += 1) {
      if (seen[start]) continue;
      const begin = tail;
      let head = tail;
      seen[start] = 1;
      queue[tail++] = start;
      while (head < tail) {
        const at = queue[head++];
        const x = at % w;
        if (x > 0 && !seen[at - 1]) { seen[at - 1] = 1; queue[tail++] = at - 1; }
        if (x < w - 1 && !seen[at + 1]) { seen[at + 1] = 1; queue[tail++] = at + 1; }
        if (at >= w && !seen[at - w]) { seen[at - w] = 1; queue[tail++] = at - w; }
        if (at < w * (h - 1) && !seen[at + w]) { seen[at + w] = 1; queue[tail++] = at + w; }
      }
      islands.push([begin, tail]);
    }
    const largest = Math.max(...islands.map(([from, to]) => to - from));
    for (const [from, to] of islands) if (to - from < largest * 0.02) for (let index = from; index < to; index += 1) outside[queue[index]] = 1;
  }
  if (right - left < 20 || bottom - top < 40) return null;
  ctx.putImageData(pixels, 0, 0);

  // White border: the silhouette stamped in a ring, then the figure on top.
  const mask = document.createElement('canvas');
  mask.width = w;
  mask.height = h;
  const maskCtx = mask.getContext('2d')!;
  maskCtx.drawImage(source, 0, 0);
  maskCtx.globalCompositeOperation = 'source-in';
  maskCtx.fillStyle = '#fffdf7';
  maskCtx.fillRect(0, 0, w, h);

  const out = document.createElement('canvas');
  // Room for the border and for its softened outline.
  const room = border + Math.round((size / SIZE) * 7);
  out.width = right - left + room * 2;
  out.height = bottom - top + room * 2;
  const outCtx = out.getContext('2d')!;
  const dx = room - left;
  const dy = room - top;
  for (let step = 0; step < 28; step += 1) {
    const angle = (step / 28) * Math.PI * 2;
    outCtx.drawImage(mask, dx + Math.cos(angle) * border, dy + Math.sin(angle) * border);
    outCtx.drawImage(mask, dx + Math.cos(angle) * border * 0.5, dy + Math.sin(angle) * border * 0.5);
  }
  smoothOutline(out, Math.round((size / SIZE) * 7));
  outCtx.drawImage(source, dx, dy);
  return { canvas: out, width: out.width, height: out.height };
}

/** Scissors cut in curves: the border is blurred and hardened again, so single pixels disappear. */
function smoothOutline(canvas: HTMLCanvasElement, step: number) {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const soft = document.createElement('canvas');
  soft.width = Math.ceil(width / step);
  soft.height = Math.ceil(height / step);
  const softCtx = soft.getContext('2d')!;
  softCtx.imageSmoothingQuality = 'high';
  softCtx.drawImage(canvas, 0, 0, soft.width, soft.height);
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(soft, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height);
  for (let at = 0; at < pixels.data.length; at += 4) {
    const alpha = pixels.data[at + 3];
    pixels.data[at] = 255; pixels.data[at + 1] = 253; pixels.data[at + 2] = 247;
    pixels.data[at + 3] = Math.max(0, Math.min(255, (alpha - 104) * 6));
  }
  ctx.putImageData(pixels, 0, 0);
}

/** A photo becomes a little arched card. */
export function archCard(image: CanvasImageSource & { width: number; height: number }): Cutout {
  const out = document.createElement('canvas');
  out.width = 420;
  out.height = 560;
  const ctx = out.getContext('2d')!;
  const arch = (inset: number) => {
    const path = new Path2D();
    const r = out.width / 2 - inset;
    path.moveTo(inset, out.height);
    path.lineTo(inset, out.width / 2);
    path.arc(out.width / 2, out.width / 2, r, Math.PI, 0);
    path.lineTo(out.width - inset, out.height);
    path.closePath();
    return path;
  };
  ctx.fillStyle = '#fffdf7';
  ctx.fill(arch(1));
  ctx.save();
  ctx.clip(arch(15 + 3));
  const scale = Math.max(out.width / image.width, out.height / image.height);
  ctx.drawImage(image, (out.width - image.width * scale) / 2, 0, image.width * scale, image.height * scale);
  ctx.restore();
  return { canvas: out, width: out.width, height: out.height };
}
