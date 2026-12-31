import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import { useCutout } from '../popup/useCutout';
import { PaperDoll } from './PaperDoll';
import { GROUND, isPerson, measure, proportions, rodY, type DollLook } from './dollLook';
import './studio.css';

interface DollStageProps {
  look: DollLook;
  name?: string;
  /** `head` steps closer, for hair, eyes and glasses. */
  focus?: 'full' | 'head';
  /** The painted avatar; it takes the place of the paper figure. */
  pictureUrl?: string;
  painting?: boolean;
  className?: string;
}

const MARKS = Array.from({ length: 18 }, (_, i) => 50 + i * 10);

/** The folding rule beside the figure: its slider shows the height that was chosen. */
const Rod: React.FC<{ height: number }> = ({ height }) => (
  <g>
    <rect x={34} y={rodY(220) - 10} width={24} height={GROUND - rodY(220) + 10} rx={3} fill="#e5b45a" />
    <rect x={34} y={rodY(220) - 10} width={5} height={GROUND - rodY(220) + 10} rx={2} fill="#ffffff55" />
    {MARKS.map((cm) => {
      const y = rodY(cm);
      const full = cm % 50 === 0;
      return (
        <g key={cm}>
          <path d={`M58 ${y}h${full ? -14 : -8}`} stroke="#5b3a1d" strokeWidth={full ? 1.8 : 1.1} />
          {full ? <text x={30} y={y + 4} textAnchor="end" className="studio-rod-text">{cm}</text> : null}
        </g>
      );
    })}
    <motion.g initial={false} animate={{ y: rodY(height) }} transition={{ type: 'spring', stiffness: 210, damping: 20 }}>
      <path d="M31-6h38l9 6-9 6H31Z" fill="#b8452a" />
      <path d="M78 0h34" stroke="#b8452a" strokeWidth={1.4} strokeDasharray="4 4" />
    </motion.g>
  </g>
);

const Workbench: React.FC = () => (
  <g>
    <path d="M-700 420H1020V600H-700Z" fill="url(#studio-oak)" />
    <path d="M-700 420H1020V424H-700Z" fill="#ffe9c5" opacity={0.55} />
    {/* The jar with the brushes. */}
    <g>
      <ellipse cx={271} cy={441} rx={22} ry={4.5} fill="#2a1508" opacity={0.3} />
      <path d="M262 402 252 338M271 400l3-76M279 402l14-58" stroke="#c98d4f" strokeWidth={4} strokeLinecap="round" />
      <path d="M248 340q-4-14 3-24 8 8 6 22Z" fill="#b8452a" /><path d="M269 326q-1-16 6-24 7 9 5 24Z" fill="#2b6472" /><path d="M289 346q2-15 11-20 3 12-3 23Z" fill="#e0a63c" />
      <path d="M253 396h36l-3 43q-15 5-30 0Z" fill="#fbf1df" /><path d="M253.600 406h34.800l-.8 11h-33.200Z" fill="#2b6472" />
    </g>
    {/* What fell off while cutting. */}
    <g opacity={0.95}>
      <path d="M92 446l13-7 5 9Z" fill="#b8452a" /><path d="M116 452l9-3 2 7-10 1Z" fill="#e0a63c" /><path d="M210 449l12-4 3 6-9 4Z" fill="#66782f" /><path d="M226 456l7-5 6 6Z" fill="#2b6472" />
    </g>
  </g>
);

/** The workbench of the craft studio: the figure stands on it and changes with every choice. */
export const DollStage: React.FC<DollStageProps> = ({ look, name, focus = 'full', pictureUrl, painting = false, className }) => {
  const reduced = Boolean(useReducedMotion());
  const cut = useCutout(pictureUrl, { size: 720 });
  const { cx, r, headY } = measure(proportions(look), isPerson(look.characterType));
  const ready = Boolean(pictureUrl) && cut !== undefined;
  const near = focus === 'head' && !ready;
  const view = near ? `${cx - r * 2.3} ${headY - r * 1.95} ${r * 4.6} ${r * 4.1}` : '0 14 320 448';

  return (
    <div className={`studio-stage ${className ?? ''}`} data-cloth="raw" data-painting={painting ? '' : undefined}>
      <motion.svg className="studio-scene" initial={false} animate={{ viewBox: view }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 130, damping: 21 }} preserveAspectRatio="xMidYMax meet" aria-hidden>
        <defs><pattern id="studio-oak" width="420" height="420" patternUnits="userSpaceOnUse" y="420"><image href="/textures/book/oak.webp" width="420" height="420" preserveAspectRatio="xMidYMid slice" /></pattern></defs>
        <Workbench />
        {look.characterType === 'human' && !ready ? <Rod height={look.height} /> : null}
        <AnimatePresence>
          {ready ? null : (
            <motion.g key="doll" exit={{ scaleY: 0.02, opacity: 0 }} transition={{ duration: 0.4, ease: [0.5, 0, 0.8, 0.4] }} style={{ originY: '100%' }}>
              <g className={painting ? 'studio-wait' : undefined}><PaperDoll bare look={look} /></g>
            </motion.g>
          )}
        </AnimatePresence>
      </motion.svg>

      {ready ? (
        <motion.div key={pictureUrl} className="studio-picture" data-framed={cut ? undefined : ''} initial={{ rotateX: -86, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 120, damping: 11, delay: 0.3 }}>
          <img src={cut?.url ?? pictureUrl} alt={name ? `Avatar ${name}` : 'Dein Avatar'} />
        </motion.div>
      ) : null}

      {painting ? (
        <svg viewBox="0 0 60 120" className="studio-brush" aria-hidden><path d="M27 0h7v66h-7Z" fill="#c98d4f" /><path d="M25 62h11v13H25Z" fill="#8f8a80" /><path d="M24 75h13q4 22-6 40-11-18-7-40Z" fill="#b8452a" /></svg>
      ) : null}
      {name ? <motion.p key="name" className="studio-name" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>{name}</motion.p> : null}
    </div>
  );
};
