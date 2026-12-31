import React, { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Image as ImageIcon, Paintbrush } from 'lucide-react';

import { cn } from '@/lib/utils';
import { feelPaper, playPaper } from '@/utils/paperSound';
import { canUseDropCap } from '@/screens/Story/reader/readerText';
import {
  bindBook,
  metricsFor,
  pageOfAnchor,
  pageOfSection,
  setSection,
  type BookFigure,
  type BookPage,
  type BookSection,
  type MeasuredBlock,
  type PageAnchor,
  type PageMetrics,
  type TextPage,
} from './typeset';
import { TurningLeaf } from './turningLeaf';
import './PagedBook.css';

export interface PagedBookHandle {
  goToSection: (section: number) => void;
  goToAnchor: (anchor: PageAnchor) => void;
}

export interface BookPlace {
  /** Chapter of the last visible text page; null on the title and closing pages. */
  section: number | null;
  anchor: PageAnchor | null;
  /** 0 on the title page, 1 on the last one. */
  progress: number;
  atEnd: boolean;
  label: string;
}

interface PagedBookProps {
  title: string;
  sections: BookSection[];
  language?: string;
  scale: number;
  figureAspect?: number;
  cover: React.ReactNode;
  opening: React.ReactNode;
  ending: React.ReactNode;
  unit: string;
  onPlace: (place: BookPlace) => void;
  onOpenImage: (src: string, alt: string) => void;
  /** First page number of every chapter, for the table of contents. */
  onBound?: (folios: number[]) => void;
}

