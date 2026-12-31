/**
 * PlanetPlate.tsx - a world as a small printed plate, drawn from its stage:
 * dust, rock, air, seas, clouds, life, lights, ring, northern lights. The same
 * ladder as the 3D planets, so a child recognises its world on every sheet.
 */

import React, { useId } from 'react';
import type { CosmosDomain } from './CosmosTypes';

interface PlateInk {
  ground: string;
  sea: string;
  life: string;
  air: string;
}

const INKS: Record<CosmosDomain['planetType'], PlateInk> = {
  lush: { ground: '#b38d57', sea: '#3f7f86', life: '#5f8a3c', air: '#a9cbb0' },
  icy: { ground: '#8d97b0', sea: '#4f7bb0', life: '#e6eef4', air: '#b5cbe4' },
  desert: { ground: '#d79d48', sea: '#3d8a92', life: '#7a9448', air: '#f0d49a' },
  gaseous: { ground: '#83908f', sea: '#2f7d94', life: '#dda43f', air: '#a7cdd6' },
  terrestrial: { ground: '#d28a74', sea: '#a8465a', life: '#f2c0a2', air: '#eebdb1' },
  oceanic: { ground: '#ab8f5c', sea: '#2c7a8b', life: '#5f8a3c', air: '#a6d0d2' },
  crystalline: { ground: '#b0657f', sea: '#5a8fae', life: '#e6b64c', air: '#e7bccb' },
  volcanic: { ground: '#64504a', sea: '#d9642f', life: '#f0b04a', air: '#e9b592' },
};

export function plateInk(planetType: CosmosDomain['planetType']): PlateInk {
  return INKS[planetType];
}

/** A stretch of a circle around the plate's middle, in degrees. */
function arc(radius: number, from: number, to: number): string {
  const at = (degrees: number) => `${(50 + radius * Math.cos((degrees * Math.PI) / 180)).toFixed(2)} ${(50 + radius * Math.sin((degrees * Math.PI) / 180)).toFixed(2)}`;
  return `M${at(from)} A${radius} ${radius} 0 0 1 ${at(to)}`;
}

const DUST = [
  [31, 52, 2.4], [40, 40, 1.8], [52, 33, 2.8], [64, 42, 2], [70, 55, 2.6], [60, 66, 1.8], [46, 68, 2.6], [36, 62, 1.6],
  [50, 50, 3.2], [43, 53, 1.6], [58, 54, 2], [54, 43, 1.5], [26, 43, 1.3], [74, 46, 1.4], [49, 76, 1.4],
] as const;

interface Props {
  planetType: CosmosDomain['planetType'];
  /** Stage 0..8 of the evolution ladder. */
  stage: number;
  /** Only the dashed outline: a stage that is still to come. */
  outline?: boolean;
  className?: string;
  title?: string;
}

