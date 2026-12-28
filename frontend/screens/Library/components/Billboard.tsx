import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BookOpen, Library } from "lucide-react";
import { clothFor } from "@/components/book/bookCloth";
import { clothButtonClass } from "@/components/book/AreaHeader";
import { formatRelease, ORIGINALS_NAME, type LibrarySeriesCard } from "../libraryShared";

const ROTATE_MS = 9000;

/**
 * The top of Talea Originals: one series at a time lies open, its words on its
 * own cloth and the whole picture beside them. The other series wait as small
 * pictures, so a child picks by what it sees.
 */
export const Billboard: React.FC<{
  series: LibrarySeriesCard[];
  onRead: (series: LibrarySeriesCard, source: HTMLElement | null) => void;
  onOpenSeries: (series: LibrarySeriesCard) => void;
}> = ({ series, onRead, onOpenSeries }) => {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const pictureRef = useRef<HTMLDivElement>(null);
  const current = series[index % Math.max(1, series.length)];

  const go = useCallback((next: number) => setIndex((next + series.length) % series.length), [series.length]);

  useEffect(() => {
    if (series.length < 2 || paused || reduceMotion) return;
    const timer = window.setTimeout(() => go(index + 1), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, reduceMotion, series.length, go]);

  if (!current) return null;
  const meta = [`${current.ageBand.replace("-", "–")} Jahre`, current.genre.split(",")[0], current.nextRelease ? null : current.releaseLabel].filter(Boolean);
  const open = () => (current.readNext ? onRead(current, pictureRef.current) : onOpenSeries(current));

  return (
    <section
      aria-roledescription="Karussell"
      aria-label={`${ORIGINALS_NAME}: Reihen`}
      className="og-board"
      data-cloth={clothFor(current.slug)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div ref={pictureRef} className="og-board-picture">
        <AnimatePresence initial={false}>
          <motion.button
            key={current.id}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="og-board-print"
            onClick={open}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 90, rotate: 5 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -50, rotate: -4 }}
            transition={{ duration: reduceMotion ? 0 : 0.7, ease: [0.22, 0.9, 0.24, 1] }}
          >
            {current.coverImageUrl ? <img src={current.coverImageUrl} alt="" draggable={false} /> : null}
          </motion.button>
        </AnimatePresence>
      </div>

      <div className="og-board-copy">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : -8 }}
            transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.2, 0.65, 0.3, 0.9] }}
          >
            <h2 className="og-board-title">{current.title}</h2>
            <p className="mt-4 line-clamp-3 max-w-xl sm:line-clamp-4 text-[16px] leading-relaxed sm:text-[17px]">{current.logline}</p>
            <p className="mt-3 text-[14px] opacity-85">{meta.join(" · ")}</p>
            {current.nextRelease ? <p className="mt-1 text-[14px] opacity-85">Nächste Folge: {formatRelease(current.nextRelease)}</p> : null}
            <div className="mt-6 flex flex-wrap gap-3">
              {current.readNext ? (
                <button type="button" onClick={open} className={clothButtonClass}>
                  <BookOpen className="h-5 w-5" aria-hidden="true" />
                  {current.readNext.label}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onOpenSeries(current)}
                className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[color-mix(in_srgb,var(--cloth-deep)_45%,transparent)] px-5 text-[15px] font-semibold transition-colors hover:bg-[color-mix(in_srgb,var(--cloth-deep)_72%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--on-cloth)]"
              >
                <Library className="h-5 w-5" aria-hidden="true" />
                Alle Folgen
              </button>
            </div>
          </motion.div>
        </AnimatePresence>

        {series.length > 1 ? (
          <div className="og-board-pick mt-7" role="tablist" aria-label="Reihe wählen">
            {series.map((entry, entryIndex) => (
              <button key={entry.id} type="button" role="tab" aria-selected={entryIndex === index} aria-label={entry.title} onClick={() => go(entryIndex)}>
                {entry.coverImageUrl ? <img src={entry.coverImageUrl} alt="" draggable={false} /> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
};
