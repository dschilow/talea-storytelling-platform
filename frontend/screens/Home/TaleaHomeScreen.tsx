import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SignedIn, SignedOut, useUser } from "@clerk/clerk-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import {
  ArrowRight, Bookmark, BookmarkCheck, BookOpen, Clock3, ImageOff,
  Library, LogIn, Plus, RefreshCw, Sparkles, Trash2, UserPlus,
} from "lucide-react";

import { useBackend } from "../../hooks/useBackend";
import type { Story, StoryConfig } from "../../types/story";
import { wereStoryImagesSkipped } from "../../utils/storyQualityGate";
import { genreLabel } from "../../utils/genreLabel";
import { cn } from "@/lib/utils";
import { TaleaLogo } from "@/components/brand/TaleaLogo";
import { useTheme } from "@/contexts/ThemeContext";
import { useOptionalChildProfiles } from "@/contexts/ChildProfilesContext";
import CosmosHomeCard from "../Cosmos/CosmosHomeCard";
import { useCosmosState } from "../Cosmos/useCosmosState";
import { useOffline } from "@/contexts/OfflineStorageContext";
import {
  TaleaActionButton, TaleaHeadingSkeleton, TaleaPageBackground, TaleaSectionHeading, TaleaShelfSkeleton, TaleaSkeletonBlock,
  taleaBodyFont, taleaDisplayFont, taleaPageShellClass, taleaSurfaceClass,
} from "@/components/talea/TaleaPastelPrimitives";
import { TaleaCardMenu, type TaleaCardMenuAction } from "@/components/talea/TaleaCardMenu";
import { NavIcon } from "@/components/navigation/NavIcon";
import { StoryBook } from "@/components/book/StoryBook";
import { BlankBook, BookShelf } from "@/components/book/BookShelf";
import { HeroStage } from "@/components/book/HeroStage";
import { useClothBand } from "@/components/book/AreaHeader";
import { useOpenBook } from "@/components/book/bookOpening";
import { isNewStory, seriesIdOf } from "../Story/library/storyShelves";
import { bandFor, HomeBook } from "./HomeBook";
import RevealImage from "@/components/common/RevealImage";

interface Avatar {
  id: string;
  name: string;
  imageUrl?: string;
  creationType: "ai-generated" | "photo-upload";
  avatarRole?: "child" | "companion";
}

interface Doku {
  id: string;
  title: string;
  topic: string;
  coverImageUrl?: string;
  status: "generating" | "complete" | "error";
  createdAt: string;
}

const headingFont = taleaDisplayFont;
const bodyFont = taleaBodyFont;
const focusClass = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--primary)]/30 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--talea-page-solid)]";
const enterEase = [0.22, 1, 0.36, 1] as const;

function getDateLocale(i18nLang: string): string {
  const map: Record<string, string> = {
    de: "de-DE", en: "en-GB", fr: "fr-FR", es: "es-ES", it: "it-IT", nl: "nl-NL", ru: "ru-RU",
  };
  return map[i18nLang.split("-")[0]] || "de-DE";
}

function formatDate(value: string, locale = "de-DE") {
  return new Date(value).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" });
}

function normalizeDate(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : value;
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
};
const itemVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: enterEase } },
};

const KidsAppBackground: React.FC<{ isDark: boolean }> = ({ isDark }) => <TaleaPageBackground isDark={isDark} />;

/** The start page's own outline while it loads: the closed book on its cloth, then the first shelves. */
const LoadingState: React.FC = () => {
  const { t } = useTranslation();
  useClothBand();
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{t("homeScreen.loadingTitle")}</span>
      <div aria-hidden className="hb" data-cloth={bandFor(new Date().getHours()).band}>
        <div className="hb-cloth" />
        <div className="hb-inner mx-auto w-full max-w-[1280px] px-5 md:px-9 lg:px-12"><div className="hb-waiting"><span className="tb-draft"><i /><i /><i /><i /></span></div></div>
      </div>
      <div aria-hidden className={cn(taleaPageShellClass, "space-y-10 pt-10")}>
        <TaleaHeadingSkeleton />
        <TaleaShelfSkeleton tileClassName="w-[9.4rem] sm:w-[10.6rem]" coverClassName="aspect-[100/137] rounded-md" />
      </div>
    </div>
  );
};

