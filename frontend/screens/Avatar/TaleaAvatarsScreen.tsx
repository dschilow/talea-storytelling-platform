import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, ArrowRight, BadgeCheck, Edit, LoaderCircle, Plus, Search, Trash2, User, UsersRound } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { SignedIn, SignedOut, useUser } from "@clerk/clerk-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useBackend } from "../../hooks/useBackend";
import CharacterProfilesPanel from "../CharacterPool/CharacterProfilesPanel";
import type { Avatar } from "../../types/avatar";
import { cn } from "@/lib/utils";
import { useTheme } from "@/contexts/ThemeContext";
import { useOptionalChildProfiles } from "@/contexts/ChildProfilesContext";
import ConceptHelp from "@/components/avatar/ConceptHelp";
import {
  TaleaActionButton,
  TaleaPageBackground,
  taleaBodyFont,
  taleaDisplayFont,
  taleaInputClass,
  taleaPageShellClass,
  taleaSurfaceClass,
} from "@/components/talea/TaleaPastelPrimitives";
import { TaleaCardMenu, type TaleaCardMenuAction } from "@/components/talea/TaleaCardMenu";
import { AreaHeader, clothButtonClass } from "@/components/book/AreaHeader";
import { HeroStage } from "@/components/book/HeroStage";
import { getTraitLabel, TRAIT_CATEGORIES } from "../../constants/traits";
import { TraitIcon } from "../../components/avatar/TraitIcon";
import { PaperStage } from "../../components/book/PaperStage";
import { IconTabs, iconTabId } from "@/components/navigation/IconTabs";

type AvatarContentTab = "avatars" | "characters";

const headingFont = taleaDisplayFont;
const bodyFont = taleaBodyFont;

const AvatarsBackground: React.FC<{ isDark: boolean }> = ({ isDark }) => <TaleaPageBackground isDark={isDark} />;

const gridClass = "grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 xl:grid-cols-4";

const LoadingSkeleton: React.FC = () => (
  <div className={gridClass} role="status">
    <span className="sr-only">Avatare werden geladen</span>
    {Array.from({ length: 8 }, (_, index) => (
      <span key={index} aria-hidden className="talea-shimmer block aspect-[1/1.32] rounded-[1.1rem] bg-[var(--talea-media-skeleton)]" style={{ opacity: 1 - Math.floor(index / 4) * 0.4 }} />
    ))}
  </div>
);

/** The avatar's strongest traits so far; a trait's own value already holds the points of its subcategories. */
function topStrengths(avatar: Avatar, count = 3): Array<{ id: string; value: number }> {
  const traits = (avatar.personalityTraits ?? {}) as Record<string, number | { value?: number } | undefined>;
  return TRAIT_CATEGORIES
    .map(({ id }) => {
      const entry = traits[id];
      return { id, value: Math.round(Number(typeof entry === "object" ? entry?.value : entry) || 0) };
    })
    .filter((entry) => entry.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, count);
}

