import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, ChevronDown, Clock, Headphones } from 'lucide-react';

import type { Avatar, Chapter, Story } from '../../../types/story';
import { cn } from '../../../lib/utils';
import { StoryAudioActions } from '../../../components/story/StoryAudioActions';
import { SeriesArtNotice } from '../../../components/story/SeriesArtNotice';
import { AdminGenerationMetrics } from '../../../components/story/AdminGenerationMetrics';
import { StoryAlreadyReadNote } from '../../../components/story/StoryFinaleSheet';
import { ReaderChapter } from './ReaderChapter';
import { ImageLightbox } from './ImageLightbox';
import { estimateReadingMinutes, formatGenre } from './readerText';
import { clothFor } from '@/components/book/bookCloth';
import { seriesIdOf } from '../library/storyShelves';
import { ReaderHeader, ReaderProgress, ReaderSectionNav, useReaderScroll } from './ReaderChrome';
import {
  clearChapterPosition,
  readPlace,
  readSavedChapter,
  saveChapterPosition,
  savePlace,
  useReadingMode,
  useTextScale,
  type ReadingMode,
} from './useReaderStorage';
import { BookReader, ReadingSettings } from './BookReader';
import { chapterToSection } from './readerSections';
import './StoryReader.css';

export interface StoryReaderCompletion {
  isCompleted: boolean;
  isCompleting: boolean;
  error: string | null;
  isRepeatRead: boolean;
  onComplete: () => void;
}

interface StoryReaderViewProps {
  story: Story;
  chapters: Chapter[];
  castMembers: Array<Partial<Avatar>>;
  isDark: boolean;
  isAdmin: boolean;
  isCharacterLifeStory: boolean;
  returnPath: string;
  returnLabel: string;
  onNavigate: (path: string) => void;
  completion: StoryReaderCompletion;
  /** Chapter books: write the next volume from a teaser or the child's wish. */
  onContinueBook?: (choice: { teaser?: string; wish?: string }) => Promise<void>;
  /** Reading position for the server-side bookmark (0-based chapter index). */
  onProgress?: (chapterIndex: number) => void;
}

/**
 * A chapter book keeps its bookmark on the server too (progress in percent of the
 * planned chapters, so it stays right while the book grows). Used only when this
 * browser has no bookmark of its own, e.g. after reading on the phone.
 */
function serverResumeChapter(story: Story, available: number): number | null {
  const book = story.metadata?.book;
  const pct = Number((story as { profileState?: { progressPct?: number } }).profileState?.progressPct || 0);
  if (!book || book.format !== 'chapter-book' || pct <= 0 || pct >= 100 || available === 0) return null;
  const index = Math.round((pct / 100) * book.chaptersPlanned) - 1;
  return index > 0 ? Math.min(index, available - 1) : null;
}

/** Everything both ways of reading need to know about a story. */
function useStoryReading({ story, chapters, isCharacterLifeStory }: Pick<StoryReaderViewProps, 'story' | 'chapters' | 'isCharacterLifeStory'>) {
  const [savedChapter] = useState(() => readSavedChapter(story.id, chapters.length) ?? serverResumeChapter(story, chapters.length));
  const minutes = useMemo(() => estimateReadingMinutes(chapters), [chapters]);
  // Picture books number their "Seite N"; everything else is a chapter.
  const unitSingular = useMemo(
    () => (chapters.length > 0 && chapters.every((chapter) => /^\s*(seite|page)\b/i.test(chapter.title || '')) ? 'Seite' : 'Kapitel'),
    [chapters],
  );
  // Chapter books are written while the family reads: more chapters may still be on their way.
  const book = story.metadata?.book?.format === 'chapter-book' ? story.metadata.book : null;
  const bookWriting = Boolean(book && book.state !== 'complete');
  // "Was bisher geschah" only covers chapters before the resume point — nothing the child has not heard.
  const recaps = useMemo(
    () => (book?.recaps || []).filter((entry) => savedChapter !== null && entry.chapter <= savedChapter && entry.recap),
    [book?.recaps, savedChapter],
  );
  const unitCount = chapters.length === 1 || unitSingular === 'Kapitel' ? unitSingular : 'Seiten';
  const eyebrow = [
    formatGenre(story.config.genre),
    book && bookWriting ? `${chapters.length} von ${book.chaptersPlanned} Kapiteln` : `${chapters.length} ${unitCount}`,
    isCharacterLifeStory ? null : `ca. ${minutes} Min.`,
  ].filter((part): part is string => Boolean(part));
  /** Chapter books pause for the night after every second chapter. */
  const endNoteOf = (index: number) =>
    book && index % 2 === 1 && (bookWriting || index < chapters.length - 1)
      ? `Gute-Nacht-Stelle · Morgen geht es mit Kapitel ${index + 2} weiter.`
      : undefined;
  const pendingOf = (chapter: Chapter) => book?.pendingPictures?.filter((picture) => picture.chapter === chapter.order).map((picture) => picture.afterParagraph);
  return { savedChapter, unitSingular, book, bookWriting, recaps, eyebrow, endNoteOf, pendingOf };
}

