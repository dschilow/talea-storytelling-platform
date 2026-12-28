import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth, useUser } from "@clerk/clerk-react";
import { AlertTriangle, ArrowLeft, BookOpen, Check, ChevronDown, PenLine, Plus, RefreshCw, RotateCcw } from "lucide-react";

import type { Story } from "../../types/story";
import type { CharacterSeriesChoice } from "./wizard-steps/StepCharacterSeries";
import { useOptionalChildProfiles } from "@/contexts/ChildProfilesContext";
import { StoryParticipantsDialog } from "@/components/story/StoryParticipantsDialog";
import { TaleaCardMenu, type TaleaCardMenuAction } from "@/components/talea/TaleaCardMenu";
import {
  TaleaLoadingState,
  taleaBodyFont,
  taleaDisplayFont,
  taleaInsetSurfaceClass,
  taleaPageShellClass,
} from "@/components/talea/TaleaPastelPrimitives";
import { cn } from "@/lib/utils";
import RevealImage from "@/components/common/RevealImage";
import { clothButtonClass, useClothBand } from "@/components/book/AreaHeader";
import { clothFor } from "@/components/book/bookCloth";
import { useOpenBook } from "@/components/book/bookOpening";
import { EpisodeVolume } from "../Library/components/EpisodeVolume";
import { resetCharacterSeries } from "../../utils/characterSeriesApi";
import { useCharacterSeriesCatalogue, useStoryActions, useStoryLibrary } from "./library/useStoryLibrary";
import {
  buildSeriesShelves,
  episodeWord,
  isNewStory,
  isStoryRead,
  joinNames,
  seriesEpisodeOf,
  seriesStoryPath,
  type SeriesShelf,
} from "./library/storyShelves";
import { AvatarFaces, SeriesPortrait, formatStoryDate, storyPreviewText } from "./library/StoryLibraryParts";

/**
 * One Figurenserie of this family, like the page of a Talea Original: the figure, every episode in reading order, who
 * played along, and the next episode one tap away.
 */
const CharacterSeriesScreen: React.FC = () => {
  const { seriesId = "" } = useParams<{ seriesId: string }>();
  const navigate = useNavigate();
  const openBook = useOpenBook();
  const { isLoaded, isSignedIn } = useUser();
  const { stories, loading, loadError, load, cancel, removeStory, profileId } = useStoryLibrary();
  const { catalogue, reload: reloadCatalogue } = useCharacterSeriesCatalogue(Boolean(isSignedIn));
  const { menuFor: storyMenu, isAdmin } = useStoryActions(removeStory);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    void load();
    return cancel;
  }, [isLoaded, isSignedIn, load, cancel, profileId]);

  const shelf = useMemo(() => buildSeriesShelves(stories, catalogue).find((entry) => entry.id === seriesId), [stories, catalogue, seriesId]);
  const entry = catalogue?.find((item) => item.id === seriesId);
  const now = useMemo(() => Date.now(), [stories]);

  if (!shelf && !entry) {
    if (loading || (catalogue === null && !loadError)) return <TaleaLoadingState title="Figurenabenteuer" subtitle="Die Serie wird geöffnet." />;
    return (
      <div className={cn(taleaPageShellClass, "py-10")} style={{ fontFamily: taleaBodyFont }}>
        <div className={cn(taleaInsetSurfaceClass, "flex flex-col items-center gap-4 p-8 text-center")} role={loadError ? "alert" : undefined}>
          <p className="text-[15px] text-[var(--talea-text-secondary)]">{loadError || "Diese Serie gibt es in eurer Bibliothek nicht."}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {loadError ? (
              <button type="button" onClick={() => { void load(); reloadCatalogue(); }} className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--talea-surface-primary)] px-4 font-semibold text-[var(--primary)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Nochmal versuchen
              </button>
            ) : null}
            <button type="button" onClick={() => navigate("/stories")} className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--talea-surface-primary)] px-4 font-semibold text-[var(--talea-text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Meine Geschichten
            </button>
          </div>
        </div>
      </div>
    );
  }

  const restartPath = (story: Story) => seriesStoryPath({ seriesId, avatarIds: (story.config?.avatars ?? []).map((avatar) => avatar.id), genre: story.config?.genre });
  const openStory = (story: Story, source?: HTMLElement | null) => {
    if (story.status === "error") navigate(restartPath(story));
    else openBook(`/story-reader/${story.id}`, source);
  };
  const title = shelf?.title ?? entry?.title ?? "Figurenabenteuer";

  return (
    <CharacterSeriesView
      seriesId={seriesId}
      shelf={shelf}
      entry={entry}
      now={now}
      loadError={loadError}
      menuFor={(story) => storyMenu(story, () => navigate(restartPath(story)))}
      onOpenStory={openStory}
      onCreate={() => navigate(seriesStoryPath({ seriesId, avatarIds: shelf?.lastAvatarIds ?? [], genre: shelf?.genre ?? entry?.genres?.[0] }))}
      onBack={() => navigate("/stories")}
      adminSlot={isAdmin ? <AdminSeriesReset seriesId={seriesId} title={title} counted={entry?.episodeCount ?? shelf?.completeCount ?? 0} onReset={reloadCatalogue} /> : null}
    />
  );
};

