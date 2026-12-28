import React from 'react';

import { cn } from '@/lib/utils';
import { NavIcon } from '@/components/navigation/NavIcon';

/**
 * Books in a row on one long board. The row scrolls, the board stays: books are
 * pushed along it like on a real shelf.
 */
export const BookShelf: React.FC<{ children: React.ReactNode; className?: string; label?: string }> = ({ children, className, label }) => (
  <div className={cn('relative -mx-4 md:-mx-6 lg:-mx-8', className)}>
    <ul
      aria-label={label}
      className="relative z-[1] flex snap-x scroll-px-4 items-end gap-5 overflow-x-auto overscroll-x-contain px-5 pt-9 [scrollbar-width:none] sm:gap-7 md:scroll-px-6 md:px-7 lg:scroll-px-8 lg:px-9 [&::-webkit-scrollbar]:hidden"
    >
      {children}
    </ul>
    <div aria-hidden className="talea-board mx-3 -mt-px md:mx-4 lg:mx-6" />
  </div>
);

/** A bound but still empty book: the way to a new story at the end of a shelf. */
export const BlankBook: React.FC<{ label: string; onClick: () => void; className?: string }> = ({ label, onClick, className }) => (
  <button type="button" onClick={onClick} className={cn('tb-hit tb-blank block w-full text-left', className)}>
    <span className="tb">
      <span className="tb-body">
        <span className="tb-blank-cover">
          <NavIcon name="newStory" active className="h-9 w-9" />
          <span className="text-balance text-[1.05rem] leading-tight" style={{ fontFamily: 'var(--talea-font-display)' }}>{label}</span>
        </span>
      </span>
    </span>
  </button>
);

export default BookShelf;
