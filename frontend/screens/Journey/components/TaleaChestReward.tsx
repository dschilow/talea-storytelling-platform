import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import confetti from 'canvas-confetti';

import type { BookCloth } from '@/components/book/bookCloth';

type Rarity = 'common' | 'rare' | 'epic';

const PARCEL: Record<Rarity, { cloth: BookCloth; label: string }> = {
  common: { cloth: 'moss', label: 'Ein Fundstück' },
  rare: { cloth: 'petrol', label: 'Ein seltenes Fundstück' },
  epic: { cloth: 'mustard', label: 'Ein sagenhaftes Fundstück' },
};

/** A parcel at the end of a station: the lid lifts and shows what was found. */
const TaleaChestReward: React.FC<{ artifactId: string; rarity: Rarity; onClose: () => void }> = ({ artifactId, rarity, onClose }) => {
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(Boolean(reduceMotion));
  const name = artifactId.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  const parcel = PARCEL[rarity] ?? PARCEL.common;

  useEffect(() => {
    window.addEventListener('talea:android-back', onClose);
    return () => window.removeEventListener('talea:android-back', onClose);
  }, [onClose]);

  useEffect(() => {
    if (open) return undefined;
    const timer = window.setTimeout(() => setOpen(true), 1300);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (open && !reduceMotion) void confetti({ particleCount: 90, spread: 74, origin: { y: 0.5 }, colors: ['#b3402a', '#efb53f', '#4f6426', '#21566a', '#fffaf0'], disableForReducedMotion: true });
  }, [open, reduceMotion]);

  return (
    <div data-talea-android-back="event" role="dialog" aria-modal="true" aria-label={`${parcel.label}: ${name}`} className="map-veil !z-[1300] grid place-items-center p-6" data-cloth={parcel.cloth}>
      <div className="flex w-full max-w-sm flex-col items-center text-center text-[#fff8ea]">
        <motion.svg viewBox="0 0 240 230" className="w-52 overflow-visible" initial={reduceMotion ? false : { scale: 0.4, opacity: 0, rotate: -14 }} animate={open || reduceMotion ? { scale: 1, opacity: 1, rotate: 0 } : { scale: 1, opacity: 1, rotate: [0, -4, 4, -3, 0] }} transition={{ duration: 0.7, rotate: { delay: 0.6, duration: 0.55 } }} aria-hidden="true">
          <ellipse cx="120" cy="214" rx="96" ry="11" fill="#1d0f06" opacity=".45" />
          <path d="M36 104h168v96q0 8-8 8H44q-8 0-8-8z" fill="var(--cloth)" />
          <path d="M36 104h168v17H36z" fill="#1d0f06" opacity=".26" />
          <path d="M107 104h26v104h-26z" fill="#fff3d8" />
          <motion.g initial={false} animate={open ? { y: -74, x: 46, rotate: 24 } : { y: 0, x: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 170, damping: 15 }} style={{ transformOrigin: '204px 104px' }}>
            <path d="M26 74q0-6 6-6h176q6 0 6 6v32H26z" fill="var(--cloth)" />
            <path d="M26 74q0-6 6-6h176q6 0 6 6v3H26z" fill="#fff" opacity=".3" />
            <path d="M107 68h26v38h-26z" fill="#fff3d8" />
            <path d="M120 68C96 26 58 32 66 52c6 16 34 18 54 16 20 2 48 0 54-16 8-20-30-26-54 16z" fill="#fff3d8" stroke="#d6bf92" strokeWidth="2.5" />
            <circle cx="120" cy="66" r="10" fill="#f0dcae" />
          </motion.g>
        </motion.svg>
        <motion.div initial={false} animate={open ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }} transition={{ duration: 0.4, delay: open ? 0.25 : 0 }} inert={!open}>
          <p className="mt-5 text-[16px] font-semibold">{parcel.label}</p>
          <h2 className="mt-1 text-[2.1rem] leading-[1.05]" style={{ fontFamily: 'var(--talea-font-display)' }}>{name}</h2>
          <p className="mt-3 text-[16px] opacity-90">Es liegt jetzt in deiner Schatzkammer.</p>
          <button type="button" data-talea-android-back onClick={onClose} className="talea-key-paper mt-6 inline-flex min-h-13 items-center rounded-2xl px-8 py-3 text-[17px] font-bold">Super!</button>
        </motion.div>
      </div>
    </div>
  );
};

export default TaleaChestReward;