interface Bound {
  metrics: PageMetrics;
  pages: BookPage[];
  /** False until the chapters are set: then only the title spread exists. */
  ready: boolean;
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const easeTurn = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * A book that is really turned: two facing pages on a wide screen, one page on
 * a phone. The sheet bends, follows the finger, and falls back when it is let
 * go too early. Everything on the pages stays real, selectable HTML.
 */
export const PagedBook = forwardRef<PagedBookHandle, PagedBookProps>(function PagedBook(
  { title, sections, language, scale, figureAspect = 1, cover, opening, ending, unit, onPlace, onOpenImage, onBound },
  ref,
) {
  const stageRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const castLeftRef = useRef<HTMLDivElement>(null);
  const castRightRef = useRef<HTMLDivElement>(null);
  const faces = useRef(new Map<number, HTMLElement>());

  const [stage, setStage] = useState<{ w: number; h: number } | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [bound, setBound] = useState<Bound | null>(null);
  const [spread, setSpread] = useState(0);
  const [target, setTarget] = useState<number | null>(null);

  const metrics = useMemo(() => (stage ? metricsFor(stage.w, stage.h, scale, figureAspect) : null), [stage, scale, figureAspect]);
  const boundRef = useRef<Bound | null>(null);
  const spreadRef = useRef(0);
  const placeRef = useRef<PageAnchor | null>(null);

  /* ── Space and fonts ── */
  useLayoutEffect(() => {
    const element = stageRef.current;
    if (!element) return undefined;
    const read = () => {
      const w = element.clientWidth;
      const h = element.clientHeight;
      if (w > 0 && h > 0) setStage((old) => (old && old.w === w && old.h === h ? old : { w, h }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let alive = true;
    const done = () => alive && setFontsReady(true);
    // Page breaks depend on the real letters; a blocked font must not keep the book shut.
    const timer = window.setTimeout(done, 1800);
    Promise.all([document.fonts?.load("400 18px 'Literata'"), document.fonts?.load("400 34px 'Young Serif'"), document.fonts?.load("700 15px 'Manrope'")])
      .catch(() => undefined)
      .then(done);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, []);

  /* ── Setting the pages ── */
  useLayoutEffect(() => {
    if (!metrics) return;
    const box = measureRef.current;
    const titleOnly = !fontsReady || !box || sections.length === 0;
    const chapters = titleOnly
      ? []
      : sections.map((section, index) => {
          const column = box!.children[index] as HTMLElement | undefined;
          const measured: MeasuredBlock[] = Array.from(column?.children ?? []).map((node, block) => {
            const height = (node as HTMLElement).getBoundingClientRect().height;
            const text = block > 0 && block <= section.paragraphs.length;
            return {
              rows: Math.max(1, text ? Math.round(height / metrics.lh) : Math.ceil(height / metrics.lh - 0.05)),
              breaks: text,
              keep: block === 1 && canUseDropCap(section.paragraphs[0]) ? 3 : 2,
            };
          });
          return setSection(section, index, measured, metrics);
        });
    const pages = titleOnly ? bindBook([], metrics.double).filter((page) => page.kind === 'cover' || page.kind === 'title') : bindBook(chapters, metrics.double);
    const next: Bound = { metrics, pages, ready: !titleOnly };
    const previous = boundRef.current;
    boundRef.current = next;
    abandonTurn();
    setTarget(null);
    setBound(next);

    // Same words after a change of size, orientation or font: find them again.
    let page = 0;
    if (previous) {
      const first = previous.pages[firstPage(spreadRef.current, previous.metrics.double)];
      if (first?.kind === 'ending' || first?.kind === 'endpaper') page = pages.findIndex((entry) => entry.kind === 'ending');
      else if (placeRef.current) page = pageOfAnchor(pages, placeRef.current);
    }
    const nextSpread = Math.max(0, metrics.double ? Math.floor(Math.max(0, page) / 2) : page);
    spreadRef.current = nextSpread;
    setSpread(nextSpread);
    if (!titleOnly) {
      onBound?.(sections.map((_, index) => (pages[pageOfSection(pages, index)] as TextPage | undefined)?.folio ?? 1));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metrics, sections, fontsReady]);

  const double = bound?.metrics.double ?? false;
  const spreads = bound ? Math.ceil(bound.pages.length / (double ? 2 : 1)) : 1;

  /* ── Where are we ── */
  useEffect(() => {
    if (!bound) return;
    const first = firstPage(spread, bound.metrics.double);
    const visible = bound.pages.slice(first, first + (bound.metrics.double ? 2 : 1));
    const texts = visible.filter((page): page is TextPage => page.kind === 'text');
    const last = texts[texts.length - 1];
    placeRef.current = texts[0]?.anchor ?? null;
    const atEnd = bound.ready && visible.some((page) => page.kind === 'ending');
    onPlace({
      section: last ? last.section : null,
      anchor: texts[0]?.anchor ?? null,
      progress: bound.ready ? spread / Math.max(1, spreads - 1) : 0,
      atEnd,
      label: last ? `${unit} ${last.section + 1}, Seite ${texts.map((page) => page.folio).join(' und ')}` : atEnd ? 'Ende' : 'Titelseite',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bound, spread]);

  /* ── What lies open ── */
  const setOpenPages = useCallback((pages: number[]) => {
    faces.current.forEach((element, index) => {
      if (pages.includes(index)) element.dataset.on = '';
      else delete element.dataset.on;
      element.inert = !pages.includes(index);
    });
  }, []);

  const pagesOf = (index: number, isDouble: boolean) => (isDouble ? [index * 2, index * 2 + 1] : [index]);

  useLayoutEffect(() => {
    if (!turn.current) setOpenPages(pagesOf(spread, double));
  });

  /* ── Turning ── */
  const turn = useRef<{ to: number; forward: boolean; leaves: TurningLeaf[]; progress: number; frame: number; settle: () => void } | null>(null);

  function abandonTurn() {
    const running = turn.current;
    if (!running) return;
    cancelAnimationFrame(running.frame);
    running.leaves.forEach((leaf) => leaf.remove());
    turn.current = null;
    shadows(0, 1, 0);
  }

  function shadows(progress: number, edge: number, strength: number) {
    const left = castLeftRef.current;
    const right = castRightRef.current;
    if (!left || !right) return;
    const lifted = Math.sin(Math.PI * Math.min(1, progress));
    right.style.opacity = String(strength * Math.min(1, lifted * 1.5) * (1 - progress * 0.55));
    right.style.transform = `scaleX(${Math.max(0.04, Math.min(1, Math.max(edge, 0) + 0.22)).toFixed(3)})`;
    left.style.opacity = String(strength * Math.max(0, Math.min(1, (progress - 0.35) * 2.2)) * Math.min(1, lifted * 1.7));
    left.style.transform = `scaleX(${Math.max(0.04, Math.min(1, Math.max(-edge, 0) + 0.18)).toFixed(3)})`;
  }

  const show = (progress: number) => {
    const running = turn.current;
    if (!running) return;
    running.progress = progress;
    running.leaves.forEach((leaf) => leaf.render(progress));
    shadows(progress, running.leaves[0].edge, 1);
  };

  /** Lifts the sheet between this spread and the next one. False when that page is not there. */
  const beginTurn = (to: number, blanks = 0): boolean => {
    const book = boundRef.current;
    const host = bookRef.current;
    if (!book || !host || to < 0 || to === spreadRef.current) return false;
    const from = spreadRef.current;
    const isDouble = book.metrics.double;
    const forward = to > from;
    const lower = forward ? from : to;
    const upper = forward ? to : from;
    const front = faces.current.get(isDouble ? lower * 2 + 1 : lower);
    const back = isDouble ? faces.current.get(upper * 2) : null;
    const under = faces.current.get(isDouble ? upper * 2 + 1 : upper);
    if (!front || !under || (isDouble && !back)) return false;
    const { pageW, pageH } = book.metrics;
    const leaves: TurningLeaf[] = [];
    if (blanks > 0) {
      // Leafing through: a few empty sheets between the page that goes and the one that comes.
      leaves.push(new TurningLeaf(pageW, pageH, forward ? front : null, forward ? null : back ?? null, 0));
      for (let i = 1; i <= blanks; i += 1) leaves.push(new TurningLeaf(pageW, pageH, null, null, forward ? i : -i));
      leaves.push(new TurningLeaf(pageW, pageH, forward ? null : front, forward ? back ?? null : null, forward ? blanks + 1 : -blanks - 1));
    } else {
      leaves.push(new TurningLeaf(pageW, pageH, front, back ?? null));
    }
    leaves.forEach((leaf) => host.append(leaf.el));
    setOpenPages(isDouble ? [lower * 2, upper * 2 + 1] : [upper]);
    turn.current = { to, forward, leaves, progress: forward ? 0 : 1, frame: 0, settle: () => undefined };
    show(forward ? 0 : 1);
    return true;
  };

  /** Puts the sheet down: on the new side, or back where it came from. */
  const endTurn = (done: boolean) => {
    const running = turn.current;
    if (!running) return;
    cancelAnimationFrame(running.frame);
    const landing = done ? running.to : spreadRef.current;
    const isDouble = boundRef.current?.metrics.double ?? false;
    setOpenPages(pagesOf(landing, isDouble));
    running.leaves.forEach((leaf) => leaf.remove());
    turn.current = null;
    shadows(0, 1, 0);
    setTarget(null);
    if (done) {
      spreadRef.current = landing;
      setSpread(landing);
    }
  };

  /** A tap or a key: one smooth turn. */
  const playTurn = (duration: number) => {
    const running = turn.current;
    if (!running) return;
    const { forward, leaves } = running;
    const stagger = leaves.length > 1 ? 95 : 0;
    const total = duration + stagger * (leaves.length - 1);
    const started = performance.now();
    const step = (now: number) => {
      const elapsed = now - started;
      leaves.forEach((leaf, index) => {
        const t = easeTurn(Math.min(1, Math.max(0, (elapsed - index * stagger) / duration)));
        leaf.render(forward ? t : 1 - t);
      });
      const t = Math.min(1, elapsed / total);
      const progress = forward ? easeTurn(t) : 1 - easeTurn(t);
      running.progress = progress;
      shadows(progress, leaves[0].edge, 1);
      if (elapsed >= total) endTurn(true);
      else running.frame = requestAnimationFrame(step);
    };
    running.frame = requestAnimationFrame(step);
  };

  /** The finger lets go: the sheet swings on with the speed it has. */
  const release = (done: boolean, velocity: number) => {
    const running = turn.current;
    if (!running) return;
    const goal = done === running.forward ? 1 : 0;
    let position = running.progress;
    let speed = velocity;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      for (let i = 0; i < 4; i += 1) {
        const h = dt / 4;
        speed += (-90 * (position - goal) - 17 * speed) * h;
        position += speed * h;
      }
      const arrived = goal === 1 ? position > 0.997 : position < 0.003;
      show(Math.min(1, Math.max(0, position)));
      if (arrived) endTurn(done);
      else running.frame = requestAnimationFrame(step);
    };
    running.frame = requestAnimationFrame(step);
  };

  const lastTurnAt = useRef(0);
  const goTo = useCallback((to: number) => {
    const book = boundRef.current;
    if (!book) return;
    const last = Math.ceil(book.pages.length / (book.metrics.double ? 2 : 1)) - 1;
    // Turning faster than the paper falls: the sheet in the air is already down.
    if (turn.current) endTurn(turn.current.leaves.length > 0);
    const goal = Math.min(last, Math.max(0, to));
    if (goal === spreadRef.current) return;
    playPaper('turn');
    feelPaper();
    if (reducedMotion()) {
      spreadRef.current = goal;
      setSpread(goal);
      return;
    }
    setTarget(goal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The wanted pages are in the document now: lift the sheet.
  useLayoutEffect(() => {
    if (target === null || turn.current) return;
    const distance = Math.abs(target - spreadRef.current);
    if (!beginTurn(target, Math.min(4, distance - 1))) {
      setTarget(null);
      if (distance > 0) {
        spreadRef.current = target;
        setSpread(target);
      }
      return;
    }
    const now = performance.now();
    const hurried = now - lastTurnAt.current < 700;
    lastTurnAt.current = now;
    playTurn(distance > 1 ? 560 : hurried ? 430 : 780);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  useEffect(() => () => abandonTurn(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const spreadOfPage = (page: number) => (boundRef.current?.metrics.double ? Math.floor(page / 2) : page);
  useImperativeHandle(ref, () => ({
    goToSection: (section) => {
      const page = boundRef.current ? pageOfSection(boundRef.current.pages, section) : -1;
      if (page >= 0) goTo(spreadOfPage(page));
    },
    goToAnchor: (anchor) => {
      const page = boundRef.current ? pageOfAnchor(boundRef.current.pages, anchor) : -1;
      if (page >= 0) goTo(spreadOfPage(page));
    },
  }));

  const next = useCallback(() => goTo(spreadRef.current + 1), [goTo]);
  const back = useCallback(() => goTo(spreadRef.current - 1), [goTo]);

  /* ── Keys and wheel ── */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const at = event.target as HTMLElement | null;
      if (at?.closest('input, textarea, select, [contenteditable="true"], [role="slider"]')) return;
      const onControl = Boolean(at?.closest('button, a'));
      if (event.key === 'ArrowRight' || event.key === 'PageDown' || (event.key === ' ' && !onControl)) next();
      else if (event.key === 'ArrowLeft' || event.key === 'PageUp') back();
      else if (event.key === 'Home') goTo(0);
      else if (event.key === 'End') goTo(Number.MAX_SAFE_INTEGER);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, back, goTo]);

  const wheel = useRef({ sum: 0, at: 0, locked: 0 });
  const onWheel = (event: React.WheelEvent) => {
    const scroller = (event.target as HTMLElement).closest<HTMLElement>('.pb-scroll');
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 2) {
      const room = event.deltaY > 0 ? scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop : scroller.scrollTop;
      if (room > 1) return;
    }
    const now = performance.now();
    const state = wheel.current;
    if (now - state.at > 220) state.sum = 0;
    state.at = now;
    if (now < state.locked) return;
    state.sum += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (Math.abs(state.sum) < 45) return;
    if (state.sum > 0) next();
    else back();
    state.sum = 0;
    state.locked = now + 620;
  };

  /* ── Finger and mouse ── */
  const drag = useRef<{ id: number; x: number; y: number; turning: boolean; dead: boolean; lastX: number; lastT: number; speed: number } | null>(null);
  const swallowClick = useRef(false);

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary) return;
    swallowClick.current = false;
    setPeek(null);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, turning: false, dead: false, lastX: event.clientX, lastT: event.timeStamp, speed: 0 };
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId || state.dead) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (!state.turning) {
      if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
      if (Math.abs(dy) > Math.abs(dx) || (event.target as HTMLElement).closest('input, textarea, select, [role="slider"]')) {
        state.dead = true;
        return;
      }
      if (reducedMotion()) {
        state.dead = true;
        swallowClick.current = true;
        if (dx < 0) next();
        else back();
        return;
      }
      if (turn.current) endTurn(true);
      const to = spreadRef.current + (dx < 0 ? 1 : -1);
      if (to >= spreads || !beginTurn(to)) {
        state.dead = true;
        return;
      }
      state.turning = true;
      state.x = event.clientX;
      swallowClick.current = true;
      stageRef.current?.setPointerCapture?.(event.pointerId);
      feelPaper();
    }
    const running = turn.current;
    if (!running) return;
    const dt = Math.max(1, event.timeStamp - state.lastT);
    state.speed = state.speed * 0.6 + ((event.clientX - state.lastX) / dt) * 0.4;
    state.lastX = event.clientX;
    state.lastT = event.timeStamp;
    const travel = ((event.clientX - state.x) / (boundRef.current?.metrics.pageW ?? 1)) * (double ? 1.15 : 1.3);
    const edge = running.forward ? 1 + Math.min(0, travel) : (double ? -1 : -0.35) + Math.max(0, travel);
    show(running.leaves[0].progressFor(Math.max(-1, Math.min(1, edge))));
  };

  const onPointerUp = (event: React.PointerEvent) => {
    const state = drag.current;
    drag.current = null;
    const running = turn.current;
    if (!state || state.id !== event.pointerId || !state.turning || !running) return;
    const along = running.forward ? -state.speed : state.speed;
    const covered = running.forward ? running.progress : 1 - running.progress;
    const done = event.type !== 'pointercancel' && (along > 0.25 || (covered > 0.42 && along > -0.2));
    if (done) playPaper('turn');
    release(done, ((running.forward ? 1 : -1) * along * 1000) / ((boundRef.current?.metrics.pageW ?? 400) * 2));
  };

  /** A tap on a page turns it; a tap on a picture or a button does what that says. */
  const onClick = (event: React.MouseEvent) => {
    if (swallowClick.current) {
      swallowClick.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if ((event.target as HTMLElement).closest('button, a, input, textarea, select, label, [data-no-turn]')) return;
    const box = bookRef.current?.getBoundingClientRect();
    if (!box) return;
    const at = (event.clientX - box.left) / box.width;
    if (at > (double ? 0.5 : 0.33)) next();
    else back();
  };

  /* ── The corner lifts when the pointer comes near, and once on its own as a hint ── */
  const [peek, setPeek] = useState<'next' | 'back' | null>(null);
  const onHover = (event: React.PointerEvent) => {
    if (event.pointerType !== 'mouse' || drag.current) return;
    const box = bookRef.current?.getBoundingClientRect();
    if (!box) return;
    const at = (event.clientX - box.left) / box.width;
    setPeek(at > 0.9 && at < 1.02 && spread < spreads - 1 ? 'next' : at < 0.1 && at > -0.02 && spread > 0 && double ? 'back' : null);
  };

  if (!bound || !metrics) {
    return <div ref={stageRef} className="pb-stage" aria-busy="true" />;
  }

  const m = bound.metrics;
  const mounted = new Set<number>();
  for (const index of [spread - 1, spread, spread + 1, ...(target !== null ? [target] : [])]) {
    for (const page of pagesOf(index, double)) if (page >= 0 && page < bound.pages.length) mounted.add(page);
  }
  const share = spreads > 1 ? spread / (spreads - 1) : 0;

  return (
    <>
      <div
        ref={stageRef}
        className={cn('pb-stage', double ? 'pb-stage--double' : 'pb-stage--single')}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={(event) => { onPointerMove(event); onHover(event); }}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setPeek(null)}
        onClickCapture={(event) => { if (swallowClick.current) onClick(event); }}
        onClick={onClick}
      >
        <div
          ref={bookRef}
          className="pb-book"
          style={{
            width: double ? m.pageW * 2 : m.pageW,
            height: m.pageH,
            '--pb-w': `${m.pageW}px`,
            '--pb-h': `${m.pageH}px`,
            '--pb-font': `${m.font}px`,
            '--pb-lh': `${m.lh}px`,
            '--pb-gutter': `${m.gutter}px`,
            '--pb-outer': `${m.outer}px`,
            '--pb-text': `${m.textW}px`,
            '--pb-spine': double ? `${m.pageW}px` : '0px',
          } as React.CSSProperties}
        >
          <span className="pb-boards" aria-hidden />
          <span className="pb-block pb-block--left" style={{ '--sheets': share } as React.CSSProperties} aria-hidden />
          <span className="pb-block pb-block--right" style={{ '--sheets': 1 - share } as React.CSSProperties} aria-hidden />
          {double ? <span className="pb-under pb-under--left" aria-hidden /> : null}
          <span className="pb-under pb-under--right" aria-hidden />
          {[...mounted].sort((a, b) => a - b).map((index) => (
            <PageFace
              key={keyOf(bound.pages[index], index)}
              index={index}
              page={bound.pages[index]}
              metrics={m}
              section={sectionOf(bound.pages[index], sections)}
              language={language}
              bookTitle={title}
              onOpenImage={onOpenImage}
              register={faces.current}
              content={contentOf(bound.pages[index], cover, opening, ending)}
              coverAbove={!double && bound.pages[index].kind === 'title' ? cover : null}
            />
          ))}
          <div ref={castLeftRef} className="pb-cast pb-cast--left" aria-hidden />
          <div ref={castRightRef} className="pb-cast pb-cast--right" aria-hidden />
          <span className={cn('pb-corner pb-corner--next', peek === 'next' && 'pb-corner--up')} aria-hidden />
          <span className={cn('pb-corner pb-corner--back', peek === 'back' && 'pb-corner--up')} aria-hidden />
        </div>
      </div>

      <BookFoot
        spread={spread}
        spreads={spreads}
        ready={bound.ready}
        pages={bound.pages}
        double={double}
        onNext={next}
        onBack={back}
        onJump={goTo}
      />

      {/* The composing stick: every chapter once at text width, only to be measured. */}
      <div
        ref={measureRef}
        className="pb-measure"
        aria-hidden
        lang={language || 'de'}
        style={{ width: m.textW, '--pb-font': `${m.font}px`, '--pb-lh': `${m.lh}px`, '--pb-w': `${m.pageW}px` } as React.CSSProperties}
      >
        {sections.map((section) => <Column key={section.key} section={section} from={0} to={Infinity} />)}
      </div>
    </>
  );
});

const firstPage = (spread: number, double: boolean) => (double ? spread * 2 : spread);
const keyOf = (page: BookPage, index: number) => (page.kind === 'text' ? `t${index}` : page.kind);
const sectionOf = (page: BookPage, sections: BookSection[]) => (page.kind === 'text' ? sections[page.section] : undefined);
const contentOf = (page: BookPage, cover: React.ReactNode, opening: React.ReactNode, ending: React.ReactNode) =>
  page.kind === 'cover' ? cover : page.kind === 'title' ? opening : page.kind === 'ending' ? ending : null;

/* ── One page ───────────────────────────────────────────────────────────── */

const PageFace: React.FC<{
  index: number;
  page: BookPage;
  metrics: PageMetrics;
  section?: BookSection;
  language?: string;
  bookTitle: string;
  onOpenImage: (src: string, alt: string) => void;
  register: Map<number, HTMLElement>;
  content: React.ReactNode;
  coverAbove: React.ReactNode;
}> = memo(({ index, page, metrics: m, section, language, bookTitle, onOpenImage, register, content, coverAbove }) => {
  const setElement = useCallback(
    (element: HTMLElement | null) => {
      if (element) register.set(index, element);
      else register.delete(index);
    },
    [index, register],
  );
  const side = m.double && index % 2 === 0 ? 'left' : 'right';
  return (
    <section ref={setElement} className={cn('pb-face', `pb-face--${side}`)} data-kind={page.kind}>
      {page.kind === 'text' && section ? (
        <>
          {page.items.map((item, itemIndex) =>
            item.type === 'figure' ? (
              <Plate key={item.figure.key} figure={item.figure} top={item.y} height={m.figureH} bleed={item.bleed} onOpen={onOpenImage} />
            ) : (
              <div
                key={itemIndex}
                className="pb-window"
                lang={language || 'de'}
                style={{ top: item.y, height: item.rows * m.lh }}
              >
                <Column section={section} from={item.from} to={item.to} skip={item.skip} headRows={item.head} />
              </div>
            ),
          )}
          {m.double && !page.opens && !page.items.some((item) => item.type === 'figure' && item.bleed) ? (
            <span className="pb-running" aria-hidden>{side === 'left' ? bookTitle : section.title || section.kicker}</span>
          ) : null}
          <span className="pb-folio">{page.folio}</span>
        </>
      ) : page.kind === 'endpaper' ? null : (
        <div className="pb-scroll">
          {coverAbove}
          {content}
        </div>
      )}
    </section>
  );
});
PageFace.displayName = 'PageFace';

/**
 * Blocks `from`…`to` of a chapter, the first `skip` lines cut off. `headRows` is
 * the heading's height on the line grid, known once it has been measured.
 */
const Column: React.FC<{ section: BookSection; from: number; to: number; skip?: number; headRows?: number }> = ({ section, from, to, skip = 0, headRows }) => {
  const blocks: React.ReactNode[] = [];
  const push = (index: number, node: (style: React.CSSProperties | undefined) => React.ReactNode) => {
    if (index >= from && index <= to) blocks.push(node(index === from && skip > 0 ? { marginTop: `calc(var(--pb-lh) * -${skip})` } : undefined));
  };
  push(0, () => (
    <header key="head" className="pb-head" style={headRows ? { height: `calc(var(--pb-lh) * ${headRows})` } : undefined}>
      <span className="pb-head-kicker">{section.kicker}</span>
      <h2 className={section.title ? 'pb-head-title' : 'rd-visually-hidden'}>{section.title || section.kicker}</h2>
    </header>
  ));
  section.paragraphs.forEach((text, index) =>
    push(index + 1, (style) => (
      <p key={index} className={cn('pb-par', index === 0 && canUseDropCap(text) && 'pb-par--cap', index === 0 && 'pb-par--first')} style={style}>{text}</p>
    )),
  );
  if (section.endNote) push(section.paragraphs.length + 1, () => <p key="note" className="pb-note">{section.endNote}</p>);
  return <div className="pb-column">{blocks}</div>;
};

const Plate: React.FC<{ figure: BookFigure; top: number; height: number; bleed: boolean; onOpen: (src: string, alt: string) => void }> = ({ figure, top, height, bleed, onOpen }) => {
  const [failed, setFailed] = useState(false);
  if (figure.pending || !figure.src || failed) {
    return (
      <div className="pb-plate pb-plate--empty" style={{ top, height }} aria-hidden>
        {failed ? <ImageIcon className="h-10 w-10 opacity-40" strokeWidth={1.2} /> : <><Paintbrush className="h-6 w-6" /><span>Bild wird gemalt …</span></>}
      </div>
    );
  }
  return (
    <button type="button" className={cn('pb-plate', bleed && 'pb-plate--bleed')} style={{ top, height }} onClick={() => onOpen(figure.src!, figure.alt)} aria-label={`${figure.alt} – vergrößern`}>
      <img src={figure.src} alt="" decoding="async" draggable={false} onError={() => setFailed(true)} />
    </button>
  );
};

/* ── Below the book: arrows and the ribbon that shows how far we are ─────── */

const BookFoot: React.FC<{
  spread: number;
  spreads: number;
  ready: boolean;
  pages: BookPage[];
  double: boolean;
  onNext: () => void;
  onBack: () => void;
  onJump: (spread: number) => void;
}> = ({ spread, spreads, ready, pages, double, onNext, onBack, onJump }) => {
  const last = Math.max(1, spreads - 1);
  const chapterStarts = useMemo(
    () => pages.flatMap((page, index) => (page.kind === 'text' && page.opens ? [double ? Math.floor(index / 2) : index] : [])),
    [pages, double],
  );
  const railRef = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const at = preview ?? spread;
  const spreadAt = (clientX: number) => {
    const box = railRef.current!.getBoundingClientRect();
    return Math.round(Math.min(1, Math.max(0, (clientX - box.left) / box.width)) * last);
  };
  return (
    <nav className="pb-foot" aria-label="Blättern" data-ready={ready || undefined}>
      <button type="button" className="pb-arrow pb-arrow--back" onClick={onBack} disabled={spread === 0} aria-label="Eine Seite zurück">
        <ArrowLeft aria-hidden />
      </button>
      <div
        ref={railRef}
        className="pb-rail"
        role="slider"
        tabIndex={ready ? 0 : -1}
        aria-label="Stelle im Buch"
        aria-valuemin={1}
        aria-valuemax={spreads}
        aria-valuenow={at + 1}
        style={{ '--at': at / last } as React.CSSProperties}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') { event.preventDefault(); onNext(); }
          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') { event.preventDefault(); onBack(); }
        }}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setPreview(spreadAt(event.clientX)); }}
        onPointerMove={(event) => { if (preview !== null) setPreview(spreadAt(event.clientX)); }}
        onPointerUp={(event) => { if (preview !== null) { onJump(spreadAt(event.clientX)); setPreview(null); } }}
        onPointerCancel={() => setPreview(null)}
      >
        <span className="pb-rail-line" />
        {chapterStarts.map((start) => <i key={start} className="pb-rail-tick" data-read={start <= at || undefined} style={{ left: `${(start / last) * 100}%` }} />)}
        <span className="pb-rail-ribbon" />
      </div>
      <button type="button" className="pb-arrow pb-arrow--next" onClick={onNext} disabled={!ready || spread >= spreads - 1} aria-label="Umblättern">
        <ArrowRight aria-hidden />
      </button>
    </nav>
  );
};