/** The supplied book mark is the illustration: a familiar face, with room to breathe. */
const BrandBook: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div aria-hidden className={cn("relative flex items-center justify-center", compact ? "h-48 sm:h-60" : "min-h-64 sm:min-h-80 lg:min-h-[25rem]")}>
    <div className={cn("absolute rounded-full bg-[var(--talea-accent-terracotta-soft)]", compact ? "h-44 w-44 sm:h-56 sm:w-56" : "h-60 w-60 sm:h-80 sm:w-80")} />
    <div className="absolute bottom-[16%] left-[15%] h-12 w-12 -rotate-12 rounded-2xl border border-[var(--talea-border-light)] bg-[var(--talea-surface-primary)] sm:h-16 sm:w-16" />
    <Sparkles className="absolute right-[17%] top-[12%] h-7 w-7 rotate-12 text-[var(--primary)]" strokeWidth={1.5} />
    <img src="/brand/talea-icon-primary.svg" alt="" width="320" height="320" className={cn("relative -rotate-[8deg] object-contain drop-shadow-[0_12px_14px_rgba(62,40,31,0.10)]", compact ? "h-40 w-40 sm:h-52 sm:w-52" : "h-56 w-56 sm:h-72 sm:w-72")} />
    <BookOpen className="absolute bottom-[10%] right-[12%] h-7 w-7 rotate-12 text-[var(--talea-text-secondary)]" strokeWidth={1.5} />
  </div>
);

/** A story as a book on the shelf; its menu stays outside the button. */
const StoryCard: React.FC<{
  story: Story;
  onRead: (source: HTMLElement) => void;
  onDelete: () => void;
  canSaveOffline?: boolean;
  isSavedOffline?: boolean;
  isSavingOffline?: boolean;
  onToggleOffline?: () => void;
  index: number;
}> = ({ story, onRead, onDelete, canSaveOffline, isSavedOffline, isSavingOffline, onToggleOffline, index }) => {
  const { t } = useTranslation();
  const imagesSkipped = wereStoryImagesSkipped(story);
  const actions: TaleaCardMenuAction[] = [
    ...(canSaveOffline && story.status === "complete" && onToggleOffline ? [{
      label: isSavedOffline ? t("homeScreen.offlineRemove") : t("homeScreen.offlineSave"),
      icon: isSavingOffline ? <Clock3 className="h-4 w-4 motion-safe:animate-spin" /> : isSavedOffline ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />,
      onSelect: onToggleOffline,
      disabled: isSavingOffline,
    }] : []),
    { label: t("homeScreen.deleteStory"), icon: <Trash2 className="h-4 w-4" />, onSelect: onDelete, destructive: true },
  ];
  return (
    <li className="group tb-shelve relative w-[9.4rem] shrink-0 snap-start sm:w-[10.6rem] lg:w-[11.4rem]" style={{ "--i": index } as React.CSSProperties}>
      <button type="button" onClick={(event) => onRead(event.currentTarget)} className="tb-hit block w-full text-left" aria-label={[story.title, story.status !== "complete" ? t(`homeScreen.status.${story.status}`) : null, imagesSkipped ? t("homeScreen.imagesSkipped", "Bilder übersprungen") : null].filter(Boolean).join(" · ")}>
        <StoryBook
          id={seriesIdOf(story) ?? story.id}
          title={story.title}
          coverUrl={story.coverImageUrl}
          imprint={story.status === "complete" ? genreLabel(story.config?.genre) : t(`homeScreen.status.${story.status}`)}
          status={story.status}
          isNew={isNewStory(story)}
          inProgress={story.profileState?.completionState === "in_progress"}
          loading={index < 5 ? "eager" : "lazy"}
        />
      </button>
      <TaleaCardMenu actions={actions} label={`${t("common.actions", "Aktionen")}: ${story.title}`} className="!absolute right-1.5 top-1.5 z-10" />
    </li>
  );
};