export const PlanetPlate: React.FC<Props> = ({ planetType, stage, outline = false, className, title }) => {
  const id = useId();
  const ink = INKS[planetType];
  const r = 19 + Math.max(0, stage) * 1.35;
  const label = title ? { role: 'img' as const, 'aria-label': title } : { 'aria-hidden': true as const };

  if (outline) {
    return (
      <svg viewBox="0 0 100 100" className={className} {...label}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="5 6" strokeLinecap="round" />
      </svg>
    );
  }

  if (stage <= 0) {
    return (
      <svg viewBox="0 0 100 100" className={className} {...label}>
        {DUST.map(([x, y, size], index) => (
          <circle key={index} cx={x} cy={y} r={size} fill={index % 3 === 0 ? ink.sea : index % 3 === 1 ? ink.ground : ink.life} />
        ))}
      </svg>
    );
  }

  const ring = stage >= 7;
  const ringShape = { cx: 50, cy: 50, rx: r * 1.62, ry: r * 0.46 };

  return (
    <svg viewBox="0 0 100 100" className={className} {...label}>
      <defs>
        <clipPath id={`${id}-disc`}><circle cx="50" cy="50" r={r} /></clipPath>
        <clipPath id={`${id}-front`}><rect x="0" y="50" width="100" height="50" /></clipPath>
        <mask id={`${id}-night`}>
          <rect width="100" height="100" fill="#fff" />
          <circle cx={50 - r * 0.42} cy={50 - r * 0.3} r={r * 1.12} fill="#000" />
        </mask>
      </defs>

      {stage >= 8 && (
        <g>
          <g fill="none" strokeLinecap="round" strokeWidth="2.6">
            <path d={arc(r + 7.5, -152, -58)} stroke={ink.life} />
            <path d={arc(r + 12, -136, -72)} stroke={ink.air} />
          </g>
          <path d="M14 20l1.6 5 5 1.6-5 1.6-1.6 5-1.6-5-5-1.6 5-1.6Z M86 70l1.3 4 4 1.3-4 1.3-1.3 4-1.3-4-4-1.3 4-1.3Z" fill="#c8993f" />
        </g>
      )}
      {stage >= 2 && <circle cx="50" cy="50" r={r + 3.6} fill={ink.air} opacity="0.55" />}
      {ring && <ellipse {...ringShape} fill="none" stroke="#c8993f" strokeWidth="4" transform="rotate(-18 50 50)" />}

      <circle cx="50" cy="50" r={r} fill={ink.ground} />
      <g clipPath={`url(#${id}-disc)`}>
        {stage >= 3 ? (
          <g fill={ink.sea}>
            <path d={`M${50 - r} ${50 - r * 0.2} q${r * 0.5} ${-r * 0.45} ${r * 0.95} ${-r * 0.05} t${r * 0.6} ${r * 0.5} q${-r * 0.5} ${r * 0.4} ${-r} ${r * 0.12} t${-r * 0.6} ${-r * 0.1} Z`} />
            <path d={`M${50 + r * 0.15} ${50 - r} q${r * 0.1} ${r * 0.5} ${r * 0.45} ${r * 0.45} t${r * 0.5} ${r * 0.25} V${50 - r} Z`} />
            <path d={`M${50 - r * 0.35} ${50 + r} q${r * 0.2} ${-r * 0.45} ${r * 0.62} ${-r * 0.35} t${r * 0.8} ${-r * 0.15} V${50 + r} Z`} />
          </g>
        ) : (
          <g fill="#2a1508" opacity="0.18">
            <circle cx={50 - r * 0.35} cy={50 - r * 0.3} r={r * 0.24} />
            <circle cx={50 + r * 0.35} cy={50 + r * 0.05} r={r * 0.17} />
            <circle cx={50 - r * 0.15} cy={50 + r * 0.5} r={r * 0.2} />
            <circle cx={50 + r * 0.4} cy={50 - r * 0.55} r={r * 0.12} />
          </g>
        )}
        {stage >= 5 && (
          <g fill={ink.life}>
            <path d={`M${50 - r * 0.85} ${50 + r * 0.35} q${r * 0.25} ${-r * 0.22} ${r * 0.55} ${r * 0.05} t${r * 0.2} ${r * 0.35} q${-r * 0.5} ${r * 0.2} ${-r * 0.75} ${-r * 0.4} Z`} />
            <path d={`M${50 - r * 0.45} ${50 - r * 0.8} q${r * 0.3} ${-r * 0.1} ${r * 0.45} ${r * 0.16} q${-r * 0.25} ${r * 0.2} ${-r * 0.5} ${r * 0.08} Z`} />
            <path d={`M${50 + r * 0.42} ${50 - r * 0.08} q${r * 0.3} ${-r * 0.12} ${r * 0.4} ${r * 0.18} q${-r * 0.16} ${r * 0.26} ${-r * 0.42} ${r * 0.06} Z`} />
          </g>
        )}
        {stage >= 4 && (
          <g fill="none" stroke="#fffaf0" strokeWidth={r * 0.13} strokeLinecap="round" opacity="0.92">
            <path d={`M${50 - r * 0.7} ${50 - r * 0.42} h${r * 0.62}`} />
            <path d={`M${50 - r * 0.42} ${50 - r * 0.22} h${r * 0.36}`} />
            <path d={`M${50 + r * 0.1} ${50 + r * 0.42} h${r * 0.5}`} />
          </g>
        )}
        <circle cx="50" cy="50" r={r} fill="#1a2036" opacity="0.42" mask={`url(#${id}-night)`} />
        {stage >= 6 && (
          <g fill="#ffd978">
            {[[0.62, 0.5], [0.78, 0.22], [0.42, 0.74], [0.2, 0.86], [0.86, -0.08], [0.6, 0.28]].map(([x, y]) => (
              <circle key={`${x}`} cx={50 + r * x} cy={50 + r * y} r={r * 0.055} />
            ))}
          </g>
        )}
      </g>

      {ring && (
        <g transform="rotate(-18 50 50)">
          <g clipPath={`url(#${id}-front)`}>
            <ellipse {...ringShape} fill="none" stroke="#e2b659" strokeWidth="4" />
          </g>
        </g>
      )}
    </svg>
  );
};

/** How far a world has grown, as the dots a star chart prints for magnitudes. */
export const StageDots: React.FC<{ stage: number; max?: number; className?: string }> = ({ stage, max = 8, className }) => (
  <span aria-hidden className={['atlas-dots', className].filter(Boolean).join(' ')}>
    {Array.from({ length: max }, (_, index) => <i key={index} data-on={index < stage || undefined} />)}
  </span>
);
