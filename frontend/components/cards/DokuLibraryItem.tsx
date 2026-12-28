import React from 'react';
import { FlaskConical, Headphones } from 'lucide-react';
import { cn } from '@/lib/utils';
import ProgressiveImage from '../common/ProgressiveImage';
import { TaleaCardMenu, type TaleaCardMenuAction } from '../talea/TaleaCardMenu';
import { taleaDisplayFont } from '../talea/TaleaPastelPrimitives';

export type DokuViewMode = 'grid' | 'list' | 'shelf';

/**
 * One doku. A text doku is a print from the field book, slightly askew like
 * something a child pinned up; an audio doku is a record that slides out of its
 * sleeve. The list view stays a plain row.
 */
export const DokuLibraryItem: React.FC<{
  title: string;
  cover?: string;
  eyebrow?: string;
  description?: string;
  metadata?: string;
  badge?: React.ReactNode;
  audio?: boolean;
  loading?: 'lazy' | 'eager';
  viewMode?: DokuViewMode;
  actions: TaleaCardMenuAction[];
  onOpen: (source: HTMLElement) => void;
}> = ({ title, cover, eyebrow, description, metadata, badge, audio, loading = 'lazy', viewMode = 'grid', actions, onOpen }) => {
  const list = viewMode === 'list';
  const shelf = viewMode === 'shelf';
  const FallbackIcon = audio ? Headphones : FlaskConical;
  if (!list) {
    return (
      <article className={cn('group doku-item relative', audio ? 'doku-item--audio' : 'doku-item--print', shelf ? 'w-[13.5rem] shrink-0 snap-start sm:w-[15.5rem]' : 'min-w-0')}>
        <button type="button" onClick={(event) => onOpen(event.currentTarget)} aria-label={`${title} öffnen`} className="doku-hit block w-full text-left">
          <span className="doku-frame">
            {audio ? <span aria-hidden className="doku-disc"><i /></span> : null}
            <span data-open-from className="doku-picture">
              {cover ? <img src={cover} alt="" loading={loading} decoding="async" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-75 blur-xl" /> : null}
              <ProgressiveImage src={cover} alt="" loading={loading} containerClassName="relative h-full w-full" imageClassName="object-contain" fallback={<span className="flex h-full w-full items-center justify-center bg-[var(--talea-accent-terracotta-soft)] text-[var(--primary)]"><FallbackIcon className="h-12 w-12" strokeWidth={1.3} /></span>} />
              {badge ? <span className="absolute bottom-2 left-2">{badge}</span> : null}
            </span>
            <span className="doku-caption">
              <span role="heading" aria-level={3} className="line-clamp-3 text-[1.06rem] leading-[1.16] tracking-[-0.01em] text-[var(--talea-text-primary)] sm:text-[1.18rem]" style={{ fontFamily: taleaDisplayFont }}>{title}</span>
              <span className="mt-1.5 block truncate text-[12.5px] text-[var(--talea-text-secondary)]">{[eyebrow, metadata].filter(Boolean).join(' · ')}</span>
            </span>
          </span>
        </button>
        <TaleaCardMenu actions={actions} label={`Aktionen für ${title}`} className="!absolute right-3.5 top-3.5 z-10" />
      </article>
    );
  }
  return (
    <article className="group relative flex items-start gap-2 rounded-[1.1rem] border border-[var(--talea-border-light)] bg-[var(--talea-surface-primary)] p-2.5 pr-3 shadow-[var(--talea-shadow-soft)] transition-shadow hover:shadow-[var(--talea-shadow-medium)]">
      <button type="button" onClick={(event) => onOpen(event.currentTarget)} aria-label={`${title} öffnen`} className="flex min-w-0 flex-1 items-center gap-3.5 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-[var(--primary)] sm:gap-4">
        <div data-open-from className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-[var(--talea-media-skeleton)] sm:h-24 sm:w-24">
          {cover && <img src={cover} alt="" loading={loading} decoding="async" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-75 blur-xl" />}
          <ProgressiveImage src={cover} alt="" loading={loading} containerClassName="relative h-full w-full" imageClassName="object-contain" fallback={<div className="flex h-full w-full items-center justify-center bg-[var(--talea-accent-terracotta-soft)] text-[var(--primary)]"><FallbackIcon className="h-8 w-8" /></div>} />
        </div>
        <div className="min-w-0 flex-1">
          {eyebrow && <p className="truncate text-[13px] font-semibold text-[var(--primary)]">{eyebrow}</p>}
          <h3 className="line-clamp-2 text-[1.2rem] leading-[1.15] tracking-[-0.01em] text-[var(--talea-text-primary)]" style={{ fontFamily: taleaDisplayFont }}>{title}</h3>
          {description && <p className="mt-1 line-clamp-1 text-[15px] text-[var(--talea-text-secondary)] sm:line-clamp-2">{description}</p>}
          {(metadata || badge) && <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--talea-text-tertiary)]">{badge}{metadata && <span>{metadata}</span>}</div>}
        </div>
      </button>
      <TaleaCardMenu actions={actions} label={`Aktionen für ${title}`} tone="surface" className="self-start" />
    </article>
  );
};