const AvatarTile: React.FC<{ avatar: Avatar; onOpen: () => void; onDelete: () => void; index: number }> = ({ avatar, onOpen, onDelete, index }) => {
  const { t } = useTranslation();
  return (
    <motion.article variants={itemVariants} className="group relative w-40 shrink-0 snap-start sm:w-44" style={{ "--i": index } as React.CSSProperties}>
      <button type="button" onClick={onOpen} className="hero-hit block w-full text-left">
        <HeroStage
          id={avatar.id}
          name={avatar.name}
          imageUrl={avatar.imageUrl}
          cutout={avatar.creationType === "ai-generated"}
          note={t(avatar.avatarRole === "child" ? "homeScreen.childProfileLabel" : avatar.creationType === "ai-generated" ? "homeScreen.aiFigureLabel" : "homeScreen.photoFigureLabel")}
        />
      </button>
      <TaleaCardMenu actions={[{ label: t("homeScreen.deleteAvatar"), icon: <Trash2 className="h-4 w-4" />, onSelect: onDelete, destructive: true }]} label={`${t("common.actions", "Aktionen")}: ${avatar.name}`} tone="surface" revealOnHover className="!absolute right-1 top-1" />
    </motion.article>
  );
};

const DokuBentoTicket: React.FC<{ doku: Doku; onRead: (source: HTMLElement) => void; onDelete: () => void }> = ({ doku, onRead, onDelete }) => {
  const { t, i18n } = useTranslation();
  return (
    <motion.article variants={itemVariants} className="group relative min-w-0">
      <button type="button" onClick={(event) => onRead(event.currentTarget)} className={cn("flex h-full min-h-36 w-full items-stretch overflow-hidden rounded-[1.1rem] bg-[var(--talea-surface-primary)] text-left shadow-[0_0_0_1px_var(--talea-border-light),0_18px_28px_-24px_rgba(62,40,31,0.6)] transition-shadow duration-300 hover:shadow-[0_0_0_1px_color-mix(in_srgb,#566b2c_55%,transparent),0_22px_32px_-22px_rgba(62,40,31,0.7)]", focusClass)}>
        <span data-open-from className="relative w-36 shrink-0 overflow-hidden bg-[var(--talea-surface-inset)] sm:w-44">
          {doku.coverImageUrl ? <RevealImage src={doku.coverImageUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-[var(--book-ease)] motion-safe:group-hover:scale-[1.05]" /> : <NavIcon name="dokus" className="absolute inset-0 m-auto h-12 w-12 text-[#566b2c]" />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col justify-center py-4 pl-5 pr-11">
          <span role="heading" aria-level={3} className="line-clamp-3 text-[1.2rem] leading-[1.14] tracking-[-0.01em] text-[var(--talea-text-primary)] sm:text-[1.35rem]" style={{ fontFamily: headingFont }}>{doku.title}</span>
          {doku.topic && doku.topic !== doku.title && <span className="mt-1.5 line-clamp-1 text-sm text-[var(--talea-text-secondary)]">{doku.topic}</span>}
          <span className="mt-2 text-xs text-[var(--talea-text-secondary)]">
            {doku.status !== "complete" && <span className={doku.status === "error" ? "font-semibold text-[var(--talea-danger)]" : "font-semibold"}>{t(`homeScreen.status.${doku.status}`)} · </span>}
            {formatDate(doku.createdAt, getDateLocale(i18n.language))}
          </span>
        </span>
      </button>
      <TaleaCardMenu actions={[{ label: t("homeScreen.deleteDoku"), icon: <Trash2 className="h-4 w-4" />, onSelect: onDelete, destructive: true }]} label={`${t("common.actions", "Aktionen")}: ${doku.title}`} tone="surface" revealOnHover className="!absolute right-2 top-2" />
    </motion.article>
  );
};

const EmptyStateContainer: React.FC<{ title: string; description: string; icon: React.ReactNode; actionLabel: string; onAction: () => void }> = ({ title, description, icon, actionLabel, onAction }) => (
  <div className={cn(taleaSurfaceClass, "flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:p-8")}>
    <div aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--talea-accent-terracotta-soft)] text-[var(--primary)]">{icon}</div>
    <div className="min-w-0 flex-1">
      <h3 className="text-xl font-medium text-[var(--talea-text-primary)]" style={{ fontFamily: headingFont }}>{title}</h3>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--talea-text-secondary)]">{description}</p>
    </div>
    <TaleaActionButton variant="secondary" onClick={onAction} icon={<ArrowRight className="h-4 w-4" />}>{actionLabel}</TaleaActionButton>
  </div>
);

