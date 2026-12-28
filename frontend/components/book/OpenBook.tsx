import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

import { triggerHaptic } from '@/utils/haptics';
import { Ribbon } from './Ribbon';
import './OpenBook.css';

export interface OpenBookSpread {
  key: string;
  /** Announced when the page is turned. */
  label: string;
  /** Left page: running head, title, text, actions. */
  text: React.ReactNode;
  /** Right page: the picture, printed to the edge. */
  picture: React.ReactNode;
}

interface OpenBookProps {
  spreads: OpenBookSpread[];
  /** What the closed cover says before the book opens, once per visit. */
  cover: React.ReactNode;
  cloth?: string;
  /** Pulling the ribbon continues the bookmarked story. */
  onPullRibbon?: () => void;
  ribbonHint?: string;
  labels: { region: string; previous: string; next: string };
}

type Mode = 'spread' | 'single';
interface Size { width: number; height: number; page: number; mode: Mode }

const STRIPS = 12;
const OPENED_KEY = 'talea.book.opened';
const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const smooth = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t); };
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function readOpened(): boolean {
  try { return sessionStorage.getItem(OPENED_KEY) === '1'; } catch { return true; }
}

/** Square pages, so a square cover is printed whole; below 680px one page at a time. */
function measure(available: number): Size {
  if (available >= 680) {
    const width = Math.min(available, 1080);
    const page = width / 2;
    return { width, page, height: Math.round(Math.max(page, 440)), mode: 'spread' };
  }
  const width = Math.min(available, 430);
  return { width, page: width, height: Math.round(width + 196), mode: 'single' };
}

/**
 * An open picture book you leaf through. The turning page is cut into nested
 * strips; each one bends a little further than the one before, so the paper
 * curls around the pull of the finger instead of flipping like a board.
 */
