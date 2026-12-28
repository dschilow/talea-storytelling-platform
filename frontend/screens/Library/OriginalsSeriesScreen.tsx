import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, BookOpen, RefreshCw } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useBackend } from "@/hooks/useBackend";
import { useOptionalChildProfiles } from "@/contexts/ChildProfilesContext";
import { TaleaLoadingState, taleaDisplayFont, taleaInsetSurfaceClass, taleaPageShellClass } from "@/components/talea/TaleaPastelPrimitives";
import { cn } from "@/lib/utils";
import RevealImage from "@/components/common/RevealImage";
import { clothButtonClass, useClothBand } from "@/components/book/AreaHeader";
import { clothFor } from "@/components/book/bookCloth";
import { useOpenBook } from "@/components/book/bookOpening";
import { HeroStage } from "@/components/book/HeroStage";
import { IconTabs, iconTabId, type IconTabItem } from "@/components/navigation/IconTabs";
import { EpisodeVolume } from "./components/EpisodeVolume";
import { EpisodeMeta } from "./components/Rail";
import { CollectibleCard, CollectibleCardBack } from "./components/CollectibleCard";
import OriginalsStudioPanel from "./admin/OriginalsStudioPanel";
import {
  catchphraseOf,
  episodeLabel,
  episodeReaderPath,
  errorMessage,
  formatRelease,
  ORIGINALS_NAME,
  originalsHomePath,
  ROLE_LABELS,
  STATE_LABELS,
  STATE_TONES,
  type LibraryCharacter,
  type LibraryCollectionResponse,
  type LibraryEpisodeCard,
  type LibrarySeriesResponse,
} from "./libraryShared";

type View = "episodes" | "characters" | "collection" | "studio";

