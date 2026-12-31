import React, { useLayoutEffect } from 'react';
import { ArrowLeft } from 'lucide-react';

import { NavIcon, type NavIconName } from '@/components/navigation/NavIcon';
import { PaperVista, type VistaFigure } from '@/components/popup/PaperVista';
import type { WorldName, WorldPalette } from '@/components/popup/paperArt';
import { cn } from '@/lib/utils';
import { AREA_CLOTH, type AppArea, type BookCloth } from './bookCloth';

let bands = 0;

/** Tells the shell that cloth runs behind the top bar (the phone logo then sits on a paper label). */
let unrolledFor = '';
let unrollTimer = 0;

/** The cloth rolls out once per visit, not again when a loading page turns into the real one. */
function unrollCloth() {
  const root = document.documentElement;
  if (unrolledFor === window.location.pathname) return;
  unrolledFor = window.location.pathname;
  root.dataset.unroll = 'on';
  window.clearTimeout(unrollTimer);
  unrollTimer = window.setTimeout(() => { delete root.dataset.unroll; }, 1300);
}

export function useClothBand() {
  useLayoutEffect(() => {
    bands += 1;
    unrollCloth();
    document.documentElement.dataset.band = 'on';
    return () => {
      bands -= 1;
      if (bands === 0) {
        delete document.documentElement.dataset.band;
        window.setTimeout(() => { if (bands === 0) unrolledFor = ''; }, 400);
      }
    };
  }, []);
}

/** What stands on the edge of each area, in colours that belong to its cloth. */
export const AREA_VISTA: Record<Exclude<AppArea, 'home'>, { world: WorldName; palette?: WorldPalette }> = {
  stories: { world: 'sea' },
  avatars: { world: 'meadow', palette: { far: '#d9c06a', mid: '#8b9a43', near: '#56692a', accent: '#c8553a', page: '#fff' } },
  dokus: { world: 'science' },
  game: { world: 'town', palette: { far: '#6377b8', mid: '#41518f', near: '#1a2450', accent: '#ffd98a', page: '#fff' } },
};

interface AreaHeaderProps {
  area?: Exclude<AppArea, 'home'>;
  /** For pages outside the areas (mail, settings): their own picture on the house cloth. */
  icon?: NavIconName;
  /** Or a scenery of their own. */
  world?: WorldName;
  cloth?: BookCloth;
  title: string;
  /** Way back, above the title. */
  back?: { label: string; onClick: () => void };
  /** One quiet line under the title: counts, credits, what the tab holds. */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  /** The family's own figures stand in the scenery. */
  figures?: VistaFigure[];
  /** `<IconTabs variant="index">`: the tabs stand on the page below. */
  tabs?: React.ReactNode;
  className?: string;
}

/** Cloth from edge to edge with the light of the window on it; children stand in that light. */
export const ClothBackdrop: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <>
    <div className="ah-cloth" aria-hidden />
    <div className="ah-stampbox" aria-hidden>
      <span className="ah-light" />
      {children}
    </div>
  </>
);

/**
 * The cover of an area: its own cloth from edge to edge behind the top bar, lit
 * through the same window as the start page, with the area's paper scenery
 * standing on its lower edge.
 */
export const AreaHeader: React.FC<AreaHeaderProps> = ({ area, icon = area ?? 'home', cloth = area ? AREA_CLOTH[area] : AREA_CLOTH.home, title, back, meta, actions, figures, tabs, world, className }) => {
  useClothBand();
  const vista: { world: WorldName; palette?: WorldPalette } | null = area ? AREA_VISTA[area] : world ? { world } : null;
  return (
    <header className={cn('ah', vista && 'ah--vista', vista && back && !actions && !tabs && 'ah--sub', tabs ? 'ah--tabs' : null, className)} data-cloth={cloth} data-vista-field>
      <ClothBackdrop>
        {vista
          ? <PaperVista world={vista.world} palette={vista.palette} figures={figures} className="ah-vista" />
          : <NavIcon name={icon} active className="ah-stamp" />}
      </ClothBackdrop>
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
            {vista && actions ? (
              <div className="ah-lead mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 sm:mt-5">
                <div className="ah-actions flex shrink-0 items-center gap-2.5">{actions}</div>
                {meta ? <p className="ah-meta text-[15px] leading-snug opacity-90">{meta}</p> : null}
              </div>
            ) : meta ? <p className={cn('mt-3 max-w-xl text-[15px] leading-snug opacity-90 sm:text-base', vista && 'ah-meta')}>{meta}</p> : null}
          </div>
          {actions && !vista ? <div className="ah-actions flex shrink-0 items-center gap-2.5 pb-1">{actions}</div> : null}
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
