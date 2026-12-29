import React from 'react';

import { cn } from '@/lib/utils';
import { getTraitIcon } from '../../constants/traits';

interface Drawing {
  /** The silhouette; a cream border around it makes the drawing a paper sticker. */
  shape: React.ReactNode;
  /** Everything printed on it. */
  art?: React.ReactNode;
}

const ink = '#3e241a';
const cream = '#fff4de';
const line = (d: string, stroke = ink, width = 1.8) => <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;

/** The nine strengths, drawn on a 48 x 48 grid as cut-paper stickers. */
const DRAWINGS: Record<string, Drawing> = {
  knowledge: {
    shape: (
      <>
        <g fill="#dd8a78"><circle cx="18.5" cy="14.5" r="7.2" /><circle cx="12.8" cy="23.4" r="7.4" /><circle cx="17" cy="32.4" r="7.4" /><path d="M17 12h7.4v28H17Z" /></g>
        <g fill="#cb6f61"><circle cx="29.5" cy="14.5" r="7.2" /><circle cx="35.2" cy="23.4" r="7.4" /><circle cx="31" cy="32.4" r="7.4" /><path d="M24 9.6h6V39h-6Z" /></g>
      </>
    ),
    art: (
      <>
        {line('M24 9.4v29.8', '#8c3b33', 2)}
        {line('M19.6 14.6c-3.4-.6-5 1.4-4.6 3.8M10.4 24.8c1-2.8 4.6-3.2 6.2-.8 1.2 1.8.4 4-1.4 4.6M19.8 33.6c-2.4 1.4-5.2.4-5.8-1.8M28.4 14.6c3.4-.6 5 1.4 4.6 3.8M37.6 24.8c-1-2.8-4.6-3.2-6.2-.8-1.2 1.8-.4 4 1.4 4.6M28.2 33.6c2.4 1.4 5.2.4 5.8-1.8', '#8c3b33')}
      </>
    ),
  },
  creativity: {
    shape: <path fill="#dfb683" d="M24 7.6C13.2 7.6 5.6 15 5.6 24.6S13.4 41 22 41c3.3 0 4.4-2 3.5-4.4-1-2.7.5-4.9 3.6-4.9h5.2c5.2 0 8.1-3.7 8.1-8.2 0-9-7.9-15.9-18.4-15.9Z" />,
    art: (
      <>
        <circle cx="13.8" cy="23.6" r="3.6" fill="#b8432a" /><circle cx="19.8" cy="14.8" r="3.6" fill="#e6a527" />
        <circle cx="29.6" cy="14.4" r="3.6" fill="#1f6f84" /><circle cx="36" cy="22" r="3.6" fill="#5d7a2c" />
        <circle cx="19" cy="33.2" r="2.9" fill="#8a5b34" />
      </>
    ),
  },
  vocabulary: {
    shape: (
      <>
        <rect x="6.4" y="8" width="21" height="21" rx="3.4" fill="#bd4b2d" transform="rotate(-8 17 18.5)" />
        <rect x="21.6" y="19.4" width="20.4" height="20.4" rx="3.4" fill="#1f6b80" transform="rotate(7 32 29.6)" />
      </>
    ),
    art: (
      <>
        <g transform="rotate(-8 17 18.5)">{line('M12.2 24.4 16.9 12.6l4.7 11.8M13.9 20.6h6', cream, 2.8)}</g>
        <g transform="rotate(7 32 29.6)">{line('M28.4 23.4v12.4M28.4 32a3.8 3.8 0 1 1 7.6 0 3.8 3.8 0 1 1-7.6 0', cream, 2.7)}</g>
      </>
    ),
  },
  courage: {
    shape: (
      <g fill="#b3602a">
        {Array.from({ length: 11 }, (_, index) => {
          const angle = (index / 11) * Math.PI * 2 - Math.PI / 2;
          return <circle key={index} cx={24 + Math.cos(angle) * 13} cy={24.6 + Math.sin(angle) * 13} r="5.7" />;
        })}
        <circle cx="24" cy="24.6" r="14" />
      </g>
    ),
    art: (
      <>
        <circle cx="15.8" cy="16" r="3.7" fill="#f3c068" /><circle cx="32.2" cy="16" r="3.7" fill="#f3c068" />
        <circle cx="24" cy="25" r="11.4" fill="#f3c068" />
        <ellipse cx="24" cy="30" rx="5.8" ry="4.4" fill={cream} />
        <path d="M21.6 26.6h4.8L24 29.4Z" fill={ink} stroke={ink} strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="19.4" cy="22.6" r="1.6" fill={ink} /><circle cx="28.6" cy="22.6" r="1.6" fill={ink} />
        {line('M24 29.6v1.6M24 31.2c-.8 1.3-2.4 1.5-3.4.6M24 31.2c.8 1.3 2.4 1.5 3.4.6', ink, 1.4)}
      </>
    ),
  },
  curiosity: {
    shape: (
      <>
        <path d="M29.6 29.6 39 39" stroke="#8a4a26" strokeWidth="7" strokeLinecap="round" fill="none" />
        <circle cx="20.4" cy="20.4" r="13.4" fill="#1f6b80" />
      </>
    ),
    art: (
      <>
        <circle cx="20.4" cy="20.4" r="9.6" fill="#d5ece6" />
        <path d="m20.4 14.9 1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.8-.5Z" fill="#e6a527" stroke="#e6a527" strokeWidth="1.2" strokeLinejoin="round" />
        {line('M13 18.6c.6-2.3 2-4 4-4.9', '#ffffff', 2)}
      </>
    ),
  },
  teamwork: {
    shape: (
      <>
        <path d="M14.6 28.4 23.4 14" stroke="#a83a4d" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M33.4 28.4 24.6 14" stroke="#5d7a2c" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M5.8 40.4c0-9 2.7-15.2 8-15.2s8 6.2 8 15.2Z" fill="#a83a4d" /><path d="M26.2 40.4c0-9 2.7-15.2 8-15.200s8 6.2 8 15.200Z" fill="#5d7a2c" />
        <circle cx="12.6" cy="18.6" r="5.8" fill="#f2c79d" /><circle cx="35.4" cy="18.6" r="5.8" fill="#a5694a" />
        <circle cx="24" cy="11.6" r="4.3" fill="#e8b286" />
      </>
    ),
    art: (
      <>
        <path d="M7 18.200a5.7 5.7 0 0 1 11-1.900c-3.6.8-7.6.4-11 1.900Z" fill="#6b3a20" /><path d="M41 18.200a5.7 5.7 0 0 0-11-1.900c3.6.8 7.6.4 11 1.900Z" fill="#2c1a14" />
        {line('M10.3 20.900c1.3 1.2 3 1.2 4.2 0M33.5 20.900c1.2 1.2 2.9 1.2 4.2 0', ink, 1.3)}
      </>
    ),
  },
  empathy: {
    shape: <path fill="#b33a4e" d="M24 40.600C12 32.4 6 25.8 6 18.400a9.5 9.5 0 0 1 18-4.3 9.5 9.5 0 0 1 18 4.300c0 7.4-6 14-18 22.200Z" />,
    art: (
      <>
        <path fill="#f2b3a4" d="M24 32.800c-6-4.2-9-7.6-9-11.300a4.8 4.8 0 0 1 9-2.2 4.8 4.8 0 0 1 9 2.200c0 3.7-3 7.1-9 11.300Z" />
        {line('M10.2 17.400c.4-2.2 1.8-3.7 3.8-4.2', '#f6cabf', 2.2)}
      </>
    ),
  },
  persistence: {
    shape: (
      <>
        <path d="M21 14.600V5.6" stroke="#6b3a20" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <path d="M21.6 4.8 31.4 8l-9.8 3.400Z" fill="#c24a2c" stroke="#c24a2c" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M31.4 20.6 43.4 40.200H20Z" fill="#6f8f8a" stroke="#6f8f8a" strokeWidth="2" strokeLinejoin="round" />
        <path d="M21 13.8 36 40.200H5Z" fill="#3b6a62" stroke="#3b6a62" strokeWidth="2" strokeLinejoin="round" />
      </>
    ),
    art: (
      <>
        <path d="m21 13.4 5.6 9.9-3.2-1.3-2.6 2.8-2.7-2.6-3 1.600Z" fill={cream} stroke={cream} strokeWidth="1" strokeLinejoin="round" />
        <path d="M14.6 38.400c4.6-1 7.6-2.3 7.2-4.6-.3-2-4.2-2.2-3.7-4.4" fill="none" stroke="#ffd98a" strokeWidth="2" strokeLinecap="round" strokeDasharray="0.1 3.6" />
      </>
    ),
  },
  logic: {
    shape: <path fill="#4259ab" stroke="#4259ab" strokeWidth="2" strokeLinejoin="round" d="M10.4 16.400h7.300a4.9 4.9 0 1 1 8.8 0h7.300v7.300a4.9 4.9 0 1 1 0 8.800v7.300H10.400v-7.100a4.9 4.9 0 1 0 0-9.200Z" />,
    art: (
      <>
        <path d="M11.6 17.800h8.2" stroke="#8b9ddb" strokeWidth="2" strokeLinecap="round" />
        <circle cx="24.4" cy="28" r="2.5" fill="#ffd98a" /><circle cx="29.2" cy="21.9" r="1.8" fill="#ffd98a" /><circle cx="17.8" cy="35.2" r="1.8" fill="#ffd98a" />
        {line('m18.9 33.9 3.7-4.400M26 26.100l2.2-2.9', '#ffd98a', 1.5)}
      </>
    ),
  },
};

/** One of the nine strengths as a drawn paper sticker. Decoration: the label stands beside it. */
export const TraitIcon: React.FC<{ id: string; className?: string }> = ({ id, className }) => {
  const base = id.split('.')[0];
  const drawing = DRAWINGS[base];
  if (!drawing) return <span aria-hidden className={cn('inline-block leading-none', className)}>{getTraitIcon(base)}</span>;
  return (
    <svg aria-hidden viewBox="0 0 48 48" className={cn('trait-icon', className)}>
      <g className="trait-icon-edge">{drawing.shape}</g>
      {drawing.shape}
      {drawing.art}
    </svg>
  );
};

export default TraitIcon;