const OriginalsSeriesScreen: React.FC = () => {
  const { slug = "" } = useParams<{ slug: string }>();
  const [params, setParams] = useSearchParams();
  const backend = useBackend();
  const navigate = useNavigate();
  const openBook = useOpenBook();
  const printRef = React.useRef<HTMLDivElement>(null);
  const profileId = useOptionalChildProfiles()?.activeProfileId;
  const [page, setPage] = useState<LibrarySeriesResponse | null>(null);
  const [collection, setCollection] = useState<LibraryCollectionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [character, setCharacter] = useState<LibraryCharacter | null>(null);
  const view = (params.get("view") as View) || "episodes";
  const setView = (next: View) => setParams(next === "episodes" ? {} : { view: next }, { replace: true });

  const load = useCallback(async () => {
    setError(null);
    try {
      const [next, collected] = await Promise.all([
        backend.story.librarySeries({ slug, profileId: profileId || undefined }),
        backend.story.libraryCollection({ profileId: profileId || undefined }),
      ]);
      setPage(next);
      setCollection(collected);
    } catch (loadError) {
      setError(errorMessage(loadError, "Diese Reihe konnte nicht geladen werden."));
    }
  }, [backend, slug, profileId]);

  useEffect(() => {
    void load();
  }, [load]);

  const views = useMemo(() => {
    const list: IconTabItem<View>[] = [
      { id: "episodes", label: "Folgen", icon: "stories" },
      { id: "characters", label: "Figuren", icon: "figures" },
      { id: "collection", label: "Sammlung", icon: "treasure" },
    ];
    if (page?.isAdmin) list.push({ id: "studio", label: "Studio", icon: "studio" });
    return list;
  }, [page?.isAdmin]);

  if (error) {
    return (
      <div className={cn(taleaPageShellClass, "py-10")}>
        <div className={cn(taleaInsetSurfaceClass, "flex flex-col items-center gap-4 p-8 text-center")}>
          <p className="text-[15px] text-[var(--talea-text-secondary)]">{error}</p>
          <button type="button" onClick={() => void load()} className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--talea-surface-primary)] px-4 font-semibold text-[var(--primary)]">
            <RefreshCw className="h-4 w-4" /> Nochmal versuchen
          </button>
        </div>
      </div>
    );
  }
  if (!page) return <TaleaLoadingState title={ORIGINALS_NAME} subtitle="Die Reihe wird geöffnet." />;

  const { series } = page;
  const readable = page.episodes.filter((card) => card.available || card.locked);
  const seriesCollected = (collection?.items || []).filter((item) => item.seriesSlug === series.slug);

  return (
    <div className="pb-12">
      <SeriesHeader cloth={clothFor(series.slug)}>
        <button
          type="button"
          onClick={() => navigate(originalsHomePath)}
          className="-ml-2 mt-1 inline-flex h-11 w-fit items-center gap-2 rounded-2xl px-2 text-[15px] font-semibold opacity-90 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--on-cloth)]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" /> {ORIGINALS_NAME}
        </button>
        <div className="og-hero">
          <div className="min-w-0">
            <h1 className="ah-title">{series.title}</h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed">{series.logline}</p>
            <p className="mt-3 text-[14.5px] opacity-85">{[`${series.ageBand.replace("-", "–")} Jahre`, series.genre, `${series.releaseLabel} neu`].join(" · ")}</p>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              {series.readNext ? (
                <button type="button" onClick={() => openBook(episodeReaderPath(series.readNext!.episodeId), printRef.current)} className={clothButtonClass}>
                  <BookOpen className="h-5 w-5" aria-hidden="true" />
                  {series.readNext.label}
                </button>
              ) : null}
              <span className="text-[14.5px] leading-snug opacity-85">
                {series.finishedCount} von {series.episodeCount} {series.episodeCount === 1 ? "Folge" : "Folgen"} gelesen
                {series.nextRelease ? <><br />Nächste Folge {formatRelease(series.nextRelease)}</> : null}
              </span>
            </div>
          </div>
          {series.coverImageUrl ? (
            <div ref={printRef} className="og-hero-print"><RevealImage src={series.coverImageUrl} alt="" loading="eager" /></div>
          ) : null}
        </div>
        <IconTabs items={views} value={view} onChange={setView} label="Bereiche der Reihe" idBase="series" panelId={() => "series-panel"} variant="index" />
      </SeriesHeader>

      <div className={cn(taleaPageShellClass, "mt-9")}>
        <div id="series-panel" role="tabpanel" aria-labelledby={iconTabId("series", view)}>
          {view === "episodes" ? (
            <EpisodeList cards={page.episodes} seriesSlug={series.slug} seasonTitle={series.seasonTitle} isAdmin={page.isAdmin} onOpen={(card, source) => (card.locked ? navigate("/settings?section=billing") : openBook(episodeReaderPath(card.id), source))} />
          ) : null}

          {view === "characters" ? <CharacterGallery characters={page.characters} onOpen={setCharacter} /> : null}

          {view === "collection" ? (
            <div>
              <p className="mb-5 max-w-xl text-[15px] text-[var(--talea-text-secondary)]">
                {seriesCollected.length
                  ? `${seriesCollected.length} von ${readable.length} ${series.collectibleName} gesammelt. Zu jeder gelesenen Folge gibt es eine Karte.`
                  : `Lies eine Folge bis zum Ende, dann bekommst du die erste von ${series.plannedCount} ${series.collectibleName}.`}
              </p>
              <div className="grid grid-cols-2 justify-items-center gap-5 sm:grid-cols-3 sm:gap-8 lg:grid-cols-4 xl:grid-cols-5">
                {readable.map((card, index) => {
                  const collected = seriesCollected.find((item) => item.episodeId === card.id);
                  return collected ? (
                    <div key={card.id} className="og-card flex w-full justify-center" style={{ "--i": Math.min(index, 8) } as React.CSSProperties}>
                      <CollectibleCard collectible={collected.collectible} size="sm" className="w-full max-w-[13rem]" />
                    </div>
                  ) : (
                    <CollectibleCardBack key={card.id} type={series.collectibleType} label={`${episodeLabel(card)}: ${card.title}`} className="w-full max-w-[13rem]" />
                  );
                })}
              </div>
            </div>
          ) : null}

          {view === "studio" && page.isAdmin ? <OriginalsStudioPanel slug={series.slug} onChanged={() => void load()} /> : null}
        </div>
      </div>

      <CharacterDialog character={character} onClose={() => setCharacter(null)} />
    </div>
  );
};

/** The series' cloth from edge to edge behind the top bar, like the header of an area. */
const SeriesHeader: React.FC<{ cloth: string; children: React.ReactNode }> = ({ cloth, children }) => {
  useClothBand();
  return (
    <header className="ah" data-cloth={cloth}>
      <div className="ah-cloth" aria-hidden />
      <div className={cn(taleaPageShellClass, "text-[var(--on-cloth)]")}>{children}</div>
    </header>
  );
};