/** The series page itself: everything it shows comes in as props (the screen above loads it). */
const CharacterSeriesView: React.FC<{
  seriesId: string;
  shelf?: SeriesShelf;
  entry?: CharacterSeriesChoice;
  now: number;
  loadError?: string | null;
  menuFor: (story: Story) => TaleaCardMenuAction[];
  onOpenStory: (story: Story, source?: HTMLElement | null) => void;
  onCreate: () => void;
  onBack: () => void;
  adminSlot?: React.ReactNode;
}> = ({ seriesId, shelf, entry, now, loadError, menuFor, onOpenStory: openStory, onCreate, onBack, adminSlot }) => {
  useClothBand();
  const printRef = useRef<HTMLDivElement>(null);
  const episodesHeadingId = useId();
  const castHeadingId = useId();
  const cloth = clothFor(shelf?.id ?? entry?.id ?? seriesId);
  const title = shelf?.title ?? entry?.title ?? "Figurenabenteuer";
  const portrait = shelf?.portraitUrl ?? entry?.imageUrl ?? undefined;
  const description = shelf?.description ?? entry?.description;
  const cover = shelf?.coverImageUrl;
  const nextEpisode = shelf ? shelf.nextEpisode : (entry ? entry.episodeCount + 1 : null);
  const avatarIds = shelf?.lastAvatarIds ?? [];
  const firstUnread = shelf && shelf.firstUnreadIndex >= 0 ? shelf.episodes[shelf.firstUnreadIndex] : undefined;
  const firstUnreadEpisode = firstUnread ? seriesEpisodeOf(firstUnread) : null;
  const nextNames = shelf ? joinNames(shelf.avatars.filter((avatar) => avatarIds.includes(avatar.id)).map((avatar) => avatar.name), 2) : "";
  const canCreate = Boolean(nextEpisode) && !shelf?.generating;
  const meta = shelf
    ? shelf.completeCount === 0 && shelf.earlier.length > 0
      ? `Neuer Durchgang · ${episodeWord(shelf.earlier.length)} von früher`
      : [episodeWord(shelf.completeCount), shelf.readCount ? `${shelf.readCount} gelesen` : null, shelf.avatars.length ? `mit ${joinNames(shelf.avatars.map((avatar) => avatar.name), 3)}` : null].filter(Boolean).join(" · ")
    : "Noch keine Folge";
  const castStory = shelf ? castOf(shelf) : null;

  const createButton = (primary: boolean) => canCreate ? (
    <button
      type="button"
      onClick={onCreate}
      className={primary
        ? clothButtonClass
        : "inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 text-[15.5px] font-semibold ring-2 ring-inset ring-[color-mix(in_srgb,var(--on-cloth)_45%,transparent)] transition-colors hover:bg-[color-mix(in_srgb,var(--on-cloth)_12%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--on-cloth)]"}
    >
      <Plus className="h-5 w-5" aria-hidden="true" /> Folge {nextEpisode} erstellen
    </button>
  ) : null;

  return (
    <div className="pb-12" style={{ fontFamily: taleaBodyFont }}>
      <header className="ah" data-cloth={cloth}>
        <div className="ah-cloth" aria-hidden />
        <div className={cn(taleaPageShellClass, "text-[var(--on-cloth)]")}>
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 mt-1 inline-flex h-11 w-fit items-center gap-2 rounded-2xl px-2 text-[15px] font-semibold opacity-90 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--on-cloth)]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Meine Geschichten
          </button>
          <div className="og-hero">
            <div className="min-w-0">
              {portrait && cover ? <SeriesPortrait src={portrait} size="lg" className="mb-4 ring-[#fffaf0]" /> : null}
              <h1 className="ah-title">{title}</h1>
              {description ? <p className="mt-5 max-w-xl text-[17px] leading-relaxed">{description}</p> : null}
              <p className="mt-3 text-[14.5px] opacity-85">{meta}</p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                {firstUnread ? (
                  <button type="button" onClick={() => openStory(firstUnread, printRef.current)} className={clothButtonClass}>
                    <BookOpen className="h-5 w-5" aria-hidden="true" /> {firstUnreadEpisode ? `Folge ${firstUnreadEpisode} lesen` : "Weiterlesen"}
                  </button>
                ) : null}
                {createButton(!firstUnread)}
                {shelf?.generating ? (
                  <span className="inline-flex min-h-12 items-center gap-2 text-[15.5px] font-semibold">
                    <PenLine className="h-5 w-5 motion-safe:animate-pulse" aria-hidden="true" /> {nextEpisode ? `Folge ${nextEpisode} wird geschrieben …` : "Neue Folge wird geschrieben …"}
                  </span>
                ) : null}
              </div>
            </div>
            {cover ? (
              <div ref={printRef} className="og-hero-print"><RevealImage src={cover} alt="" loading="eager" /></div>
            ) : portrait ? (
              <div className="og-hero-print bg-[#fffaf0]"><RevealImage src={portrait} alt="" loading="eager" className="!object-contain mix-blend-multiply" /></div>
            ) : null}
          </div>
        </div>
      </header>

      <div className={cn(taleaPageShellClass, "mt-9 space-y-14")}>
        {/* ── Episodes ── */}
        <section aria-labelledby={episodesHeadingId}>
          <h2 id={episodesHeadingId} className="growth-title" style={{ fontFamily: taleaDisplayFont }}>
            Folgen
          </h2>
          {loadError && shelf ? <p role="alert" className="mt-2 px-1 text-[14px] text-[var(--talea-text-secondary)]">{loadError}</p> : null}
          <ol className="ep-grid mt-7">
            {(shelf?.episodes ?? []).map((story) => (
              <li key={story.id}>
                <EpisodeEntry seriesId={seriesId} story={story} episode={seriesEpisodeOf(story) ?? (story.status === "generating" ? nextEpisode : null)} menu={menuFor(story)} onOpen={(source) => openStory(story, source)} now={now} />
              </li>
            ))}
            {canCreate && nextEpisode ? (
              <li>
                <button type="button" onClick={onCreate} className="ep-hit ep-entry">
                  {/* An empty volume: the next book of the series, still to be written. */}
                  <span className="ep ep-blank" data-cloth={cloth}>
                    <span className="ep-spine"><span>{nextEpisode}</span></span>
                    <span className="ep-blank-page"><span className="ep-blank-plus"><Plus className="h-7 w-7" aria-hidden="true" /></span></span>
                  </span>
                  <span className="block min-w-0">
                    <span className="ep-title block">{shelf?.completeCount ? "Wie geht es weiter?" : "Eure erste Begegnung"}</span>
                    <span className="ep-meta mt-1.5 block">
                      {nextNames ? `Mit ${nextNames} Folge ${nextEpisode} erzählen` : shelf?.completeCount ? `Folge ${nextEpisode} erzählen` : "Wählt eure Avatare und lernt die Figur kennen"}
                    </span>
                  </span>
                </button>
              </li>
            ) : null}
          </ol>
          {shelf && !shelf.episodes.length && !canCreate && !shelf.generating ? (
            <p className="mt-3 px-1 text-[14px] text-[var(--talea-text-secondary)]">Diese Serie wird gerade nicht weitergeschrieben. Ihre Folgen könnt ihr weiter lesen.</p>
          ) : null}
        </section>

        {/* ── Earlier run (admin reset or an older timeline) ── */}
        {shelf?.earlier.length ? (
          <details className="group rounded-[22px] bg-[var(--talea-surface-inset)] p-4 sm:p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--primary)] [&::-webkit-details-marker]:hidden">
              <span>
                <span className="block text-[16px] font-bold text-[var(--talea-text-primary)]">Frühere Folgen</span>
                <span className="block text-[13px] text-[var(--talea-text-secondary)]">{episodeWord(shelf.earlier.length)} aus einem früheren Durchgang, weiter lesbar</span>
              </span>
              <ChevronDown className="h-5 w-5 shrink-0 text-[var(--talea-text-secondary)] transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <ol className="ep-grid mt-6">
              {shelf.earlier.map((story) => (
                <li key={story.id}>
                  <EpisodeEntry seriesId={seriesId} story={story} episode={seriesEpisodeOf(story)} menu={menuFor(story)} onOpen={(source) => openStory(story, source)} now={now} />
                </li>
              ))}
            </ol>
          </details>
        ) : null}

        {/* ── Cast ── */}
        {castStory ? (
          <section aria-labelledby={castHeadingId}>
            <h2 id={castHeadingId} className="growth-title" style={{ fontFamily: taleaDisplayFont }}>
              Mit dabei
            </h2>
            <p className="mt-2 max-w-2xl text-[15.5px] leading-relaxed text-[var(--talea-text-secondary)]">Eure Avatare und alle Figuren, die ihr in dieser Serie getroffen habt. Tippt auf eine Figur für ihr Profil.</p>
            <StoryParticipantsDialog story={castStory} maxVisible={12} className="mt-4" />
          </section>
        ) : null}

        {adminSlot}
      </div>
    </div>
  );
};

