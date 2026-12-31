import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';

import { cn } from '@/lib/utils';
import { feelPaper, playPaper } from '@/utils/paperSound';
import { TurningLeaf } from '../pagebook/turningLeaf';
import './FlipPad.css';

export interface PadSheet {
  key: string;
  /** Printed on the index tab: a number or a small picture. */
  tab: React.ReactNode;
  /** Read out and shown between the arrows, e.g. "Station 2 von 5". */
  label: string;
  kind?: 'cover' | 'sheet';
  content: React.ReactNode;
}

export interface FlipPadHandle {
  /** Flips to a sheet; `selector` is brought into view on it afterwards. */
  goTo: (index: number, selector?: string) => void;
}

interface FlipPadProps {
  sheets: PadSheet[];
  label: string;
  onSheet?: (index: number) => void;
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const easeFlip = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
/** A pull of this share of the sheet is enough to throw it over. */
const PULL_ENOUGH = 0.2;

/**
 * A ring-bound pad. Every sheet scrolls on its own; at its end the sheet is
 * thrown up and over the rings, by the arrow, a key, the wheel or the finger.
 * The round button always goes on: down the sheet first, then to the next one,
 * so a child who cannot read needs only this one button.
 */
export const FlipPad = forwardRef<FlipPadHandle, FlipPadProps>(function FlipPad({ sheets, label, onSheet }, ref) {
  const [index, setIndex] = useState(0);
  /** The other sheet that shows while one is in the air. */
  const [beneath, setBeneath] = useState<number | null>(null);
  const [atEnd, setAtEnd] = useState(false);
  /** A pad that has just flown in from the shelf already lies there. */
  const [landed] = useState(() => Boolean(document.querySelector('.book-opening')));
  const padRef = useRef<HTMLDivElement>(null);
  const castRef = useRef<HTMLDivElement>(null);
  const airRef = useRef<HTMLDivElement>(null);
  const elements = useRef(new Map<number, HTMLElement>());
  const indexRef = useRef(0);
  const last = sheets.length - 1;
  const lastRef = useRef(last);
  lastRef.current = last;
  const flip = useRef<{ to: number; forward: boolean; leaf: TurningLeaf; progress: number; frame: number } | null>(null);
  const wanted = useRef<string | null>(null);
  const announce = useRef(onSheet);
  announce.current = onSheet;

  const scrollerOf = (sheet: number) => elements.current.get(sheet)?.querySelector<HTMLElement>('[data-leaf-scroll]') ?? null;
  const readEnd = useCallback(() => {
    const scroller = scrollerOf(indexRef.current);
    setAtEnd(!scroller || scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < 24);
  }, []);

  /* ── The flip ── */
  const show = (progress: number) => {
    const running = flip.current;
    if (!running) return;
    running.progress = progress;
    running.leaf.render(progress);
    // The flap swings past in front of the rings, then hangs behind them.
    if (airRef.current) airRef.current.dataset.front = String(running.leaf.edge < 0.05 && running.leaf.root < Math.PI * 0.72);
    const cast = castRef.current;
    if (cast) {
      cast.style.opacity = String(Math.min(1, Math.sin(Math.PI * Math.min(1, progress * 1.35)) * 1.3));
      cast.style.transform = `scaleY(${Math.max(0.05, Math.min(1, Math.max(running.leaf.edge, 0) + 0.2)).toFixed(3)})`;
    }
  };

  const land = (done: boolean) => {
    const running = flip.current;
    if (!running) return;
    cancelAnimationFrame(running.frame);
    running.leaf.el.remove();
    flip.current = null;
    if (castRef.current) castRef.current.style.opacity = '0';
    setBeneath(null);
    if (done) arrive(running.to);
  };

  const arrive = (to: number) => {
    const hadFocus = Boolean(elements.current.get(indexRef.current)?.contains(document.activeElement));
    indexRef.current = to;
    setIndex(to);
    if (hadFocus) requestAnimationFrame(() => elements.current.get(to)?.focus({ preventScroll: true }));
  };

  const lift = (to: number): boolean => {
    const pad = padRef.current;
    const from = indexRef.current;
    if (!pad || flip.current || to === from || to < 0 || to > lastRef.current) return false;
    const forward = to > from;
    const arriving = scrollerOf(to);
    if (arriving) arriving.scrollTop = 0;
    const flying = elements.current.get(forward ? from : to);
    if (!flying) return false;
    const leaf = new TurningLeaf(pad.clientWidth, pad.clientHeight, flying, null, 0, 'over');
    airRef.current?.append(leaf.el);
    flip.current = { to, forward, leaf, progress: forward ? 0 : 1, frame: 0 };
    // The sheet that lies on the pad meanwhile: the next one, or still the present one.
    setBeneath(forward ? to : from);
    show(forward ? 0 : 1);
    return true;
  };

  const play = (duration: number) => {
    const running = flip.current;
    if (!running) return;
    const started = performance.now();
    const origin = running.progress;
    const goal = running.forward ? 1 : 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      show(origin + (goal - origin) * easeFlip(t));
      if (t >= 1) land(true);
      else running.frame = requestAnimationFrame(step);
    };
    running.frame = requestAnimationFrame(step);
  };

  /** The finger lets go: the sheet swings over, or falls back. */
  const release = (done: boolean, speed: number) => {
    const running = flip.current;
    if (!running) return;
    const goal = done === running.forward ? 1 : 0;
    let position = running.progress;
    let velocity = speed;
    let before = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - before) / 1000) / 4;
      before = now;
      for (let i = 0; i < 4; i += 1) {
        velocity += (-70 * (position - goal) - 15 * velocity) * dt;
        position += velocity * dt;
      }
      show(Math.min(1, Math.max(0, position)));
      if (Math.abs(position - goal) < 0.004 || (goal === 1 ? position > 1 : position < 0)) land(done);
      else running.frame = requestAnimationFrame(step);
    };
    running.frame = requestAnimationFrame(step);
  };

  const goTo = useCallback((to: number, selector?: string) => {
    const goal = Math.min(lastRef.current, Math.max(0, to));
    if (flip.current) land(true);
    wanted.current = selector ?? null;
    if (goal === indexRef.current) return;
    playPaper('turn');
    feelPaper();
    if (reducedMotion()) {
      const scroller = scrollerOf(goal);
      if (scroller) scroller.scrollTop = 0;
      arrive(goal);
      return;
    }
    if (lift(goal)) play(Math.abs(goal - indexRef.current) > 1 ? 720 : 900);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useImperativeHandle(ref, () => ({ goTo }), [goTo]);

  const next = useCallback(() => {
    const scroller = scrollerOf(indexRef.current);
    if (scroller && scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop >= 24) {
      scroller.scrollBy({ top: scroller.clientHeight * 0.82, behavior: reducedMotion() ? 'auto' : 'smooth' });
      return;
    }
    goTo(indexRef.current + 1);
  }, [goTo]);
  const back = useCallback(() => goTo(indexRef.current - 1), [goTo]);

  useLayoutEffect(() => {
    readEnd();
    announce.current?.(index);
    if (wanted.current) {
      elements.current.get(index)?.querySelector(wanted.current)?.scrollIntoView({ block: 'center' });
      wanted.current = null;
    }
    // Pictures and opened cards change how far the sheet runs.
    const inner = scrollerOf(index)?.firstElementChild;
    if (!inner) return undefined;
    const observer = new ResizeObserver(readEnd);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [index, readEnd]);

  useEffect(() => () => {
    if (flip.current) {
      cancelAnimationFrame(flip.current.frame);
      flip.current.leaf.el.remove();
      flip.current = null;
    }
  }, []);

  /* ── Keys, wheel, finger ── */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('[role="dialog"]')) return;
      const at = event.target as HTMLElement | null;
      if (at?.closest('input, textarea, select, [contenteditable="true"], [role="slider"], [role="tablist"], [role="radiogroup"]')) return;
      const scroller = scrollerOf(indexRef.current);
      const step = { ArrowDown: 70, ArrowUp: -70 }[event.key];
      if (event.key === 'ArrowRight') goTo(indexRef.current + 1);
      else if (event.key === 'ArrowLeft') back();
      else if (event.key === 'PageDown' || (event.key === ' ' && !at?.closest('button, a'))) next();
      else if (step) scroller?.scrollBy({ top: step });
      else if (event.key === 'PageUp') scroller?.scrollBy({ top: -scroller.clientHeight * 0.82, behavior: 'smooth' });
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, back, goTo]);

  const wheel = useRef({ sum: 0, at: 0, locked: 0 });
  const onWheel = (event: React.WheelEvent) => {
    const scroller = scrollerOf(indexRef.current);
    const now = performance.now();
    const state = wheel.current;
    const down = event.deltaY > 0;
    const room = scroller ? (down ? scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop : scroller.scrollTop) : 0;
    // Reaching the end must not already throw the sheet: a new push has to come.
    if (room > 2 || flip.current) {
      state.sum = 0;
      state.locked = now + 260;
      return;
    }
    if (now < state.locked) {
      state.locked = Math.max(state.locked, now + 140);
      return;
    }
    if (now - state.at > 260) state.sum = 0;
    state.at = now;
    state.sum += event.deltaY;
    if (Math.abs(state.sum) < 90) return;
    state.sum = 0;
    state.locked = now + 900;
    goTo(indexRef.current + (down ? 1 : -1));
  };

  useEffect(() => {
    const pad = padRef.current;
    if (!pad) return undefined;
    let from: { x: number; y: number; end: boolean; top: boolean } | null = null;
    let mode: 'none' | 'pull' | 'swipe' = 'none';
    let track: Array<{ y: number; at: number }> = [];
    const start = (event: TouchEvent) => {
      if (event.touches.length !== 1 || flip.current || (event.target as HTMLElement).closest('[data-no-turn]')) { from = null; return; }
      const scroller = scrollerOf(indexRef.current);
      const touch = event.touches[0];
      from = {
        x: touch.clientX,
        y: touch.clientY,
        end: !scroller || scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < 3,
        top: !scroller || scroller.scrollTop < 3,
      };
      mode = 'none';
      track = [];
    };
    const move = (event: TouchEvent) => {
      if (!from) return;
      const touch = event.touches[0];
      const dx = touch.clientX - from.x;
      const dy = touch.clientY - from.y;
      if (mode === 'none') {
        if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.4) mode = 'swipe';
        else if (!reducedMotion() && ((dy < 0 && from.end && lift(indexRef.current + 1)) || (dy > 0 && from.top && lift(indexRef.current - 1)))) {
          mode = 'pull';
          feelPaper();
        } else { from = null; return; }
      }
      event.preventDefault();
      const running = flip.current;
      if (mode !== 'pull' || !running) return;
      track.push({ y: touch.clientY, at: performance.now() });
      if (track.length > 5) track.shift();
      const reach = Math.max(0, running.forward ? -dy : dy) / pad.clientHeight;
      show(running.forward ? running.leaf.progressFor(1 - reach * 1.35) : 0.68 * (1 - Math.min(1, reach * 1.1)));
    };
    const end = (event: TouchEvent) => {
      if (!from) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - from.x;
      const running = flip.current;
      if (mode === 'swipe' && Math.abs(dx) > 56) goTo(indexRef.current + (dx < 0 ? 1 : -1));
      else if (mode === 'pull' && running) {
        const first = track[0];
        const speed = first && track.length > 1 ? (touch.clientY - first.y) / Math.max(16, performance.now() - first.at) : 0;
        const pulled = Math.abs(touch.clientY - from.y) / pad.clientHeight;
        const along = running.forward ? -speed : speed;
        const done = along > 0.45 || (pulled > PULL_ENOUGH && along > -0.2);
        if (done) playPaper('turn');
        release(done, Math.max(-4, Math.min(4, (running.forward ? 1 : -1) * along * 1.6)));
      }
      from = null;
    };
    pad.addEventListener('touchstart', start, { passive: true });
    pad.addEventListener('touchmove', move, { passive: false });
    pad.addEventListener('touchend', end);
    pad.addEventListener('touchcancel', end);
    return () => {
      pad.removeEventListener('touchstart', start);
      pad.removeEventListener('touchmove', move);
      pad.removeEventListener('touchend', end);
      pad.removeEventListener('touchcancel', end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo]);

  const inAir = beneath !== null;
  const shown = inAir ? beneath : index;
  return (
    <>
      <div className="nb-stage">
        <Pencil />
        <Loupe />
        <div className={cn('nb-pad', landed && 'nb-pad--landed')} style={{ '--nb-left': last - index } as React.CSSProperties}>
          <span aria-hidden className="nb-board" />
          <span aria-hidden className="nb-stack" />
          <div ref={padRef} className="nb-sheets" onWheel={onWheel}>
            {sheets.map((sheet, at) => (
              <section
                key={sheet.key}
                ref={(element) => { if (element) elements.current.set(at, element); else elements.current.delete(at); }}
                className={cn('nb-sheet', sheet.kind === 'cover' && 'nb-sheet--cover')}
                data-on={shown === at ? '' : undefined}
                aria-label={sheet.label}
                aria-hidden={shown !== at}
                inert={at !== index || inAir}
                tabIndex={-1}
              >
                <div className="nb-scroll" data-leaf-scroll onScroll={at === index ? readEnd : undefined}>
                  <div className="nb-sheet-inner">{sheet.content}</div>
                </div>
              </section>
            ))}
            <div ref={castRef} aria-hidden className="nb-cast" />
          </div>
          <div ref={airRef} aria-hidden className="nb-air" />
          <span aria-hidden className="nb-rings" />
          <nav className="nb-tabs" aria-label={label}>
            {sheets.map((sheet, at) => (
              <button
                key={sheet.key}
                type="button"
                className="nb-tab"
                data-tone={at % 5}
                data-seen={at < index ? '' : undefined}
                aria-current={at === index ? 'true' : undefined}
                aria-label={sheet.label}
                title={sheet.label}
                onClick={() => goTo(at)}
              >
                <span>{sheet.tab}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>
      <footer className="nb-foot">
        <button type="button" className="pb-arrow" onClick={back} disabled={index === 0} aria-label="Ein Blatt zurück"><ArrowLeft aria-hidden /></button>
        <p className="nb-place" role="status">{sheets[index]?.label}</p>
        <button type="button" className="pb-arrow pb-arrow--next" onClick={next} disabled={atEnd && index === last} aria-label={atEnd ? 'Umblättern' : 'Weiter nach unten'}>
          {atEnd ? <ArrowRight aria-hidden /> : <ArrowDown aria-hidden />}
        </button>
      </footer>
    </>
  );
});

/* What lies beside the pad on a wide desk. */
const Pencil: React.FC = () => (
  <svg className="nb-prop nb-prop--pencil" viewBox="0 0 34 420" aria-hidden="true">
    <defs>
      <linearGradient id="nb-pencil" x2="1" y2="0"><stop offset="0" stopColor="#a8391f" /><stop offset=".33" stopColor="#c9543a" /><stop offset=".34" stopColor="#dd6b4d" /><stop offset=".66" stopColor="#d25d41" /><stop offset=".67" stopColor="#a43a22" /><stop offset="1" stopColor="#86290f" /></linearGradient>
      <linearGradient id="nb-ferrule" x2="1" y2="0"><stop offset="0" stopColor="#8b8a80" /><stop offset=".3" stopColor="#f3f1e6" /><stop offset=".7" stopColor="#b6b4a8" /><stop offset="1" stopColor="#6f6e65" /></linearGradient>
    </defs>
    <path d="M5 6q0-6 6-6h12q6 0 6 6v18H5z" fill="#e3a196" />
    <path d="M23 0q6 0 6 6v18h-7V0z" fill="#c67f73" />
    <path d="M4 22h26v26H4z" fill="url(#nb-ferrule)" />
    <path d="M4 28h26M4 34h26M4 40h26" stroke="#5e5d55" strokeOpacity=".5" />
    <path d="M4 48h26v300l-4 4-4-4-5 5-5-5-4 4-4-4z" fill="url(#nb-pencil)" />
    <path d="M4 348l4 4 4-4 5 5 5-5 4 4 4-4-10 46h-6z" fill="#ecc994" />
    <path d="M22 348l4 4 4-4-10 46h-2z" fill="#cda468" />
    <path d="M13.6 392h6.800L17 414z" fill="#34322d" />
    <path d="M14 70v96" stroke="#fff" strokeOpacity=".28" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const Loupe: React.FC = () => (
  <svg className="nb-prop nb-prop--loupe" viewBox="0 0 190 330" aria-hidden="true">
    <defs>
      <radialGradient id="nb-glass" cx=".36" cy=".3" r=".8"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".45" stopColor="#eaf6ee" stopOpacity=".14" /><stop offset="1" stopColor="#dff0e6" stopOpacity=".3" /></radialGradient>
      <linearGradient id="nb-brass" x2="1" y2="1"><stop offset="0" stopColor="#f6dd9c" /><stop offset=".5" stopColor="#b98a35" /><stop offset="1" stopColor="#7c5818" /></linearGradient>
      <linearGradient id="nb-handle" x2="1" y2="0"><stop offset="0" stopColor="#5a3318" /><stop offset=".35" stopColor="#a06a3b" /><stop offset="1" stopColor="#4a2711" /></linearGradient>
    </defs>
    <path d="M85 172h20v30H85z" fill="url(#nb-brass)" />
    <path d="M82 200h26l4 112q0 16-17 16t-17-16z" fill="url(#nb-handle)" />
    <circle cx="95" cy="92" r="78" fill="url(#nb-glass)" />
    <circle cx="95" cy="92" r="80" fill="none" stroke="url(#nb-brass)" strokeWidth="13" />
    <circle cx="95" cy="92" r="73" fill="none" stroke="#5f430f" strokeOpacity=".55" strokeWidth="1.5" />
    <path d="M44 66q14-30 44-36" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="6" strokeLinecap="round" />
  </svg>
);
