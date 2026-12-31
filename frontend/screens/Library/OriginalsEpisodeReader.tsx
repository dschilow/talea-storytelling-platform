import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, ChevronDown, Clock, Headphones, Pause } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useBackend } from "@/hooks/useBackend";
import { useTheme } from "@/contexts/ThemeContext";
import { useOptionalChildProfiles } from "@/contexts/ChildProfilesContext";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import type { Chapter } from "@/types/story";
import { ReaderChapter } from "../Story/reader/ReaderChapter";
import { ImageLightbox } from "../Story/reader/ImageLightbox";
import { clothFor } from "@/components/book/bookCloth";
import { ReaderHeader, ReaderProgress, ReaderSectionNav, useReaderScroll } from "../Story/reader/ReaderChrome";
import { clearChapterPosition, readPlace, readSavedChapter, saveChapterPosition, savePlace, useReadingMode, useTextScale, type ReadingMode } from "../Story/reader/useReaderStorage";
import { BookReader, ReadingSettings } from "../Story/reader/BookReader";
import { chapterToSection } from "../Story/reader/readerSections";
import { CollectibleCard } from "./components/CollectibleCard";
import { EpisodeContinuation } from "./components/EpisodeContinuation";
import { originalsAudioTrack } from "./originalsAudioTrack";
import { episodeLabel, errorMessage, formatClock, formatRelease, seriesPath, type LibraryCollectible, type LibraryEpisodeResponse } from "./libraryShared";
import "../Story/reader/StoryReader.css";
import "./OriginalsReader.css";

/**
 * Reads one episode of a Talea Original with the story reader's look. At the end
 * the child gets the episode's card (once), the teaser for next Friday and the
 * way to the next episode.
 */
const OriginalsEpisodeReader: React.FC = () => {
  const { episodeId = "" } = useParams<{ episodeId: string }>();
  const navigate = useNavigate();
  const backend = useBackend();
  const { resolvedTheme } = useTheme();
  const profileId = useOptionalChildProfiles()?.activeProfileId;
  const [episode, setEpisode] = useState<LibraryEpisodeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setEpisode(null);
    setError(null);
    backend.story
      .libraryEpisode({ id: episodeId, profileId: profileId || undefined })
      .then((next) => !cancelled && setEpisode(next))
      .catch((loadError) => !cancelled && setError(errorMessage(loadError, "Diese Folge konnte nicht geöffnet werden.")));
    return () => {
      cancelled = true;
    };
  }, [backend, episodeId, profileId]);

  if (error) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="max-w-sm text-[15px] text-[var(--talea-text-secondary)]">{error}</p>
        <button type="button" onClick={() => navigate(-1)} className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--talea-surface-inset)] px-5 font-semibold text-[var(--primary)]">
          <ArrowLeft className="h-4 w-4" /> Zurück
        </button>
      </div>
    );
  }
  if (!episode) {
    return <div className="rd-root rd-scope min-h-screen" data-theme={resolvedTheme === "dark" ? "dark" : "light"} aria-busy="true" />;
  }
  return <EpisodeView key={episode.id} episode={episode} isDark={resolvedTheme === "dark"} profileId={profileId || undefined} />;
};

