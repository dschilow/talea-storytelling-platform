import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  LoaderCircle,
  Lock,
  PencilLine,
  RotateCcw,
  Share2,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import AvatarDiary from '../../components/avatar/AvatarDiary';
import AvatarGrowthDashboard, { type GrowthTrait } from '../../components/avatar/AvatarGrowthDashboard';
import AvatarSharePanel from '../../components/avatar/AvatarSharePanel';
import TreasureMuseum from '../../components/gamification/TreasureMuseum';
import { useTheme } from '../../contexts/ThemeContext';
import { useBackend } from '../../hooks/useBackend';
import { useOptionalChildProfiles } from '../../contexts/ChildProfilesContext';
import type { Avatar, AvatarMemory, AvatarProgression } from '../../types/avatar';
import { useClothBand, clothIconButtonClass, ClothBackdrop, AREA_VISTA } from '@/components/book/AreaHeader';
import { PaperVista, type VistaFigure } from '@/components/popup/PaperVista';
import { IconTabs, iconTabId, type IconTabItem } from '@/components/navigation/IconTabs';
import { cn } from '@/lib/utils';

type ProfileTab = 'growth' | 'diary' | 'treasure';

const TRAIT_META: Array<{ id: string; label: string }> = [
  { id: 'knowledge', label: 'Wissen' },
  { id: 'creativity', label: 'Kreativit\u00e4t' },
  { id: 'vocabulary', label: 'Wortschatz' },
  { id: 'courage', label: 'Mut' },
  { id: 'curiosity', label: 'Neugier' },
  { id: 'teamwork', label: 'Teamgeist' },
  { id: 'empathy', label: 'Empathie' },
  { id: 'persistence', label: 'Ausdauer' },
  { id: 'logic', label: 'Logik' },
];

const normalizeTraits = (rawTraits: Record<string, unknown> | null): GrowthTrait[] =>
  TRAIT_META.map((trait) => {
    const source = rawTraits?.[trait.id];

    if (typeof source === 'number' && Number.isFinite(source)) {
      return {
        id: trait.id,
        label: trait.label,
        value: Math.max(0, source),
        subcategories: [],
      };
    }

    if (source && typeof source === 'object') {
      const objectSource = source as Record<string, unknown>;
      const subcategoriesRaw = objectSource.subcategories;
      const subcategories =
        subcategoriesRaw && typeof subcategoriesRaw === 'object'
          ? Object.entries(subcategoriesRaw as Record<string, unknown>)
              .map(([name, value]) => ({
                name,
                value: typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0,
              }))
              .sort((a, b) => b.value - a.value)
          : [];
      const explicitValue =
        typeof objectSource.value === 'number' && Number.isFinite(objectSource.value)
          ? Math.max(0, objectSource.value)
          : null;

      return {
        id: trait.id,
        label: trait.label,
        value: explicitValue ?? subcategories.reduce((sum, entry) => sum + entry.value, 0),
        subcategories,
      };
    }

    return { id: trait.id, label: trait.label, value: 0, subcategories: [] };
  });

const isProfileTab = (value: string | null): value is ProfileTab =>
  value === 'growth' || value === 'diary' || value === 'treasure';

const isInternalVisualDescription = (value?: string | null) => {
  if (!value) return false;
  const normalized = value.toLowerCase();
  const visualTokens = ['average height', 'human,', 'build,', 'skin,', ' eyes,', ' hair,'];
  return visualTokens.filter((token) => normalized.includes(token)).length >= 3;
};

