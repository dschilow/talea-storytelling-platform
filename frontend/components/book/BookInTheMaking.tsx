import React, { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

import type { BookCloth } from './bookCloth';
import './BookInTheMaking.css';

/** One-line drawings: a single stroke each, so the pencil can follow it (viewBox 0 0 200 200). */
type LineDrawing = { path: string; dots?: Array<[number, number]> };

const STORY_DRAWINGS: LineDrawing[] = [
  // fish
  { path: 'M36 104 C62 58 122 56 150 98 L182 70 C172 92 172 114 184 138 L150 98 C124 150 62 152 36 104', dots: [[72, 92]] },
  // sailing boat
  { path: 'M100 132 L100 38 C138 58 154 90 156 118 L100 118 L100 132 L170 132 C152 164 48 164 30 132 L100 132' },
  // castle
  {
    path: 'M35 158 L35 88 L29 88 L29 70 L41 70 L41 79 L53 79 L53 70 L65 70 L65 88 L60 88 L60 112 L80 112 L80 64 L100 32 L120 64 L120 112 L140 112 L140 88 L135 88 L135 70 L147 70 L147 79 L159 79 L159 70 L171 70 L171 88 L165 88 L165 158 L116 158 L116 138 C116 118 84 118 84 138 L84 158 L35 158',
    dots: [[100, 82]],
  },
  // cat
  { path: 'M58 160 C38 126 46 96 60 86 L55 46 L82 68 C94 64 108 64 120 68 L147 46 L142 86 C158 98 160 130 144 160 C186 158 186 112 160 104 C186 112 186 158 144 160 L58 160', dots: [[84, 100], [118, 100]] },
  // snail
  { path: 'M24 150 C40 126 34 98 26 74 C44 82 56 96 60 118 C62 74 138 58 152 104 C160 142 104 154 96 122 C92 100 124 94 126 114 C126 124 114 126 112 118 C114 126 126 124 126 114 C124 94 92 100 96 122 C104 146 142 148 150 124 C154 140 168 148 184 150 L24 150' },
];

const DOKU_DRAWINGS: LineDrawing[] = [
  // rocket
  { path: 'M100 28 C126 54 130 90 122 124 L146 152 L116 144 L100 168 L84 144 L54 152 L78 124 C70 90 74 54 100 28', dots: [[100, 84]] },
  // light bulb
  { path: 'M84 152 L116 152 L116 128 C150 108 148 44 100 44 C52 44 50 108 84 128 L84 152' },
  STORY_DRAWINGS[0],
  // planet with its ring
  { path: 'M60 100 C60 46 140 46 140 100 C140 154 60 154 60 100 C14 128 38 150 100 114 C176 72 178 50 138 82' },
];

/** Long enough to write a page, draw a picture and look at it for a moment. */
const PAGE_MS = 9000;

const Lines: React.FC = () => (
  <span className="mk-lines">{[96, 88, 93, 61, 0, 90, 97, 82, 44].map((width, index) => <i key={index} style={{ width: `${width}%`, '--i': index } as React.CSSProperties} />)}</span>
);

const Drawing: React.FC<{ drawing: LineDrawing; live?: boolean }> = ({ drawing, live }) => {
  return (
    <span className="mk-drawing" data-live={live || undefined}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path d={drawing.path} pathLength={1} />
        {drawing.dots?.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4" />)}
        {live ? (
          <g className="mk-pencil" style={{ offsetPath: `path("${drawing.path}")` }}>
            {/* The tip is the origin; the pencil leans to the right like in a right hand. */}
            <g transform="rotate(38)">
              <polygon points="0,0 -5,-15 5,-15" fill="#f1d9b0" />
              <polygon points="0,0 -1.8,-5.4 1.8,-5.4" fill="#3e281f" />
              <rect x="-5" y="-66" width="10" height="51" fill="var(--cloth)" />
              <rect x="-1.7" y="-66" width="3.4" height="51" fill="#fff" opacity="0.22" />
              <rect x="-5" y="-72" width="10" height="6" fill="#cdb79a" />
              <rect x="-5" y="-81" width="10" height="9" rx="3" fill="#c96a5a" />
            </g>
          </g>
        ) : null}
      </svg>
    </span>
  );
};

/**
 * The wait for a story as something to watch: a page fills with lines, a pencil
 * draws the picture, the leaf turns, the next page begins. It shows that work is
 * going on and makes no claim about how far it is.
 */
export const BookInTheMaking: React.FC<{ kind?: 'story' | 'doku'; cloth?: BookCloth; className?: string }> = ({ kind = 'story', cloth = kind === 'doku' ? 'moss' : 'petrol', className }) => {
  const drawings = kind === 'doku' ? DOKU_DRAWINGS : STORY_DRAWINGS;
  const reduceMotion = useReducedMotion();
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const timer = window.setInterval(() => setPage((current) => current + 1), PAGE_MS);
    return () => window.clearInterval(timer);
  }, [reduceMotion]);

  return (
    <div className={`mk ${className ?? ''}`} data-cloth={cloth} aria-hidden="true">
      <div className="mk-shadow" />
      <div className="mk-cover" />
      <div className="mk-block mk-block-left" />
      <div className="mk-block mk-block-right" />
      <div key={`left-${page}`} className="mk-page mk-left" data-write={!reduceMotion || undefined}><Lines /></div>
      <div key={`right-${page}`} className="mk-page mk-right"><Drawing drawing={drawings[page % drawings.length]} live={!reduceMotion} /></div>
      {page > 0 ? (
        <div key={`leaf-${page}`} className="mk-leaf">
          <div className="mk-leaf-front"><Drawing drawing={drawings[(page - 1) % drawings.length]} /></div>
          <div className="mk-leaf-back" />
        </div>
      ) : null}
    </div>
  );
};

export default BookInTheMaking;