const EpisodeList: React.FC<{
  cards: LibraryEpisodeCard[];
  seriesSlug: string;
  seasonTitle?: string;
  isAdmin: boolean;
  onOpen: (card: LibraryEpisodeCard, source: HTMLElement) => void;
}> = ({ cards, seriesSlug, seasonTitle, isAdmin, onOpen }) => (
  <section>
    <h2 className="text-[clamp(1.6rem,1.2rem+1.4vw,2.5rem)] leading-[1.06] tracking-[-0.02em] text-[var(--talea-text-primary)]" style={{ fontFamily: taleaDisplayFont }}>
      {/* A season title that is only "Staffel 1" again must not read "Staffel 1: Staffel 1". */}
      {seasonTitle && !/^staffel\s*1$/i.test(seasonTitle.trim()) ? seasonTitle : "Staffel 1"}
    </h2>
    {seasonTitle && !/^staffel\s*1$/i.test(seasonTitle.trim()) ? <p className="mt-1.5 text-[15px] text-[var(--talea-text-secondary)]">Staffel 1</p> : null}
    <ol className="ep-grid mt-7">
      {cards.map((card) => {
        const upcoming = !card.available && !card.locked;
        return (
          <li key={card.id}>
            <button type="button" onClick={(event) => onOpen(card, event.currentTarget)} disabled={upcoming} className="ep-hit ep-entry">
              <EpisodeVolume card={card} seriesSlug={seriesSlug} />
              <span className="block min-w-0">
                <span className="ep-title block">{card.title}</span>
                <EpisodeMeta card={card} />
                {/* What is still wrapped is not given away. */}
                {!upcoming ? <span className="mt-2 line-clamp-3 text-[15px] leading-relaxed text-[var(--talea-text-secondary)] max-sm:hidden">{card.summary}</span> : null}
                {isAdmin && card.state ? <span className={cn("mt-2 inline-block rounded-full px-2.5 py-0.5 text-[12px] font-semibold", STATE_TONES[card.state])}>{STATE_LABELS[card.state]}</span> : null}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  </section>
);

const CharacterGallery: React.FC<{ characters: LibraryCharacter[]; onOpen: (character: LibraryCharacter) => void }> = ({ characters, onOpen }) => (
  <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-4">
    {characters.map((character) => {
      const phrase = catchphraseOf(character.speechStyle);
      return (
        <button key={character.id} type="button" onClick={() => onOpen(character)} className="hero-hit block w-full text-center">
          <HeroStage
            id={character.id}
            name={character.name}
            imageUrl={character.imageUrl}
            note={
              <span className="flex flex-col items-center gap-1 pb-1">
                <span className="font-semibold text-[var(--primary)]">{ROLE_LABELS[character.role] ?? character.role}</span>
                {phrase ? <span className="line-clamp-2 px-1">„{phrase}“</span> : null}
              </span>
            }
          />
        </button>
      );
    })}
  </div>
);

const CharacterDialog: React.FC<{ character: LibraryCharacter | null; onClose: () => void }> = ({ character, onClose }) => (
  <DialogPrimitive.Root open={Boolean(character)} onOpenChange={(open) => !open && onClose()}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-[2000] bg-black/60 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-[2001] max-h-[90vh] w-[min(92vw,34rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[18px] bg-[var(--talea-surface-primary)] shadow-2xl focus:outline-none">
        {character ? (
          <>
            <div className="aspect-[4/3] bg-[#fffaf0]">
              {character.imageUrl ? <img src={character.imageUrl} alt="" className="h-full w-full object-contain mix-blend-multiply" /> : null}
            </div>
            <div className="flex flex-col gap-3 p-6">
              <span className="text-[14.5px] font-semibold text-[var(--primary)]">
                {ROLE_LABELS[character.role] ?? character.role}{character.ageYears ? ` · ${character.ageYears} Jahre` : ""}
              </span>
              <DialogPrimitive.Title className="text-[2.3rem] leading-[1.05] tracking-[-0.02em] text-[var(--talea-text-primary)]" style={{ fontFamily: taleaDisplayFont }}>
                {character.name}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-[15px] leading-relaxed text-[var(--talea-text-primary)]">{character.personality}</DialogPrimitive.Description>
              <p className="text-[15px] leading-relaxed text-[var(--talea-text-secondary)]">{character.speechStyle}</p>
              <DialogPrimitive.Close className="mt-2 inline-flex h-11 items-center justify-center rounded-full bg-[var(--talea-surface-inset)] px-5 text-[15px] font-semibold text-[var(--primary)]">
                Schließen
              </DialogPrimitive.Close>
            </div>
          </>
        ) : null}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
);

export default OriginalsSeriesScreen;