const PremiumSignedOutStart: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  return (
    <div className={cn(taleaPageShellClass, "py-5 sm:py-8")}>
      <motion.section initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: enterEase }} className="relative grid overflow-hidden rounded-[2rem] border border-[var(--talea-border-light)] bg-[var(--talea-surface-primary)] lg:grid-cols-[1.2fr_0.8fr]">
        <div className="relative z-10 p-6 sm:p-10 lg:p-14">
          <TaleaLogo variant="horizontal" className="h-14 w-auto sm:h-16" />
          <p className="mt-8 text-xs font-semibold uppercase tracking-[0.15em] text-[var(--primary)]">{t("homeScreen.discoverWorld")}</p>
          <h1 className="mt-4 max-w-xl text-[2.45rem] font-medium leading-[1.08] tracking-[-0.025em] text-[var(--talea-text-primary)] sm:text-[3.4rem] xl:text-[4rem]" style={{ fontFamily: headingFont }}>{t("homeScreen.signedOutTitle")}</h1>
          <p className="mt-5 max-w-lg text-base leading-7 text-[var(--talea-text-secondary)] sm:text-lg sm:leading-8">{t("homePage.landingSubtitle")}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <TaleaActionButton onClick={() => navigate("/auth")} icon={<ArrowRight className="h-4 w-4" />}>{t("homeScreen.adventureBegins")}</TaleaActionButton>
            <TaleaActionButton variant="secondary" onClick={() => navigate("/auth")} icon={<LogIn className="h-4 w-4" />}>{t("auth.signIn")}</TaleaActionButton>
          </div>
        </div>
        <div className="flex flex-col justify-center bg-[var(--talea-surface-inset)] px-4 pb-6 lg:py-10">
          <BrandBook />
          <p className="px-4 text-center text-lg font-medium text-[var(--talea-text-primary)]" style={{ fontFamily: headingFont }}>{t("homeScreen.featureWorld")}</p>
          <p className="mx-auto mt-2 max-w-xs px-4 text-center text-sm leading-6 text-[var(--talea-text-secondary)]">{t("homeScreen.featureWorldDesc")}</p>
        </div>
      </motion.section>
      <div className="mt-5 grid gap-4 sm:mt-6 sm:grid-cols-3">
        {[
          { icon: UserPlus, title: "homePage.featureAvatarTitle", desc: "homePage.featureAvatarDesc" },
          { icon: BookOpen, title: "homePage.featureStoryTitle", desc: "homePage.featureStoryDesc" },
          { icon: Library, title: "homePage.featureDokuTitle", desc: "homePage.featureDokuDesc" },
        ].map(({ icon: Icon, title, desc }, index) => (
          <motion.div key={title} initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduceMotion ? 0 : 0.12 + index * 0.07, duration: 0.35, ease: enterEase }} className={cn(taleaSurfaceClass, "flex items-center gap-4 p-5 sm:flex-col sm:items-start sm:p-6")}>
            <div aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--talea-accent-terracotta-soft)] text-[var(--primary)]"><Icon className="h-5 w-5" strokeWidth={1.7} /></div>
            <div><h2 className="text-lg font-medium text-[var(--talea-text-primary)]" style={{ fontFamily: headingFont }}>{t(title)}</h2><p className="mt-1.5 text-sm leading-6 text-[var(--talea-text-secondary)]">{t(desc)}</p></div>
          </motion.div>
        ))}
      </div>
    </div>
  );
};

type HomeSignedInContentProps = {
  isDark: boolean; greeting: string; userName?: string | null;
  stories: Story[]; storiesTotal: number; avatars: Avatar[]; dokus: Doku[]; dokusTotal: number;
  createAvatarPath: string; refreshing: boolean; onRefresh: () => void; goTo: (path: string) => void;
  onDeleteStory: (storyId: string, title: string) => void; onDeleteAvatar: (avatar: Avatar) => void;
  onDeleteDoku: (dokuId: string, title: string) => void;
  canUseOffline: boolean; isStorySaved: (storyId: string) => boolean; isSaving: (storyId: string) => boolean;
  toggleStory: (storyId: string) => void; cosmosState: ReturnType<typeof useCosmosState>["cosmosState"];
};

