import React from "react";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion } from "framer-motion";
import { BookOpen, Check, ImageOff, Plus, Sparkles } from "lucide-react";

import type { Avatar, Story } from "../../../types/story";
import type { CharacterSeriesChoice } from "../wizard-steps/StepCharacterSeries";
import { wereStoryImagesSkipped } from "../../../utils/storyQualityGate";
import ProgressiveImage from "@/components/common/ProgressiveImage";
import { TaleaCardMenu, type TaleaCardMenuAction } from "@/components/talea/TaleaCardMenu";
import { taleaDisplayFont } from "@/components/talea/TaleaPastelPrimitives";
import { cn } from "@/lib/utils";
import { BlankBook } from "@/components/book/BookShelf";
import { StoryBook } from "@/components/book/StoryBook";
import { HeroStage } from "@/components/book/HeroStage";
import { clothFor } from "@/components/book/bookCloth";
import RevealImage from "@/components/common/RevealImage";
import { RecordSleeve } from "@/components/audio/RecordPlayer";
import { genreLabel } from "../../../utils/genreLabel";
import { Rail } from "../../Library/components/Rail";
import {
  episodeWord,
  isNewStory,
  isStoryRead,
  joinNames,
  seriesEpisodeOf,
  seriesIdOf,
  type SeriesShelf,
} from "./storyShelves";

export function formatStoryDate(value: string, locale = "de-DE") {
  return new Date(value).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" });
}

export function storyPreviewText(story: Story) {
  if (story.status === "error") return "Diese Geschichte konnte nicht fertig werden. Die Story-Münze geht automatisch zurück; starte sie einfach neu.";
  if (story.status === "generating") return story.summary || story.description || "Talea schreibt gerade an dieser Geschichte …";
  return story.summary || story.description || null;
}

/**
 * Cover-Darstellung ohne Crop: Die Story-Cover werden quadratisch (1024x1024)
 * generiert. Statt sie in flache Container zu quetschen (object-cover schnitt
 * Köpfe ab), zeigt das Bild sich vollständig (object-contain) über einer
 * unscharfen Version seiner selbst, die den Container füllt.
 */
export const StoryCoverMedia: React.FC<{
  src?: string | null;
  alt: string;
  loading?: "lazy" | "eager";
  fetchPriority?: "high" | "low" | "auto";
  revealDelayMs?: number;
  fallbackIconClassName?: string;
  rounded?: string;
}> = ({ src, alt, loading = "lazy", fetchPriority = "auto", revealDelayMs = 0, fallbackIconClassName = "h-12 w-12", rounded = "rounded-[18px]" }) => (
  <div className={cn("relative h-full w-full overflow-hidden", rounded)}>
    {src ? (
      <img
        src={src}
        alt=""
        loading={loading}
        decoding="async"
        aria-hidden
        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-75 blur-xl"
      />
    ) : null}
    <ProgressiveImage
      src={src}
      alt={alt}
      loading={loading}
      fetchPriority={fetchPriority}
      revealDelayMs={revealDelayMs}
      containerClassName="relative h-full w-full"
      imageClassName="object-contain transition-transform duration-700 ease-out group-hover:scale-[1.03]"
      fallback={
        <div className="flex h-full w-full items-center justify-center [background:var(--talea-gradient-nature)] text-[var(--talea-text-tertiary)]">
          <BookOpen className={fallbackIconClassName} />
        </div>
      }
    />
  </div>
);

/** Same pill as on the start page: a breathing dot while Talea writes, the danger colour when it failed. */
export const StoryStatusChip: React.FC<{ status: Story["status"] }> = ({ status }) => {
  const { t } = useTranslation();
  if (status === "complete") return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-[var(--talea-surface-primary)] px-2.5 py-1 text-[12px] font-semibold shadow-[var(--talea-shadow-soft)]",
        status === "error" ? "text-[var(--talea-danger)]" : "text-[var(--talea-text-primary)]",
      )}
    >
      {status === "generating" ? <span aria-hidden className="talea-breathe h-1.5 w-1.5 rounded-full bg-[var(--primary)]" /> : null}
      {t(`storiesScreen.status.${status}`, status)}
    </span>
  );
};

