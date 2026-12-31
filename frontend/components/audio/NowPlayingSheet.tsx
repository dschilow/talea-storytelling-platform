import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useReducedMotion, type PanInfo } from 'framer-motion';
import { ChevronDown, ListMusic, Loader2, Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward, Square } from 'lucide-react';

import { useAudioPlayer } from '../../contexts/AudioPlayerContext';
import { clothFor } from '@/components/book/bookCloth';
import { cn } from '@/lib/utils';
import { playPaper, warmPaper } from '@/utils/paperSound';
import { RecordPlayer } from './RecordPlayer';

export const formatPlaybackTime = (value: number) => {
  if (!Number.isFinite(value) || value < 0) return '0:00';
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

/** "15" inside a circular arrow, like the skip buttons in Apple Podcasts. */
const SkipGlyph: React.FC<{ direction: 'back' | 'forward' }> = ({ direction }) => {
  const Icon = direction === 'back' ? RotateCcw : RotateCw;
  return (
    <span className="relative inline-flex h-9 w-9 items-center justify-center">
      <Icon className="h-9 w-9" strokeWidth={1.6} aria-hidden />
      <span className="absolute pt-0.5 text-[11px] font-bold" aria-hidden>
        15
      </span>
    </span>
  );
};

/**
 * The record player. The cover is the label of the record, the arm stands
 * where the recording is and can be set down elsewhere, the room is lined with
 * the record's own cloth. A bottom sheet on phones (swipe down to close), a wide
 * card on desktop with the deck on the left.
 */
export const NowPlayingSheet: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const reduceMotion = useReducedMotion();
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  // Swipe-to-close starts only on the top bar, so the scrubber and the list stay usable.
  const dragControls = useDragControls();
  const {
    track,
    isPlaying,
    togglePlay,
    currentTime,
    duration,
    seek,
    isReady,
    close,
    playNext,
    playPrevious,
    playlist,
    currentIndex,
    isPlaylistActive,
    playFromPlaylist,
    togglePlaylistDrawer,
    waitingForConversion,
  } = useAudioPlayer();

  const currentItem = currentIndex >= 0 && currentIndex < playlist.length ? playlist[currentIndex] : null;
  const coverUrl = currentItem?.coverImageUrl || track?.coverImageUrl;
  const title = waitingForConversion && !track ? 'Audio wird vorbereitet' : currentItem?.title || track?.title || 'Talea';
  const subtitle = currentItem?.parentStoryTitle || currentItem?.parentDokuTitle || track?.description || 'Talea Audio';
  const showNavigation = isPlaylistActive && playlist.length > 1;
  const hasPrev = showNavigation && currentIndex > 0;
  const hasNext = showNavigation && currentIndex < playlist.length - 1;
  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const upNext = useMemo(
    () =>
      playlist
        .map((item, globalIndex) => ({ item, globalIndex }))
        .slice(currentIndex >= 0 ? currentIndex + 1 : 1)
        .filter(({ item }) => item.conversionStatus !== 'error')
        .slice(0, 3),
    [currentIndex, playlist],
  );

  useEffect(() => {
    if (!open) return;
    warmPaper('needle');
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !cardRef.current) return;
      // The keyboard stays in the player as long as it lies on top.
      const stops = [...cardRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')].filter((stop) => stop.offsetParent && getComputedStyle(stop).visibility !== 'hidden');
      const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === edge || !cardRef.current.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  // Nothing left to show (player closed elsewhere) → close the sheet too.
  const hasRecord = Boolean(track) || waitingForConversion;
  const hadRecord = useRef(hasRecord);
  useEffect(() => {
    if (open && hadRecord.current && !hasRecord) onClose();
    hadRecord.current = hasRecord;
  }, [open, hasRecord, onClose]);

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) onClose();
  };

  /** The needle goes down with a soft crackle, before the voice starts. */
  const onPlayKey = () => {
    if (!isPlaying) playPaper('needle');
    togglePlay();
  };

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[1250] flex items-end justify-center md:items-center md:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          role="dialog"
          aria-modal="true"
          aria-label="Wiedergabe"
        >
          <button type="button" className="absolute inset-0 bg-black/45 backdrop-blur-sm" data-talea-android-back onClick={onClose} aria-label="Wiedergabe schließen" />

          <motion.div
            ref={cardRef}
            className="rec-room relative flex h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] w-full flex-col overflow-hidden rounded-t-[1.6rem] shadow-2xl md:h-auto md:max-h-[90vh] md:w-[min(62rem,100%)] md:rounded-[1.6rem]"
            data-cloth={clothFor(currentItem?.trackId || track?.id || 'talea')}
            initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            drag={reduceMotion ? false : 'y'}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={handleDragEnd}
          >
            <div className="flex touch-none items-center justify-between px-4 pt-2" onPointerDown={(event) => dragControls.start(event)}>
              <button ref={closeRef} type="button" data-talea-android-back onClick={onClose} className="rec-key h-11 w-11" aria-label="Einklappen">
                <ChevronDown className="h-6 w-6" />
              </button>
              <span className="mx-auto h-1.5 w-10 rounded-full bg-[#fff7ec]/40 md:hidden" aria-hidden />
              <button
                type="button"
                onClick={() => {
                  onClose();
                  togglePlaylistDrawer();
                }}
                className="rec-key h-11 w-11"
                aria-label="Warteschlange"
              >
                <ListMusic className="h-5 w-5" />
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-3 md:grid md:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] md:items-center md:gap-11 md:px-11 md:pb-11 md:pt-2">
              <div className="mx-auto mt-auto w-full max-w-[27rem] shrink-0 pb-3 md:my-0 md:max-w-none">
                <RecordPlayer
                  coverUrl={coverUrl}
                  isPlaying={isPlaying}
                  isLoading={waitingForConversion && !track}
                  currentTime={currentTime}
                  duration={isReady ? duration || 0 : 0}
                  onSeek={(time) => { playPaper('needle'); seek(time); }}
                  formatTime={formatPlaybackTime}
                />
              </div>

              <div className="mb-auto mt-5 min-w-0 md:my-0">
                <h2 className="line-clamp-3 text-[clamp(1.55rem,1.2rem+1.6vw,2.3rem)] leading-[1.08] tracking-[-0.015em] [text-wrap:balance]" style={{ fontFamily: 'var(--talea-font-display)' }}>{title}</h2>
                <p className="mt-1.5 line-clamp-2 text-[16px] leading-snug opacity-85">{subtitle}</p>

                <div className="mt-4">
                  <div className="rec-scrub" style={{ '--at': progress } as React.CSSProperties}>
                    <i aria-hidden />
                    <input
                      type="range"
                      min={0}
                      max={duration || 0}
                      step={1}
                      value={currentTime}
                      onChange={(event) => seek(parseFloat(event.target.value))}
                      disabled={!isReady}
                      aria-label="Wiedergabeposition"
                      aria-valuetext={`${formatPlaybackTime(currentTime)} von ${formatPlaybackTime(duration || 0)}`}
                    />
                  </div>
                  <div className="flex justify-between text-[13px] font-semibold tabular-nums opacity-85">
                    <span>{formatPlaybackTime(currentTime)}</span>
                    <span>-{formatPlaybackTime(Math.max(0, (duration || 0) - currentTime))}</span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between">
                  <button type="button" onClick={playPrevious} disabled={!hasPrev} className={cn('rec-key h-12 w-12', !showNavigation && 'invisible')} aria-label="Vorheriger Titel">
                    <SkipBack className="h-6 w-6" fill="currentColor" />
                  </button>
                  <button type="button" onClick={() => seek(Math.max(0, (currentTime || 0) - 15))} className="rec-key h-14 w-14" aria-label="15 Sekunden zurück">
                    <SkipGlyph direction="back" />
                  </button>
                  <button type="button" onClick={onPlayKey} disabled={waitingForConversion && !track} className="rec-key rec-key--play h-[4.6rem] w-[4.6rem]" aria-label={isPlaying ? 'Pause' : 'Abspielen'}>
                    {waitingForConversion && !track ? (
                      <Loader2 className="h-7 w-7 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="h-8 w-8" fill="currentColor" />
                    ) : (
                      <Play className="ml-1 h-8 w-8" fill="currentColor" />
                    )}
                  </button>
                  <button type="button" onClick={() => seek((currentTime || 0) + 15)} className="rec-key h-14 w-14" aria-label="15 Sekunden vor">
                    <SkipGlyph direction="forward" />
                  </button>
                  <button type="button" onClick={playNext} disabled={!hasNext} className={cn('rec-key h-12 w-12', !showNavigation && 'invisible')} aria-label="Nächster Titel">
                    <SkipForward className="h-6 w-6" fill="currentColor" />
                  </button>
                </div>

                {upNext.length > 0 ? (
                  <div className="mt-6">
                    <p className="text-[14px] font-semibold opacity-85">Als Nächstes</p>
                    <div className="mt-1.5">
                      {upNext.map(({ item, globalIndex }) => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={item.conversionStatus !== 'ready'}
                          onClick={() => playFromPlaylist(globalIndex)}
                          className="rec-row"
                          data-cloth={clothFor(item.trackId || item.id)}
                        >
                          <span aria-hidden className="rec-sleeve">
                            <span className="rec-disc" />
                            <span>{item.coverImageUrl ? <img src={item.coverImageUrl} alt="" /> : null}</span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-[16px] font-semibold leading-snug">{item.title}</span>
                            {item.parentStoryTitle || item.parentDokuTitle ? <span className="block truncate text-[14px] opacity-80">{item.parentStoryTitle || item.parentDokuTitle}</span> : null}
                          </span>
                          {item.conversionStatus !== 'ready' ? <Loader2 className="h-4 w-4 shrink-0 animate-spin opacity-70" aria-label="Wird vorbereitet" /> : null}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    close();
                  }}
                  className="rec-key rec-key--wide mx-auto mt-6 h-12 px-5 text-[15px] font-semibold md:mx-0 md:-ml-5"
                >
                  <Square className="h-4 w-4" fill="currentColor" />
                  Wiedergabe beenden
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
};
