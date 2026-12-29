import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';

import RevealImage from '@/components/common/RevealImage';
import { NavIcon } from '@/components/navigation/NavIcon';
import { OpenBook, type OpenBookSpread } from '@/components/book/OpenBook';
import { useClothBand } from '@/components/book/AreaHeader';
import type { BookCloth } from '@/components/book/bookCloth';
import { cn } from '@/lib/utils';
import type { Story } from '../../types/story';
import { genreLabel } from '../../utils/genreLabel';

/** The light in the room: the band behind the book follows the time of day, the binding stands out from it. */
export function bandFor(hour: number): { band: BookCloth; binding: BookCloth } {
  if (hour >= 5 && hour < 11) return { band: 'mustard', binding: 'petrol' };
  if (hour >= 11 && hour < 17) return { band: 'brick', binding: 'midnight' };
  if (hour >= 17 && hour < 21) return { band: 'petrol', binding: 'brick' };
  return { band: 'midnight', binding: 'mustard' };
}

export const isReading = (story: Story) => {
  const state = story.profileState;
  return state?.completionState === 'in_progress' || (!!state && state.completionState !== 'completed' && state.progressPct > 0);
};

/** The story the ribbon lies in: the one being read, else the newest unread, else the newest. */
export function bookmarkedStory(stories: Story[]): Story | undefined {
  const complete = stories.filter((story) => story.status === 'complete');
  return complete.find(isReading) ?? complete.find((story) => story.profileState?.completionState !== 'completed') ?? complete[0];
}

const paperKey =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-bold focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--primary)]';

const PicturePage: React.FC<{ story: Story }> = ({ story }) => (
  <span className="ob-plate" data-open-from>
    {story.coverImageUrl
      ? <RevealImage src={story.coverImageUrl} alt="" loading="eager" draggable={false} />
      : <NavIcon name="stories" className="h-1/3 w-1/3 text-[#cdb999]" strokeWidth={0.8} />}
  </span>
);

/** A page nobody has drawn on yet. */
const EmptyPage: React.FC = () => (
  <span className="ob-plate">
    <span className="absolute inset-[9%] rounded-[1.2rem] border-2 border-dashed border-[#cdb999]" />
    <NavIcon name="newStory" className="h-[30%] w-[30%] text-[#cfae84]" strokeWidth={0.7} />
  </span>
);

export interface HomeBookProps {
  greeting: string;
  name: string;
  dateLocale: string;
  stories: Story[];
  onRead: (story: Story, source: HTMLElement | null) => void;
  onNewStory: () => void;
}

