import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

import { bookLanding, storedReadingMode } from '@/components/pagebook/readingMode';

/** The reader is ready when one of these exists; until then the paper stays up. */
const READER_READY = '.rd-root, .rd-loading, [data-book-landing]';
const EASE_OUT = 'cubic-bezier(0.22, 0.9, 0.24, 1)';
const EASE_IN_OUT = 'cubic-bezier(0.6, 0.02, 0.2, 1)';

let running = false;

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

async function untilReaderIsUp(limitMs: number, ready = READER_READY) {
  const started = performance.now();
  while (performance.now() - started < limitMs) {
    if (document.querySelector(ready)) return;
    await wait(40);
  }
}

/**
 * The tapped book leaves the shelf, opens, and its first page grows until it is
 * the page the reader stands on. Anything without a book in it (a picture tile,
 * the open book on the start page) grows a sheet of paper from its own place.
 *
 * Works on a clone of the DOM node with the Web Animations API, so React renders
 * the next screen underneath without touching the running animation.
 */
export async function playBookOpening(source: HTMLElement | null, go: () => void, to: 'book' | 'pad' | 'page' = 'page'): Promise<void> {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!source || running || reduced || typeof source.animate !== 'function') {
    go();
    return;
  }
  running = true;
  const book = source.classList.contains('tb') ? source : source.querySelector<HTMLElement>('.tb');
  const origin = (book ?? source.querySelector<HTMLElement>('[data-open-from]') ?? source).getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.className = 'book-opening';
  const paper = document.createElement('div');
  paper.className = 'book-opening-paper';
  const dim = document.createElement('div');
  dim.className = 'book-opening-dim';
  layer.append(dim, paper);
  document.body.append(layer);

  try {
    if (to === 'book') {
      await landOnTable({ layer, dim, paper, book, origin, go });
      return;
    }
    const pad = source.querySelector<HTMLElement>('.pad');
    if (to === 'pad') {
      paper.remove();
      await landOnMat({ layer, dim, pad, origin, go });
      return;
    }
    if (book) {
      const stage = document.createElement('div');
      stage.className = 'book-opening-stage';
      Object.assign(stage.style, { left: `${origin.left}px`, top: `${origin.top}px`, width: `${origin.width}px`, height: `${origin.height}px` });
      const copy = book.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('img').forEach((img) => { img.style.animation = 'none'; });
      copy.querySelectorAll<HTMLElement>('.tb-shadow, .tb-flag').forEach((node) => node.remove());
      stage.append(copy);
      layer.append(stage);
      book.style.visibility = 'hidden';

      const scale = Math.min((vh * 0.68) / origin.height, (vw * 0.62) / origin.width);
      // Open, the book is two pages wide: it settles right of the middle so spine and centre meet.
      const cx = vw / 2 + (origin.width * scale) / 2 - (origin.left + origin.width / 2);
      const cy = vh / 2 - (origin.top + origin.height / 2);
      const settled = `translate(${cx}px, ${cy}px) scale(${scale})`;
      const fill = Math.max((vw * 2.3) / origin.width, (vh * 1.5) / origin.height);
      const cxFull = vw / 2 - (origin.left + origin.width / 2);

      dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out', fill: 'forwards' });
      copy.querySelector('.tb-cover')?.animate(
        [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-172deg)' }],
        { duration: 640, delay: 170, easing: EASE_IN_OUT, fill: 'both' },
      );
      stage.animate(
        [
          { transform: 'none', easing: EASE_OUT },
          { transform: settled, offset: 0.5, easing: 'cubic-bezier(0.7, 0, 0.6, 1)' },
          { transform: `translate(${cxFull}px, ${cy}px) scale(${fill})` },
        ],
        { duration: 1060, fill: 'forwards' },
      );
      paper.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, delay: 700, easing: 'ease-in', fill: 'both' });
      await wait(900);
    } else {
      const inset = `inset(${origin.top}px ${vw - origin.right}px ${vh - origin.bottom}px ${origin.left}px round 10px)`;
      paper.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: 'both' });
      paper.animate([{ clipPath: inset }, { clipPath: 'inset(0 0 0 0 round 0px)' }], { duration: 560, easing: EASE_IN_OUT, fill: 'both' });
      await wait(540);
    }
    go();
    await wait(60);
    await untilReaderIsUp(1600);
    await wait(60);
    await layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-out', fill: 'forwards' }).finished;
  } finally {
    if (book) book.style.visibility = '';
    layer.remove();
    running = false;
  }
}

/**
 * Into a book that is turned page by page: the cover opens while the book flies
 * to the very place where the reader will show it, on the same linen table. The
 * open, empty book stays up until the story is there.
 */