const EpisodeView: React.FC<{ episode: LibraryEpisodeResponse; isDark: boolean; profileId?: string }> = ({ episode, isDark, profileId }) => {
  const navigate = useNavigate();
  const backend = useBackend();
  const { scaleId, scale, setScaleId } = useTextScale();
  const storageKey = `originals:${episode.id}`;
  const [savedChapter] = useState(() => readSavedChapter(storageKey, episode.chapters.length) ?? (episode.progress.chapterIndex > 0 && !episode.progress.finished ? episode.progress.chapterIndex : null));
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const [completion, setCompletion] = useState({ done: episode.progress.finished, pending: false, error: null as string | null });
  const [reward, setReward] = useState<LibraryCollectible | null>(null);
  const lastSaved = useRef(-1);
  const finaleRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { originalsCompletion } = useAudioPlayer();
  const [mode, setMode] = useReadingMode();
  const [resume] = useState(() => readPlace(storageKey, savedChapter, episode.chapters.length));

  useEffect(() => {
    const source = originalsCompletion?.track.originals;
    if (originalsCompletion?.status !== "saved" || source?.episodeId !== episode.id || source.profileId !== (profileId ?? episode.profileId)) return;
    clearChapterPosition(storageKey);
    setCompletion({ done: true, pending: false, error: null });
  }, [originalsCompletion, episode.id, episode.profileId, profileId, storageKey]);

  // Chapters as the story reader knows them; the picture sits after its paragraph.
  const chapters: Chapter[] = useMemo(
    () =>
      episode.chapters.map((chapter, index) => ({
        id: `${episode.id}-${index}`,
        title: chapter.title,
        content: chapter.text,
        order: index + 1,
        images: chapter.images?.length ? chapter.images : chapter.imageUrl ? [{ url: chapter.imageUrl, afterParagraph: chapter.afterParagraph ?? 3 }] : undefined,
      })),
    [episode],
  );

  const sections = useMemo(() => chapters.map((chapter, index) => chapterToSection(chapter, index, { language: "de" })), [chapters]);

  // Bookmark: this device right away, the server once per chapter (another device continues there).
  const bookmark = useCallback((chapterIndex: number) => {
    if (completion.done) return;
    saveChapterPosition(storageKey, chapterIndex);
    if (chapterIndex === lastSaved.current) return;
    lastSaved.current = chapterIndex;
    void backend.story.saveLibraryProgress({ episodeId: episode.id, profileId, chapterIndex, finished: false }).catch(() => undefined);
  }, [completion.done, storageKey, backend, episode.id, profileId]);

  const complete = useCallback(async () => {
    if (completion.pending) return;
    setCompletion((state) => ({ ...state, pending: true, error: null }));
    try {
      const result = await backend.story.saveLibraryProgress({ episodeId: episode.id, profileId, chapterIndex: episode.chapters.length - 1, finished: true });
      clearChapterPosition(storageKey);
      setCompletion({ done: true, pending: false, error: null });
      if (result.finishedNow && result.collectible) setReward(result.collectible);
    } catch (saveError) {
      setCompletion({ done: false, pending: false, error: errorMessage(saveError, "Das hat nicht geklappt. Bitte nochmal tippen.") });
    }
  }, [backend, completion.pending, episode.id, episode.chapters.length, profileId, storageKey]);

  const back = () => navigate(seriesPath(episode.seriesSlug));
  const eyebrow = [episode.seriesTitle, episodeLabel(episode), `ca. ${episode.readingMinutes} Min.`];

  const longestWord = Math.max(7, ...episode.title.split(/[\s\-–]+/).map((word) => word.length));
  const titleBlock = (
    <>
      <p className="rd-eyebrow">
        {eyebrow.map((part, index) => (
          <React.Fragment key={part}>
            {index > 0 ? <span className="rd-eyebrow-sep" aria-hidden="true">·</span> : null}
            <span className={index === 0 ? "rd-eyebrow-genre" : undefined}>
              {index === eyebrow.length - 1 ? <Clock className="rd-eyebrow-icon" aria-hidden="true" /> : null}
              {part}
            </span>
          </React.Fragment>
        ))}
      </p>
      <h1 className="rd-hero-title" style={{ "--word": longestWord } as React.CSSProperties}>{episode.title}</h1>
      {episode.summary ? <p className="rd-hero-summary">{episode.summary}</p> : null}
    </>
  );
  const finale = (
    <div className="rd-finale-inner og-finale">
      <span className="rd-ornament" aria-hidden="true">
        <span className="rd-ornament-line" />
        <span className="rd-ornament-diamond" />
        <span className="rd-ornament-line" />
      </span>
      <h2 className="rd-finale-title">Ende der Folge</h2>
      <CollectibleCard collectible={episode.collectible} size="md" />
      <p className="rd-finale-text">
        {completion.done ? "Diese Karte liegt jetzt in deiner Sammlung." : "Lies bis zum Ende, dann wandert diese Karte in deine Sammlung."}
      </p>
      {episode.teaser ? <p className="og-finale-teaser">{episode.teaser}</p> : null}
      <EpisodeContinuation episode={episode} profileId={profileId ?? episode.profileId} />
      <div className="og-finale-actions">
        {!episode.nextEpisode?.available && episode.nextEpisode?.publishAt && Date.parse(episode.nextEpisode.publishAt) > Date.now() ? (
          <p className="rd-finale-text">Die nächste Folge erscheint {formatRelease(episode.nextEpisode.publishAt)}.</p>
        ) : null}
        <button type="button" className="rd-secondary-btn" onClick={back}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Zur Reihe
        </button>
      </div>
    </div>
  );
  const finaleRow = completion.error && !completion.done ? (
    <div className="rd-complete">
      <button type="button" onClick={() => void complete()} disabled={completion.pending} className="rd-complete-btn">Speichern erneut versuchen</button>
      <p role="alert" className="rd-complete-error">{completion.error}</p>
    </div>
  ) : null;
  const overlays = (
    <>
      <ImageLightbox src={lightbox?.src ?? null} alt={lightbox?.alt ?? ""} onClose={() => setLightbox(null)} />
      <RewardDialog collectible={reward} onClose={() => {
        setReward(null);
        finaleRef.current?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "start" });
      }} />
    </>
  );

  if (mode === "pages") {
    return (
      <>
        <BookReader
          title={episode.title}
          meta={`${episode.seriesTitle} · ${episodeLabel(episode)}`}
          cloth={clothFor(episode.seriesSlug)}
          isDark={isDark}
          className="og-reader"
          sections={sections}
          language="de"
          unit="Kapitel"
          figureAspect={1.5}
          coverUrl={episode.coverImageUrl || null}
          scaleId={scaleId}
          scale={scale}
          onScaleChange={setScaleId}
          onModeChange={setMode}
          backLabel={`Zurück zu ${episode.seriesTitle}`}
          onBack={back}
          resume={resume}
          opening={(start, resumeLabel) => (
            <div className="pb-title">
              {titleBlock}
              <div className="og-hero-actions">
                <button type="button" className="rd-primary-btn" onClick={start}>
                  {resumeLabel ? `Weiterlesen · ${resumeLabel}` : "Folge lesen"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                {episode.audio ? <AudioDramaButton episode={episode} profileId={profileId} fromChapter={savedChapter} /> : null}
              </div>
            </div>
          )}
          onPlace={(section, anchor) => {
            if (completion.done) return;
            bookmark(section);
            savePlace(storageKey, anchor);
          }}
          onEnd={() => { if (!completion.done) void complete(); }}
          onOpenImage={(src, alt) => setLightbox({ src, alt })}
          ending={<div className="pb-ending">{finale}{finaleRow}</div>}
        />
        {overlays}
      </>
    );
  }

  return (
    <>
      <EpisodeScroll
        episode={episode}
        chapters={chapters}
        isDark={isDark}
        profileId={profileId}
        savedChapter={savedChapter}
        completion={completion}
        onComplete={complete}
        onBookmark={bookmark}
        onBack={back}
        onOpenImage={(src, alt) => setLightbox({ src, alt })}
        onModeChange={setMode}
        text={{ scaleId, scale, setScaleId }}
        titleBlock={titleBlock}
        finale={finale}
        finaleRef={finaleRef}
      />
      {overlays}
    </>
  );
};

