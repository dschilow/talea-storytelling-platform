import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Binoculars, CircleHelp, Clock, Flag, LoaderCircle, Stamp } from 'lucide-react';

import type { Doku } from '../../../types/doku';
import { FlipPad, type FlipPadHandle, type PadSheet } from '../../../components/notepad/FlipPad';
import { playPaper, warmPaper } from '../../../utils/paperSound';
import { ReadingMenu } from '../../Story/reader/BookReader';
import { ImageLightbox } from '../../Story/reader/ImageLightbox';
import { estimateReadingMinutes } from '../../Story/reader/readerText';
import { clearChapterPosition, readSavedChapter, saveChapterPosition, useTextScale } from '../../Story/reader/useReaderStorage';
import {
  chapterKicker,
  GuessCard,
  GuessReveal,
  RecapChecklist,
  ReportAssignment,
  ReportChapter,
  splitParagraphs,
  TaviLine,
  WowList,
} from './DokuReport';
import '../../Story/reader/StoryReader.css';
import '../../../components/pagebook/PagedBook.css';
import './DokuReport.css';

export interface DokuReaderCompletion {
  isCompleted: boolean;
  isCompleting: boolean;
  error: string | null;
  onComplete: () => void;
}

interface DokuReaderViewProps {
  doku: Doku;
  dokuId: string;
  avatarId?: string;
  isDark: boolean;
  /** Jump straight to this section on open (e.g. `?open=quiz`). */
  initialSectionIndex: number | null;
  onNavigate: (path: string) => void;
  completion: DokuReaderCompletion;
}

/**
 * The doku reader: a reporter's ring-bound pad on a green cutting mat. The
 * cardboard cover, a sheet with the assignment and the guess, one sheet per
 * station, and the last sheet with the solution, the checklist and the stamp.
 */
