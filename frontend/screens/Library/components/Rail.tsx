import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { taleaDisplayFont } from "@/components/talea/TaleaPastelPrimitives";
import { episodeLabel, formatRelease, type LibraryEpisodeCard } from "../libraryShared";
import { EpisodeVolume } from "./EpisodeVolume";

/** A horizontal shelf like a streaming row: swipe on phones, arrow buttons on wider screens. */
export const Rail: React.FC<{
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Shown before the title, e.g. the portrait of a series figure. */
  leading?: React.ReactNode;
  /** A row inside a titled section is one heading level deeper. */
  titleAs?: "h2" | "h3";
  /** Opens the row at this tile (e.g. the first unread episode) instead of at the first one. */
  startIndex?: number;
  /** Stands the tiles (books) on a shelf board. */
  board?: boolean;
  children: React.ReactNode;
}> = ({ title, subtitle, actionLabel, onAction, leading, titleAs: Title = "h2", startIndex = 0, board, children }) => {
  const scroller = useRef<HTMLDivElement>(null);
  const startedRef = useRef(false);
  const [edges, setEdges] = useState({ start: true, end: false });

  const update = useCallback(() => {
    const element = scroller.current;
    if (!element) return;
    const next = { start: element.scrollLeft < 8, end: element.scrollLeft + element.clientWidth >= element.scrollWidth - 8 };
    setEdges((previous) => previous.start === next.start && previous.end === next.end ? previous : next);
  }, []);

  useEffect(() => {
    update();
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [update, children]);

  // Once, before the first paint: no visible jump, and later swipes are never taken back. A tile that is already fully
  // visible at the start needs no scrolling (wide screens).
  useLayoutEffect(() => {
    if (startedRef.current || startIndex <= 0) return;
    const element = scroller.current;
    const tile = element?.children[startIndex] as HTMLElement | undefined;
    if (!element || !tile) return;
    startedRef.current = true;
    const offset = tile.getBoundingClientRect().left - element.getBoundingClientRect().left + element.scrollLeft;
    if (offset + tile.offsetWidth <= element.clientWidth) return;
    const padding = parseFloat(getComputedStyle(element).scrollPaddingLeft) || 0;
    element.scrollLeft = offset - padding;
    update();
  }, [startIndex, children, update]);

  const scrollBy = (direction: 1 | -1) => {
    const element = scroller.current;
    if (element) element.scrollBy({ left: direction * element.clientWidth * 0.85, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <section className="min-w-0">
      {/* Title and action share one row; a subtitle without a portrait gets the full width below,
          so a long line never squeezes the title into a narrow column next to "Alle ansehen". */}
      <div className="mb-3 px-1">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {leading}
          <div className="min-w-0">
            <Title className="line-clamp-2 text-[1.45rem] leading-[1.12] tracking-[-0.012em] text-[var(--talea-text-primary)] [text-wrap:balance] md:text-[1.75rem]" style={{ fontFamily: taleaDisplayFont }}>
              {title}
            </Title>
            {leading && subtitle ? <p className="mt-0.5 text-[14px] text-[var(--talea-text-secondary)]">{subtitle}</p> : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {actionLabel && onAction ? (
            <button
              type="button"
              onClick={onAction}
              className={cn(
                "inline-flex h-10 items-center gap-0.5 rounded-full px-3 text-[14px] font-semibold text-[var(--primary)] hover:bg-[var(--talea-surface-inset)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]",
                // Next to a portrait the title needs the room on phones: the action shrinks to its arrow.
                leading ? "max-sm:w-10 max-sm:justify-center max-sm:bg-[var(--talea-surface-inset)] max-sm:px-0" : undefined,
              )}
            >
              <span className={leading ? "max-sm:sr-only" : undefined}>{actionLabel}</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
          <div className="hidden gap-1 md:flex">
            {([-1, 1] as const).map((direction) => (
              <button
                key={direction}
                type="button"
                onClick={() => scrollBy(direction)}
                disabled={direction === -1 ? edges.start : edges.end}
                aria-label={direction === -1 ? "Zurückblättern" : "Weiterblättern"}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--talea-surface-inset)] text-[var(--talea-text-primary)] transition-opacity hover:brightness-95 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
              >
                {direction === -1 ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
              </button>
            ))}
          </div>
        </div>
      </div>
      {!leading && subtitle ? <p className="mt-0.5 max-w-2xl text-[14px] leading-snug text-[var(--talea-text-secondary)]">{subtitle}</p> : null}
      </div>
      <div
        ref={scroller}
        onScroll={update}
        className={cn(
          "-mx-4 flex snap-x snap-mandatory overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] md:-mx-6 md:scroll-px-6 md:px-6 [&::-webkit-scrollbar]:hidden",
          board ? "relative z-[1] items-end gap-6 pt-7 sm:gap-8 lg:-mx-8 lg:scroll-px-8 lg:px-8" : "-mt-2 gap-6 pb-4 pt-3 md:gap-8 lg:-mx-3 lg:scroll-px-3 lg:px-3",
        )}
      >
        {children}
      </div>
      {board ? <div aria-hidden className="talea-board -mx-1 -mt-px" /> : null}
    </section>
  );
};

/** One episode in a row: the volume, its title under it, and one line that says where the child is. */
export const EpisodeTile: React.FC<{
  card: LibraryEpisodeCard;
  seriesSlug: string;
  seriesTitle?: string;
  onOpen: (source: HTMLElement) => void;
  wide?: boolean;
}> = ({ card, seriesSlug, seriesTitle, onOpen, wide }) => {
  const upcoming = !card.available && !card.locked;
  return (
    <button
      type="button"
      onClick={(event) => onOpen(event.currentTarget)}
      disabled={upcoming}
      className={cn("ep-hit shrink-0 self-start snap-start text-left", wide ? "w-[74vw] max-w-[22rem] sm:w-[22rem]" : "w-[62vw] max-w-[17rem] sm:w-[17rem]")}
      aria-label={`${episodeLabel(card)}: ${card.title}${card.locked ? " (mit Abo)" : upcoming ? ` (erscheint ${formatRelease(card.publishAt)})` : ""}`}
    >
      <EpisodeVolume card={card} seriesSlug={seriesSlug} />
      <span className="mt-6 block">
        <span className="ep-title line-clamp-2">{card.title}</span>
        <EpisodeMeta card={card} seriesTitle={seriesTitle} />
      </span>
    </button>
  );
};

export const EpisodeMeta: React.FC<{ card: LibraryEpisodeCard; seriesTitle?: string }> = ({ card, seriesTitle }) => (
  <span className="ep-meta mt-1 flex flex-wrap items-center gap-x-1.5">
    <span>{seriesTitle ?? episodeLabel(card)}</span>
    <span aria-hidden="true">·</span>
    {card.progress === "finished" ? (
      <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" /> Gelesen</span>
    ) : card.progress === "started" ? (
      <span>Weiter bei Kapitel {card.chapterIndex + 1}</span>
    ) : !card.available && !card.locked ? (
      <span>noch eingepackt</span>
    ) : (
      <span>{card.readingMinutes || "~10"} Min.</span>
    )}
  </span>
);
