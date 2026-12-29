import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useClothBand } from '@/components/book/AreaHeader';
import { clothFor } from '@/components/book/bookCloth';
import { NavIcon } from '@/components/navigation/NavIcon';
import { DAYLIGHT, daypartFor } from '@/components/popup/daylight';
import { worldOf } from '@/components/popup/paperArt';
import type { PopupBook, PopupFigure, PopupSpread } from '@/components/popup/popupBook';
import { cn } from '@/lib/utils';
import { triggerHaptic } from '@/utils/haptics';
import type { Story } from '../../types/story';
import { genreLabel } from '../../utils/genreLabel';
import { HomeBook, bookmarkedStory, isReading, type HomeBookProps } from './HomeBook';
import './HomeHero.css';

const OPENED_KEY = 'talea.popup.opened';
const LOST_KEY = 'talea.popup.lost';

/** The cloths as colours for the bound book in the scene (styles/halbleinen.css holds the same values). */
const CLOTH_COLOR: Record<string, string> = {
  brick: '#b34a2d', petrol: '#1d5363', mustard: '#e2a02f', moss: '#566b2c', midnight: '#25315c', fir: '#2b6458', berry: '#9c3348', sky: '#3f7391',
};

const read = (key: string) => { try { return sessionStorage.getItem(key); } catch { return null; } };
const write = (key: string) => { try { sessionStorage.setItem(key, '1'); } catch { /* private mode */ } };

/** 3D needs WebGL 2 and a device that is not short of memory or data. Everything else gets the flat book. */
function canStandUp(): boolean {
  if (read(LOST_KEY)) return false;
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (device.connection?.saveData || (device.deviceMemory !== undefined && device.deviceMemory < 3)) return false;
  try {
    const probe = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: !import.meta.env.DEV });
    probe?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!probe;
  } catch { return false; }
}

interface HomeHeroProps extends HomeBookProps {
  avatars: Array<{ id: string; imageUrl?: string; avatarRole?: 'child' | 'companion' }>;
  isDark: boolean;
}

/** The child stands in every one of its stories, with those who were there. */
function figuresOf(story: Story | undefined, avatars: HomeHeroProps['avatars']): PopupFigure[] {
  const withPicture = avatars.filter((avatar) => avatar.imageUrl);
  const cast = new Set((story?.config?.avatars ?? []).map((entry) => entry.id));
  const rank = (avatar: HomeHeroProps['avatars'][number]) => (avatar.avatarRole === 'child' ? 0 : 1);
  const inStory = withPicture.filter((avatar) => cast.has(avatar.id));
  return (inStory.length ? inStory : withPicture)
    .slice()
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, inStory.length ? 3 : 2)
    .map((avatar) => ({ id: avatar.id, imageUrl: avatar.imageUrl as string }));
}

export const HomeHero: React.FC<HomeHeroProps> = (props) => {
  const [flat, setFlat] = useState(() => !canStandUp());
  const { avatars: _avatars, isDark: _isDark, ...flatProps } = props;
  if (flat) return <HomeBook {...flatProps} />;
  return <PopupHero {...props} onFail={() => { write(LOST_KEY); setFlat(true); }} />;
};