export const HomeBook: React.FC<HomeBookProps> = ({ greeting, name, dateLocale, stories, onRead, onNewStory }) => {
  const { t } = useTranslation();
  useClothBand();
  const { band, binding } = useMemo(() => bandFor(new Date().getHours()), []);
  const today = useMemo(() => new Intl.DateTimeFormat(dateLocale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()), [dateLocale]);
  const marked = bookmarkedStory(stories);
  const others = stories.filter((story) => story.status === 'complete' && story.id !== marked?.id).slice(0, 4);

  const open = (story: Story, from: Element | null) =>
    onRead(story, (from?.closest('.ob-scene') ?? document).querySelector<HTMLElement>('.ob-page--right, .ob-page--only'));

  const newStoryButton = (
    <button type="button" onClick={onNewStory} className={cn(paperKey, 'bg-[var(--talea-surface-inset)] text-[var(--primary)] transition-[filter] hover:brightness-95')}>
      <NavIcon name="newStory" active className="h-[18px] w-[18px]" />
      {t('homeScreen.newStory')}
    </button>
  );
  const readButton = (story: Story, label: string) => (
    <button type="button" onClick={(event) => open(story, event.currentTarget)} className={cn(paperKey, 'talea-key bg-[var(--primary)] text-[var(--primary-foreground)] hover:brightness-[1.06]')}>
      <NavIcon name="stories" active className="h-5 w-5" />
      {label}
    </button>
  );

  const progress = marked && isReading(marked) ? Math.min(99, Math.max(4, Math.round(marked.profileState?.progressPct ?? 0))) : null;
  const markedLabel = !marked
    ? null
    : progress !== null
      ? t('homeScreen.book.bookmarkHere')
      : marked.profileState?.completionState === 'completed' ? t('homeScreen.book.fromYourShelf') : t('homeScreen.book.freshlyPrinted');

  const spreads: OpenBookSpread[] = [
    {
      key: 'today',
      label: marked?.title ?? greeting,
      picture: marked ? <PicturePage story={marked} /> : <EmptyPage />,
      text: (
        <span className="ob-text">
          <span className="ob-greeting block">
            <span className="block text-[14px] text-[var(--talea-book-ink-soft)]">{today}</span>
            <span role="heading" aria-level={1} className="mt-3 block text-[clamp(2rem,1.1rem+2.3vw,3.3rem)] leading-[1.02] tracking-[-0.025em]" style={{ fontFamily: 'var(--talea-font-display)' }}>
              {greeting},
              <span className="talea-hand talea-write mt-[0.12em] block w-fit pr-2 text-[1.12em] leading-[1.5] tracking-normal text-[var(--primary)]">{name}</span>
            </span>
          </span>
          {marked ? (
            <span className="mt-auto block">
              <span className="block text-[13.5px] font-semibold text-[var(--primary)]">{markedLabel}</span>
              <span className="mt-1 line-clamp-2 text-[1.3rem] leading-[1.14] tracking-[-0.01em] sm:text-[1.55rem]" style={{ fontFamily: 'var(--talea-font-display)' }}>{marked.title}</span>
              {progress !== null ? (
                <span className="mt-2.5 flex items-center gap-3 text-[13px] tabular-nums text-[var(--talea-book-ink-soft)]">
                  <span aria-hidden className="relative h-[3px] w-28 rounded-full bg-[#e3d3ba]"><span className="absolute inset-y-0 left-0 rounded-full bg-[var(--primary)]" style={{ width: `${progress}%` }} /></span>
                  {t('homeScreen.book.progress', { percent: progress })}
                </span>
              ) : null}
            </span>
          ) : (
            <span className="mt-auto block max-w-sm text-[1.05rem] leading-relaxed text-[var(--talea-book-ink-soft)]">{t('homeScreen.noStoriesDesc')}</span>
          )}
          <span className="mt-auto flex flex-wrap gap-2.5 pt-4 sm:mt-5 sm:pt-0">
            {marked ? readButton(marked, progress !== null ? t('homeScreen.book.continue') : t('homeScreen.book.read')) : null}
            <span className="ob-only-spread">{newStoryButton}</span>
          </span>
        </span>
      ),
    },
    ...others.map((story, position): OpenBookSpread => ({
      key: story.id,
      label: story.title,
      picture: <PicturePage story={story} />,
      text: (
        <span className="ob-text">
          <span className="block text-[13.5px] font-semibold text-[var(--primary)]">{genreLabel(story.config?.genre)}</span>
          <span role="heading" aria-level={2} className="mt-1 line-clamp-2 text-[1.3rem] leading-[1.1] tracking-[-0.015em] sm:mt-3 sm:line-clamp-4 sm:text-[clamp(1.6rem,1rem+1.7vw,2.5rem)]" style={{ fontFamily: 'var(--talea-font-display)' }}>{story.title}</span>
          {story.summary ? <span className="ob-only-spread ob-story-text mt-5 text-[15.5px] leading-[1.62] text-[#5c4336]">{story.summary}</span> : null}
          <span className="mt-auto flex pt-4 sm:pt-6">{readButton(story, t('homeScreen.book.read'))}</span>
          <span aria-hidden className="ob-folio">{(position + 1) * 2}</span>
        </span>
      ),
    })),
    ...(marked ? [{
      key: 'blank',
      label: t('homeScreen.book.blankTitle'),
      picture: <EmptyPage />,
      text: (
        <span className="ob-text">
          <span role="heading" aria-level={2} className="block text-[1.4rem] leading-[1.08] tracking-[-0.015em] sm:mt-3 sm:text-[clamp(1.8rem,1.1rem+2vw,2.9rem)]" style={{ fontFamily: 'var(--talea-font-display)' }}>{t('homeScreen.book.blankTitle')}</span>
          <span className="mt-2 block max-w-[21rem] text-[14px] leading-relaxed text-[var(--talea-book-ink-soft)] sm:mt-4 sm:text-[16px]">{t('homeScreen.book.blankText')}</span>
          <span className="mt-auto flex pt-3">
            <button type="button" onClick={onNewStory} className={cn(paperKey, 'talea-key bg-[var(--primary)] text-[var(--primary-foreground)] hover:brightness-[1.06]')}>
              <NavIcon name="newStory" active className="h-[18px] w-[18px]" />
              {t('homeScreen.newStory')}
            </button>
          </span>
        </span>
      ),
    }] : []),
  ];

  const cover = (
    <span className="ob-exlibris">
      <span className="block text-[14px]">{t('homeScreen.book.belongsTo')}</span>
      <span className="talea-hand mt-1 block text-[clamp(1.7rem,1.2rem+1.4vw,2.5rem)] text-[#b34a2d]">{name}</span>
    </span>
  );

  return (
    <div className="hb" data-cloth={band}>
      <div className="hb-cloth" aria-hidden />
      <div className="hb-inner mx-auto w-full max-w-[1280px] px-5 md:px-9 lg:px-12">
        <div className="hb-greeting pb-4 text-[var(--band-ink)]">
          <h1 className="text-[2.05rem] leading-[1.04] tracking-[-0.025em]" style={{ fontFamily: 'var(--talea-font-display)' }}>
            {greeting},{' '}
            <span className="talea-hand talea-write pr-2 text-[1.02em] leading-[1.4] tracking-normal">{name}</span>
          </h1>
        </div>
        <OpenBook
          spreads={spreads}
          cover={cover}
          cloth={binding}
          onPullRibbon={marked ? () => open(marked, null) : undefined}
          ribbonHint={t('homeScreen.book.pullHint')}
          labels={{ region: t('homeScreen.book.region'), previous: t('homeScreen.book.previousPage'), next: t('homeScreen.book.nextPage') }}
        />
        <button type="button" onClick={onNewStory} className="hb-new talea-key-paper mx-auto mt-24 min-h-12 w-full max-w-[430px] items-center justify-center gap-2 rounded-2xl px-5 text-[16px] font-bold">
          <Plus className="h-5 w-5" aria-hidden />
          {t('homeScreen.newStory')}
        </button>
      </div>
    </div>
  );
};

export default HomeBook;
