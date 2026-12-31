import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, List, ScrollText, Volume2, VolumeX } from 'lucide-react';

import { cn } from '../../../lib/utils';
import type { BookCloth } from '../../../components/book/bookCloth';
import { PaperSheet } from '../../../components/book/PaperSheet';
import { PagedBook, type BookPlace, type PagedBookHandle } from '../../../components/pagebook/PagedBook';
import type { BookSection, PageAnchor } from '../../../components/pagebook/typeset';
import { playPaper, usePaperSound, warmPaper } from '../../../utils/paperSound';
import { TEXT_SCALE_STEPS, type TextScaleId } from './readerText';
import type { ReadingMode } from './useReaderStorage';

interface BookReaderProps {
  title: string;
  meta: string;
  cloth: BookCloth;
  isDark: boolean;
  className?: string;
  sections: BookSection[];
  language?: string;
  unit: string;
  figureAspect?: number;
  coverUrl: string | null;
  scaleId: TextScaleId;
  scale: number;
  onScaleChange: (id: TextScaleId) => void;
  onModeChange: (mode: ReadingMode) => void;
  backLabel: string;
  onBack: () => void;
  /** Right-hand title page; `start` opens the book where the child left off. */
  opening: (start: () => void, resumeLabel: string | null) => React.ReactNode;
  ending: React.ReactNode;
  resume: PageAnchor | null;
  onPlace: (section: number, anchor: PageAnchor) => void;
  onEnd: () => void;
  onOpenImage: (src: string, alt: string) => void;
}

