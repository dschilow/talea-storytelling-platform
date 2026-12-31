/**
 * CheckPad.tsx - the pad next to the doku wizard. It fills in while you choose:
 * the picture of the topic world, the question in handwriting, ticks for the rest.
 */

import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import { TopicArt } from './TopicArt';
import './checkpad.css';

export interface CheckLine { label: string; value: string; done: boolean }

export const CheckLines: React.FC<{ lines: CheckLine[] }> = ({ lines }) => {
  const reduced = useReducedMotion();
  return (
    <ul className="check-lines">
      {lines.map((line) => (
        <li key={line.label} data-done={line.done || undefined}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <rect x="2.5" y="4" width="17" height="17" rx="3" fill="none" stroke="currentColor" strokeWidth="1.7" />
            {line.done ? <motion.path d="M6 12.5L10.5 17.5L21.5 3.5" fill="none" stroke="#b3472c" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4 }} /> : null}
          </svg>
          <span><b>{line.label}</b>{line.done ? line.value : ''}</span>
        </li>
      ))}
    </ul>
  );
};

export const CheckPad: React.FC<{ worldId: string; topic: string; lines: CheckLine[]; className?: string }> = ({ worldId, topic, lines, className }) => {
  const reduced = useReducedMotion();
  return (
    <aside className={['check-pad', className].filter(Boolean).join(' ')} aria-label="Dein Check-Zettel">
      <span aria-hidden className="check-rings" />
      <div className="check-photo">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={worldId} initial={reduced ? false : { opacity: 0, y: -26, rotate: -5 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }}>
            <TopicArt id={worldId} />
          </motion.div>
        </AnimatePresence>
      </div>
      <p className="check-topic" aria-live="polite">{topic || 'Was willst du wissen?'}</p>
      <CheckLines lines={lines} />
    </aside>
  );
};
