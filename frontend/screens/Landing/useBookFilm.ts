import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { PopupBook, PopupSpread } from '@/components/popup/popupBook';
import { rememberLostStage } from '@/components/popup/canStandUp';
import type { Daylight } from '@/components/popup/daylight';

interface FilmOptions {
  spreads: PopupSpread[];
  owner: string;
  belongsTo: string;
  cloth: string;
  reducedMotion: boolean;
  /** No 3D here: only the light and the chapter follow. */
  flat: boolean;
  lightAt: (at: number) => Daylight;
  onLost: () => void;
}

/** Where scene `s` stands still while the page is scrolled: 0 is the closed book, 1 the first chapter. */
interface Rest { from: number; to: number }

const WIDE = '(min-width: 1000px)';
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const glideEase = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Scrolling as the hand that turns the pages. The scenes are ordinary sections
 * of the page; from where they stand follows which page the book is on, and the
 * book follows that. Nothing takes the scrollbar away from anybody, except the
 * "play" button, and it hands it back at the first touch.
 */
export function useBookFilm({ spreads, owner, belongsTo, cloth, reducedMotion, flat, lightAt, onLost }: FilmOptions) {
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<PopupBook | null>(null);
  const rests = useRef<Rest[]>([]);
  const [ready, setReady] = useState(false);
  /** 0 = the closed book in front, 1…n = chapter, n + 1 = closed again. */
  const [scene, setScene] = useState(0);
  const [onStage, setOnStage] = useState(true);
  const [playing, setPlaying] = useState(false);
  const count = spreads.length;

  const latest = useRef({ spreads, owner, lightAt, onLost });
  latest.current = { spreads, owner, lightAt, onLost };

  /* ── The light of the hour, for the book and for the page around it ─────── */
  const shine = useCallback((at: number) => {
    const light = latest.current.lightAt(at);
    const root = rootRef.current;
    if (root) {
      root.style.setProperty('--lb-ground', light.ground);
      root.style.setProperty('--lb-ink', light.ink);
      root.style.setProperty('--lb-ink-soft', light.inkSoft);
    }
    bookRef.current?.setLight(light);
  }, []);

  /* ── Scroll → page ──────────────────────────────────────────────────────── */
  const measure = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const tall = window.innerHeight;
    const wide = window.matchMedia(WIDE).matches;
    let before = 0;
    rests.current = [...root.querySelectorAll<HTMLElement>('[data-scene]')].map((element, index) => {
      const box = (wide ? element : element.querySelector<HTMLElement>('[data-panel]') ?? element).getBoundingClientRect();
      const top = box.top + window.scrollY;
      // Wide: a scene is pinned while its section passes. Narrow: the sheet slides along under the book.
      const from = index === 0 ? -1e6 : Math.max(before + 40, wide ? top : top - tall * 0.78);
      const to = Math.max(index === 0 ? 24 : from, wide ? top + box.height - tall : top + box.height - tall * 0.66);
      before = to;
      return { from, to };
    });
  }, []);

  const place = useCallback((y: number): number => {
    const all = rests.current;
    for (let index = 0; index < all.length; index += 1) {
      const { from, to } = all[index];
      if (y > to) continue;
      if (y >= from || index === 0) return index - 1;
      const start = all[index - 1].to;
      return index - 2 + clamp((y - start) / Math.max(1, from - start), 0, 1);
    }
    return all.length - 2;
  }, []);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let still = 0;
    let shown = -1;
    const follow = () => {
      const at = place(window.scrollY);
      const near = Math.round(at) + 1;
      if (near !== shown) { shown = near; setScene(near); }
      if (flat) shine(at);
      const book = bookRef.current;
      book?.drive(at);
      window.clearTimeout(still);
      // Nobody holds a page in the air: it falls to the nearer side.
      if (at !== Math.round(at)) still = window.setTimeout(() => bookRef.current?.drive(Math.round(at)), 190);
    };
    const refit = () => { measure(); follow(); };
    refit();
    const watch = new ResizeObserver(refit);
    watch.observe(root);
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', refit);
    return () => {
      window.clearTimeout(still);
      watch.disconnect();
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', refit);
    };
  }, [flat, measure, place, shine]);

  /* ── The book itself ────────────────────────────────────────────────────── */
  useEffect(() => {
    const host = canvasRef.current;
    const stage = stageRef.current;
    const frame = frameRef.current;
    shine(place(window.scrollY));
    if (flat || !host || !stage || !frame) return undefined;
    let book: PopupBook | null = null;
    let gone = false;
    const canvas = document.createElement('canvas');
    host.append(canvas);
    const fit = () => {
      if (!book) return;
      const outer = stage.getBoundingClientRect();
      const inner = frame.getBoundingClientRect();
      book.resize(outer.width, outer.height, { x: inner.left - outer.left, y: inner.top - outer.top, width: inner.width, height: inner.height });
    };
    const watchSize = new ResizeObserver(fit);
    const watchView = new IntersectionObserver(([entry]) => { setOnStage(entry.isIntersecting); book?.setVisible(entry.isIntersecting && !document.hidden); });
    const onHide = () => book?.setVisible(!document.hidden);
    const fail = () => { if (!gone) { rememberLostStage(); latest.current.onLost(); } };

    void (async () => {
      const [{ PopupBook: Scene }] = await Promise.all([
        import('@/components/popup/popupBook'),
        ...['58px "Young Serif"', '40px Literata', '300 100px "Playwrite DE Grund"'].map((font) => document.fonts.load(font).catch(() => [])),
      ]);
      if (gone) return;
      book = new Scene(canvas, {
        cloth, belongsTo, owner: latest.current.owner, spreads: latest.current.spreads, light: latest.current.lightAt(-1), reducedMotion,
        startOpen: false, driven: true, steadyQuality: import.meta.env.DEV,
        onAt: shine, onIndex: () => {}, onOpen: () => {}, onFirstFrame: () => setReady(true), onLost: fail,
      });
      bookRef.current = book;
      if (import.meta.env.DEV) (window as unknown as { taleaBook?: PopupBook }).taleaBook = book;
      fit();
      watchSize.observe(stage);
      watchSize.observe(frame);
      watchView.observe(stage);
      document.addEventListener('visibilitychange', onHide);
      const at = place(window.scrollY);
      shine(at);
      book.drive(Math.round(at));
    })().catch(fail);

    return () => {
      gone = true;
      watchSize.disconnect();
      watchView.disconnect();
      document.removeEventListener('visibilitychange', onHide);
      book?.dispose();
      bookRef.current = null;
      canvas.remove();
      setReady(false);
    };
  }, [belongsTo, cloth, flat, place, reducedMotion, shine]);

  // What the visitor makes appears in the book, wherever it is open.
  useEffect(() => { bookRef.current?.setOwner(owner); }, [owner]);
  useEffect(() => {
    // Typing a name should not redraw the pages with every letter.
    const timer = window.setTimeout(() => bookRef.current?.setSpreads(spreads), 160);
    return () => window.clearTimeout(timer);
  }, [spreads]);
  useEffect(() => { shine(place(window.scrollY)); }, [lightAt, place, shine]);

  /* ── Going there ────────────────────────────────────────────────────────── */
  const gliding = useRef(0);
  const halt = useCallback(() => { cancelAnimationFrame(gliding.current); gliding.current = 0; }, []);

  const go = useCallback((target: number, slow = 1) => {
    halt();
    measure();
    const rest = rests.current[clamp(target, 0, rests.current.length - 1)];
    if (!rest) return;
    const wide = window.matchMedia(WIDE).matches;
    const goal = target <= 0 ? (rootRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY : wide ? rest.from + (rest.to - rest.from) * 0.4 : rest.from + window.innerHeight * 0.2;
    const from = window.scrollY;
    if (reducedMotion || Math.abs(goal - from) < 4) { window.scrollTo({ top: goal, behavior: 'instant' }); return; }
    const length = clamp(850 + Math.abs(goal - from) * 0.42, 900, 2600) * slow;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const t = Math.min(1, (now - start) / length);
      window.scrollTo({ top: from + (goal - from) * glideEase(t), behavior: 'instant' });
      gliding.current = t < 1 ? requestAnimationFrame(step) : 0;
    };
    gliding.current = requestAnimationFrame(step);
  }, [halt, measure, reducedMotion]);

  // A hand on the page always wins.
  useEffect(() => {
    const letGo = (event: Event) => {
      if (event instanceof KeyboardEvent && !['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', 'Escape', ' '].includes(event.key)) return;
      halt();
      setPlaying(false);
    };
    window.addEventListener('wheel', letGo, { passive: true });
    window.addEventListener('touchmove', letGo, { passive: true });
    window.addEventListener('keydown', letGo);
    return () => { halt(); window.removeEventListener('wheel', letGo); window.removeEventListener('touchmove', letGo); window.removeEventListener('keydown', letGo); };
  }, [halt]);

  // Played like a film: every chapter stays for a while, then the page turns.
  useEffect(() => {
    if (!playing) return undefined;
    if (scene > count) { setPlaying(false); return undefined; }
    const timer = window.setTimeout(() => go(scene + 1, 1.35), scene === 0 ? 350 : 6400);
    return () => window.clearTimeout(timer);
  }, [count, go, playing, scene]);

  const play = useCallback(() => {
    if (playing) { halt(); setPlaying(false); return; }
    if (scene > count) go(0);
    setPlaying(true);
  }, [count, go, halt, playing, scene]);

  return { rootRef, stageRef, canvasRef, frameRef, bookRef, ready, scene, onStage, playing, play, go };
}