/** The frame around a book that is turned: title bar, table of contents, reading settings. */
export const BookReader: React.FC<BookReaderProps> = ({
  title, meta, cloth, isDark, className, sections, language, unit, figureAspect = 1, coverUrl, scaleId, scale, onScaleChange, onModeChange,
  backLabel, onBack, opening, ending, resume, onPlace, onEnd, onOpenImage,
}) => {
  const bookRef = useRef<PagedBookHandle>(null);
  const [place, setPlace] = useState<BookPlace | null>(null);
  const [folios, setFolios] = useState<number[]>([]);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const handlers = useRef({ onPlace, onEnd });
  handlers.current = { onPlace, onEnd };

  const start = useCallback(() => {
    if (resume) bookRef.current?.goToAnchor(resume);
    else bookRef.current?.goToSection(0);
  }, [resume]);

  const settle = useCallback((next: BookPlace) => {
    setPlace(next);
    if (next.section !== null && next.anchor) handlers.current.onPlace(next.section, next.anchor);
  }, []);

  // The end counts once the last page has really been looked at, not when it is leafed past.
  const atEnd = place?.atEnd ?? false;
  useEffect(() => {
    if (!atEnd) return undefined;
    const timer = window.setTimeout(() => handlers.current.onEnd(), 900);
    return () => window.clearTimeout(timer);
  }, [atEnd]);

  // Opening the audio device takes a slow phone a tenth of a second: do it while the
  // child looks at the title page, not in the middle of the first turn.
  useEffect(() => {
    const timer = window.setTimeout(() => warmPaper('turn'), 1400);
    return () => window.clearTimeout(timer);
  }, []);

  const cover = coverUrl && !coverFailed
    ? <div className="pb-mount"><img src={coverUrl} alt={`Titelbild: ${title}`} draggable={false} onError={() => setCoverFailed(true)} /></div>
    : null;
  const resumeLabel = resume ? `${unit} ${resume.section + 1}` : null;
  const openingPage = useMemo(() => opening(start, resumeLabel), [opening, start, resumeLabel]);

  return (
    <div
      className={cn('pb-root rd-scope', className)}
      data-book-landing
      data-cloth={cloth}
      data-theme={isDark ? 'dark' : 'light'}
      style={{ '--rd-scale': scale, '--pb-aspect': figureAspect } as React.CSSProperties}
    >
      <header className="pb-head-bar">
        <button type="button" className="pb-round" onClick={onBack} aria-label={backLabel}><ArrowLeft aria-hidden /></button>
        <div className="pb-head-text">
          <strong>{title}</strong>
          <span>{place?.section != null && sections.length > 1 ? `${unit} ${place.section + 1} von ${sections.length}` : meta}</span>
        </div>
        {sections.length > 1 ? (
          <button type="button" className="pb-round" onClick={() => setContentsOpen(true)} aria-label="Inhalt" aria-haspopup="dialog"><List aria-hidden /></button>
        ) : null}
        <ReadingMenu scaleId={scaleId} onScaleChange={onScaleChange} mode="pages" onModeChange={onModeChange} />
      </header>

      <PagedBook
        ref={bookRef}
        title={title}
        sections={sections}
        language={language}
        scale={scale}
        figureAspect={figureAspect}
        cover={cover}
        opening={openingPage}
        ending={ending}
        unit={unit}
        onPlace={settle}
        onOpenImage={onOpenImage}
        onBound={setFolios}
      />
      <p className="rd-visually-hidden" role="status">{place?.label}</p>

      <PaperSheet open={contentsOpen} onClose={() => setContentsOpen(false)} cloth={cloth} title="Inhalt" subtitle={title} wide>
        <ol className="pb-contents">
          {sections.map((section, index) => {
            const picture = section.figures.find((figure) => figure.src)?.src;
            return (
              <li key={section.key}>
                <button
                  type="button"
                  aria-current={place?.section === index ? 'true' : undefined}
                  onClick={() => { setContentsOpen(false); window.setTimeout(() => bookRef.current?.goToSection(index), 140); }}
                >
                  <span className="pb-contents-print">{picture ? <img src={picture} alt="" loading="lazy" /> : <b>{index + 1}</b>}</span>
                  <span className="pb-contents-text"><strong>{section.title || section.kicker}</strong><span>{section.title ? section.kicker : null}</span></span>
                  <span className="pb-contents-dots" aria-hidden />
                  <span className="pb-contents-page">{folios[index] ?? ''}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </PaperSheet>
    </div>
  );
};

/** Letter size, turning or scrolling, paper sounds. Shared by both ways of reading. */
export const ReadingMenu: React.FC<{
  scaleId: TextScaleId;
  onScaleChange: (id: TextScaleId) => void;
  /** Left out where there is only one way to read. */
  mode?: ReadingMode;
  onModeChange?: (mode: ReadingMode) => void;
}> = ({ scaleId, onScaleChange, mode, onModeChange }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', away);
    };
  }, [open]);
  return (
    <div ref={rootRef} className="pb-menu-root">
      <button type="button" className="pb-round" onClick={() => setOpen((value) => !value)} aria-label="Leseeinstellungen" aria-haspopup="true" aria-expanded={open}>
        <span className="rd-aa" aria-hidden>Aa</span>
      </button>
      {open ? <ReadingSettings scaleId={scaleId} onScaleChange={onScaleChange} mode={mode} onModeChange={onModeChange} /> : null}
    </div>
  );
};

export const ReadingSettings: React.FC<{
  scaleId: TextScaleId;
  onScaleChange: (id: TextScaleId) => void;
  /** Left out where there is only one way to read. */
  mode?: ReadingMode;
  onModeChange?: (mode: ReadingMode) => void;
}> = ({ scaleId, onScaleChange, mode, onModeChange }) => {
  const [sound, setSound] = usePaperSound();
  return (
    <div className="pb-menu">
      <div className="pb-menu-row" role="radiogroup" aria-label="Schriftgröße">
        {TEXT_SCALE_STEPS.map((step, index) => (
          <button key={step.id} type="button" role="radio" aria-checked={scaleId === step.id} aria-label={step.label} onClick={() => onScaleChange(step.id)}>
            <span className="rd-aa" style={{ fontSize: `${1 + index * 0.22}rem` }}>Aa</span>
          </button>
        ))}
      </div>
      {mode && onModeChange ? (
        <div className="pb-menu-row" role="radiogroup" aria-label="Leseart">
          <button type="button" role="radio" aria-checked={mode === 'pages'} onClick={() => onModeChange('pages')}><BookOpen aria-hidden /><span>Blättern</span></button>
          <button type="button" role="radio" aria-checked={mode === 'scroll'} onClick={() => onModeChange('scroll')}><ScrollText aria-hidden /><span>Scrollen</span></button>
        </div>
      ) : null}
      {mode !== 'scroll' ? (
        <button
          type="button"
          className="pb-menu-sound"
          role="switch"
          aria-checked={sound}
          onClick={() => { setSound(!sound); if (!sound) playPaper('turn'); }}
        >
          {sound ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
          <span>Papiergeräusche</span>
          <i aria-hidden />
        </button>
      ) : null}
    </div>
  );
};