export const StoryImageSkipChip: React.FC = () => (
  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--talea-surface-primary)] px-2.5 py-1 text-[12px] font-semibold text-[var(--talea-warning)] shadow-[var(--talea-shadow-soft)]">
    <ImageOff className="h-3.5 w-3.5" aria-hidden="true" />
    Bilder übersprungen
  </span>
);

/** Chapter books show their progress while the job is still writing; `compact` for narrow cards. */
export const BookChip: React.FC<{ story: Story; compact?: boolean }> = ({ story, compact }) => {
  const book = story.metadata?.book;
  if (book?.format !== "chapter-book") return null;
  const label = book.state === "complete"
    ? compact ? "Kapitelbuch" : `Kapitelbuch · ${book.chaptersPlanned} Kapitel`
    : compact ? `Kapitelbuch · ${book.chaptersReady}/${book.chaptersPlanned}` : `Kapitelbuch · ${book.chaptersReady}/${book.chaptersPlanned} geschrieben`;
  return (
    <span className="inline-flex rounded-full border border-[var(--talea-border-light)] bg-[var(--talea-glass-bg)] px-3 py-1 text-[11px] font-semibold text-[var(--talea-text-primary)] shadow-sm backdrop-blur">
      {label}
    </span>
  );
};

const NewBadge: React.FC = () => (
  <span className="rounded-md bg-[var(--primary)] px-2 py-0.5 text-[12px] font-bold text-[var(--primary-foreground)]">Neu</span>
);

/** The children's avatars as small overlapping faces; the names are read out, not shown. */
export const AvatarFaces: React.FC<{ people: Array<Pick<Avatar, "id" | "name" | "imageUrl">>; max?: number; className?: string }> = ({ people, max = 3, className }) => {
  if (!people.length) return null;
  const visible = people.slice(0, max);
  const rest = people.length - visible.length;
  return (
    <span className={cn("inline-flex items-center", className)}>
      <span className="flex -space-x-2" aria-hidden="true">
        {visible.map((person) => person.imageUrl ? (
          <img key={person.id} src={person.imageUrl} alt="" loading="lazy" decoding="async" className="h-6 w-6 rounded-full bg-[var(--talea-surface-inset)] object-cover object-top ring-2 ring-[var(--talea-surface-primary)]" />
        ) : (
          <span key={person.id} className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--talea-accent-terracotta-soft)] text-[10px] font-bold text-[var(--primary)] ring-2 ring-[var(--talea-surface-primary)]">
            {person.name.trim().charAt(0).toUpperCase()}
          </span>
        ))}
      </span>
      {rest > 0 ? <span className="ml-1.5 text-[12px] font-semibold text-[var(--talea-text-tertiary)]" aria-hidden="true">+{rest}</span> : null}
      <span className="sr-only">Mit {joinNames(people.map((person) => person.name), 6)}</span>
    </span>
  );
};

/** The series lead's pool portrait (square, full picture), cropped into a round medallion. */
export const SeriesPortrait: React.FC<{ src?: string; size?: "sm" | "md" | "lg"; className?: string }> = ({ src, size = "md", className }) => (
  <span
    aria-hidden="true"
    className={cn(
      "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white shadow-[0_6px_16px_rgba(40,20,10,0.16)] ring-2 ring-[var(--talea-surface-primary)]",
      size === "sm" ? "h-9 w-9" : size === "md" ? "h-12 w-12" : "h-20 w-20 sm:h-24 sm:w-24",
      className,
    )}
  >
    {src ? <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <Sparkles className="h-1/2 w-1/2 text-[var(--primary)]" />}
  </span>
);

/** Section header of the library: a line that places it, title, one line of why, optional action on the right. */
export const LibrarySectionHeading: React.FC<{ id: string; eyebrow?: string; title: string; subtitle?: string; action?: React.ReactNode }> = ({ id, eyebrow, title, subtitle, action }) => (
  <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-1">
    <div className="min-w-0">
      {eyebrow ? <p className="text-[14px] font-semibold text-[var(--primary)]">{eyebrow}</p> : null}
      <h2 id={id} className="mt-0.5 text-[1.9rem] leading-[1.06] tracking-[-0.02em] text-[var(--talea-text-primary)] [text-wrap:balance] md:text-[2.5rem]" style={{ fontFamily: taleaDisplayFont }}>
        {title}
      </h2>
      {subtitle ? <p className="mt-1.5 max-w-2xl text-[15px] leading-snug text-[var(--talea-text-secondary)]">{subtitle}</p> : null}
    </div>
    {action}
  </div>
);