const AvatarProfileScreen: React.FC = () => {
  const { avatarId } = useParams<{ avatarId: string }>();
  const navigate = useNavigate();
  const backend = useBackend();
  const childProfiles = useOptionalChildProfiles();
  const activeProfileId = childProfiles?.activeProfileId || undefined;
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const [searchParams, setSearchParams] = useSearchParams();

  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [rawTraits, setRawTraits] = useState<Record<string, unknown> | null>(null);
  const [progression, setProgression] = useState<AvatarProgression | null>(null);
  const [memories, setMemories] = useState<AvatarMemory[]>([]);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [memoriesLoading, setMemoriesLoading] = useState(true);
  const [memoriesError, setMemoriesError] = useState<string | null>(null);
  const [deletingMemoryId, setDeletingMemoryId] = useState<string | null>(null);
  const avatarRequestRef = React.useRef(0);
  const memoriesRequestRef = React.useRef(0);

  const activeTab: ProfileTab = isProfileTab(searchParams.get('tab'))
    ? searchParams.get('tab') as ProfileTab
    : 'growth';

  const loadAvatar = useCallback(async () => {
    const requestId = ++avatarRequestRef.current;
    if (!avatarId) {
      setProfileError('Die Avatar-ID fehlt.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setProfileError(null);
    try {
      const result = await backend.avatar.get({ id: avatarId, profileId: activeProfileId });
      if (requestId !== avatarRequestRef.current) return;
      const nextAvatar = result as Avatar;
      setAvatar(nextAvatar);
      setRawTraits((nextAvatar.personalityTraits as Record<string, unknown>) || null);
      setProgression(nextAvatar.progression || null);
    } catch (error) {
      if (requestId !== avatarRequestRef.current) return;
      console.error('Could not load avatar profile:', error);
      setProfileError('Das Profil ist gerade nicht erreichbar. Bitte versuche es noch einmal.');
    } finally {
      if (requestId === avatarRequestRef.current) setLoading(false);
    }
  }, [activeProfileId, avatarId, backend.avatar]);

  const loadMemories = useCallback(async () => {
    const requestId = ++memoriesRequestRef.current;
    if (!avatarId) {
      setMemoriesLoading(false);
      return;
    }

    setMemoriesLoading(true);
    setMemoriesError(null);
    try {
      const result = await backend.avatar.getMemories({ id: avatarId });
      if (requestId !== memoriesRequestRef.current) return;
      setMemories((result.memories || []) as AvatarMemory[]);
    } catch (error) {
      if (requestId !== memoriesRequestRef.current) return;
      console.error('Could not load avatar diary:', error);
      setMemoriesError('Die Erinnerungen konnten nicht geladen werden.');
    } finally {
      if (requestId === memoriesRequestRef.current) setMemoriesLoading(false);
    }
  }, [activeProfileId, avatarId, backend.avatar]);

  useEffect(() => {
    setAvatar(null);
    setRawTraits(null);
    setProgression(null);
    setMemories([]);
    void loadAvatar();
    void loadMemories();
    return () => {
      avatarRequestRef.current += 1;
      memoriesRequestRef.current += 1;
    };
  }, [loadAvatar, loadMemories]);

  useEffect(() => {
    const handleUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ avatarId?: string }>).detail;
      if (detail?.avatarId && detail.avatarId !== avatarId) return;
      void loadAvatar();
      void loadMemories();
    };

    window.addEventListener('personalityUpdated', handleUpdate as EventListener);
    return () => window.removeEventListener('personalityUpdated', handleUpdate as EventListener);
  }, [avatarId, loadAvatar, loadMemories]);

  const selectTab = (tab: ProfileTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'growth') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const deleteMemory = async (memoryId: string) => {
    if (!avatarId || deletingMemoryId) return;

    setDeletingMemoryId(memoryId);
    setMemoriesError(null);
    try {
      const result = await backend.avatar.deleteMemory({ avatarId, memoryId });
      if (!result.success) {
        throw new Error('Delete failed');
      }
      setMemories((current) => current.filter((memory) => memory.id !== memoryId));
      await loadAvatar();
    } catch (error) {
      console.error('Could not delete avatar memory:', error);
      setMemoriesError('Die Erinnerung konnte nicht gel\u00f6scht werden. Bitte versuche es erneut.');
    } finally {
      setDeletingMemoryId(null);
    }
  };

  const traits = useMemo(() => normalizeTraits(rawTraits), [rawTraits]);
  const canManage = avatar?.isOwnedByCurrentUser ?? true;
  // Same count as the treasury: each distinct pool treasure once ("artifact_<pool>_<avatar>"),
  // without repeated unlocks and old pre-treasury inventory rows the treasury never shows.
  const inventoryCount = useMemo(() => {
    const suffix = `_${avatar?.id ?? ''}`;
    const poolIds = new Set(
      (avatar?.inventory ?? [])
        .map((item) => String(item?.id ?? ''))
        .filter((id) => id.startsWith('artifact_') && id.endsWith(suffix) && id.length > 'artifact_'.length + suffix.length)
        .map((id) => id.slice('artifact_'.length, id.length - suffix.length)),
    );
    return poolIds.size;
  }, [avatar?.id, avatar?.inventory]);

  const activeProfile = childProfiles?.profiles.find((profile) => profile.id === activeProfileId) || null;
  const isChildAvatar = avatar?.avatarRole === 'child' || activeProfile?.childAvatarId === avatar?.id;
  const isProfileCopy = avatar?.sourceType === 'clone' || Boolean(avatar?.sourceAvatarId || avatar?.originalAvatarId);
  const profileName = activeProfile?.name || 'dieses Kindes';
  const roleLabel = isChildAvatar
    ? `Kind-Avatar von ${profileName}`
    : isProfileCopy
      ? `Eigene Profilkopie für ${profileName}`
      : /[sßxz]$/i.test(profileName) ? `Begleiter in den Geschichten von ${profileName}` : `Begleiter in ${profileName}s Geschichten`;
  const publicDescription = !isInternalVisualDescription(avatar?.description) ? avatar?.description : null;

  const narrativeProfile = avatar?.narrativeProfile;
  const hasNarrativeProfile = Boolean(
    narrativeProfile?.dominantPersonality ||
    narrativeProfile?.traits?.length ||
    narrativeProfile?.quirk ||
    narrativeProfile?.catchphrase ||
    narrativeProfile?.backstory,
  );
  // The same calm page colour as every other screen (no mint/lavender glow, no navy in dark mode).
  const pageBackground = 'var(--talea-page-solid)';

  const panel = {
    borderColor: 'var(--talea-border-soft)',
    background: 'var(--talea-surface-primary)',
  };

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center" style={{ background: pageBackground }}>
        <div className="text-center" aria-live="polite">
          <LoaderCircle className="mx-auto h-8 w-8 animate-spin" style={{ color: 'var(--primary)' }} />
          <p className="mt-3 text-sm" style={{ color: 'var(--talea-text-tertiary)' }}>Avatar-Profil wird vorbereitet &hellip;</p>
        </div>
      </div>
    );
  }

  if (profileError || !avatar) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4" style={{ background: pageBackground }}>
        <section className="w-full max-w-md rounded-[28px] border p-6 text-center" style={panel}>
          <User className="mx-auto h-9 w-9" style={{ color: 'var(--talea-text-tertiary)' }} />
          <h1 className="mt-3 text-xl font-semibold" style={{ color: 'var(--talea-text-primary)' }}>Profil nicht gefunden</h1>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--talea-text-tertiary)' }}>
            {profileError || 'Dieser Avatar ist nicht verf\u00fcgbar.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/avatar')}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold"
              style={{ borderColor: 'var(--talea-border-soft)', color: 'var(--talea-text-tertiary)' }}
            >
              <ArrowLeft className="h-4 w-4" />
              Zur Avatar-Auswahl
            </button>
            <button
              type="button"
              onClick={() => void loadAvatar()}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--primary)] px-4 text-sm font-semibold text-white"
            >
              <RotateCcw className="h-4 w-4" />
              Neu laden
            </button>
          </div>
        </section>
      </div>
    );
  }

  const tabs: IconTabItem<ProfileTab>[] = [
    { id: 'growth', label: 'Entwicklung', icon: 'growth' },
    { id: 'diary', label: 'Tagebuch', icon: 'diary', count: memories.length || undefined },
    { id: 'treasure', label: 'Schatzkammer', icon: 'treasure', count: inventoryCount || undefined },
  ];
  const stats: Array<[string, number]> = [
    ['Geschichten', progression?.stats?.storiesRead || 0],
    ['Dokus', progression?.stats?.dokusRead || 0],
    ['Schätze', inventoryCount],
    ['Reisestufe', progression?.overallLevel || 1],
  ];

  return (
    <div className="min-h-screen overflow-x-clip pb-24">
      <ProfileCloth figure={{ id: avatar.id, imageUrl: avatar.imageUrl }}>
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/avatar')}
            className="-ml-2 inline-flex h-11 items-center gap-2 rounded-2xl px-2 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-[var(--on-cloth)]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            Alle Avatare
          </button>
        </div>

        <div className="who">
          <div className="who-copy">
            <p className="text-[14.5px] font-semibold leading-snug">{roleLabel}</p>
            <div className="flex items-center gap-3">
              <h1 className="who-name talea-hand talea-write min-w-0 break-words" style={{ fontSize: avatar.name.length > 14 ? 'clamp(1.6rem, 1rem + 2.6vw, 3.2rem)' : avatar.name.length > 8 ? 'clamp(1.9rem, 1.1rem + 3.4vw, 4rem)' : 'clamp(2.5rem, 1.5rem + 4.4vw, 5.4rem)' }}>
                {avatar.name}
              </h1>
              {canManage ? (
                <button type="button" onClick={() => navigate(`/avatar/edit/${avatar.id}`)} className={cn(clothIconButtonClass, 'shrink-0')} aria-label={`${avatar.name} bearbeiten`}>
                  <PencilLine className="h-5 w-5" aria-hidden="true" />
                </button>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1.5 text-[14px] font-semibold"><Lock className="h-4 w-4" aria-hidden="true" /> Nur ansehen</span>
              )}
            </div>
            <p className="who-text mt-1 max-w-xl break-words text-[17px] leading-relaxed [overflow-wrap:anywhere]">
              {publicDescription || (isChildAvatar
                ? `${avatar.name} erlebt eure Geschichten mit und lernt dabei Stück für Stück dazu.`
                : 'Jedes Abenteuer hinterlässt Erinnerungen, macht stärker und bringt manchmal einen Schatz mit.')}
            </p>
            {!canManage && avatar.sharedBy ? (
              <p className="mt-2 text-[14px] font-semibold">Geteilt von {avatar.sharedBy.name || avatar.sharedBy.email || 'einer vertrauten Person'}</p>
            ) : null}
            <dl className="who-stats mt-5 sm:mt-6">
              {stats.map(([label, value]) => (
                <div key={label} className="flex flex-col-reverse">
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <IconTabs items={tabs} value={activeTab} onChange={selectTab} label="Bereiche des Avatar-Profils" idBase="avatar" panelId={(id) => `avatar-${id}-panel`} variant="index" />
      </ProfileCloth>

      <div className="mx-auto w-full max-w-[1280px] space-y-14 px-4 pt-9 md:px-6 sm:space-y-20 sm:pt-12 lg:px-8">
        <main id={`avatar-${activeTab}-panel`} role="tabpanel" aria-labelledby={iconTabId('avatar', activeTab)}>
          {activeTab === 'growth' ? (
            <AvatarGrowthDashboard avatarName={avatar.name} traits={traits} progression={progression} memories={memories} />
          ) : activeTab === 'diary' ? (
            <AvatarDiary
              avatarName={avatar.name}
              memories={memories}
              loading={memoriesLoading}
              error={memoriesError}
              deletingId={deletingMemoryId}
              canDelete={canManage}
              onDelete={deleteMemory}
              onRetry={loadMemories}
            />
          ) : (
            <TreasureMuseum avatarId={avatar.id} avatarName={avatar.name} />
          )}
        </main>

        {activeTab === 'growth' && hasNarrativeProfile ? (
          <section aria-labelledby="avatar-character-profile">
            <h2 id="avatar-character-profile" className="growth-title">Typisch {avatar.name}</h2>
            {narrativeProfile?.catchphrase ? (
              <blockquote className="mt-5 max-w-3xl break-words text-[clamp(1.3rem,1.1rem+1vw,1.9rem)] leading-snug text-[var(--primary)] [font-family:var(--talea-font-display)] [overflow-wrap:anywhere]">
                „{narrativeProfile.catchphrase}“
              </blockquote>
            ) : null}
            <dl className="mt-6 grid gap-x-12 gap-y-6 sm:grid-cols-2">
              {([
                ['Vor allem', narrativeProfile?.dominantPersonality],
                ['Und auch', narrativeProfile?.traits?.join(', ')],
                ['Besonderheit', narrativeProfile?.quirk],
                ['Vorgeschichte', narrativeProfile?.backstory],
              ] as const).filter(([, value]) => value).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[14.5px] font-bold text-[var(--talea-text-primary)]">{label}</dt>
                  <dd className="mt-1 max-w-[34rem] break-words text-[16px] leading-relaxed text-[var(--talea-text-secondary)] [overflow-wrap:anywhere]">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {activeTab === 'growth' && canManage && !isChildAvatar ? (
          <details className="group rounded-2xl" style={{ background: 'var(--talea-surface-inset)' }}>
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]">
              <span className="inline-flex items-center gap-2.5 text-[15px] font-semibold text-[var(--talea-text-primary)]">
                <Share2 className="h-5 w-5" aria-hidden="true" />
                Kopien und Freigaben
              </span>
              <span className="text-[14px] text-[var(--talea-text-secondary)]">{avatar.sharedWithCount || 0} {avatar.sharedWithCount === 1 ? 'externe Freigabe' : 'externe Freigaben'}</span>
            </summary>
            <div className="p-4 pt-1">
              <AvatarSharePanel avatarId={avatar.id} avatarName={avatar.name} avatarProfileId={avatar.profileId} isDark={isDark} canManage />
            </div>
          </details>
        ) : activeTab === 'growth' && canManage && isChildAvatar ? (
          <p className="flex max-w-2xl items-start gap-3 text-[15px] leading-relaxed text-[var(--talea-text-secondary)]">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" aria-hidden="true" />
            Dieser Avatar ist privat und bleibt bei {profileName}. Familienfiguren könnt ihr als eigene Kopie in ein anderes Profil übernehmen.
          </p>
        ) : null}
      </div>
    </div>
  );
};

/** The avatars' cloth from edge to edge, behind the top bar like the header of an area. */
const ProfileCloth: React.FC<{ figure?: VistaFigure; children: React.ReactNode }> = ({ figure, children }) => {
  const figures = useMemo(() => (figure?.imageUrl ? [{ id: figure.id, imageUrl: figure.imageUrl }] : undefined), [figure?.id, figure?.imageUrl]);
  useClothBand();
  return (
    <header className="ah ah--vista ah--tabs" data-cloth="mustard" data-vista-field>
      <ClothBackdrop><PaperVista {...AREA_VISTA.avatars} figures={figures} className="ah-vista ah-vista--solo" /></ClothBackdrop>
      <div className="mx-auto w-full max-w-[1280px] px-4 text-[var(--on-cloth)] md:px-6 lg:px-8">{children}</div>
    </header>
  );
};

export default AvatarProfileScreen;
