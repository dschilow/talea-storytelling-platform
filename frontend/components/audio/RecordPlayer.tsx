import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

import { clothFor } from '@/components/book/bookCloth';
import RevealImage from '@/components/common/RevealImage';
import { cn } from '@/lib/utils';
import './RecordPlayer.css';

/* The deck is drawn on a field of 400 × 340. The needle travels on a circle
   around the pivot of the arm; from its distance to the spindle follows where in
   the recording it stands, and the other way round. */
const SPINDLE = { x: 165, y: 170 };
const PIVOT = { x: 345, y: 62 };
const ARM = 190;
const OUTER = 137;
const INNER = 62;
const REST = 5;
const REACH = Math.hypot(PIVOT.x - SPINDLE.x, PIVOT.y - SPINDLE.y);
const TOWARDS_SPINDLE = (Math.atan2(SPINDLE.y - PIVOT.y, SPINDLE.x - PIVOT.x) * 180) / Math.PI;

/** Turn of the arm in degrees (0 = straight down) for a place in the recording. */
function armAngle(progress: number): number {
  const radius = OUTER - (OUTER - INNER) * progress;
  const between = Math.acos((REACH ** 2 + ARM ** 2 - radius ** 2) / (2 * REACH * ARM));
  return TOWARDS_SPINDLE - (between * 180) / Math.PI - 90;
}

/** The place in the recording for a turn of the arm; below 0 the needle is off the record. */
function placeAt(angle: number): number {
  const between = ((TOWARDS_SPINDLE - 90 - angle) * Math.PI) / 180;
  const radius = Math.sqrt(REACH ** 2 + ARM ** 2 - 2 * REACH * ARM * Math.cos(between));
  return (OUTER - radius) / (OUTER - INNER);
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** A turning record: it runs up to speed and coasts to a stop like a heavy platter. */
function useSpin(turning: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const spin = useRef<Animation | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof element.animate !== 'function' || reducedMotion()) return undefined;
    spin.current ??= element.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 3600, iterations: Infinity });
    const animation = spin.current;
    let frame = 0;
    let speed = animation.playState === 'running' ? animation.playbackRate : 0;
    const goal = turning ? 1 : 0;
    if (turning) animation.play();
    const step = () => {
      speed += (goal - speed) * (turning ? 0.05 : 0.035);
      if (Math.abs(goal - speed) < 0.012) speed = goal;
      if (speed === 0) { animation.pause(); return; }
      animation.playbackRate = speed;
      if (speed !== goal) frame = requestAnimationFrame(step);
    };
    if (turning || speed > 0) step();
    else animation.pause();
    return () => cancelAnimationFrame(frame);
  }, [turning]);
  useEffect(() => () => { spin.current?.cancel(); spin.current = null; }, []);
  return ref;
}

const Label: React.FC<{ coverUrl?: string | null }> = ({ coverUrl }) => (
  <span className="rec-label">{coverUrl ? <img src={coverUrl} alt="" draggable={false} /> : null}<i /></span>
);