/** "Das bin ich": the child's own avatar on the big stage, with what it is best at. */
const SelfCard: React.FC<{ avatar: Avatar; onView: () => void; onEdit: () => void; onDelete: () => void }> = ({ avatar, onView, onEdit, onDelete }) => {
  const { t } = useTranslation();
  const strengths = topStrengths(avatar);
  const strongest = strengths[0]?.value ?? 1;
  return (
    <article className="self-card" data-cloth="mustard">
      <button type="button" onClick={onView} aria-label={`Profil von ${avatar.name} öffnen`} className="hero-hit self-card-stage">
        <PaperStage id={avatar.id} imageUrl={avatar.imageUrl} photo={avatar.creationType === "photo-upload"} size={900} />
      </button>
      <div className="flex min-w-0 flex-col justify-center p-6 sm:p-9 lg:p-12">
        <h2 id="child-avatar-heading" className="text-[1.5rem] leading-tight tracking-[-0.015em] text-[var(--talea-text-primary)] sm:text-[1.9rem]" style={{ fontFamily: headingFont }}>Das bin ich:</h2>
        <p className="talea-hand talea-write w-fit max-w-full text-[clamp(2.6rem,1.6rem+4vw,4.8rem)] !font-normal leading-[1.45] text-[var(--primary)]">{avatar.name}</p>
        {strengths.length ? (
          <ul className="mt-4 max-w-md space-y-3.5" aria-label="Größte Stärken">
            {strengths.map((entry, index) => (
              <li key={entry.id} className="grid grid-cols-[2.75rem_1fr_auto] items-center gap-x-3">
                <TraitIcon id={entry.id} className="h-11 w-11" />
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold leading-tight text-[var(--talea-text-primary)]">{getTraitLabel(entry.id)}</span>
                  <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-[var(--talea-surface-inset)]">
                    <span className="self-card-bar block h-full rounded-full bg-[#e2a02f]" style={{ width: `${Math.max(8, (entry.value / strongest) * 100)}%`, animationDelay: `${0.35 + index * 0.12}s` }} />
                  </span>
                </span>
                <span className="self-end text-[1.35rem] leading-none tabular-nums text-[var(--talea-text-primary)]" style={{ fontFamily: headingFont }}>{entry.value}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 max-w-md text-[16px] leading-relaxed text-[var(--talea-text-secondary)]">Noch steht alles auf 0. Mit jeder Geschichte wächst {avatar.name} ein Stück.</p>
        )}
        <div className="mt-7">
          <TaleaActionButton type="button" onClick={onView} icon={<ArrowRight className="h-4 w-4" />} className="min-h-12 px-5">Profil öffnen</TaleaActionButton>
        </div>
      </div>
      <TaleaCardMenu
        actions={avatar.isOwnedByCurrentUser === false ? [] : [
          { label: t("avatarScreen.editLabel", { name: avatar.name }), icon: <Edit className="h-4 w-4" />, onSelect: onEdit },
          { label: t("avatarScreen.deleteLabel", { name: avatar.name }), icon: <Trash2 className="h-4 w-4" />, onSelect: onDelete, destructive: true },
        ]}
        label={`Aktionen für ${avatar.name}`}
        tone="surface"
        className="!absolute right-3 top-3"
      />
    </article>
  );
};

const AvatarCard: React.FC<{
  avatar: Avatar;
  index: number;
  profileName?: string;
  canBecomeChild: boolean;
  assigningChild: boolean;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAssignChild: () => void;
}> = ({ avatar, index, profileName, canBecomeChild, assigningChild, onView, onEdit, onDelete, onAssignChild }) => {
  const canManage = avatar.isOwnedByCurrentUser ?? true;
  const { t } = useTranslation();
  const isFamilyCopy = avatar.sourceType === "clone" || Boolean(avatar.sourceAvatarId);
  const profileTrait = avatar.narrativeProfile?.dominantPersonality || avatar.narrativeProfile?.traits?.[0];
  const actions: TaleaCardMenuAction[] = canManage
    ? [
        { label: t("avatarScreen.editLabel", { name: avatar.name }), icon: <Edit className="h-4 w-4" />, onSelect: onEdit },
        { label: t("avatarScreen.deleteLabel", { name: avatar.name }), icon: <Trash2 className="h-4 w-4" />, onSelect: onDelete, destructive: true },
      ]
    : [];

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index, 8) * 0.04, ease: [0.22, 0.9, 0.24, 1] }}
      className="group relative min-w-0"
    >
      <button type="button" onClick={onView} className="hero-hit block w-full text-left" aria-label={`Profil von ${avatar.name} \u00f6ffnen`}>
        <HeroStage
          id={avatar.id}
          name={avatar.name}
          imageUrl={avatar.imageUrl}
          cutout={avatar.creationType !== "photo-upload"}
          note={isFamilyCopy ? "Familienkopie mit eigener Entwicklung" : profileTrait ? <span className="capitalize">{profileTrait}</span> : null}
        />
      </button>

      {canBecomeChild ? (
        <TaleaActionButton type="button" onClick={onAssignChild} disabled={assigningChild} className="mt-3 w-full" icon={assigningChild ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}>
          Als {profileName || "Kind"} festlegen
        </TaleaActionButton>
      ) : null}

      <TaleaCardMenu actions={actions} label={`Aktionen f\u00fcr ${avatar.name}`} tone="surface" revealOnHover className="!absolute right-1.5 top-1.5" />
    </motion.article>
  );
};

const TaleaAvatarsScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const backend = useBackend();
  const { user, isLoaded, isSignedIn } = useUser();
  const { resolvedTheme } = useTheme();
  const childProfiles = useOptionalChildProfiles();
  const activeProfileId = childProfiles?.activeProfileId;
  const activeProfile = childProfiles?.activeProfile ?? null;

  const isDark = resolvedTheme === "dark";

  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [assigningChildId, setAssigningChildId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [contentTab, setContentTab] = useState<AvatarContentTab>("avatars");

  const loadRequestRef = useRef(0);
  const openCreateAvatar = (mode: "child" | "companion" = "companion") => {
    const profileQuery = activeProfileId ? `profileId=${encodeURIComponent(activeProfileId)}` : "";
    if (mode === "child") {
      navigate(`/avatar/create?${["mode=child", profileQuery].filter(Boolean).join("&")}`);
      return;
    }

    navigate(`/avatar/create${profileQuery ? `?${profileQuery}` : ""}`);
  };

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      loadRequestRef.current += 1;
      setAvatars([]);
      setIsLoading(false);
      return;
    }
    void loadAvatars();
    return () => {
      loadRequestRef.current += 1;
    };
  }, [isLoaded, isSignedIn, user?.id, backend, activeProfileId]);

  useEffect(() => {
    if (location.state?.refresh) {
      void loadAvatars();
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const loadAvatars = async () => {
    const requestId = ++loadRequestRef.current;
    try {
      setIsLoading(true);
      setLoadError(null);
      const response = await backend.avatar.list({ profileId: activeProfileId || undefined });
      if (requestId === loadRequestRef.current) {
        setAvatars((response as { avatars?: Avatar[] })?.avatars || []);
      }
    } catch (error) {
      console.error("Failed to load avatars:", error);
      if (requestId === loadRequestRef.current) {
        setLoadError("Die Avatare konnten gerade nicht geladen werden.");
      }
    } finally {
      if (requestId === loadRequestRef.current) {
        setIsLoading(false);
      }
    }
  };

  const isHumanAvatar = (avatar: Avatar) => {
    const candidate = avatar as Avatar & {
      visualProfile?: { speciesCategory?: string; characterType?: string };
      physicalTraits?: { characterType?: string };
    };
    const values = [
      candidate.visualProfile?.speciesCategory,
      candidate.visualProfile?.characterType,
      candidate.physicalTraits?.characterType,
    ]
      .filter(Boolean)
      .map((value) => String(value).toLowerCase());

    return values.some((value) =>
      ["human", "mensch", "boy", "girl", "child", "kid"].some((token) => value.includes(token))
    );
  };

  const linkedChildAvatar =
    avatars.find((avatar) => avatar.id === activeProfile?.childAvatarId) ||
    avatars.find((avatar) => avatar.avatarRole === "child") ||
    null;
  const needsChildAvatar = Boolean(activeProfile && !linkedChildAvatar);
  const exactChildCandidate =
    needsChildAvatar
      ? avatars.find(
          (avatar) =>
            avatar.isOwnedByCurrentUser !== false &&
            avatar.name.trim().localeCompare(activeProfile?.name.trim() || "", "de", { sensitivity: "base" }) === 0 &&
            isHumanAvatar(avatar)
        ) || null
      : null;

  const handleAssignChild = async (avatar: Avatar) => {
    if (!activeProfileId || assigningChildId) return;

    try {
      setAssigningChildId(avatar.id);
      await (backend.avatar.update as unknown as (input: Record<string, unknown>) => Promise<unknown>)({
        id: avatar.id,
        profileId: activeProfileId,
        avatarRole: "child",
      });
      await childProfiles?.refresh();
      await loadAvatars();
      toast.success(`${avatar.name} ist jetzt der Kind-Avatar von ${activeProfile?.name || "diesem Profil"}.`);
    } catch (error) {
      console.error("Failed to assign child avatar:", error);
      toast.error("Der vorhandene Avatar konnte nicht als Kind-Avatar festgelegt werden.");
    } finally {
      setAssigningChildId(null);
    }
  };

  const handleDeleteAvatar = async (avatar: Avatar) => {
    if (avatar.isOwnedByCurrentUser === false) {
      toast.error(t("avatarScreen.cannotDeleteShared"));
      return;
    }

    const isChild = avatar.id === linkedChildAvatar?.id || avatar.avatarRole === "child";
    const prompt = isChild
      ? `${avatar.name} ist der Kind-Avatar von ${activeProfile?.name || "diesem Profil"}. Wirklich endgültig löschen?`
      : `${avatar.name} und die zugehörige Entwicklung wirklich endgültig löschen?`;
    if (!window.confirm(prompt)) return;

    try {
      await backend.avatar.deleteAvatar({ id: avatar.id, profileId: activeProfileId || undefined });
      await childProfiles?.refresh();
      await loadAvatars();
      toast.success(`${avatar.name} wurde gelöscht.`);
    } catch (error) {
      console.error("Failed to delete avatar:", error);
      toast.error("Der Avatar konnte nicht gelöscht werden.");
    }
  };

  const filteredAvatars = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return avatars;
    return avatars.filter((avatar) => avatar.name.toLowerCase().includes(query));
  }, [avatars, searchQuery]);
  const filteredChildAvatar = linkedChildAvatar && filteredAvatars.some((avatar) => avatar.id === linkedChildAvatar.id)
    ? linkedChildAvatar
    : null;
  const filteredCompanions = filteredAvatars.filter((avatar) => avatar.id !== linkedChildAvatar?.id);
  // The family stands in the scenery of the header, the child in the middle.
  const headerFigures = useMemo(
    () => [...avatars]
      .sort((a, b) => Number(b.id === linkedChildAvatar?.id) - Number(a.id === linkedChildAvatar?.id))
      .filter((avatar) => avatar.imageUrl && avatar.creationType !== "photo-upload")
      .slice(0, 5)
      .map((avatar) => ({ id: avatar.id, imageUrl: avatar.imageUrl })),
    [avatars, linkedChildAvatar?.id]
  );
  return (
    <div className="relative min-h-screen overflow-x-clip pb-28 text-[var(--talea-text-primary)]" style={{ fontFamily: bodyFont }}>
      <AvatarsBackground isDark={isDark} />

      <SignedOut>
        <div className={cn(taleaPageShellClass, "flex min-h-[68vh] items-center justify-center py-10")}>
          <div className={cn(taleaSurfaceClass, "w-full max-w-2xl p-8 text-center")}>
            <div className="mx-auto mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--talea-surface-inset)]">
              <User className="h-7 w-7 text-[var(--talea-text-secondary)]" />
            </div>
            <h2 className="text-3xl" style={{ fontFamily: headingFont }}>
              {t("errors.unauthorized", "Bitte melde dich an")}
            </h2>
            <TaleaActionButton type="button" onClick={() => navigate("/auth")} className="mt-5">
              {t("auth.signIn", "Anmelden")}
            </TaleaActionButton>
          </div>
        </div>
      </SignedOut>

      <SignedIn>
        <AreaHeader
          area="avatars"
          title={contentTab === "characters" ? "Talea-Figuren" : t("avatarScreen.title", "Avatare")}
          meta={contentTab === "characters"
            ? "Fertige Figuren, die du in deine Geschichten aufnehmen kannst."
            : activeProfile
              ? `Punkte, Erinnerungen und Schätze gehören nur zu ${activeProfile.name}.`
              : "Avatare entwickeln sich in abgeschlossenen Geschichten weiter."}
          actions={contentTab === "avatars" ? (
            <button type="button" onClick={() => openCreateAvatar("companion")} className={clothButtonClass}>
              <Plus className="h-5 w-5" aria-hidden />
              Neuer Begleiter
            </button>
          ) : null}
          figures={contentTab === "avatars" ? headerFigures : undefined}
          tabs={
            <IconTabs
              variant="index"
              items={[
                { id: "avatars", label: activeProfile ? `Für ${activeProfile.name}` : "Meine Avatare", icon: "avatars" },
                { id: "characters", label: "Figuren-Bibliothek", icon: "figures" },
              ]}
              value={contentTab}
              onChange={setContentTab}
              label="Avatar-Bereiche"
              idBase="avatar-area"
              panelId={() => "avatar-area-panel"}
            />
          }
        />
        <div className={cn(taleaPageShellClass, "relative z-10 space-y-7 pt-7 sm:pt-10")}>
          <div id="avatar-area-panel" role="tabpanel" aria-labelledby={iconTabId("avatar-area", contentTab)} className="space-y-7">
            {/* Only when something needs doing: a linked child avatar already shows below under "Das bin ich". */}
            {contentTab === "avatars" && activeProfile && !isLoading && !linkedChildAvatar ? (
              <section
                className={cn(taleaSurfaceClass, "p-4 sm:p-5")}
                aria-labelledby="child-avatar-status-title"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--talea-warning-soft)] text-[var(--talea-warning)]">
                    <AlertCircle className="h-6 w-6" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h2 id="child-avatar-status-title" className="text-[17px] font-semibold text-[var(--talea-text-primary)]">
                        Kind-Avatar für {activeProfile.name} fehlt
                      </h2>
                      <ConceptHelp title="Was ist der Kind-Avatar?">
                        So erscheint {activeProfile.name} selbst in Geschichten. Er gehört nur zu diesem Kinderprofil und wird niemals mit einem anderen Profil geteilt.
                      </ConceptHelp>
                    </div>
                    <p className="mt-0.5 text-[15px] leading-snug text-[var(--talea-text-secondary)]">
                      {exactChildCandidate
                        ? `Der vorhandene Avatar ${exactChildCandidate.name} passt. Du kannst ihn ohne neue Kopie verbinden.`
                        : "Wähle einen vorhandenen menschlichen Avatar oder erstelle einen neuen."}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {exactChildCandidate ? (
                      <TaleaActionButton
                        type="button"
                        onClick={() => void handleAssignChild(exactChildCandidate)}
                        disabled={assigningChildId === exactChildCandidate.id}
                        icon={assigningChildId === exactChildCandidate.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
                      >
                        {exactChildCandidate.name} verwenden
                      </TaleaActionButton>
                    ) : null}
                    <TaleaActionButton type="button" variant="secondary" onClick={() => openCreateAvatar("child")} icon={<Plus className="h-4 w-4" />}>
                      Neu erstellen
                    </TaleaActionButton>
                  </div>
                </div>
              </section>
            ) : null}

            {contentTab === "characters" ? (
              <CharacterProfilesPanel />
            ) : isLoading ? (
              <LoadingSkeleton />
            ) : loadError ? (
              <section className={cn(taleaSurfaceClass, "p-8 text-center")}>
                <AlertCircle className="mx-auto h-8 w-8 text-[var(--talea-danger)]" />
                <h2 className="mt-3 text-lg font-semibold text-[var(--talea-text-primary)]">Avatare nicht erreichbar</h2>
                <p className="mt-1 text-sm text-[var(--talea-text-secondary)]">{loadError}</p>
                <TaleaActionButton type="button" onClick={() => void loadAvatars()} className="mt-4">
                  Noch einmal versuchen
                </TaleaActionButton>
              </section>
            ) : filteredAvatars.length === 0 && avatars.length > 0 ? (
              <section className={cn(taleaSurfaceClass, "p-10 text-center")}>
                <Search className="mx-auto h-7 w-7 text-[var(--talea-text-muted)]" />
                <h2 className="mt-3 text-xl font-semibold text-[var(--talea-text-primary)]">Nichts gefunden</h2>
                <p className="mt-1 text-sm text-[var(--talea-text-secondary)]">Prüfe den Suchbegriff oder zeige wieder alle Avatare.</p>
                <button type="button" onClick={() => setSearchQuery("")} className="mt-4 text-sm font-semibold text-[var(--primary)]">
                  Suche zurücksetzen
                </button>
              </section>
            ) : (
              <div className="space-y-12 sm:space-y-16">
                {filteredChildAvatar ? (
                  <section aria-labelledby="child-avatar-heading">
                    <SelfCard
                      avatar={filteredChildAvatar}
                      onView={() => navigate(`/avatar/${filteredChildAvatar.id}`)}
                      onEdit={() => navigate(`/avatar/edit/${filteredChildAvatar.id}`)}
                      onDelete={() => void handleDeleteAvatar(filteredChildAvatar)}
                    />
                  </section>
                ) : null}

                <section aria-labelledby="companion-heading">
                  <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 id="companion-heading" className="text-[1.9rem] leading-[1.06] tracking-[-0.02em] text-[var(--talea-text-primary)] md:text-[2.5rem]" style={{ fontFamily: headingFont }}>Begleiter &amp; Familie</h2>
                        <ConceptHelp title="Wie funktionieren Begleiter?">
                          Mama, Papa, Tiere und Freunde entwickeln sich nur in diesem Kinderprofil. Beim Übernehmen in ein anderes Profil entsteht eine eigene Kopie mit eigenen Erinnerungen.
                        </ConceptHelp>
                      </div>
                      <p className="mt-1.5 text-[15px] text-[var(--talea-text-secondary)]">
                        {filteredCompanions.length} {filteredCompanions.length === 1 ? "Figur" : "Figuren"} nur für {activeProfile?.name || "dieses Profil"}.
                      </p>
                    </div>
                    {avatars.length > 3 ? (
                      <label className="relative block w-full sm:w-72">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--talea-text-tertiary)]" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(event) => setSearchQuery(event.target.value)}
                          placeholder="Avatar oder Begleiter suchen …"
                          className={cn(taleaInputClass, "pl-10")}
                        />
                      </label>
                    ) : null}
                  </div>

                  {filteredCompanions.length > 0 ? (
                    <div className={gridClass}>
                      {filteredCompanions.map((avatar, index) => (
                        <AvatarCard
                          key={avatar.id}
                          avatar={avatar}
                          index={index}
                          profileName={activeProfile?.name}
                          canBecomeChild={needsChildAvatar && avatar.isOwnedByCurrentUser !== false && isHumanAvatar(avatar)}
                          assigningChild={assigningChildId === avatar.id}
                          onView={() => navigate(`/avatar/${avatar.id}`)}
                          onEdit={() => navigate(`/avatar/edit/${avatar.id}`)}
                          onDelete={() => void handleDeleteAvatar(avatar)}
                          onAssignChild={() => void handleAssignChild(avatar)}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className={cn(taleaSurfaceClass, "border-dashed p-8 text-center")}>
                      <UsersRound className="mx-auto h-8 w-8 text-[var(--talea-text-muted)]" />
                      <h3 className="mt-3 font-semibold text-[var(--talea-text-primary)]">Noch keine Begleiter</h3>
                      <p className="mt-1 text-sm text-[var(--talea-text-secondary)]">Lege Mama, Papa, ein Tier oder eine Fantasiefigur für dieses Profil an.</p>
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        </div>
      </SignedIn>
    </div>
  );
};

export default TaleaAvatarsScreen;