export const OpenBook: React.FC<OpenBookProps> = ({ spreads, cover, cloth = 'brick', onPullRibbon, ribbonHint, labels }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const strips = useRef<Array<HTMLSpanElement | null>>([]);
  const progress = useRef(0);
  const frame = useRef(0);
  const suppressClick = useRef(false);
  const [size, setSize] = useState<Size | null>(null);
  const [rawIndex, setIndex] = useState(0);
  const index = Math.min(rawIndex, spreads.length - 1);
  /** While a page is in the air: the leaf between spread `turn` and `turn + 1`. */
  const [turn, setTurn] = useState<number | null>(null);
  const [lid, setLid] = useState<'closed' | 'opening' | null>(() => (readOpened() || prefersReducedMotion() ? null : 'closed'));

  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const update = () => setSize((previous) => {
      const next = measure(node.clientWidth);
      return previous?.width === next.width && previous.mode === next.mode ? previous : next;
    });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // ── The cover opens once per visit ──
  useEffect(() => {
    if (lid === 'closed') {
      const timer = window.setTimeout(() => setLid('opening'), 420);
      return () => window.clearTimeout(timer);
    }
    if (lid === 'opening') {
      const timer = window.setTimeout(() => {
        try { sessionStorage.setItem(OPENED_KEY, '1'); } catch { /* private mode */ }
        setLid(null);
      }, 1350);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [lid]);

  // ── The page in the air ──
  const paint = useCallback((value: number) => {
    progress.current = value;
    // The free edge leads, the bound edge follows: that difference is the curl.
    const lead = smooth(value * 1.28);
    const follow = smooth(value * 1.28 - 0.28);
    const step = ((lead - follow) * 180) / (STRIPS - 1);
    // Shade by the angle at both edges of a strip: the curl gets one soft gradient instead of bands.
    const angleAt = (position: number) => (clamp(follow * 180 + step * position, 0, 180) * Math.PI) / 180;
    const front = (angle: number) => (Math.sin(Math.min(angle, Math.PI / 2)) * 0.42).toFixed(3);
    const behind = (angle: number) => (Math.sin(angle) * 0.36).toFixed(3);
    strips.current.forEach((strip, position) => {
      if (!strip) return;
      strip.style.transform = `rotateY(${-(position === 0 ? follow * 180 : step)}deg)`;
      const near = angleAt(position - 0.5);
      const far = angleAt(position + 0.5);
      strip.style.setProperty('--fa', front(near));
      strip.style.setProperty('--fb', front(far));
      strip.style.setProperty('--ba', behind(near));
      strip.style.setProperty('--bb', behind(far));
    });
    sceneRef.current?.style.setProperty('--lift', Math.sin(Math.PI * clamp(value)).toFixed(3));
    sceneRef.current?.style.setProperty('--turned', clamp(value).toFixed(3));
  }, []);

  useLayoutEffect(() => {
    if (turn !== null) paint(progress.current);
  }, [turn, paint, size]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const glide = useCallback((leaf: number, target: number, duration: number, done?: () => void) => {
    cancelAnimationFrame(frame.current);
    const from = progress.current;
    const started = performance.now();
    const tick = (now: number) => {
      const t = clamp((now - started) / duration);
      paint(from + (target - from) * (1 - (1 - t) ** 3 * (1 - t * 0.2)));
      if (t < 1) {
        frame.current = requestAnimationFrame(tick);
      } else if (done) {
        done();
      } else {
        setIndex(target === 1 ? leaf + 1 : leaf);
        setTurn(null);
      }
    };
    frame.current = requestAnimationFrame(tick);
  }, [paint]);

  const lift = useCallback((direction: 1 | -1): number | null => {
    const leaf = direction > 0 ? index : index - 1;
    if (leaf < 0 || leaf >= spreads.length - 1) return null;
    progress.current = direction > 0 ? 0 : 1;
    setTurn(leaf);
    return leaf;
  }, [index, spreads.length]);

  const turnPage = useCallback((direction: 1 | -1) => {
    if (turn !== null || lid) return;
    if (prefersReducedMotion()) {
      setIndex((value) => clamp(value + direction, 0, spreads.length - 1));
      return;
    }
    const leaf = lift(direction);
    if (leaf === null) return;
    triggerHaptic('tap');
    glide(leaf, direction > 0 ? 1 : 0, 980);
  }, [glide, lid, lift, spreads.length, turn]);

  // A short lift of the corner shows, once, that the page can be turned.
  useEffect(() => {
    if (lid || spreads.length < 2 || prefersReducedMotion()) return;
    let peeked = true;
    try { peeked = sessionStorage.getItem('talea.book.peeked') === '1'; } catch { /* private mode */ }
    if (peeked) return;
    const timer = window.setTimeout(() => {
      try { sessionStorage.setItem('talea.book.peeked', '1'); } catch { /* private mode */ }
      progress.current = 0;
      setTurn(0);
      glide(0, 0.16, 620, () => glide(0, 0, 560));
    }, 1500);
    return () => window.clearTimeout(timer);
    // Only when the book has just opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lid]);

  // ── Drag ──
  const drag = useRef<{ x: number; y: number; leaf: number | null; from: number; last: number; at: number; speed: number } | null>(null);
  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0 || turn !== null || lid || (event.target as Element).closest('button, a, [data-no-turn]')) return;
    drag.current = { x: event.clientX, y: event.clientY, leaf: null, from: 0, last: event.clientX, at: event.timeStamp, speed: 0 };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const state = drag.current;
    if (!state || !size) return;
    const dx = event.clientX - state.x;
    if (state.leaf === null) {
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(event.clientY - state.y) * 1.2) return;
      const leaf = prefersReducedMotion() ? null : lift(dx < 0 ? 1 : -1);
      if (leaf === null) { drag.current = null; return; }
      state.leaf = leaf;
      state.from = progress.current;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const elapsed = Math.max(1, event.timeStamp - state.at);
    state.speed = state.speed * 0.6 + ((event.clientX - state.last) / elapsed) * 0.4;
    state.last = event.clientX;
    state.at = event.timeStamp;
    paint(clamp(state.from - dx / (size.page * 1.35), 0.004, 0.996));
  };
  const onPointerUp = () => {
    const state = drag.current;
    drag.current = null;
    if (!state || state.leaf === null) return;
    const fling = Math.abs(state.speed) > 0.35 ? (state.speed < 0 ? 1 : 0) : progress.current > 0.42 ? 1 : 0;
    glide(state.leaf, fling, 260 + Math.abs(fling - progress.current) * 620);
    window.setTimeout(() => { suppressClick.current = false; }, 60);
  };

  if (!spreads.length) return null;
  const spreadMode = size?.mode !== 'single';
  const page = size?.page ?? 0;
  const strip = page / STRIPS;
  const under = turn === null ? index : turn;
  const over = turn === null ? index : turn + 1;

  /** On a phone one page holds the picture and its text. */
  const single = (position: number) => (
    <span className="ob-single">
      <span className="ob-single-picture">{spreads[position]?.picture}</span>
      <span className="ob-single-text">{spreads[position]?.text}</span>
    </span>
  );

  const leaf = () => {
    let nested: React.ReactNode = null;
    for (let position = STRIPS - 1; position >= 0; position -= 1) {
      const at = position;
      nested = (
        <span
          key={at}
          ref={(node) => { strips.current[at] = node; }}
          className="ob-strip"
          style={{ left: at === 0 ? 0 : strip, width: strip + (at === STRIPS - 1 ? 0 : 0.7) }}
        >
          <span className="ob-face">
            <span className="ob-slice" style={{ width: page, left: -at * strip }}>
              {spreadMode ? spreads[under]?.picture : single(under)}
            </span>
            <i className="ob-shade ob-shade--front" />
          </span>
          <span className="ob-face ob-face--back">
            <span className="ob-slice talea-paper" style={{ width: page, right: -at * strip }}>
              {spreadMode ? <span className="ob-text">{spreads[over]?.text}</span> : null}
            </span>
            <i className="ob-shade ob-shade--behind" />
          </span>
          {nested}
        </span>
      );
    }
    return <span className="ob-leaf" inert aria-hidden style={{ width: page, left: spreadMode ? page : 0 }}>{nested}</span>;
  };

  return (
    <section
      ref={rootRef}
      className="ob"
      data-mode={size?.mode ?? 'spread'}
      data-cloth={cloth}
      data-lid={lid ?? undefined}
      aria-label={labels.region}
      style={{ height: size?.height ?? 480 }}
      onClickCapture={(event) => {
        if (!suppressClick.current) return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {size ? (
        <div
          ref={sceneRef}
          className="ob-scene"
          style={{ width: size.width, height: size.height }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span aria-hidden className="ob-boards" />
          <span aria-hidden className="ob-block" />
          {spreadMode ? (
            <>
              <div className="ob-page ob-page--left talea-paper"><div className="ob-text">{spreads[under].text}</div></div>
              <div className="ob-page ob-page--right talea-paper">{spreads[over].picture}</div>
            </>
          ) : (
            <div className="ob-page ob-page--only talea-paper">{single(over)}</div>
          )}
          <span aria-hidden className="ob-cast" />
          {turn !== null ? leaf() : null}
          {lid ? (
            <span className="ob-lid" aria-hidden inert style={{ width: page, left: spreadMode ? page : 0 }}>
              <span className="ob-lid-front talea-cloth">{cover}</span>
              <span className="ob-lid-back talea-paper">{spreadMode ? <span className="ob-text">{spreads[0].text}</span> : null}</span>
            </span>
          ) : null}

          {index < spreads.length - 1 ? (
            <button type="button" className="ob-corner" onClick={() => turnPage(1)} aria-label={labels.next}>
              <ArrowRight className="ob-corner-arrow" aria-hidden />
            </button>
          ) : null}
          {index > 0 ? (
            <button type="button" className="ob-return" onClick={() => turnPage(-1)} aria-label={labels.previous}>
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </button>
          ) : null}
          {onPullRibbon && !lid ? (
            <Ribbon
              x={spreadMode ? page - 7 : page - 62}
              top={spreadMode ? -9 : size.height - 4}
              length={spreadMode ? size.height + 62 : 58}
              onPull={onPullRibbon}
              hint={ribbonHint}
            />
          ) : null}
        </div>
      ) : null}
      <span className="sr-only" aria-live="polite">{turn === null && index > 0 ? spreads[index].label : ''}</span>
    </section>
  );
};

export default OpenBook;