export interface LibraryHeroAction {
  label: string;
  icon?: React.ReactNode;
  /** Gets the book or print that was tapped, so it can open from its own place. */
  onClick: (source?: HTMLElement | null) => void;
}

/**
 * The recommended title, set up at the front of the shelf. A story stands there as a book, a doku as a print; in both
 * cases the picture keeps its own format, nothing is cropped and no text runs over it.
 */
export const LibraryHero: React.FC<{
  ariaLabel?: string;
  /** Binds the picture as a book with this id's cloth; without it the picture is shown as a print. */
  bookId?: string;
  bookTitle?: string;
  bookImprint?: string | null;
  inProgress?: boolean;
  imageUrl?: string;
  /** Shows the picture as the sleeve of this record. */
  recordId?: string;
  eyebrow: string;
  title: string;
  text?: string | null;
  meta?: string;
  portraitUrl?: string;
  primary: LibraryHeroAction;
  secondary?: LibraryHeroAction;
}> = ({ ariaLabel = "Weiterlesen", bookId, bookTitle, bookImprint, inProgress, imageUrl, recordId, eyebrow, title, text, meta, portraitUrl, primary, secondary }) => {
  const mediaRef = React.useRef<HTMLButtonElement>(null);
  // "Glühwürmchen" has to fit its column in one piece: the longest word limits the size of the title.
  const longestWord = Math.max(8, ...title.split(/[\s\-–]+/).map((word) => word.length));
  return (
    <section aria-label={ariaLabel} className="lib-hero" data-cloth={bookId ? clothFor(bookId) : undefined}>
      <div className="lib-hero-row">
        <button ref={mediaRef} type="button" tabIndex={-1} aria-hidden onClick={() => primary.onClick(mediaRef.current)} className={bookId ? "lib-hero-book tb-hit" : recordId ? "lib-hero-record" : "lib-hero-print"}>
          {bookId ? (
            <StoryBook id={bookId} title={bookTitle ?? title} coverUrl={imageUrl} imprint={bookImprint} inProgress={inProgress} loading="eager" />
          ) : recordId ? (
            <RecordSleeve id={recordId} coverUrl={imageUrl} title={title} />
          ) : imageUrl ? (
            <span data-open-from className="block"><RevealImage src={imageUrl} alt="" loading="eager" draggable={false} /></span>
          ) : null}
        </button>
        <div className="lib-hero-copy">
          <div className="flex items-center gap-2.5">
            {portraitUrl ? <SeriesPortrait src={portraitUrl} size="sm" /> : null}
            <span className="text-[14.5px] font-semibold text-[var(--primary)]">{eyebrow}</span>
          </div>
          <h2 className="lib-hero-title mt-2.5 line-clamp-4 leading-[1] tracking-[-0.028em] text-[var(--talea-text-primary)] [text-wrap:balance]" style={{ fontFamily: taleaDisplayFont, "--word": longestWord } as React.CSSProperties}>{title}</h2>
          {text ? <p className="mt-4 line-clamp-4 max-w-[34rem] text-[16px] leading-relaxed text-[var(--talea-text-secondary)] sm:text-[17px]">{text}</p> : null}
          {meta ? <p className="mt-2.5 text-[14px] text-[var(--talea-text-tertiary)]">{meta}</p> : null}
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => primary.onClick(mediaRef.current)} className="talea-key inline-flex min-h-13 w-fit items-center gap-2 rounded-2xl bg-[var(--primary)] px-6 text-[16px] font-bold text-[var(--primary-foreground)] hover:brightness-[1.06] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--primary)]">
              {primary.icon}
              {primary.label}
            </button>
            {secondary ? (
              <button type="button" onClick={() => secondary.onClick(null)} className="inline-flex min-h-13 w-fit items-center gap-2 rounded-2xl bg-[var(--talea-surface-inset)] px-5 text-[15px] font-semibold text-[var(--primary)] transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]">
                {secondary.icon}
                {secondary.label}
              </button>
            ) : null}
          </div>
        </div>
      </div>
      {bookId ? <div aria-hidden className="talea-board lib-hero-board" /> : null}
    </section>
  );
};

