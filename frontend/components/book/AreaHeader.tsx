import React, { useLayoutEffect } from 'react';
import { ArrowLeft } from 'lucide-react';

import { NavIcon, type NavIconName } from '@/components/navigation/NavIcon';
import { cn } from '@/lib/utils';
import { AREA_CLOTH, type AppArea, type BookCloth } from './bookCloth';

let bands = 0;

/** Tells the shell that cloth runs behind the top bar (the phone logo then sits on a paper label). */
export function useClothBand() {
  useLayoutEffect(() => {
    bands += 1;
    document.documentElement.dataset.band = 'on';
    return () => {
      bands -= 1;
      if (bands === 0) delete document.documentElement.dataset.band;
    };
  }, []);
}

interface AreaHeaderProps {
  area?: Exclude<AppArea, 'home'>;
  /** For pages outside the areas (mail, settings): their own picture on the house cloth. */
  icon?: NavIconName;
  cloth?: BookCloth;
  title: string;
  /** Way back, above the title. */
  back?: { label: string; onClick: () => void };
  /** One quiet line under the title: counts, credits, what the tab holds. */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  /** `<IconTabs variant="index">`: the tabs stand on the page below. */
  tabs?: React.ReactNode;
  className?: string;
}

/**
 * The cover of an area: its own cloth from edge to edge behind the top bar, the
 * title set large and the area's navigation picture blind-stamped into the cloth.
 */
export const AreaHeader: React.FC<AreaHeaderProps> = ({ area, icon = area ?? 'home', cloth = area ? AREA_CLOTH[area] : AREA_CLOTH.home, title, back, meta, actions, tabs, className }) => {
  useClothBand();
  return (
    <header className={cn('ah', className)} data-cloth={cloth}>
      <div className="ah-cloth" aria-hidden />
      <div className="ah-stampbox" aria-hidden><NavIcon name={icon} active className="ah-stamp" /></div>
      <div className="mx-auto w-full max-w-[1280px] px-4 text-[var(--on-cloth)] md:px-6 lg:px-8">
        <div className={cn('flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pt-3 sm:pt-5', tabs ? 'pb-7 sm:pb-9' : 'pb-9 sm:pb-12')}>
          <div className="min-w-0">
            {back ? (
              <button type="button" onClick={back.onClick} className="-ml-2 mb-1.5 inline-flex h-11 items-center gap-2 rounded-xl px-2 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-[var(--on-cloth)]">
                <ArrowLeft className="h-5 w-5" aria-hidden />
                {back.label}
              </button>
            ) : null}
            <h1 className="ah-title">{title}</h1>
            {meta ? <p className="mt-3 max-w-xl text-[15px] leading-snug opacity-90 sm:text-base">{meta}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2.5 pb-1">{actions}</div> : null}
        </div>
        {tabs}
      </div>
    </header>
  );
};

/** Buttons that sit on the cloth. */
export const clothButtonClass =
  'talea-key-paper inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-bold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--on-cloth)]';
export const clothIconButtonClass =
  'inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--cloth-deep)_45%,transparent)] text-[var(--on-cloth)] transition-colors hover:bg-[color-mix(in_srgb,var(--cloth-deep)_72%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--on-cloth)]';

export default AreaHeader;