/** Everyone of the series in one participants list: the avatars and the figures they met, the lead figure first. */
function castOf(shelf: SeriesShelf): Story | null {
  const all = [...shelf.earlier, ...shelf.episodes];
  const base = all.find((story) => story.status === "complete") ?? all[0];
  // Avatars of an earlier run (before an admin reset) played along too.
  const avatars = [...shelf.avatars, ...all.slice().reverse().flatMap((story) => story.config?.avatars ?? [])]
    .filter((avatar, index, list) => list.findIndex((other) => other.id === avatar.id) === index);
  if (!base || (!avatars.length && !shelf.figures.length)) return null;
  return { ...base, id: `series-${shelf.id}`, config: { ...base.config, avatars, characters: shelf.figures } };
}

const EpisodeEntry: React.FC<{
  seriesId: string;
  story: Story;
  episode: number | null;
  menu: TaleaCardMenuAction[];
  onOpen: (source: HTMLElement) => void;
  now: number;
}> = ({ seriesId, story, episode, menu, onOpen, now }) => {
  const read = isStoryRead(story);
  const fresh = isNewStory(story, now);
  const writing = story.status === "generating";
  const failed = story.status === "error";
  const label = episode ? `Folge ${episode}` : writing ? "Neue Folge" : "Folge";
  // While it is written the story only has the server's placeholder title and description.
  const title = writing ? "Neue Folge entsteht" : story.title;
  const text = writing ? "Talea schreibt gerade die nächste Folge. Das dauert nur ein paar Minuten." : storyPreviewText(story);
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={(event) => onOpen(event.currentTarget)}
        className="ep-hit ep-entry"
        aria-label={`${label}: ${title}${read ? " (gelesen)" : fresh ? " (neu)" : failed ? " (fehlgeschlagen, neu starten)" : ""}`}
      >
        <EpisodeVolume
          seriesSlug={seriesId}
          card={{ episode, coverImageUrl: story.coverImageUrl, available: !writing, isNew: fresh && !writing, wrapLabel: "Wird geschrieben" }}
          className={cn(failed && "saturate-[0.35]")}
        />
        <span className="block min-w-0 pr-11">
          <span className="ep-title line-clamp-3">{title}</span>
          <span className="ep-meta mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            {failed ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-300"><AlertTriangle className="h-4 w-4" aria-hidden="true" /> Nicht fertig geworden · neu starten</span>
            ) : read ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300"><Check className="h-4 w-4" aria-hidden="true" /> Gelesen</span>
            ) : writing ? null : (
              <span>{formatStoryDate(story.createdAt)}</span>
            )}
            <AvatarFaces people={story.config?.avatars ?? []} />
          </span>
          <span className="mt-2 line-clamp-3 text-[15px] leading-relaxed text-[var(--talea-text-secondary)] max-sm:hidden">{text}</span>
        </span>
      </button>
      <TaleaCardMenu actions={menu} label={`Aktionen für ${story.title}`} tone="surface" revealOnHover className="!absolute right-0 top-0 sm:right-2 sm:top-2" />
    </div>
  );
};