const tileWidth = "w-[9.2rem] shrink-0 snap-start sm:w-[10.8rem]";

/** One episode of a series: every volume is bound in the series' cloth, the imprint counts. */
export const SeriesEpisodeTile: React.FC<{
  story: Story;
  seriesId: string;
  episode: number | null;
  menu: TaleaCardMenuAction[];
  onOpen: (source: HTMLElement) => void;
  now?: number;
  index?: number;
}> = ({ story, seriesId, episode, menu, onOpen, now, index = 0 }) => {
  const label = episode ? `Folge ${episode}` : null;
  const read = isStoryRead(story);
  const fresh = isNewStory(story, now);
  const writing = story.status === "generating";
  const failed = story.status === "error";
  // While it is written the story only has the server's placeholder title.
  const title = writing ? "Neue Folge entsteht" : story.title;
  return (
    <div className={cn("group tb-shelve relative", tileWidth)} style={{ "--i": Math.min(index, 8) } as React.CSSProperties}>
      <button
        type="button"
        onClick={(event) => onOpen(event.currentTarget)}
        className="tb-hit block w-full text-left"
        aria-label={`${label ? `${label}: ` : ""}${title}${read ? " (gelesen)" : fresh ? " (neu)" : failed ? " (fehlgeschlagen)" : ""}`}
      >
        <StoryBook
          id={story.id}
          cloth={clothFor(seriesId)}
          title={title}
          coverUrl={story.coverImageUrl}
          status={story.status}
          isNew={fresh}
          inProgress={story.profileState?.completionState === "in_progress"}
          imprint={[label, writing ? "wird geschrieben" : failed ? "nicht fertig" : read ? "gelesen" : null].filter(Boolean).join(" · ") || null}
        />
      </button>
      <TaleaCardMenu actions={menu} label={`Aktionen für ${title}`} className="!absolute right-1.5 top-1.5 z-10" />
    </div>
  );
};

/** The last place in a series row: the next volume is still blank and one tap away. */
export const SeriesNextTile: React.FC<{ episode: number; avatarNames: string[]; onCreate: () => void }> = ({ episode, avatarNames, onCreate }) => {
  const names = joinNames(avatarNames);
  return (
    <div className={tileWidth}>
      <BlankBook
        label={`Folge ${episode}`}
        note={names ? `Mit ${names} weitererzählen` : "Wie geht es weiter?"}
        ariaLabel={`Folge ${episode} erstellen${names ? ` mit ${names}` : ""}`}
        onClick={onCreate}
      />
    </div>
  );
};

/** One row per series: portrait, the episodes in reading order, and the next episode at the end. */
export const SeriesRow: React.FC<{
  shelf: SeriesShelf;
  menuFor: (story: Story) => TaleaCardMenuAction[];
  onOpenEpisode: (story: Story, source: HTMLElement) => void;
  onOpenSeries: () => void;
  onCreateNext: () => void;
  now?: number;
}> = ({ shelf, menuFor, onOpenEpisode, onOpenSeries, onCreateNext, now }) => {
  const subtitle = [
    shelf.completeCount ? episodeWord(shelf.completeCount) : "Erste Folge",
    shelf.unreadCount ? `${shelf.unreadCount} ungelesen` : null,
    shelf.avatars.length ? `mit ${joinNames(shelf.avatars.map((avatar) => avatar.name), 2)}` : null,
  ].filter(Boolean).join(" · ");
  // Open the row where reading continues; when everything is read, at the newest episode next to "Wie geht es weiter?".
  const startIndex = shelf.firstUnreadIndex >= 0 ? shelf.firstUnreadIndex : Math.max(0, shelf.episodes.length - 1);
  return (
    <Rail
      title={shelf.title}
      titleAs="h3"
      subtitle={subtitle}
      leading={<SeriesPortrait src={shelf.portraitUrl} className="max-sm:h-10 max-sm:w-10" />}
      actionLabel="Alle Folgen"
      onAction={onOpenSeries}
      startIndex={startIndex}
      board
    >
      {shelf.episodes.map((story, index) => (
        <SeriesEpisodeTile
          key={story.id}
          story={story}
          seriesId={shelf.id}
          index={index}
          episode={seriesEpisodeOf(story) ?? (story.status === "generating" ? shelf.nextEpisode : null)}
          menu={menuFor(story)}
          onOpen={(source) => onOpenEpisode(story, source)}
          now={now}
        />
      ))}
      {!shelf.generating && shelf.nextEpisode ? (
        <SeriesNextTile episode={shelf.nextEpisode} avatarNames={shelf.avatars.filter((avatar) => shelf.lastAvatarIds.includes(avatar.id)).map((avatar) => avatar.name)} onCreate={onCreateNext} />
      ) : null}
    </Rail>
  );
};