/** The episode as one long column, for families who chose scrolling. */
const EpisodeScroll: React.FC<{
  episode: LibraryEpisodeResponse;
  chapters: Chapter[];
  isDark: boolean;
  profileId?: string;
  savedChapter: number | null;
  completion: { done: boolean; pending: boolean; error: string | null };
  onComplete: () => void;
  onBookmark: (chapterIndex: number) => void;
  onBack: () => void;
  onOpenImage: (src: string, alt: string) => void;
  onModeChange: (mode: ReadingMode) => void;
  text: ReturnType<typeof useTextScale>;
  titleBlock: React.ReactNode;
  finale: React.ReactNode;
  finaleRef: React.RefObject<HTMLElement | null>;
}> = ({ episode, chapters, isDark, profileId, savedChapter, completion, onComplete, onBookmark, onBack, onOpenImage, onModeChange, text, titleBlock, finale, finaleRef }) => {
  const { scrollerRef, heroRef, registerItem, scrollToItem, activeIndex, reading, headerHidden, progressScale, progressOpacity } = useReaderScroll();
  const { scaleId, scale, setScaleId } = text;

  useEffect(() => {
    if (reading) onBookmark(activeIndex);
  }, [reading, activeIndex, onBookmark]);

  return (
    <div className="rd-root rd-scope og-reader" data-cloth={clothFor(episode.seriesSlug)} data-theme={isDark ? "dark" : "light"} style={{ "--rd-scale": scale } as React.CSSProperties}>
      <ReaderProgress scale={progressScale} opacity={progressOpacity} />
      <ReaderHeader
        title={episode.title}
        meta={reading ? `Kapitel ${activeIndex + 1} von ${chapters.length}` : `${episode.seriesTitle} · ${episodeLabel(episode)}`}
        backLabel={`Zurück zu ${episode.seriesTitle}`}
        onBack={onBack}
        hidden={headerHidden}
        scaleId={scaleId}
        onScaleChange={setScaleId}
        settings={<ReadingSettings scaleId={scaleId} onScaleChange={setScaleId} mode="scroll" onModeChange={onModeChange} />}
      />
      {reading ? (
        <ReaderSectionNav
          ariaLabel="Kapitel-Navigation"
          activeIndex={activeIndex}
          onSelect={scrollToItem}
          items={chapters.map((chapter, index) => ({ key: chapter.id, label: `Kapitel ${index + 1}: ${chapter.title}`, title: chapter.title }))}
        />
      ) : null}

      <div ref={scrollerRef} className="rd-scroller">
        <section ref={heroRef} className="rd-hero">
          <motion.div className="rd-hero-inner" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
            {episode.coverImageUrl ? <div className="rd-hero-plate"><img src={episode.coverImageUrl} alt={`Titelbild: ${episode.title}`} className="rd-hero-cover" /></div> : null}
            <div className="rd-hero-copy">
            {titleBlock}
            <div className="og-hero-actions">
              <motion.button type="button" whileTap={{ scale: 0.97 }} className="rd-primary-btn" onClick={() => scrollToItem(savedChapter ?? 0)}>
                {savedChapter !== null ? `Weiterlesen · Kapitel ${savedChapter + 1}` : "Folge lesen"}
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </motion.button>
              {episode.audio ? <AudioDramaButton episode={episode} profileId={profileId} fromChapter={reading ? activeIndex : savedChapter} /> : null}
            </div>
            </div>
          </motion.div>
        </section>

        <article className="rd-article">
          {chapters.map((chapter, index) => (
            <ReaderChapter
              key={chapter.id}
              chapter={chapter}
              index={index}
              language="de"
              onComplete={index === chapters.length - 1 ? onComplete : undefined}
              isCompleted={completion.done}
              isCompleting={completion.pending}
              completionError={completion.error}
              onOpenImage={onOpenImage}
              registerElement={registerItem}
            />
          ))}
        </article>

        <section ref={finaleRef} className="rd-finale">
          {finale}
        </section>
      </div>

    </div>
  );
};