/** Admin test tool: the counter of this series starts again at 0 for the active profile; the stories stay readable. */
const AdminSeriesReset: React.FC<{ seriesId: string; title: string; counted: number; onReset: () => void }> = ({ seriesId, title, counted, onReset }) => {
  const { getToken } = useAuth();
  const profileId = useOptionalChildProfiles()?.activeProfileId;
  const [state, setState] = useState<{ busy: boolean; message: string | null; error: string | null }>({ busy: false, message: null, error: null });
  const reset = async () => {
    if (!window.confirm(`Folgen-Zähler von „${title}“ für dieses Profil auf 0 setzen?\n\nDie bisherigen ${episodeWord(counted)} bleiben in der Bibliothek, zählen aber nicht mehr. Die nächste Geschichte beginnt wieder mit Folge 1.`)) return;
    setState({ busy: true, message: null, error: null });
    try {
      const result = await resetCharacterSeries(getToken, seriesId, profileId);
      setState({ busy: false, message: `${episodeWord(result.resetEpisodes)} zurückgesetzt. Die nächste Geschichte ist wieder Folge 1.`, error: null });
      onReset();
    } catch (error) {
      setState({ busy: false, message: null, error: error instanceof Error && error.message ? error.message : "Der Zähler konnte nicht zurückgesetzt werden." });
    }
  };
  return (
    <section className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm">
      <p className="font-semibold text-[var(--talea-text-primary)]">Admin-Test: Folgen-Zähler</p>
      <p className="mt-0.5 text-xs text-[var(--talea-text-secondary)]">
        {counted > 0
          ? `${episodeWord(counted)} zählen für dieses Profil. Zurücksetzen beginnt die Serie wieder mit Folge 1; die Geschichten bleiben lesbar.`
          : "Der Zähler steht auf 0, die nächste Geschichte ist Folge 1."}
      </p>
      <button
        type="button"
        onClick={() => void reset()}
        disabled={state.busy || counted === 0}
        className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-500/50 px-3 py-2 text-sm font-semibold text-[var(--talea-text-primary)] transition-colors hover:bg-amber-400/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <RotateCcw aria-hidden className={cn("h-4 w-4", state.busy && "animate-spin")} />
        {state.busy ? "Wird zurückgesetzt …" : "Zähler auf 0 setzen"}
      </button>
      <p role="status" aria-live="polite" className="mt-1.5 text-xs font-medium text-[var(--talea-text-primary)] empty:hidden">{state.message}</p>
      {state.error ? <p role="alert" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p> : null}
    </section>
  );
};

export default CharacterSeriesScreen;
