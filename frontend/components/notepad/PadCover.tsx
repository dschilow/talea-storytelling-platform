import React from 'react';

import RevealImage from '@/components/common/RevealImage';
import { NavIcon } from '@/components/navigation/NavIcon';
import { cn } from '@/lib/utils';

/** The label holds 68 of 100 units of width: the longest word limits the size of the title. */
function padTitleSize(title: string): string {
  const longestWord = Math.max(...title.split(/[\s\-–]+/).map((word) => word.length), 1);
  const byLength = title.length <= 20 ? 10.5 : title.length <= 36 ? 9 : 7.8;
  return `${Math.min(byLength, 68 / (longestWord * 0.64)).toFixed(2)}cqi`;
}

/** Each pad keeps the colour of its rubber band, whatever the sorting. */
function bandOf(id: string): number {
  let sum = 0;
  for (let index = 0; index < id.length; index += 1) sum = (sum * 31 + id.charCodeAt(index)) >>> 0;
  return sum % 4;
}

/** A doku on the shelf: a ring-bound field pad with a taped photo and a label. */
export const PadCover: React.FC<{
  id: string;
  title: string;
  coverUrl?: string | null;
  meta?: React.ReactNode;
  badge?: React.ReactNode;
  /** An empty pad: the way to a new doku. */
  blank?: boolean;
  loading?: 'eager' | 'lazy';
}> = ({ id, title, coverUrl, meta, badge, blank, loading = 'lazy' }) => (
  <>
    <span className={cn('pad', blank && 'pad--blank')} data-band={bandOf(id)}>
      <span className="pad-board">
        <span className="pad-photo">
          <span className="pad-picture">
            {coverUrl && !blank
              ? <RevealImage src={coverUrl} alt="" loading={loading} draggable={false} />
              : blank ? <NavIcon name="dokus" active /> : <span className="grid place-items-center text-[#566b2c]"><NavIcon name="dokus" className="h-1/3 w-1/3" /></span>}
          </span>
          {badge ? <span className="absolute bottom-[8cqi] left-[4cqi]">{badge}</span> : null}
        </span>
        <span className="pad-label">
          <span role="heading" aria-level={3} className="pad-title" style={{ '--pad-title': padTitleSize(title) } as React.CSSProperties}>{title}</span>
        </span>
      </span>
      <span aria-hidden className="pad-rings" />
    </span>
    {meta ? <span className="pad-meta">{meta}</span> : null}
  </>
);