/**
 * Figures the family has not met yet. Prominent (no series started) it explains the idea; otherwise it is a quiet strip
 * under the series rows.
 */
export const SeriesDiscover: React.FC<{
  series: CharacterSeriesChoice[];
  prominent?: boolean;
  onStart: (series: CharacterSeriesChoice) => void;
}> = ({ series, prominent, onStart }) => {
  if (!series.length) return null;
  // Inside the sentence an article is lower case: "Trefft Kapitän Blubbert, die Nebelfee …".
  const names = series.map((entry) => (entry.characterName || entry.title).replace(/^(Der|Die|Das) /, (article) => article.toLowerCase()));
  return (
    <div className={prominent ? undefined : "pt-2"}>
      {prominent ? (
        <div className="max-w-2xl">
          <p className="text-[14px] font-semibold text-[var(--primary)]">Neu: Figurenabenteuer</p>
          <h3 className="mt-1 text-[1.8rem] leading-[1.06] tracking-[-0.02em] text-[var(--talea-text-primary)] [text-wrap:balance] sm:text-[2.3rem]" style={{ fontFamily: taleaDisplayFont }}>
            Serien, in denen eure Avatare mitspielen
          </h3>
          <p className="mt-1.5 text-[15px] leading-snug text-[var(--talea-text-secondary)]">
            Trefft {joinNames(names, 2)}. Jede Folge erzählt eure gemeinsame Geschichte weiter, wie bei einer richtigen Serie.
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="text-[1.35rem] leading-tight text-[var(--talea-text-primary)]" style={{ fontFamily: taleaDisplayFont }}>Neue Figuren kennenlernen</h3>
          <p className="text-[13px] text-[var(--talea-text-secondary)]">Jede Figur bringt ihre eigene Serie mit.</p>
        </div>
      )}
      <ul className="-mx-4 mt-5 flex snap-x scroll-px-4 gap-3.5 overflow-x-auto px-4 pb-4 [scrollbar-width:none] md:-mx-6 md:px-6 lg:mx-0 lg:flex-wrap lg:px-1 [&::-webkit-scrollbar]:hidden">
        {series.map((entry) => (
          <li key={entry.id} className="w-[8.6rem] shrink-0 snap-start">
            <button type="button" onClick={() => onStart(entry)} className="hero-hit block w-full text-left" aria-label={`${entry.title}: erste Folge erstellen`}>
              <HeroStage
                id={entry.id}
                name={entry.characterName || entry.title}
                imageUrl={entry.imageUrl}
                note={<span className="inline-flex items-center gap-1 font-semibold text-[var(--primary)]"><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Folge 1</span>}
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** A free story as a book on the board; who plays along and when it was written stands on the shelf label below. */
export const LibraryStoryCard: React.FC<{
  story: Story;
  index: number;
  eyebrow?: string | null;
  menu: TaleaCardMenuAction[];
  onOpen: (source: HTMLElement) => void;
  now?: number;
}> = ({ story, index, eyebrow, menu, onOpen, now }) => {
  const read = isStoryRead(story);
  const imagesSkipped = wereStoryImagesSkipped(story);
  const people = story.config?.avatars ?? [];
  return (
    <article className="shelf-cell group">
      <div className="tb-shelve relative px-[9%] sm:px-[10%]" style={{ "--i": Math.min(index, 12) } as React.CSSProperties}>
        <button type="button" onClick={(event) => onOpen(event.currentTarget)} className="tb-hit block w-full text-left" aria-label={`${story.title} öffnen`}>
          <StoryBook
            id={seriesIdOf(story) ?? story.id}
            title={story.title}
            coverUrl={story.coverImageUrl}
            imprint={eyebrow ?? genreLabel(story.config?.genre)}
            status={story.status}
            isNew={isNewStory(story, now)}
            inProgress={story.profileState?.completionState === "in_progress"}
            loading={index < 5 ? "eager" : "lazy"}
          />
        </button>
        <TaleaCardMenu actions={menu} label={`Aktionen für ${story.title}`} className="!absolute right-[calc(10%+0.35rem)] top-1.5 z-10" />
      </div>
      <div aria-hidden className="talea-board shelf-board" />
      <div className="mt-3 flex min-h-7 flex-wrap items-center gap-x-2 gap-y-1.5 px-[10%] text-[12.5px] text-[var(--talea-text-secondary)]">
        {story.status !== "complete" ? <StoryStatusChip status={story.status} /> : <AvatarFaces people={people} />}
        {read ? <span className="inline-flex items-center gap-1 font-semibold text-[var(--primary)]"><Check className="h-3.5 w-3.5" aria-hidden="true" /> Gelesen</span> : <span>{formatStoryDate(story.createdAt)}</span>}
        {imagesSkipped ? <StoryImageSkipChip /> : null}
        <BookChip story={story} compact />
      </div>
    </article>
  );
};

/** The list view: a smaller cover, the summary and the state in one row. */
export const ListStoryRow: React.FC<{
  story: Story;
  index: number;
  eyebrow?: string | null;
  menu: TaleaCardMenuAction[];
  onOpen: (source: HTMLElement) => void;
  now?: number;
}> = ({ story, index, eyebrow, menu, onOpen, now }) => {
  const reduceMotion = useReducedMotion();
  const imagesSkipped = wereStoryImagesSkipped(story);
  const read = isStoryRead(story);
  const fresh = isNewStory(story, now);
  return (
    <motion.article
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.04, duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
      className="group relative flex items-start gap-2 rounded-[1.375rem] border border-[var(--talea-border-light)] bg-[var(--talea-surface-primary)] p-2.5 pr-3 shadow-[var(--talea-shadow-soft)] transition-shadow hover:shadow-[var(--talea-shadow-medium)]"
    >
      <button type="button" onClick={(event) => onOpen(event.currentTarget)} className="flex min-w-0 flex-1 items-center gap-3.5 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-[var(--primary)] sm:gap-4" aria-label={`${story.title} öffnen`}>
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[var(--talea-media-skeleton)] sm:h-24 sm:w-24">
          <StoryCoverMedia src={story.coverImageUrl} alt="" revealDelayMs={index * 30} fallbackIconClassName="h-8 w-8" />
        </div>
        <div className="min-w-0 flex-1">
          {eyebrow ? <p className="truncate text-[11.5px] font-bold text-[var(--talea-text-tertiary)]">{eyebrow}</p> : null}
          <h3 className="line-clamp-2 text-[17px] font-semibold leading-snug text-[var(--talea-text-primary)]" style={{ fontFamily: taleaDisplayFont }}>
            {story.title}
          </h3>
          <p className="mt-0.5 line-clamp-1 text-[15px] text-[var(--talea-text-secondary)] sm:line-clamp-2">{storyPreviewText(story)}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-[var(--talea-text-tertiary)]">
            {story.status !== "complete" ? <StoryStatusChip status={story.status} /> : null}
            {imagesSkipped ? <StoryImageSkipChip /> : null}
            <BookChip story={story} />
            {fresh ? <NewBadge /> : null}
            {read ? <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300"><Check className="h-3.5 w-3.5" aria-hidden="true" /> Gelesen</span> : null}
            <AvatarFaces people={story.config?.avatars ?? []} />
            <span>{formatStoryDate(story.createdAt)}</span>
          </div>
        </div>
      </button>
      <TaleaCardMenu actions={menu} label={`Aktionen für ${story.title}`} tone="surface" className="self-start" />
    </motion.article>
  );
};
