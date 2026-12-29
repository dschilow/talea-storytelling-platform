import { useEffect, useState } from 'react';

import { cutFigure, loadImage } from './cutout';

export interface CutoutPicture { url: string; ratio: number }

const cache = new Map<string, Promise<CutoutPicture | null>>();

/** Cutting takes some milliseconds per figure: one after the other, between frames. */
let queue: Promise<unknown> = Promise.resolve();
const idle = () => new Promise<void>((resolve) => {
  if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 400 });
  else setTimeout(resolve, 20);
});

function load(url: string, size: number): Promise<CutoutPicture | null> {
  const key = `${size}|${url}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = loadImage(url).then((image) => {
      const cut = queue.then(idle).then(() => {
        const result = cutFigure(image, size, 9);
        if (!result) return null;
        return new Promise<CutoutPicture | null>((resolve) => {
          result.canvas.toBlob((blob) => resolve(blob ? { url: URL.createObjectURL(blob), ratio: result.width / result.height } : null), 'image/webp', 0.92);
        });
      });
      queue = cut.catch(() => null);
      return cut;
    }).catch(() => null);
    cache.set(key, pending);
  }
  return pending;
}

/** The picture of a figure as a die-cut paper figure; `null` for photos, `undefined` while it is being cut. */
export function useCutout(url?: string | null, { size = 560, enabled = true } = {}): CutoutPicture | null | undefined {
  const [state, setState] = useState<{ url: string; picture: CutoutPicture | null } | null>(null);
  useEffect(() => {
    if (!url || !enabled) return undefined;
    let alive = true;
    void load(url, size).then((picture) => { if (alive) setState({ url, picture }); });
    return () => { alive = false; };
  }, [enabled, size, url]);
  if (!url) return null;
  return state?.url === url ? state.picture : undefined;
}