async function landOnTable({ layer, dim, paper, book, origin, go }: {
  layer: HTMLElement;
  dim: HTMLElement;
  paper: HTMLElement;
  book: HTMLElement | null;
  origin: DOMRect;
  go: () => void;
}) {
  const spot = bookLanding();
  const cloth = (book ?? document.documentElement).dataset.cloth;
  if (cloth) layer.dataset.cloth = cloth;
  dim.className = 'book-opening-dim book-opening-table';
  dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'ease-out', fill: 'both' });

  if (book) {
    paper.remove();
    const stage = document.createElement('div');
    stage.className = 'book-opening-stage';
    Object.assign(stage.style, { left: `${origin.left}px`, top: `${origin.top}px`, width: `${origin.width}px`, height: `${origin.height}px` });
    const copy = book.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('img').forEach((img) => { img.style.animation = 'none'; });
    copy.querySelectorAll<HTMLElement>('.tb-shadow, .tb-flag, .tb-ribbon').forEach((node) => node.remove());
    stage.append(copy);
    layer.append(stage);
    book.style.visibility = 'hidden';
    const x = spot.spine + spot.pageW / 2 - (origin.left + origin.width / 2);
    const y = spot.top + spot.pageH / 2 - (origin.top + origin.height / 2);
    copy.querySelector('.tb-cover')?.animate(
      [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }],
      { duration: 760, delay: 200, easing: EASE_IN_OUT, fill: 'both' },
    );
    stage.animate(
      [{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(${spot.pageW / origin.width}, ${spot.pageH / origin.height})` }],
      { duration: 900, easing: 'cubic-bezier(0.5, 0, 0.16, 1)', fill: 'both' },
    );
  } else {
    const left = spot.double ? spot.spine - spot.pageW : spot.spine;
    const right = document.documentElement.clientWidth - spot.spine - spot.pageW;
    const bottom = window.innerHeight - spot.top - spot.pageH;
    const from = `inset(${origin.top}px ${window.innerWidth - origin.right}px ${window.innerHeight - origin.bottom}px ${origin.left}px round 10px)`;
    paper.classList.add('book-opening-spread');
    paper.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: 'both' });
    paper.animate([{ clipPath: from }, { clipPath: `inset(${spot.top}px ${right}px ${bottom}px ${left}px round 4px)` }], { duration: 640, easing: EASE_IN_OUT, fill: 'both' });
  }
  await wait(book ? 620 : 460);
  go();
  await wait(book ? 300 : 200);
  await untilReaderIsUp(3200, '.pb-book, .rd-root');
  await wait(90);
  await layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-in-out', fill: 'forwards' }).finished;
}

/** Where the pad of the doku reader lies (.nb-stage and .nb-pad in FlipPad.css). */
function padLanding() {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const vw = document.documentElement.clientWidth;
  if (window.matchMedia('(max-height: 540px) and (min-aspect-ratio: 13/10)').matches) {
    return { left: 3.6 * rem, top: 1.15 * rem, width: vw - 7.2 * rem, height: window.innerHeight - 3.45 * rem };
  }
  const width = Math.min(66 * rem, vw - 1.5 * rem);
  return { left: (vw - width) / 2, top: 5.4 * rem, width, height: window.innerHeight - 13.1 * rem };
}

/**
 * A field pad flies from the shelf onto the cutting mat. Its photo and label
 * fade on the way; what arrives is bare cardboard of the size of the reader's
 * pad, on which the real cover then appears.
 */
async function landOnMat({ layer, dim, pad, origin, go }: { layer: HTMLElement; dim: HTMLElement; pad: HTMLElement | null; origin: DOMRect; go: () => void }) {
  const from = pad?.querySelector<HTMLElement>('.pad-board')?.getBoundingClientRect() ?? origin;
  const spot = padLanding();
  dim.className = 'book-opening-dim nb-mat';
  dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'ease-out', fill: 'both' });

  const board = document.createElement('div');
  board.className = 'pad-fly';
  Object.assign(board.style, { left: `${spot.left}px`, top: `${spot.top}px`, width: `${spot.width}px`, height: `${spot.height}px` });
  layer.append(board);
  if (!pad) board.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out', fill: 'both' });

  const flight = { duration: 680, easing: 'cubic-bezier(0.5, 0, 0.16, 1)', fill: 'both' as const };
  board.animate(
    [{ transform: `translate(${from.left - spot.left}px, ${from.top - spot.top}px) scale(${from.width / spot.width}, ${from.height / spot.height})` }, { transform: 'none' }],
    flight,
  );
  if (pad) {
    const stage = document.createElement('div');
    stage.className = 'pad-fly-print';
    const box = pad.getBoundingClientRect();
    Object.assign(stage.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    const copy = pad.cloneNode(true) as HTMLElement;
    copy.style.transform = 'none';
    copy.querySelectorAll('img').forEach((img) => { img.style.animation = 'none'; });
    stage.append(copy);
    layer.append(stage);
    pad.style.visibility = 'hidden';
    const grow = Math.min(spot.width / from.width, spot.height / from.height) * 0.94;
    stage.animate(
      [
        { transform: 'none', opacity: 1 },
        { opacity: 1, offset: 0.45 },
        { transform: `translate(${spot.left + spot.width / 2 - (from.left + from.width / 2)}px, ${spot.top + spot.height / 2 - (from.top + from.height / 2)}px) scale(${grow})`, opacity: 0 },
      ],
      flight,
    );
  }
  try {
    await wait(470);
    go();
    await wait(240);
    await untilReaderIsUp(3200, '.nb-root, .rd-root');
    await wait(90);
    await layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-in-out', fill: 'forwards' }).finished;
  } finally {
    if (pad) pad.style.visibility = '';
  }
}

/** Opens a reader path from the element that was tapped. */
export function useOpenBook() {
  const navigate = useNavigate();
  return useCallback(
    (path: string, source?: HTMLElement | null) => {
      // Fetch the reader while the cover is still opening.
      if (path.startsWith('/story-reader')) void import('../../screens/Story/CinematicStoryViewer');
      else if (path.startsWith('/episode-reader')) void import('../../screens/Library/OriginalsEpisodeReader');
      else if (path.startsWith('/doku-reader')) void import('../../screens/Doku/CinematicDokuViewer');
      const toBook = /^\/(story-reader|episode-reader|character-life-story)\//.test(path) && storedReadingMode() === 'pages';
      void playBookOpening(source ?? null, () => navigate(path), toBook ? 'book' : path.startsWith('/doku-reader/') ? 'pad' : 'page');
    },
    [navigate],
  );
}

/** The element to open from: the book inside the card that currently has focus or was clicked. */
export function sourceFromEvent(event: { currentTarget: EventTarget | null }): HTMLElement | null {
  return event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
}
