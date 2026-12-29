import React, { useEffect, useRef, useState } from 'react';
import { UserRound } from 'lucide-react';

import { cn } from '@/lib/utils';
import { useCutout } from '@/components/popup/useCutout';

const hash = (text: string) => Array.from(text).reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);

const Tree: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M-4 34V-20c-17 3-29-8-28-22-13-9-11-29 3-34 2-19 25-28 39-16 17-4 31 12 25 27 12 11 6 31-9 33-3 9-13 14-22 12v54Z" />
);
const Fir: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-112 23-72H13l21 34H20l24 40H6v32H-6V2h-38l24-40h-14l21-34h-10Z" />
);
const Bloom: React.FC<{ x: number; y: number; s?: number }> = ({ x, y, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className="ps-petal" d="M0-13a6 6 0 0 1 9 5 6 6 0 0 1 3 10 6 6 0 0 1-8 7 6 6 0 0 1-8 0 6 6 0 0 1-8-7 6 6 0 0 1 3-10 6 6 0 0 1 9-5Z" />
    <circle className="ps-eye" r="3.4" />
  </g>
);

const BACKS = [
  <><Tree x={62} y={318} s={1.5} /><Tree x={348} y={326} s={1.18} /></>,
  <><Fir x={58} y={330} s={1.35} /><Fir x={112} y={338} s={0.92} /><Fir x={346} y={332} s={1.25} /></>,
  <><Tree x={338} y={316} s={1.55} /><Fir x={56} y={334} s={1.15} /></>,
];

interface PaperStageProps {
  id: string;
  imageUrl?: string | null;
  /** A real photo cannot be cut out: it keeps its background and fills the stage. */
  photo?: boolean;
  /** Pixels of the longer side of the cut-out. */
  size?: number;
  children?: React.ReactNode;
}

/**
 * The stage a figure stands on: hills, trees and grass cut from paper in the
 * figure's own cloth colour. The figure is cut out of its plain background,
 * stands up on the stage and hops when it is touched (`hero-hit` on a parent).
 */
export const PaperStage: React.FC<PaperStageProps> = ({ id, imageUrl, photo = false, size, children }) => {
  const rootRef = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const cut = useCutout(imageUrl, { size, enabled: near });
  const variant = hash(id) % BACKS.length;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    if (!('IntersectionObserver' in window)) { setNear(true); return undefined; }
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setNear(true); observer.disconnect(); } }, { rootMargin: '320px' });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  return (
    <span ref={rootRef} className="hero-stage-set">
      <svg aria-hidden className="ps" viewBox="0 0 400 420" preserveAspectRatio="xMidYMax slice">
        <circle className="ps-sun" cx={variant === 1 ? 262 : 138} cy="128" r="74" />
        <g className="ps-far"><path d="M-60 330C20 262 120 258 206 296c70 30 150 6 254-30v220H-60Z" /></g>
        <g className="ps-wood">{BACKS[variant]}</g>
        <g className="ps-mid"><path d="M-60 366c70-34 150-42 236-26 92 17 170 14 284-14v140H-60Z" /></g>
      </svg>
      {imageUrl ? (
        cut ? <img src={cut.url} alt="" draggable={false} className="hero-stage-figure hero-stage-cut" />
          : cut === null ? <img src={imageUrl} alt="" loading="lazy" draggable={false} className={cn("hero-stage-figure", photo ? "hero-stage-photo" : "hero-stage-print")} /> : null
      ) : (
        <span className="hero-stage-figure grid place-items-center text-[var(--cloth-deep)]"><UserRound className="h-1/3 w-1/3" strokeWidth={1.2} aria-hidden /></span>
      )}
      {photo && cut === null ? null : <svg aria-hidden className="ps ps--front" viewBox="0 0 400 420" preserveAspectRatio="xMidYMax slice">
        <g className="ps-near">
          <path d="M-60 402c30-8 52-6 74-8l-4-22 11 20 3-29 7 28 12-19-5 21c40 0 70 5 104 6 60 2 104-5 150-7l-9-20 13 18 2-27 8 26 14-21-6 23c40 0 90 1 146-6v80H-60Z" />
          <Bloom x={variant === 2 ? 322 : 46} y={389} /><Bloom x={variant === 2 ? 40 : 352} y={393} s={0.86} /><Bloom x={variant === 0 ? 306 : 92} y={404} s={0.7} />
        </g>
      </svg>}
      {children}
    </span>
  );
};

export default PaperStage;