const PopupHero: React.FC<HomeHeroProps & { onFail: () => void }> = ({ greeting, name, dateLocale, stories, avatars, isDark, onRead, onNewStory, onFail }) => {
  const { t } = useTranslation();
  const reducedMotion = !!useReducedMotion();
  useClothBand();
  const rootRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<PopupBook | null>(null);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const part = isDark ? 'night' : daypartFor(new Date().getHours());
  const light = DAYLIGHT[part];

  const today = useMemo(() => new Intl.DateTimeFormat(dateLocale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()), [dateLocale]);
  const marked = bookmarkedStory(stories);
  const pages = useMemo(
    () => (marked ? [marked, ...stories.filter((story) => story.status === 'complete' && story.id !== marked.id).slice(0, 4)] : []),
    [marked, stories],
  );
  const current: Story | undefined = pages[index];
  const count = pages.length + 1;

  const spreads = useMemo<PopupSpread[]>(() => [
    ...pages.map((story) => ({
      key: story.id, world: worldOf(story.config?.genre), title: story.title, text: story.summary || story.description,
      imageUrl: story.coverImageUrl, figures: figuresOf(story, avatars),
    })),
    { key: 'blank', world: 'meadow' as const, title: t('homeScreen.book.blankTitle'), text: t('homeScreen.book.blankText'), figures: figuresOf(undefined, avatars).slice(0, 2) },
  ], [avatars, pages, t]);

  const failed = useRef(onFail);
  failed.current = onFail;

  // The scene lives outside of React: one canvas per set of stories and time of day.
  useEffect(() => {
    const stage = stageRef.current;
    const root = rootRef.current;
    const frame = frameRef.current;
    if (!stage || !root || !frame) return undefined;
    let book: PopupBook | null = null;
    let gone = false;
    const canvas = document.createElement('canvas');
    stage.append(canvas);

    const fit = () => {
      if (!book) return;
      const outer = root.getBoundingClientRect();
      const inner = frame.getBoundingClientRect();
      book.resize(outer.width, outer.height, { x: inner.left - outer.left, y: inner.top - outer.top, width: inner.width, height: inner.height });
    };
    const watchSize = new ResizeObserver(fit);
    const watchView = new IntersectionObserver(([entry]) => book?.setVisible(entry.isIntersecting && !document.hidden));
    const onHide = () => book?.setVisible(!document.hidden);
    const onScroll = () => book?.scrollTo(window.scrollY / Math.max(1, root.offsetHeight));

    void (async () => {
      const [{ PopupBook: Scene }] = await Promise.all([
        import('@/components/popup/popupBook'),
        ...['58px "Young Serif"', '31px Literata', '300 100px "Playwrite DE Grund"'].map((font) => document.fonts.load(font).catch(() => [])),
      ]);
      if (gone) return;
      book = new Scene(canvas, {
        cloth: CLOTH_COLOR[marked ? clothFor(marked.id) : 'brick'] ?? CLOTH_COLOR.brick,
        light, reducedMotion, spreads, steadyQuality: import.meta.env.DEV, owner: name, belongsTo: t('homeScreen.book.belongsTo'),
        startOpen: !!read(OPENED_KEY),
        onIndex: setIndex,
        onOpen: () => write(OPENED_KEY),
        onFirstFrame: () => setReady(true),
        onLost: () => { if (!gone) failed.current(); },
      });
      bookRef.current = book;
      if (import.meta.env.DEV) (window as unknown as { taleaBook?: PopupBook }).taleaBook = book;
      fit();
      watchSize.observe(root);
      watchSize.observe(frame);
      watchView.observe(root);
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('scroll', onScroll, { passive: true });
    })().catch(() => { if (!gone) failed.current(); });

    return () => {
      gone = true;
      watchSize.disconnect();
      watchView.disconnect();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('scroll', onScroll);
      book?.dispose();
      bookRef.current = null;
      canvas.remove();
      setReady(false);
      setIndex(0);
    };
  }, [light, marked, name, reducedMotion, spreads, t]);

  const turn = useCallback((direction: 1 | -1) => { triggerHaptic('tap'); bookRef.current?.turn(direction); }, []);
  const open = useCallback(async (story: Story) => {
    triggerHaptic('tap');
    // A slow device must not keep a child waiting for the flight.
    await Promise.race([bookRef.current?.flyIn(), new Promise((resolve) => { window.setTimeout(resolve, 1300); })]);
    onRead(story, rootRef.current);
  }, [onRead]);
  const act = () => { if (current) void open(current); else onNewStory(); };

  /* ── Hand on the book ─────────────────────────────────────────────────── */
  const drag = useRef<{ x: number; y: number; at: number; moved: boolean; last: number; speed: number } | null>(null);
  const place = (event: React.PointerEvent) => {
    const box = rootRef.current!.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * 2 - 1, y: 1 - ((event.clientY - box.top) / box.height) * 2, width: frameRef.current!.offsetWidth };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const { x, y, width } = place(event);
    const held = drag.current;
    if (event.pointerType === 'mouse' && !held) {
      bookRef.current?.point(x, y);
      event.currentTarget.style.cursor = bookRef.current?.hover(x, y) ? 'pointer' : 'grab';
    }
    if (!held) return;
    const travel = event.clientX - held.x;
    if (!held.moved && Math.abs(travel) > 9 && Math.abs(travel) > Math.abs(event.clientY - held.y)) held.moved = true;
    if (!held.moved) return;
    held.speed = (travel - held.last) / Math.max(1, event.timeStamp - held.at) * 10;
    held.last = travel;
    held.at = event.timeStamp;
    bookRef.current?.dragTo(travel / width);
  };
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, at: event.timeStamp, moved: false, last: 0, speed: 0 };
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    drag.current = null;
    if (!held) return;
    if (held.moved) { bookRef.current?.dragEnd(held.speed); return; }
    if (event.type === 'pointercancel') return;
    const { x, y } = place(event);
    const hit = bookRef.current?.tap(x, y);
    if (hit === 'figure') triggerHaptic('tap');
    if (hit === 'picture') act();
  };

  // A hero taller than the window has to scroll to its end before the shelf slides over it.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const pin = () => root.style.setProperty('--hero-top', `${Math.min(0, window.innerHeight - root.offsetHeight)}px`);
    const watch = new ResizeObserver(pin);
    watch.observe(root);
    window.addEventListener('resize', pin);
    return () => { watch.disconnect(); window.removeEventListener('resize', pin); };
  }, []);

  const progress = current && isReading(current) ? Math.min(99, Math.max(4, Math.round(current.profileState?.progressPct ?? 0))) : null;
  const label = !current
    ? null
    : index > 0
      ? genreLabel(current.config?.genre)
      : progress !== null
        ? t('homeScreen.book.bookmarkHere')
        : current.profileState?.completionState === 'completed' ? t('homeScreen.book.fromYourShelf') : t('homeScreen.book.freshlyPrinted');
  const enter = reducedMotion ? { duration: 0 } : { duration: 0.5, ease: [0.22, 0.9, 0.24, 1] as const };

  return (
    <section
      ref={rootRef}
      className="ph"
      data-part={part}
      data-ready={ready || undefined}
      aria-roledescription={t('homeScreen.book.region')}
      aria-label={t('homeScreen.book.region')}
      style={{ '--ph-ground': light.ground, '--ph-ink': light.ink, '--ph-ink-soft': light.inkSoft } as React.CSSProperties}
    >
      <div ref={stageRef} className="ph-stage" aria-hidden />
      <div className="ph-hand" aria-hidden onPointerMove={onPointerMove} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={() => bookRef.current?.point(0, 0)} />
      <div className="ph-grid">
        <header className="ph-greeting">
          <p className="ph-date">{today}</p>
          <h1>
            <span className="ph-line"><span>{greeting},</span></span>
            <span className="talea-hand talea-write ph-name">{name}</span>
          </h1>
        </header>
        <div ref={frameRef} className="ph-frame" />
        <div className="ph-story" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={current?.id ?? 'blank'} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: reducedMotion ? 0 : 0.16 } }} transition={enter}>
              {label ? <p className="ph-label">{label}</p> : null}
              <h2 className="ph-title">{current?.title ?? t('homeScreen.book.blankTitle')}</h2>
              {progress !== null ? (
                <p className="ph-progress">
                  <span aria-hidden className="ph-bar"><i style={{ width: `${progress}%` }} /></span>
                  {t('homeScreen.book.progress', { percent: progress })}
                </p>
              ) : null}
            </motion.div>
          </AnimatePresence>
          <div className="ph-keys">
            <button type="button" onClick={act} className="ph-key ph-key--main">
              <NavIcon name={current ? 'stories' : 'newStory'} active className="h-[22px] w-[22px]" />
              {!current ? t('homeScreen.newStory') : progress !== null ? t('homeScreen.book.continue') : t('homeScreen.book.read')}
            </button>
            {current ? (
              <button type="button" onClick={onNewStory} className="ph-key ph-key--quiet">
                <NavIcon name="newStory" active className="h-5 w-5" />
                {t('homeScreen.newStory')}
              </button>
            ) : null}
          </div>
        </div>
        {count > 1 ? (
          <nav className="ph-turn" aria-label={t('homeScreen.book.region')}>
            <button type="button" onClick={() => turn(-1)} disabled={index === 0} aria-label={t('homeScreen.book.previousPage')}><ArrowLeft aria-hidden /></button>
            <span aria-hidden className="ph-dots">{Array.from({ length: count }, (_, dot) => <i key={dot} className={cn(dot === index && 'is-here')} />)}</span>
            <button type="button" onClick={() => turn(1)} disabled={index === count - 1} aria-label={t('homeScreen.book.nextPage')}><ArrowRight aria-hidden /></button>
          </nav>
        ) : null}
      </div>
    </section>
  );
};

export default HomeHero;