export const DokuReaderView: React.FC<DokuReaderViewProps> = ({
  doku, dokuId, avatarId, isDark, initialSectionIndex, onNavigate, completion,
}) => {
  const content = doku.content;
  const sections = useMemo(() => content?.sections ?? [], [content?.sections]);
  const hook = useMemo(() => splitParagraphs(content?.hook ?? ''), [content?.hook]);
  const guess = content?.guess;
  const recap = content?.recap ?? [];
  // Older dokus carry a closing image ("finale") and loose wow facts instead of the recap.
  const closing = content?.closingLine || content?.finale || '';
  const wowFallback = recap.length === 0 ? content?.wowFacts ?? [] : [];
  const stations = sections.filter((section) => section.kind === 'station' || Boolean(section.place)).length;
  const hasIntro = hook.length > 0 || Boolean(guess) || Boolean(content?.mainQuestion);
  const firstSection = hasIntro ? 2 : 1;

  // Separate key space from stories so a doku never resumes at a story's chapter.
  const positionKey = `doku:${doku.id}`;
  const padRef = useRef<FlipPadHandle>(null);
  const { scaleId, scale, setScaleId } = useTextScale();
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const [coverFailed, setCoverFailed] = useState(false);
  const [savedSection] = useState(() => readSavedChapter(positionKey, sections.length));
  const [guessPick, setGuessPick] = useState<number | null>(null);

  const coverUrl = !coverFailed ? doku.coverImageUrl || sections.find((section) => section.imageUrl)?.imageUrl || null : null;
  const minutes = useMemo(() => estimateReadingMinutes(sections), [sections]);
  const length = stations > 0 ? `${stations} ${stations === 1 ? 'Station' : 'Stationen'}` : `${sections.length} Kapitel`;

  useEffect(() => {
    const timer = window.setTimeout(() => warmPaper('turn'), 1400);
    return () => window.clearTimeout(timer);
  }, []);

  const onSheet = useCallback((sheet: number) => {
    const section = sheet - firstSection;
    if (section >= 0 && section < sections.length) saveChapterPosition(positionKey, section);
  }, [firstSection, positionKey, sections.length]);

  const wasCompleted = useRef(completion.isCompleted);
  useEffect(() => {
    if (!completion.isCompleted) return;
    clearChapterPosition(positionKey);
    if (!wasCompleted.current) playPaper('stamp');
    wasCompleted.current = true;
  }, [completion.isCompleted, positionKey]);

  useEffect(() => {
    if (initialSectionIndex === null) return undefined;
    const timer = window.setTimeout(() => padRef.current?.goTo(firstSection + initialSectionIndex, '.rp-check'), 500);
    return () => window.clearTimeout(timer);
  }, [initialSectionIndex, firstSection]);

  const openLightbox = useCallback((src: string, alt: string) => setLightbox({ src, alt }), []);
  const closeLightbox = useCallback(() => setLightbox(null), []);
  const quizContext = useMemo(
    () => ({ avatarId, dokuTitle: doku.title, dokuId, dokuTopic: doku.topic, dokuMetadata: doku.metadata }),
    [avatarId, doku.title, dokuId, doku.topic, doku.metadata],
  );
  const longestWord = Math.max(6, ...doku.title.split(/\s+/).map((word) => word.length));

  const sheets: PadSheet[] = [
    {
      key: 'cover',
      kind: 'cover',
      tab: <Binoculars aria-hidden />,
      label: 'Umschlag',
      content: (
        <div className="rp-cover">
          {coverUrl && (
            <div className="rp-cover-photo">
              <div className="rp-cover-print">
                <span className="rp-tape rp-tape--a" aria-hidden="true" />
                <span className="rp-tape rp-tape--b" aria-hidden="true" />
                <img src={coverUrl} alt={`Titelbild: ${doku.title}`} draggable={false} onError={() => setCoverFailed(true)} />
              </div>
            </div>
          )}
          <div className="rp-label">
            <p className="rp-hand">{doku.topic || 'Wissen'}</p>
            <h1 className="rp-title" style={{ '--word': longestWord } as React.CSSProperties}>{doku.title}</h1>
            {doku.summary && <p className="rp-summary">{doku.summary}</p>}
            <p className="rp-meta">{sections.length > 0 ? `${length} · ` : null}<Clock aria-hidden /> ca. {minutes} Min.</p>
            <button type="button" className="rp-start" onClick={() => padRef.current?.goTo(savedSection !== null ? firstSection + savedSection : 1)}>
              {savedSection !== null ? `Weiter bei ${chapterKicker(sections[savedSection], savedSection, sections.length).replace(/ von \d+$/, '')}` : 'Los geht’s'}
              <ArrowRight aria-hidden />
            </button>
          </div>
        </div>
      ),
    },
  ];

  if (hasIntro) {
    sheets.push({
      key: 'intro',
      tab: <CircleHelp aria-hidden />,
      label: content?.mainQuestion ? 'Die Leitfrage' : 'Der Einstieg',
      content: (
        <div className="rp-intro">
          {content?.mainQuestion && <ReportAssignment question={content.mainQuestion} />}
          {hook.length > 0 && <div className="rp-prose">{hook.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>}
          {guess && <GuessCard guess={guess} picked={guessPick} onPick={setGuessPick} />}
        </div>
      ),
    });
  }

  sections.forEach((section, index) => sheets.push({
    key: `${index}-${section.title}`,
    tab: index + 1,
    label: `${chapterKicker(section, index, sections.length)}: ${section.title}`,
    content: <ReportChapter section={section} index={index} total={sections.length} quiz={quizContext} onOpenImage={openLightbox} />,
  }));

  sheets.push({
    key: 'end',
    tab: <Flag aria-hidden />,
    label: 'Das letzte Blatt',
    content: (
      <div className="rp-finale">
        {guess && <GuessReveal guess={guess} picked={guessPick} />}
        {recap.length > 0 && <RecapChecklist points={recap} />}
        {closing && <TaviLine text={closing} label={content?.closingLine ? 'Tavi zum Schluss' : 'Zum Schluss'} />}
        {wowFallback.length > 0 && <WowList facts={wowFallback.map((fact) => ({ title: 'Staunen', fact }))} />}

        <div className="rp-complete">
          {completion.isCompleted ? (
            <p className="rp-stamp" role="status">
              <strong>Gecheckt</strong>
              <span>{new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
            </p>
          ) : (
            <button type="button" className="rp-start" onClick={completion.onComplete} disabled={completion.isCompleting} aria-busy={completion.isCompleting}>
              {completion.isCompleting ? <LoaderCircle className="animate-spin" aria-hidden /> : <Stamp aria-hidden />}
              {completion.isCompleting ? 'Wird gespeichert …' : completion.error ? 'Noch einmal versuchen' : 'Doku abschließen'}
            </button>
          )}
          {completion.error && !completion.isCompleted && <p role="alert" className="rp-complete-error">{completion.error}</p>}
          <button type="button" onClick={() => onNavigate('/doku')} className="rp-btn rp-btn--ghost">
            <ArrowLeft aria-hidden />
            Zu allen Dokus
          </button>
        </div>
      </div>
    ),
  });

  return (
    <div
      className="pb-root rd-scope nb-root"
      data-book-landing
      data-cloth="moss"
      data-theme={isDark ? 'dark' : 'light'}
      style={{ '--rd-scale': scale } as React.CSSProperties}
    >
      <header className="pb-head-bar">
        <button type="button" className="pb-round" onClick={() => onNavigate('/doku')} aria-label="Zurück zu Dokus"><ArrowLeft aria-hidden /></button>
        <div className="pb-head-text"><strong>{doku.title}</strong></div>
        <ReadingMenu scaleId={scaleId} onScaleChange={setScaleId} />
      </header>
      <FlipPad ref={padRef} sheets={sheets} label="Blätter dieser Doku" onSheet={onSheet} />
      <ImageLightbox src={lightbox?.src ?? null} alt={lightbox?.alt ?? ''} onClose={closeLightbox} />
    </div>
  );
};
