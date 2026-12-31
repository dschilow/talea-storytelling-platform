import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import { loadImage } from './cutout';

/**
 * Prints one of our drawings (an <svg> component) on a canvas, so that a paper
 * doll or a planet from the app can stand in the pop-up book.
 */
export async function drawSvg(element: ReactElement, { height = 620, trim = true }: { height?: number; trim?: boolean } = {}): Promise<HTMLCanvasElement> {
  // Never in the middle of React's own work.
  await new Promise((resolve) => { window.setTimeout(resolve); });
  const host = document.createElement('div');
  const root = createRoot(host);
  flushSync(() => root.render(element));
  const svg = host.querySelector('svg')?.cloneNode(true) as SVGSVGElement | undefined;
  root.unmount();
  if (!svg) throw new Error('drawSvg: no drawing');
  const [, , w, h] = (svg.getAttribute('viewBox') ?? '0 0 1 1').split(/[\s,]+/).map(Number);
  const width = Math.round((height * w) / h);
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  // A drawing that is loaded as a picture may not fetch other files.
  svg.querySelectorAll('image').forEach((node) => node.remove());

  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  try { ctx.drawImage(await loadImage(url), 0, 0, width, height); } finally { URL.revokeObjectURL(url); }
  if (!trim) return canvas;

  // Without the empty margin the figure stands on its feet and not on air.
  const { data } = ctx.getImageData(0, 0, width, height);
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    if (data[(y * width + x) * 4 + 3] < 24) continue;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  if (right <= left || bottom <= top) return canvas;
  const cut = document.createElement('canvas');
  cut.width = right - left + 1;
  cut.height = bottom - top + 1;
  cut.getContext('2d')!.drawImage(canvas, -left, -top);
  return cut;
}