type StoryReading = ReturnType<typeof useStoryReading>;

interface WayOfReading extends StoryReaderViewProps {
  reading: StoryReading;
  mode: ReadingMode;
  onModeChange: (mode: ReadingMode) => void;
}

/** A story is a book: it is turned page by page. Scrolling stays a choice in the reading settings. */
export const StoryReaderView: React.FC<StoryReaderViewProps> = (props) => {
  const reading = useStoryReading(props);
  const [mode, setMode] = useReadingMode();
  const { completion, story } = props;

  // A finished story starts from the top next time.
  useEffect(() => {
    if (completion.isCompleted) clearChapterPosition(story.id);
  }, [completion.isCompleted, story.id]);

  // An empty story has no pages to turn; the scrolling view knows what to say then.
  const Way = mode === 'pages' && props.chapters.length > 0 ? StoryBookView : StoryScrollView;
  return <Way {...props} reading={reading} mode={mode} onModeChange={setMode} />;
};

/* ── The book that is turned ────────────────────────────────────────────── */

const StoryBookView: React.FC<WayOfReading> = (props) => {
  const { story, chapters, isDark, isAdmin, returnPath, returnLabel, onNavigate, completion, onProgress, reading, onModeChange, castMembers } = props;
  const { savedChapter, unitSingular, bookWriting, endNoteOf, pendingOf, eyebrow } = reading;
  const language = story.config.language;
  const { scaleId, scale, setScaleId } = useTextScale();
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const [resume] = useState(() => readPlace(story.id, savedChapter, chapters.length));
  const coverUrl = story.coverImageUrl || chapters.find((chapter) => chapter.imageUrl)?.imageUrl || null;

  // Rebuilt only when the words or pictures change, not on every poll of a book that is being written.
  const print = JSON.stringify(chapters.map((chapter, index) => [chapter.id, chapter.title, chapter.content, chapter.imageUrl, chapter.scenicImageUrl, chapter.images, endNoteOf(index), pendingOf(chapter)]));
  const sections = useMemo(
    () => chapters.map((chapter, index) => chapterToSection(chapter, index, { language, endNote: endNoteOf(index), pendingPictures: pendingOf(chapter) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [print, language],
  );

  const opening = useCallback(
    (start: () => void, resumeLabel: string | null) => (
      <div className="pb-title">
        <StoryTitle {...props}>
          <button type="button" onClick={start} className="rd-primary-btn" data-no-turn>
            {resumeLabel ? `Weiterlesen · ${resumeLabel}` : reading.book ? 'Buch lesen' : 'Geschichte lesen'}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </StoryTitle>
      </div>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [story, chapters, reading.recaps, reading.eyebrow.join()],
  );

  return (
    <>
      <BookReader
        title={story.title}
        meta={eyebrow.join(' · ')}
        cloth={clothFor(seriesIdOf(story) ?? story.id)}
        isDark={isDark}
        sections={sections}
        language={language}
        unit={unitSingular}
        coverUrl={coverUrl}
        scaleId={scaleId}
        scale={scale}
        onScaleChange={setScaleId}
        onModeChange={onModeChange}
        backLabel={returnLabel}
        onBack={() => onNavigate(returnPath)}
        opening={opening}
        resume={resume}
        onPlace={(section, anchor) => {
          if (completion.isCompleted) return;
          saveChapterPosition(story.id, section);
          savePlace(story.id, anchor);
          onProgress?.(section);
        }}
        onEnd={() => { if (!bookWriting && !completion.isCompleted && !completion.isCompleting) completion.onComplete(); }}
        onOpenImage={(src, alt) => setLightbox({ src, alt })}
        ending={(
          <div className="pb-ending">
            {bookWriting ? <BookPending reading={reading} count={chapters.length} /> : null}
            <StoryCast members={castMembers} />
            <StoryFinale {...props} />
            {completion.error && !completion.isCompleted ? (
              <div className="rd-complete">
                <button type="button" onClick={completion.onComplete} disabled={completion.isCompleting} className="rd-complete-btn">Speichern erneut versuchen</button>
                <p role="alert" className="rd-complete-error">{completion.error}</p>
              </div>
            ) : null}
            {isAdmin ? <AdminGenerationMetrics metadata={story.metadata} storyId={story.id} storyTitle={story.title} /> : null}
          </div>
        )}
      />
      <ImageLightbox src={lightbox?.src ?? null} alt={lightbox?.alt ?? ''} onClose={() => setLightbox(null)} />
    </>
  );
};

/* ── Shared parts ───────────────────────────────────────────────────────── */

const StoryTitle: React.FC<WayOfReading & { children: React.ReactNode }> = ({ story, chapters, isCharacterLifeStory, reading, children }) => {
  const [audioOpen, setAudioOpen] = useState(false);
  const { eyebrow, recaps } = reading;
  // The longest word decides how large the title can be set on its page.
  const longestWord = Math.max(7, ...story.title.split(/[\s\-–]+/).map((word) => word.length));
  return (
    <>
      <p className="rd-eyebrow">
        {eyebrow.map((part, i) => (
          <React.Fragment key={part}>
            {i > 0 && <span className="rd-eyebrow-sep" aria-hidden="true">·</span>}
            <span className={i === 0 ? 'rd-eyebrow-genre' : undefined}>
              {i === eyebrow.length - 1 && !isCharacterLifeStory && <Clock className="rd-eyebrow-icon" aria-hidden="true" />}
              {part}
            </span>
          </React.Fragment>
        ))}
      </p>

      <h1 className="rd-hero-title" style={{ '--word': longestWord } as React.CSSProperties}>{story.title}</h1>
      {story.summary && <p className="rd-hero-summary">{story.summary}</p>}
      <SeriesArtNotice story={story} />

      {children}

      {recaps.length > 0 && (
        <section className="rd-recap" aria-labelledby="rd-recap-title">
          <h2 id="rd-recap-title" className="rd-recap-title">Was bisher geschah</h2>
          <ol>
            {recaps.slice(-3).map((entry) => (
              <li key={entry.chapter} value={entry.chapter}>{entry.recap}</li>
            ))}
          </ol>
        </section>
      )}

      {chapters.length > 0 && !isCharacterLifeStory && (
        <div className="rd-hero-audio" data-no-turn>
          <button
            type="button"
            className="rd-ghost-btn"
            onClick={() => setAudioOpen((open) => !open)}
            aria-expanded={audioOpen}
            aria-controls="rd-audio-panel"
          >
            <Headphones className="h-4 w-4" aria-hidden="true" />
            Vorlesen lassen
          </button>
          {/* Stays mounted while collapsed so the panel keeps checking for existing audio. */}
          <div id="rd-audio-panel" className={cn('rd-collapse', audioOpen && 'rd-collapse--open')} inert={!audioOpen}>
            <div className="rd-collapse-inner">
              <StoryAudioActions
                storyId={story.id}
                storyTitle={story.title}
                chapters={chapters}
                coverImageUrl={story.coverImageUrl}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

const BookPending: React.FC<{ reading: StoryReading; count: number }> = ({ reading, count }) => (
  <div className="rd-book-pending" role="status">
    {reading.book?.state === 'stalled' ? (
      <p>Das nächste Kapitel lässt noch auf sich warten. Wir kümmern uns darum.</p>
    ) : (
      <>
        <span className="rd-spinner" aria-hidden="true" />
        <p>Kapitel {count + 1} wird gerade geschrieben. Es erscheint hier von selbst — schau in ein paar Minuten wieder vorbei.</p>
      </>
    )}
  </div>
);

const StoryCast: React.FC<{ members: Array<Partial<Avatar>> }> = ({ members }) =>
  members.length === 0 ? null : (
    <section className="rd-cast" aria-labelledby="rd-cast-title">
      <h2 id="rd-cast-title" className="rd-cast-title">Die Helden dieser Geschichte</h2>
      <ul className="rd-cast-list">
        {members.map((member, index) => (
          <li key={`${member.id || member.name}-${index}`} className="rd-cast-item">
            <span className="rd-cast-avatar">
              {member.imageUrl ? (
                <img src={member.imageUrl} alt="" loading="lazy" decoding="async" />
              ) : (
                <span aria-hidden="true">{(member.name || '?').trim().charAt(0).toUpperCase()}</span>
              )}
            </span>
            <span className="rd-cast-name">{member.name || 'Unbekannt'}</span>
          </li>
        ))}
      </ul>
    </section>
  );

const StoryFinale: React.FC<WayOfReading> = ({ isCharacterLifeStory, reading, onContinueBook, onNavigate, returnPath, completion }) => {
  const { book, bookWriting } = reading;
  return (
    <section className="rd-finale">
      <div className="rd-finale-inner">
        <span className="rd-ornament" aria-hidden="true">
          <span className="rd-ornament-line" />
          <span className="rd-ornament-diamond" />
          <span className="rd-ornament-line" />
        </span>
        <h2 className="rd-finale-title">{bookWriting ? 'Fortsetzung folgt bald' : 'Ende'}</h2>
        <p className="rd-finale-text">
          {isCharacterLifeStory
            ? 'Du kennst nun ein wichtiges Kapitel aus diesem Charakterleben.'
            : bookWriting
              ? 'Die nächsten Kapitel werden gerade geschrieben. Dein Lesezeichen ist gesetzt.'
              : 'Du kannst zur Übersicht zurückkehren oder direkt die nächste Geschichte lesen.'}
        </p>
        {book && !bookWriting && onContinueBook && (
          <ContinueBook teasers={book.teasers || []} onContinue={onContinueBook} onNewStory={() => onNavigate('/story')} />
        )}
        <button type="button" onClick={() => onNavigate(returnPath)} className="rd-secondary-btn">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Zurück zur Übersicht
        </button>
        {completion.isRepeatRead && <StoryAlreadyReadNote />}
      </div>
    </section>
  );
};

/* ── One long column ────────────────────────────────────────────────────── */

const StoryScrollView: React.FC<WayOfReading> = (props) => {
  const { story, chapters, castMembers, isDark, isAdmin, returnPath, returnLabel, onNavigate, completion, onProgress, reading: storyReading, onModeChange } = props;
  const { savedChapter, unitSingular, book, bookWriting, eyebrow, endNoteOf, pendingOf } = storyReading;
  const {
    scrollerRef,
    heroRef,
    registerItem: registerChapter,
    scrollToItem: scrollToChapter,
    activeIndex: activeChapter,
    reading,
    headerHidden,
    progressScale,
    progressOpacity,
  } = useReaderScroll();

  const language = story.config.language;
  const { scaleId, scale, setScaleId } = useTextScale();
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const [coverFailed, setCoverFailed] = useState(false);
  const coverUrl = story.coverImageUrl || chapters.find((chapter) => chapter.imageUrl)?.imageUrl || null;
  const showCover = Boolean(coverUrl) && !coverFailed;

  // Remember where the reader is — but only once they are past the hero, so
  // opening a story never overwrites the spot they are about to resume from.
  useEffect(() => {
    if (reading && !completion.isCompleted) {
      saveChapterPosition(story.id, activeChapter);
      onProgress?.(activeChapter);
    }
  }, [reading, activeChapter, completion.isCompleted, story.id, onProgress]);

  const handleStart = () => scrollToChapter(savedChapter ?? 0);
  const closeLightbox = useCallback(() => setLightbox(null), []);
  const openLightbox = useCallback((src: string, alt: string) => setLightbox({ src, alt }), []);

  return (
    <div
      className="rd-root rd-scope"
      data-cloth={clothFor(seriesIdOf(story) ?? story.id)}
      data-theme={isDark ? 'dark' : 'light'}
      style={{ '--rd-scale': scale } as React.CSSProperties}
    >
      <ReaderProgress scale={progressScale} opacity={progressOpacity} />

      <ReaderHeader
        title={story.title}
        meta={reading && chapters.length > 1 ? `${unitSingular} ${activeChapter + 1} von ${chapters.length}` : eyebrow.join(' · ')}
        backLabel={returnLabel}
        onBack={() => onNavigate(returnPath)}
        hidden={headerHidden}
        scaleId={scaleId}
        onScaleChange={setScaleId}
        settings={<ReadingSettings scaleId={scaleId} onScaleChange={setScaleId} mode="scroll" onModeChange={onModeChange} />}
      />

      {reading && chapters.length > 1 && (
        <ReaderSectionNav
          ariaLabel="Kapitel-Navigation"
          activeIndex={activeChapter}
          onSelect={scrollToChapter}
          items={chapters.map((chapter, index) => ({
            key: chapter.id || String(index),
            label: `${unitSingular} ${index + 1}${chapter.title ? `: ${chapter.title}` : ''}`,
            title: chapter.title || undefined,
          }))}
        />
      )}

      <div ref={scrollerRef} className="rd-scroller">
        {/* ── Hero ── */}
        <section ref={heroRef} className="rd-hero">
          <motion.div
            className="rd-hero-inner"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.35 }}
          >
            {showCover && (
              <div className="rd-hero-plate"><img
                src={coverUrl!}
                alt={`Titelbild: ${story.title}`}
                className="rd-hero-cover"
                onError={() => setCoverFailed(true)}
              /></div>
            )}

            <div className="rd-hero-copy">
              <StoryTitle {...props}>
                <motion.button
                  type="button"
                  onClick={handleStart}
                  whileTap={{ scale: 0.97 }}
                  className="rd-primary-btn"
                >
                  {savedChapter !== null ? `Weiterlesen · ${unitSingular} ${savedChapter + 1}` : book ? 'Buch lesen' : 'Geschichte lesen'}
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </motion.button>
              </StoryTitle>
            </div>
          </motion.div>
        </section>

        {/* ── Chapters ── */}
        <article className="rd-article">
          {chapters.map((chapter, index) => (
            <ReaderChapter
              key={chapter.id || `${chapter.title}-${index}`}
              chapter={chapter}
              index={index}
              language={language}
              onComplete={index === chapters.length - 1 && !bookWriting ? completion.onComplete : undefined}
              endNote={endNoteOf(index)}
              isCompleted={completion.isCompleted}
              isCompleting={completion.isCompleting}
              completionError={completion.error}
              onOpenImage={openLightbox}
              registerElement={registerChapter}
              pendingPictures={pendingOf(chapter)}
            />
          ))}
          {book && bookWriting && <BookPending reading={storyReading} count={chapters.length} />}
        </article>

        <StoryCast members={castMembers} />

        {isAdmin && <AdminGenerationMetrics metadata={story.metadata} storyId={story.id} storyTitle={story.title} />}

        <StoryFinale {...props} />
      </div>

      <ImageLightbox src={lightbox?.src ?? null} alt={lightbox?.alt ?? ''} onClose={closeLightbox} />
    </div>
  );
};

/** End of a chapter book: pick one of the author's ideas for the next volume, or wish something of your own. */
const ContinueBook: React.FC<{
  teasers: string[];
  onContinue: (choice: { teaser?: string; wish?: string }) => Promise<void>;
  onNewStory: () => void;
}> = ({ teasers, onContinue, onNewStory }) => {
  const [teaser, setTeaser] = useState<string | null>(null);
  const [wish, setWish] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = Boolean(teaser || wish.trim());

  const start = async () => {
    if (!ready || pending) return;
    setPending(true);
    setError(null);
    try {
      await onContinue({ teaser: teaser || undefined, wish: wish.trim() || undefined });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Der nächste Band konnte nicht gestartet werden.');
      setPending(false);
    }
  };

  return (
    <div className="rd-continue">
      <h3 className="rd-continue-title">Wie geht es weiter?</h3>
      {teasers.map((entry) => (
        <button
          key={entry}
          type="button"
          className="rd-continue-option"
          aria-pressed={teaser === entry}
          onClick={() => setTeaser((current) => (current === entry ? null : entry))}
        >
          {entry}
        </button>
      ))}
      <textarea
        className="rd-continue-wish"
        placeholder="Oder dein eigener Wunsch für den nächsten Band …"
        value={wish}
        maxLength={300}
        onChange={(event) => setWish(event.target.value)}
      />
      {error && <p role="alert" className="rd-complete-error">{error}</p>}
      <button type="button" className="rd-primary-btn" onClick={start} disabled={!ready || pending} aria-busy={pending}>
        {pending ? 'Der nächste Band wird vorbereitet …' : 'Nächsten Band schreiben'}
      </button>
      <button type="button" className="rd-ghost-btn" onClick={onNewStory}>
        Lieber eine ganz neue Geschichte
      </button>
    </div>
  );
};