const HomeSignedInContent: React.FC<HomeSignedInContentProps> = ({
  isDark, greeting, userName, stories, storiesTotal, avatars, dokus, dokusTotal, createAvatarPath,
  refreshing, onRefresh, goTo, onDeleteStory, onDeleteAvatar, onDeleteDoku, canUseOffline,
  isStorySaved, isSaving, toggleStory, cosmosState,
}) => {
  const { t, i18n } = useTranslation();
  const reduceMotion = useReducedMotion();
  const openBook = useOpenBook();
  const reveal = {
    initial: reduceMotion ? false as const : { opacity: 0, y: 16 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.12 },
    transition: { duration: 0.4, ease: enterEase },
  };
  /** The heading's link carries the number of titles, so the counters need no row of their own. */
  const all = (label: string, count: number) => (count > 0 ? `${label} (${count})` : label);
  return (
    <>
      <HomeBook
        greeting={greeting}
        name={userName || t("homeScreen.defaultUser")}
        dateLocale={getDateLocale(i18n.language)}
        stories={stories}
        onRead={(story, source) => openBook(`/story-reader/${story.id}`, source)}
        onNewStory={() => goTo("/story")}
      />
      <motion.div variants={containerVariants} initial={reduceMotion ? false : "hidden"} animate="show" className={cn(taleaPageShellClass, "space-y-14 pt-10 sm:space-y-20 sm:pt-14")}>
        <motion.section {...reveal}>
          <TaleaSectionHeading title={t("homeScreen.yourStories")} subtitle={t("homeScreen.yourStoriesSubtitle")} actionLabel={all(t("homeScreen.allStories"), storiesTotal)} onAction={() => goTo("/stories")} icon="stories" />
          {stories.length === 0 ? <div className="mt-5"><EmptyStateContainer title={t("homeScreen.noStoriesTitle")} description={t("homeScreen.noStoriesDesc")} icon={<NavIcon name="stories" active className="h-8 w-8" />} actionLabel={t("homeScreen.createFirstStory")} onAction={() => goTo("/story")} /></div> : (
            <BookShelf label={t("homeScreen.yourStories")}>
              {stories.slice(0, 8).map((story, index) => <StoryCard key={story.id} story={story} index={index} onRead={(source) => (story.status === "complete" ? openBook(`/story-reader/${story.id}`, source) : goTo(`/story-reader/${story.id}`))} onDelete={() => onDeleteStory(story.id, story.title)} canSaveOffline={canUseOffline} isSavedOffline={isStorySaved(story.id)} isSavingOffline={isSaving(story.id)} onToggleOffline={() => toggleStory(story.id)} />)}
              <li className="tb-shelve w-[9.4rem] shrink-0 snap-start pb-px sm:w-[10.6rem] lg:w-[11.4rem]" style={{ "--i": Math.min(stories.length, 8) } as React.CSSProperties}><BlankBook label={t("homeScreen.newStory")} onClick={() => goTo("/story")} /></li>
            </BookShelf>
          )}
        </motion.section>

        <motion.section {...reveal} className="space-y-6">
          <TaleaSectionHeading title={t("homeScreen.yourAvatars")} subtitle={t("homeScreen.yourAvatarsSubtitle")} actionLabel={all(t("homeScreen.allAvatars"), avatars.length)} onAction={() => goTo("/avatar")} icon="avatars" />
          {avatars.length === 0 ? <EmptyStateContainer title={t("homeScreen.noAvatarsTitle")} description={t("homeScreen.noAvatarsDesc")} icon={<NavIcon name="avatars" active className="h-8 w-8" />} actionLabel={t("homeScreen.createAvatar")} onAction={() => goTo(createAvatarPath)} /> : (
            <div className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto overscroll-x-contain px-4 pb-5 pt-1 [scrollbar-width:none] md:-mx-6 md:scroll-px-6 md:px-6 lg:-mx-8 lg:scroll-px-8 lg:px-8 [&::-webkit-scrollbar]:hidden">
              {avatars.map((avatar, index) => <AvatarTile key={avatar.id} avatar={avatar} index={index} onOpen={() => goTo(`/avatar/edit/${avatar.id}`)} onDelete={() => onDeleteAvatar(avatar)} />)}
              <button type="button" onClick={() => goTo(createAvatarPath)} className={cn("flex w-40 shrink-0 snap-start flex-col items-center justify-center gap-3 rounded-[1.1rem] border-2 border-dashed border-[#d9a441] bg-[color-mix(in_srgb,#e2a02f_9%,transparent)] px-3 text-center text-[#7a4f07] transition-colors hover:bg-[color-mix(in_srgb,#e2a02f_18%,transparent)] dark:text-[#ebc06d] sm:w-44", focusClass)}><Plus className="h-9 w-9" strokeWidth={1.6} aria-hidden /><span className="text-[1.1rem] leading-tight" style={{ fontFamily: headingFont }}>{t("homeScreen.newHero")}</span></button>
            </div>
          )}
        </motion.section>

        <motion.section {...reveal} className="space-y-6">
          <TaleaSectionHeading title={t("homeScreen.yourDokus")} subtitle={t("homeScreen.yourDokusSubtitle")} actionLabel={all(t("homeScreen.allDokus"), dokusTotal)} onAction={() => goTo("/doku")} icon="dokus" />
          {dokus.length === 0 ? <EmptyStateContainer title={t("homeScreen.noDokusTitle")} description={t("homeScreen.noDokusDesc")} icon={<NavIcon name="dokus" active className="h-8 w-8" />} actionLabel={t("homeScreen.createFirstDoku")} onAction={() => goTo("/doku/create")} /> : (
            <div className="grid gap-4 md:grid-cols-2 lg:gap-5">
              {dokus.slice(0, 3).map((doku) => <DokuBentoTicket key={doku.id} doku={doku} onRead={(source) => (doku.status === "complete" ? openBook(`/doku-reader/${doku.id}`, source) : goTo(`/doku-reader/${doku.id}`))} onDelete={() => onDeleteDoku(doku.id, doku.title)} />)}
              <button type="button" onClick={() => goTo("/doku/create")} className={cn("group flex min-h-36 items-center gap-5 rounded-[1.1rem] border-2 border-dashed border-[#9dae72] bg-[color-mix(in_srgb,#566b2c_7%,transparent)] px-6 text-left text-[#4d6328] transition-colors hover:bg-[color-mix(in_srgb,#566b2c_14%,transparent)] dark:text-[#b9cf8a]", focusClass)}><Plus className="h-9 w-9 shrink-0" strokeWidth={1.6} aria-hidden /><span className="flex-1 text-[1.3rem] leading-tight" style={{ fontFamily: headingFont }}>{t("homeScreen.knowledgeJourney")}</span><ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden /></button>
            </div>
          )}
        </motion.section>

        <motion.section {...reveal} className="overflow-hidden rounded-[1.4rem]"><CosmosHomeCard isDark={isDark} cosmosState={cosmosState} /></motion.section>

        <div className="flex justify-center">
          <button type="button" onClick={onRefresh} disabled={refreshing} aria-busy={refreshing} className={cn("group/refresh inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[14px] font-semibold text-[var(--talea-text-secondary)] transition-colors hover:bg-[var(--talea-surface-inset)] disabled:opacity-50", focusClass)}><RefreshCw className={cn("h-4 w-4 transition-transform duration-500 motion-safe:group-hover/refresh:rotate-180", refreshing && "motion-safe:animate-spin")} aria-hidden />{t("common.refresh")}</button>
        </div>
      </motion.div>
    </>
  );
};
const TaleaHomeScreen: React.FC = () => {
  const navigate = useNavigate();
  const backend = useBackend();
  const { user, isLoaded, isSignedIn } = useUser();
  const childProfiles = useOptionalChildProfiles();
  const activeProfileId = childProfiles?.activeProfileId;
  const activeProfile = childProfiles?.activeProfile ?? null;
  const { t } = useTranslation();
  const { resolvedTheme } = useTheme();
  const { canUseOffline, isStorySaved, isSaving, toggleStory } = useOffline();
  const isDark = resolvedTheme === "dark";
  const { cosmosState } = useCosmosState();

  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [dokus, setDokus] = useState<Doku[]>([]);
  const [storiesTotal, setStoriesTotal] = useState(0);
  const [dokusTotal, setDokusTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [hasLoadedData, setHasLoadedData] = useState(false);
  const loadRequest = useRef(0);
  const currentProfileId = useRef(activeProfileId);
  currentProfileId.current = activeProfileId;

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return t("homeScreen.greeting.morning");
    if (hour < 18) return t("homeScreen.greeting.day");
    return t("homeScreen.greeting.evening");
  }, [t]);

  // Header identity follows the ACTIVE CHILD PROFILE (not the Clerk parent account).
  // Falls back to the account first name only when no profile is active.
  const profileDisplayName = activeProfile?.name || user?.firstName || null;
  const createAvatarPath = useMemo(() => {
    if (!activeProfile || activeProfile.childAvatarId) {
      return "/avatar/create";
    }

    return activeProfileId
      ? `/avatar/create?mode=child&profileId=${encodeURIComponent(activeProfileId)}`
      : "/avatar/create?mode=child";
  }, [activeProfile, activeProfileId]);

  const loadData = useCallback(async (showLoading = true) => {
    const request = ++loadRequest.current;
    try {
      if (showLoading) {
        setLoading(true);
        setHasLoadedData(false);
      }
      setLoadError(false);
      const [avatarsResponse, storiesResponse, dokusResponse] = await Promise.all([
        backend.avatar.list({ profileId: activeProfileId || undefined }),
        backend.story.list({ limit: 12, offset: 0, profileId: activeProfileId || undefined }),
        backend.doku.listDokus({ limit: 8, offset: 0, profileId: activeProfileId || undefined }),
      ]);
      if (request !== loadRequest.current) return;

      const normalizedAvatars: Avatar[] = (avatarsResponse.avatars || []).map((avatar) => ({
        id: avatar.id,
        name: avatar.name,
        imageUrl: avatar.imageUrl,
        creationType: avatar.creationType,
        avatarRole: avatar.avatarRole,
      }));

      const normalizedStories: Story[] = (storiesResponse.stories || []).map((storyItem) => {
        const summary =
          "summary" in storyItem && typeof storyItem.summary === "string"
            ? storyItem.summary
            : storyItem.description || "";
        const isPublic =
          "isPublic" in storyItem && typeof storyItem.isPublic === "boolean"
            ? storyItem.isPublic
            : false;
        const rawConfig = storyItem.config as Partial<StoryConfig> & {
          setting?: string;
        };
        const normalizedConfig: StoryConfig = {
          genre: rawConfig.genre || "adventure",
          style: rawConfig.style || rawConfig.setting || "classic",
          ageGroup: rawConfig.ageGroup || "6-8",
          moral: rawConfig.moral,
          storybookEngine: rawConfig.storybookEngine,
          characterSeriesId: rawConfig.characterSeriesId,
          avatars: rawConfig.avatars || [],
          characters: rawConfig.characters || [],
        };

        return {
          id: storyItem.id,
          userId: storyItem.userId,
          title: storyItem.title,
          summary,
          description: storyItem.description,
          config: normalizedConfig,
          coverImageUrl: storyItem.coverImageUrl || undefined,
          status: storyItem.status,
          isPublic,
          avatarDevelopments: storyItem.avatarDevelopments,
          metadata: storyItem.metadata,
          profileState: (storyItem as { profileState?: Story["profileState"] }).profileState,
          createdAt: normalizeDate(storyItem.createdAt),
          updatedAt: normalizeDate(storyItem.updatedAt),
        };
      });

      const normalizedDokus: Doku[] = (dokusResponse.dokus || []).map((dokuItem) => ({
        id: dokuItem.id,
        title: dokuItem.title,
        topic: dokuItem.topic,
        coverImageUrl: dokuItem.coverImageUrl || undefined,
        status: dokuItem.status,
        createdAt: normalizeDate(dokuItem.createdAt),
      }));

      setAvatars(normalizedAvatars);
      setStories(normalizedStories);
      setDokus(normalizedDokus);
      setStoriesTotal(storiesResponse.total ?? normalizedStories.length);
      setDokusTotal(dokusResponse.total ?? normalizedDokus.length);
      setHasLoadedData(true);
    } catch (error) {
      if (request !== loadRequest.current) return;
      console.error("Error loading home data:", error);
      setLoadError(true);
    } finally {
      if (request === loadRequest.current) setLoading(false);
    }
  }, [backend, activeProfileId]);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }

    if (!isSignedIn || !user) {
      loadRequest.current += 1;
      setAvatars([]);
      setStories([]);
      setDokus([]);
      setStoriesTotal(0);
      setDokusTotal(0);
      setLoadError(false);
      setHasLoadedData(false);
      setLoading(false);
      return;
    }

    void loadData();
  }, [isLoaded, isSignedIn, user?.id, loadData, activeProfileId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData(!hasLoadedData);
    setRefreshing(false);
  };

  const handleDeleteAvatar = useCallback(async (avatar: Avatar) => {
    if (!window.confirm(`"${avatar.name}" ${t("common.deleteConfirm")}`)) return;
    const request = loadRequest.current;
    const profileId = activeProfileId;

    try {
      await backend.avatar.deleteAvatar({ id: avatar.id, profileId: activeProfileId || undefined });
      if (request !== loadRequest.current || profileId !== currentProfileId.current) return;
      if (avatar.avatarRole === "child" || avatar.id === activeProfile?.childAvatarId) {
        await childProfiles?.refresh();
      }
      if (request !== loadRequest.current || profileId !== currentProfileId.current) return;
      setAvatars((prev) => prev.filter((item) => item.id !== avatar.id));
    } catch (error) {
      console.error("Error deleting avatar:", error);
      if (request === loadRequest.current && profileId === currentProfileId.current) toast.error(t("errors.generic"));
    }
  }, [activeProfile?.childAvatarId, activeProfileId, backend.avatar, childProfiles, t]);

  const handleDeleteStory = async (storyId: string, storyTitle: string) => {
    if (!window.confirm(`${t("common.delete", "Löschen")} "${storyTitle}"?`)) return;
    const request = loadRequest.current;
    const profileId = activeProfileId;

    try {
      await backend.story.deleteStory({ id: storyId, profileId: activeProfileId || undefined });
      if (request !== loadRequest.current || profileId !== currentProfileId.current) return;
      setStories((prev) => prev.filter((story) => story.id !== storyId));
      setStoriesTotal((prev) => Math.max(0, prev - 1));
    } catch (error) {
      console.error("Error deleting story:", error);
      if (request === loadRequest.current && profileId === currentProfileId.current) toast.error(t("errors.generic"));
    }
  };

  const handleDeleteDoku = async (dokuId: string, dokuTitle: string) => {
    if (!window.confirm(`${t("common.delete", "Löschen")} "${dokuTitle}"?`)) return;
    const request = loadRequest.current;
    const profileId = activeProfileId;

    try {
      await backend.doku.deleteDoku({ id: dokuId, profileId: activeProfileId || undefined });
      if (request !== loadRequest.current || profileId !== currentProfileId.current) return;
      setDokus((prev) => prev.filter((doku) => doku.id !== dokuId));
      setDokusTotal((prev) => Math.max(0, prev - 1));
    } catch (error) {
      console.error("Error deleting doku:", error);
      if (request === loadRequest.current && profileId === currentProfileId.current) toast.error(t("errors.generic"));
    }
  };

  if (!isLoaded || loading) {
    return (
      <div className="relative min-h-screen">
        <KidsAppBackground isDark={isDark} />
        <LoadingState />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-clip pb-24 sm:pb-28" style={{ fontFamily: bodyFont }}>
      <KidsAppBackground isDark={isDark} />

      <SignedOut>
        <PremiumSignedOutStart />
      </SignedOut>

      <SignedIn>
        {loadError && (
          <div className={cn(taleaPageShellClass, "pt-5")}>
            <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--talea-border-strong)] bg-[var(--talea-surface-primary)] p-6">
              <p className="text-sm font-medium text-[var(--talea-text-primary)]">{t("errors.generic")}</p>
              <TaleaActionButton variant="secondary" disabled={refreshing} onClick={handleRefresh} icon={<RefreshCw className={cn("h-4 w-4", refreshing && "motion-safe:animate-spin")} />}>
                {t("common.retry")}
              </TaleaActionButton>
            </div>
          </div>
        )}
        {hasLoadedData && (
        <HomeSignedInContent
          isDark={isDark}
          greeting={greeting}
          userName={profileDisplayName}
          stories={stories}
          storiesTotal={storiesTotal}
          avatars={avatars}
          dokus={dokus}
          dokusTotal={dokusTotal}
          createAvatarPath={createAvatarPath}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          goTo={navigate}
          onDeleteStory={handleDeleteStory}
          onDeleteAvatar={handleDeleteAvatar}
          onDeleteDoku={handleDeleteDoku}
          canUseOffline={canUseOffline}
          isStorySaved={isStorySaved}
          isSaving={isSaving}
          toggleStory={toggleStory}
          cosmosState={cosmosState}
        />
        )}
      </SignedIn>
    </div>
  );
};

export default TaleaHomeScreen;