/** The deck: record, arm, plinth. The arm can be picked up and set down elsewhere. */
export const RecordPlayer: React.FC<{
  coverUrl?: string | null;
  isPlaying: boolean;
  isLoading?: boolean;
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
  formatTime: (value: number) => string;
}> = ({ coverUrl, isPlaying, isLoading, currentTime, duration, onSeek, formatTime }) => {
  const discRef = useSpin(isPlaying);
  const deckRef = useRef<HTMLDivElement>(null);
  /** Turn of the arm while a hand holds it. */
  const [held, setHeld] = useState<number | null>(null);
  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const onRecord = isPlaying || progress > 0.001;
  const angle = held ?? (onRecord ? armAngle(progress) : REST);
  const heldPlace = held === null ? null : Math.min(1, Math.max(0, placeAt(held)));

  const angleOf = (event: React.PointerEvent): number => {
    const box = deckRef.current!.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 400 - PIVOT.x;
    const y = ((event.clientY - box.top) / box.height) * 340 - PIVOT.y;
    return Math.min(armAngle(1), Math.max(REST, (Math.atan2(-x, y) * 180) / Math.PI));
  };

  return (
    <div ref={deckRef} className="rec-deck" data-lifted={held !== null || !isPlaying ? '' : undefined}>
      <span aria-hidden className="rec-mat" />
      <div ref={discRef} aria-hidden className="rec-disc"><Label coverUrl={coverUrl} /></div>
      <span aria-hidden className="rec-shine" />
      {isLoading ? <Loader2 className="rec-loading motion-safe:animate-spin" aria-hidden /> : null}
      <svg className="rec-arm-field" viewBox="0 0 400 340" aria-hidden="true">
        <defs>
          <linearGradient id="rec-tube" x2="1" y2="0"><stop offset="0" stopColor="#8d8a80" /><stop offset=".35" stopColor="#fbfaf4" /><stop offset="1" stopColor="#77746a" /></linearGradient>
          <radialGradient id="rec-base" cx=".38" cy=".32" r=".8"><stop offset="0" stopColor="#fdfcf6" /><stop offset=".55" stopColor="#bdb9ac" /><stop offset="1" stopColor="#6f6b60" /></radialGradient>
        </defs>
        <circle cx={PIVOT.x} cy={PIVOT.y} r="30" fill="#2b1a10" fillOpacity=".26" transform="translate(3 5)" />
        <circle cx={PIVOT.x} cy={PIVOT.y} r="29" fill="url(#rec-base)" />
        <circle cx={PIVOT.x} cy={PIVOT.y} r="20" fill="#3a332b" />
        <g className={cn('rec-arm', held !== null && 'rec-arm--held')} style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${PIVOT.x}px ${PIVOT.y}px` }}>
          <g className="rec-arm-shadow" fill="none" stroke="#1d0f06">
            <path d={`M${PIVOT.x} ${PIVOT.y - 34}V${PIVOT.y + 150}l-5 28`} strokeWidth="8" strokeLinecap="round" />
          </g>
          <g className="rec-arm-body">
            <rect x={PIVOT.x - 13} y={PIVOT.y - 47} width="26" height="26" rx="6" fill="url(#rec-tube)" />
            <rect x={PIVOT.x - 13} y={PIVOT.y - 47} width="26" height="26" rx="6" fill="#241b14" fillOpacity=".55" />
            <path d={`M${PIVOT.x} ${PIVOT.y - 24}V${PIVOT.y + 154}`} stroke="url(#rec-tube)" strokeWidth="7" strokeLinecap="round" />
            <path d={`M${PIVOT.x - 1.2} ${PIVOT.y - 18}V${PIVOT.y + 150}`} stroke="#fff" strokeOpacity=".75" strokeWidth="1.4" />
            <path d={`M${PIVOT.x} ${PIVOT.y + 150}l-4 14`} stroke="#8d8a80" strokeWidth="7" strokeLinecap="round" />
            <path d={`M${PIVOT.x - 12} ${PIVOT.y + 160}l15 3-4 29q-1 5-6 4l-6-1q-5-1-4-6z`} fill="#b3402a" />
            <path d={`M${PIVOT.x - 12} ${PIVOT.y + 160}l5 1-5 33-2-.4q-3-1-2-5z`} fill="#fff" fillOpacity=".24" />
            <circle cx={PIVOT.x} cy={PIVOT.y} r="11" fill="url(#rec-base)" />
            <circle cx={PIVOT.x} cy={PIVOT.y} r="3.5" fill="#57524a" />
          </g>
          <path
            className="rec-arm-grip"
            d={`M${PIVOT.x} ${PIVOT.y + 40}V${PIVOT.y + ARM}`}
            onPointerDown={(event) => {
              if (!duration || isLoading) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              event.preventDefault();
              setHeld(angleOf(event));
            }}
            onPointerMove={(event) => { if (held !== null) setHeld(angleOf(event)); }}
            onPointerUp={() => {
              if (held === null) return;
              onSeek(Math.min(duration - 0.5, (heldPlace ?? 0) * duration));
              setHeld(null);
            }}
            onPointerCancel={() => setHeld(null)}
          />
        </g>
      </svg>
      {heldPlace !== null ? <span className="rec-held">{formatTime(heldPlace * duration)}</span> : null}
    </div>
  );
};

/** A record looking out of its printed sleeve. */
export const RecordSleeve: React.FC<{
  /** The doku or story: it decides on the cloth of the sleeve and the label. */
  id: string;
  coverUrl?: string | null;
  title: string;
  badge?: React.ReactNode;
  loading?: 'eager' | 'lazy';
  className?: string;
}> = ({ id, coverUrl, title, badge, loading, className }) => (
  <span className={cn('rec-cover', className)} data-cloth={clothFor(id)}>
    <span aria-hidden className="rec-cover-disc"><span className="rec-disc"><Label coverUrl={null} /></span><span className="rec-shine" /></span>
    <span data-open-from className="rec-cover-front">{coverUrl ? <RevealImage src={coverUrl} alt="" loading={loading} draggable={false} /> : <strong>{title}</strong>}</span>
    {badge ? <span className="rec-cover-badge">{badge}</span> : null}
  </span>
);

/** The same record, small enough for the player bar. */
export const MiniRecord: React.FC<{ coverUrl?: string | null; isPlaying: boolean; className?: string }> = ({ coverUrl, isPlaying, className }) => {
  const discRef = useSpin(isPlaying);
  return <span aria-hidden className={cn('rec-mini', className)}><span ref={discRef as React.Ref<HTMLSpanElement>} className="rec-disc"><Label coverUrl={coverUrl} /></span><span className="rec-shine" /></span>;
};