/**
 * Plays the episode's audio drama in the app-wide player — from the start, or
 * from the chapter the child is reading. Admins also hear unreleased dramas.
 */
const AudioDramaButton: React.FC<{ episode: LibraryEpisodeResponse; fromChapter: number | null; profileId?: string }> = ({ episode, fromChapter, profileId }) => {
  const { track, isPlaying, playTrack, togglePlay } = useAudioPlayer();
  const audio = episode.audio!;
  const trackId = `originals-audio:${episode.id}`;
  const current = track?.id === trackId;
  const chapterStart = fromChapter !== null && fromChapter > 0 ? audio.chapterStarts[fromChapter] : undefined;
  const minutes = Math.max(1, Math.round(audio.durationSeconds / 60));

  const play = () => {
    if (current) {
      togglePlay();
      return;
    }
    playTrack(originalsAudioTrack(episode, profileId, chapterStart ? Math.max(0, chapterStart - 1) : undefined));
  };

  const label = current && isPlaying ? "Hörspiel pausieren" : current ? "Hörspiel weiterhören" : chapterStart ? `Ab Kapitel ${fromChapter! + 1} anhören` : `Als Hörspiel anhören · ${minutes} Min.`;
  return (
    <motion.button type="button" whileTap={{ scale: 0.97 }} className="rd-secondary-btn og-audio-btn" onClick={play} aria-label={label} title={chapterStart ? `Startet bei ${formatClock(chapterStart)}` : undefined}>
      {current && isPlaying ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Headphones className="h-4 w-4" aria-hidden="true" />}
      {label}
      {!audio.released ? <span className="og-audio-draft">nur Admin</span> : null}
    </motion.button>
  );
};

/** The hand-over: the card turns around once, then waits to be put away. */
const RewardDialog: React.FC<{ collectible: LibraryCollectible | null; onClose: () => void }> = ({ collectible, onClose }) => {
  const reduceMotion = useReducedMotion();
  return (
    <DialogPrimitive.Root open={Boolean(collectible)} onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[2000] bg-[rgba(20,12,8,0.78)] backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="fixed inset-0 z-[2001] flex flex-col items-center justify-center gap-6 overflow-y-auto p-6 text-center text-white focus:outline-none max-sm:justify-start max-sm:pt-12">
          <AnimatePresence>
            {collectible ? (
              <>
                <motion.div initial={{ opacity: 0, y: reduceMotion ? 0 : -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                  <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-[#ffd9c4]">Neue Karte für deine Sammlung</p>
                  <DialogPrimitive.Title className="mt-1 text-[1.8rem] font-bold leading-tight" style={{ fontFamily: "var(--talea-font-display)" }}>
                    {collectible.title}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="sr-only">Die Sammelkarte dieser Folge.</DialogPrimitive.Description>
                </motion.div>
                <motion.div
                  style={{ perspective: 1200 }}
                  initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.6, rotateY: reduceMotion ? 0 : 180 }}
                  animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.9, ease: [0.2, 0.8, 0.25, 1] }}
                >
                  <CollectibleCard collectible={collectible} size="lg" />
                </motion.div>
                <DialogPrimitive.Close className="inline-flex min-h-12 items-center rounded-full bg-white px-6 text-[15px] font-bold text-[#24160e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  In die Sammlung legen
                </DialogPrimitive.Close>
              </>
            ) : null}
          </AnimatePresence>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export default OriginalsEpisodeReader;
