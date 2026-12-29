import React from 'react';
import { BookOpen } from 'lucide-react';

import RevealImage from '@/components/common/RevealImage';
import { cn } from '@/lib/utils';
import { clothFor, coverTitleSize, type BookCloth } from './bookCloth';
import { installBookTilt } from './bookTilt';

installBookTilt();

export interface StoryBookProps {
  /** Decides the cloth; pass the series id for episodes so a series is bound alike. */
  id: string;
  title: string;
  coverUrl?: string | null;
  cloth?: BookCloth;
  /** Small line under the title, e.g. genre or "Folge 3". */
  imprint?: string | null;
  status?: 'complete' | 'generating' | 'error';
  isNew?: boolean;
  /** Shows the ribbon: this book is being read. */
  inProgress?: boolean;
  loading?: 'eager' | 'lazy';
  className?: string;
  children?: React.ReactNode;
}

/**
 * A story as a bound picture book: cloth spine, the square cover picture printed
 * whole, the title set on the cloth. Pure presentation, wrap it in a button with
 * the class `tb-hit` and the book opens a little under the pointer.
 */
export const StoryBook: React.FC<StoryBookProps> = ({
  id, title, coverUrl, cloth, imprint, status = 'complete', isNew, inProgress, loading = 'lazy', className, children,
}) => {
  const binding = cloth ?? clothFor(id);
  const writing = status === 'generating';
  return (
    <span className={cn('tb', className)} data-cloth={binding} data-book={id}>
      <span aria-hidden className="tb-shadow" />
      <span className="tb-body">
        <span aria-hidden className="tb-back" />
        <span aria-hidden className="tb-fore" />
        <span aria-hidden className="tb-top" />
        <span aria-hidden className="tb-leaf" />
        {inProgress ? <span aria-hidden className="tb-ribbon" /> : null}
        <span className="tb-cover">
          <span aria-hidden className="tb-inside" />
          <span className={cn('tb-front', status === 'error' && 'saturate-[0.35]')}>
            <span className="tb-plate">
              {writing ? (
                <span aria-hidden className="tb-draft"><i /><i /><i /><i /></span>
              ) : coverUrl ? (
                <RevealImage src={coverUrl} alt="" loading={loading} draggable={false} />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center text-[var(--on-cloth)] opacity-70"><BookOpen className="h-1/4 w-1/4" strokeWidth={1.2} aria-hidden /></span>
              )}
            </span>
            <span className="tb-panel">
              <span className="tb-title" style={{ '--tb-title-size': coverTitleSize(title) } as React.CSSProperties}>{title}</span>
              {imprint ? <span className="tb-imprint">{imprint}</span> : null}
            </span>
            {isNew ? <span className="tb-flag">Neu</span> : null}
            {children}
          </span>
        </span>
      </span>
    </span>
  );
};

export default StoryBook;
