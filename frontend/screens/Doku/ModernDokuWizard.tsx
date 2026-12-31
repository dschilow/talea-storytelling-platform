import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Minus, Plus, Search } from 'lucide-react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useAuth, useUser } from '@clerk/clerk-react';
import { useTranslation } from 'react-i18next';

import { useBackend } from '../../hooks/useBackend';
import { useOptionalChildProfiles } from '../../contexts/ChildProfilesContext';
import UpgradePlanModal from '../../components/subscription/UpgradePlanModal';
import { SuggestionGrid } from '../Cosmos/SuggestionGrid';
import { useTopicSuggestions } from '../Cosmos/useTopicSuggestions';
import { fetchCosmosState, type TopicSuggestionItemDTO } from '../Cosmos/apiCosmosClient';
import { resolveCosmosDomains } from '../Cosmos/CosmosAssetsRegistry';
import { ageToAgeGroup } from '@/lib/child-profile-defaults';
import { cn } from '@/lib/utils';
import { AreaHeader } from '@/components/book/AreaHeader';
import { BookInTheMaking } from '@/components/book/BookInTheMaking';
import { CheckLines, CheckPad } from '@/components/notepad/CheckPad';
import { ChoiceArt, TopicArt } from '@/components/notepad/TopicArt';
import { Stations } from '@/components/paperdoll/Stations';
import { PaperDoll } from '@/components/paperdoll/PaperDoll';
import { PLAIN_LOOK } from '@/components/paperdoll/dollLook';
import '@/components/paperdoll/studio.css';
import { playPaper } from '@/utils/paperSound';
import { createStoryGenerationId, shouldAttemptStoryGenerationRecovery } from '../Story/storyGenerateWithModelFallback';
import { taleaPageShellClass } from '@/components/talea/TaleaPastelPrimitives';

type DokuApiLanguage = 'de' | 'en' | 'fr' | 'es' | 'it' | 'nl';
type DokuPerspective = 'science' | 'history' | 'technology' | 'nature' | 'culture';

const DOKU_API_LANGUAGES: DokuApiLanguage[] = ['de', 'en', 'fr', 'es', 'it', 'nl'];

const toDokuLanguage = (candidate?: string | null): DokuApiLanguage => {
  if (!candidate) return 'de';
  return DOKU_API_LANGUAGES.includes(candidate as DokuApiLanguage)
    ? (candidate as DokuApiLanguage)
    : 'de';
};

type DokuWizardState = {
  topic: string;
  ageGroup: '3-5' | '6-8' | '9-12' | '13+';
  depth: 'basic' | 'standard' | 'deep';
  perspective: DokuPerspective;
  tone: 'fun' | 'neutral' | 'curious';
  length: 'short' | 'medium' | 'long';
  includeInteractive: boolean;
  quizQuestions: number;
  handsOnActivities: number;
};

type DokuCredits = {
  limit: number | null;
  used: number;
  remaining: number | null;
  costPerGeneration: 1;
};

type BillingPermissions = {
  freeTrialActive: boolean;
  freeTrialDaysRemaining: number;
};

type GenerationPhase = 'text' | 'check' | 'images' | 'complete';

// The doku pipeline writes (~50 s), then checks facts and draws pictures in parallel (~40 s).
const PHASE_START_SECONDS: Array<[GenerationPhase, number]> = [['check', 45], ['images', 60]];
const RECOVERY_POLL_MS = 4000;
const RECOVERY_ATTEMPTS = 60;

const STATIONS = [
  { key: 'topic', label: 'Thema' },
  { key: 'depth', label: 'Für wen?' },
  { key: 'voice', label: 'Stil' },
  { key: 'go', label: 'Los!' },
];
const LAST = STATIONS.length - 1;

interface DomainDokuPreset {
  id: string;
  label: string;
  perspective: DokuPerspective;
  topics: string[];
  isExtra?: boolean;
}

const CORE_DOMAIN_PRESETS: DomainDokuPreset[] = [
  {
    id: 'nature',
    label: 'Natur & Tiere',
    perspective: 'nature',
    topics: ['Wie sprechen Tiere miteinander?', 'Wie bauen Ameisen ihre Stadt?', 'Warum wechseln Blätter die Farbe?'],
  },
  {
    id: 'space',
    label: 'Weltraum',
    perspective: 'science',
    topics: ['Unser Sonnensystem', 'Wie entstehen Sterne?', 'Warum hat der Mars rote Farbe?'],
  },
  {
    id: 'history',
    label: 'Geschichte & Kulturen',
    perspective: 'history',
    topics: ['Das alte Ägypten', 'Wie lebten Kinder im Mittelalter?', 'Warum wurden Burgen gebaut?'],
  },
  {
    id: 'tech',
    label: 'Technik & Erfindungen',
    perspective: 'technology',
    topics: ['Wie Roboter lernen', 'Wie funktioniert ein Mikrochip?', 'Wie kommt Strom ins Haus?'],
  },
  {
    id: 'body',
    label: 'Mensch & Körper',
    perspective: 'science',
    topics: ['Warum brauchen wir Schlaf?', 'Wie arbeitet das Gehirn?', 'Wie heilt eine Wunde?'],
  },
  {
    id: 'earth',
    label: 'Erde & Klima',
    perspective: 'science',
    topics: ['Wie entstehen Wolken?', 'Warum gibt es Jahreszeiten?', 'Wie entsteht ein Vulkan?'],
  },
  {
    id: 'arts',
    label: 'Kunst & Musik',
    perspective: 'culture',
    topics: ['Wie macht Musik Stimmung?', 'Warum harmonieren Farben?', 'Wie entsteht ein Comic?'],
  },
  {
    id: 'logic',
    label: 'Logik & Rätsel',
    perspective: 'science',
    topics: ['Wie plant man mehrere Schritte voraus?', 'Wie funktionieren Wenn-Dann-Regeln?', 'Wie löst man Knobelrätsel?'],
  },
];

const EXTRA_DOMAIN_PRESETS: DomainDokuPreset[] = [
  {
    id: 'dinosaurs',
    label: 'Dinosaurier',
    perspective: 'science',
    topics: ['Warum starben Dinosaurier aus?', 'Wie entstehen Fossilien?', 'Wer war der T-Rex?'],
    isExtra: true,
  },
  {
    id: 'oceans',
    label: 'Ozeane & Tiefsee',
    perspective: 'nature',
    topics: ['Was lebt in der Tiefsee?', 'Warum ist das Meer salzig?', 'Wie entstehen Wellen?'],
    isExtra: true,
  },
  {
    id: 'myths',
    label: 'Mythen & Legenden',
    perspective: 'history',
    topics: ['Warum gibt es Drachen-Mythen?', 'Wer waren die Götter in Griechenland?', 'Wie entstehen Legenden?'],
    isExtra: true,
  },
  {
    id: 'coding',
    label: 'Coding & Computer',
    perspective: 'technology',
    topics: ['Was ist ein Algorithmus?', 'Wie lernen Computer Muster?', 'Wie denkt ein Computer?'],
    isExtra: true,
  },
  {
    id: 'chemistry',
    label: 'Chemie im Alltag',
    perspective: 'science',
    topics: ['Warum rostet Eisen?', 'Wie funktioniert Seife?', 'Warum sprudelt eine Brausetablette?'],
    isExtra: true,
  },
  {
    id: 'sports_science',
    label: 'Sport & Bewegung',
    perspective: 'science',
    topics: ['Warum wärmen wir uns auf?', 'Wie trainieren Muskeln?', 'Was macht Ausdauer aus?'],
    isExtra: true,
  },
];

const DOMAIN_DOKU_PRESETS: Record<string, DomainDokuPreset> = Object.fromEntries(
  [...CORE_DOMAIN_PRESETS, ...EXTRA_DOMAIN_PRESETS].map((preset) => [preset.id, preset])
);

const PERSPECTIVE_DOMAIN_MAP: Record<DokuPerspective, string> = {
  science: 'space',
  history: 'history',
  technology: 'tech',
  nature: 'nature',
  culture: 'arts',
};

function normalizeSuggestionDomain(domainId: string | null | undefined): string | null {
  const value = String(domainId || '').trim().toLowerCase();
  if (!value) return null;
  const normalized = value === 'art' ? 'arts' : value;
  const safe = normalized
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_{2,}/g, '_')
    .slice(0, 40);
  return safe || null;
}

function toDomainFromPerspective(perspective: DokuPerspective): string {
  return PERSPECTIVE_DOMAIN_MAP[perspective] ?? 'space';
}

function inferPerspectiveForDomain(domainId: string): DokuPerspective {
  if (DOMAIN_DOKU_PRESETS[domainId]?.perspective) return DOMAIN_DOKU_PRESETS[domainId].perspective;
  if (/history|myth|culture|roman|mittelalter|ancient/i.test(domainId)) return 'history';
  if (/nature|animal|ocean|forest|earth|climate/i.test(domainId)) return 'nature';
  if (/tech|robot|coding|ai|invent|machine/i.test(domainId)) return 'technology';
  if (/art|music|paint|creative|design/i.test(domainId)) return 'culture';
  return 'science';
}

const ageOptions = [
  { value: '3-5', label: '3–5 Jahre', age: 3, height: 60, hair: 'braids' },
  { value: '6-8', label: '6–8 Jahre', age: 7, height: 110, hair: 'ponytail' },
  { value: '9-12', label: '9–12 Jahre', age: 11, height: 160, hair: 'curly' },
  { value: '13+', label: 'ab 13 Jahren', age: 17, height: 210, hair: 'long' },
] as const;

const depthOptions = [
  { value: 'basic', label: 'Kurz erklärt', desc: 'Das Wichtigste' },
  { value: 'standard', label: 'Gut erklärt', desc: 'Mit Beispielen' },
  { value: 'deep', label: 'Ganz genau', desc: 'Für echte Forscher' },
] as const;

const perspectiveOptions = [
  { value: 'science', label: 'Forscher', desc: 'Wie funktioniert das?' },
  { value: 'history', label: 'Zeitreisende', desc: 'Wie war das früher?' },
  { value: 'technology', label: 'Erfinder', desc: 'Wie wird es gebaut?' },
  { value: 'nature', label: 'Entdecker', desc: 'Was lebt und wächst?' },
  { value: 'culture', label: 'Weltreisende', desc: 'Wie machen es andere?' },
] as const;

const toneOptions = [
  { value: 'fun', label: 'Lustig', desc: 'Lernen mit Lachen' },
  { value: 'curious', label: 'Neugierig', desc: 'Frage um Frage' },
  { value: 'neutral', label: 'Ruhig', desc: 'Klar und einfach' },
] as const;

const lengthOptions = [
  { value: 'short', label: 'Kurz', desc: '3 Abschnitte' },
  { value: 'medium', label: 'Mittel', desc: '5 Abschnitte' },
  { value: 'long', label: 'Lang', desc: '7 Abschnitte' },
] as const;

const phaseLabels: Record<GenerationPhase, string> = {
  text: 'Tavi ist unterwegs und schreibt mit',
  check: 'Die Fakten werden nachgeprüft',
  images: 'Die Bilder werden gemalt',
  complete: 'Fertig gecheckt!',
};

const toPerspective = (candidate?: string | null): DokuPerspective | null => {
  const value = String(candidate || '').trim().toLowerCase();
  if (
    value === 'science' ||
    value === 'history' ||
    value === 'technology' ||
    value === 'nature' ||
    value === 'culture'
  ) {
    return value;
  }
  return null;
};

/** A picture card: the picture says it, the word confirms it. */
const PictureCard: React.FC<{ selected: boolean; onClick: () => void; label: string; note?: string; children: React.ReactNode }> = ({ selected, onClick, label, note, children }) => (
  <button type="button" onClick={onClick} aria-pressed={selected} className="check-card">
    {children}
    <span>{label}{note ? <small>{note}</small> : null}</span>
  </button>
);

const Counter: React.FC<{ value: number; onChange: (value: number) => void; min: number; max: number; label: string }> = ({ value, onChange, min, max, label }) => (
  <div className="flex items-center justify-between gap-3 border-t-[1.5px] border-dotted border-[var(--talea-border-strong)] py-3">
    <span className="text-[17px] font-semibold">{label}</span>
    <span className="flex items-center gap-2">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Weniger ${label}`} className="studio-round"><Minus className="h-5 w-5" /></button>
      <output className="w-9 text-center text-[1.5rem] tabular-nums [font-family:var(--talea-font-display)]">{value}</output>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`Mehr ${label}`} className="studio-round"><Plus className="h-5 w-5" /></button>
    </span>
  </div>
);

// ────────────────────────────────────────────────────────────────────────────────
// Main Wizard
// ────────────────────────────────────────────────────────────────────────────────
export default function ModernDokuWizard() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const backend = useBackend();
  const { userId, getToken } = useAuth();
  const childProfiles = useOptionalChildProfiles();
  const activeProfileId = childProfiles?.activeProfileId;
  const activeProfile = childProfiles?.activeProfile ?? null;
  const { user } = useUser();
  const { i18n } = useTranslation();
  const topRef = useRef<HTMLDivElement>(null);

  const domainParam = normalizeSuggestionDomain(searchParams.get('domain'));
  const legacyTopicParam = searchParams.get('topicTags');
  const topicParam = searchParams.get('topic') || legacyTopicParam;
  const initialDomainId =
    domainParam || toDomainFromPerspective(toPerspective(searchParams.get('perspective')) ?? 'science');
  const selectedDomainPreset = DOMAIN_DOKU_PRESETS[initialDomainId];
  const initialTopic = topicParam ?? selectedDomainPreset?.topics[0] ?? '';
  const initialPerspective =
    toPerspective(searchParams.get('perspective')) ??
    selectedDomainPreset?.perspective ??
    inferPerspectiveForDomain(initialDomainId);
  const shouldJumpToSummary = Boolean(legacyTopicParam && !searchParams.get('domain') && !searchParams.get('topic'));

  const [activeStep, setActiveStep] = useState(shouldJumpToSummary ? LAST : 0);
  const [generating, setGenerating] = useState(false);
  const [phase, setPhase] = useState<GenerationPhase>('text');
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [language, setLanguage] = useState<DokuApiLanguage>('de');
  const [selectedDomainId, setSelectedDomainId] = useState<string>(initialDomainId);
  const [showMoreCategories, setShowMoreCategories] = useState(false);
  const [dynamicDomainIds, setDynamicDomainIds] = useState<string[]>([]);
  const [credits, setCredits] = useState<DokuCredits | null>(null);
  const [dailyCredits, setDailyCredits] = useState<DokuCredits | null>(null);
  const [permissions, setPermissions] = useState<BillingPermissions | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeMessage, setUpgradeMessage] = useState(
    'Du hast gerade keine Doku-Münzen mehr. Frag deine Eltern, ob sie den Plan wechseln möchten.'
  );
  const [state, setState] = useState<DokuWizardState>({
    topic: initialTopic,
    ageGroup: '6-8',
    depth: 'standard',
    perspective: initialPerspective,
    tone: 'curious',
    length: 'medium',
    includeInteractive: true,
    quizQuestions: 3,
    handsOnActivities: 1,
  });
  const lastAppliedDomainRef = useRef<string>(initialDomainId);
  const lastAppliedProfileRef = useRef<string | null>(null);

  // Tavi prefill
  useEffect(() => {
    const taviPrefill = (location.state as any)?.taviPrefill;
    if (!taviPrefill) return;
    const updates: Partial<DokuWizardState> = {};
    if (taviPrefill.topic) updates.topic = taviPrefill.topic;
    if (taviPrefill.ageGroup) updates.ageGroup = taviPrefill.ageGroup;
    if (taviPrefill.depth) updates.depth = taviPrefill.depth;
    if (taviPrefill.perspective) updates.perspective = taviPrefill.perspective;
    if (taviPrefill.tone) updates.tone = taviPrefill.tone;
    if (Object.keys(updates).length > 0) {
      setState((prev) => ({ ...prev, ...updates }));
    }
    if (taviPrefill.domain) setSelectedDomainId(taviPrefill.domain);
    window.history.replaceState({}, document.title);
  }, [location.state]);

  useEffect(() => {
    if (!domainParam) return;
    setSelectedDomainId(domainParam);
  }, [domainParam]);

  useEffect(() => {
    if (!activeProfile || lastAppliedProfileRef.current === activeProfile.id) return;
    lastAppliedProfileRef.current = activeProfile.id;
    const defaultAgeGroup = ageToAgeGroup(activeProfile.age);
    if (!defaultAgeGroup) return;
    setState((prev) => ({ ...prev, ageGroup: defaultAgeGroup }));
  }, [activeProfile]);

  useEffect(() => {
    let active = true;
    async function loadDomainCandidates() {
      if (!userId) return;
      try {
        const token = await getToken();
        const remote = await fetchCosmosState(
          {
            childId: activeProfileId || undefined,
            profileId: activeProfileId || undefined,
          },
          { token }
        );
        if (!active) return;
        const ids = Array.from(
          new Set(
            (remote.domains || [])
              .map((entry) => normalizeSuggestionDomain(entry.domainId))
              .filter((entry): entry is string => Boolean(entry))
          )
        );
        setDynamicDomainIds(ids);
      } catch (error) {
        if (active) console.warn('[ModernDokuWizard] could not load dynamic categories', error);
      }
    }
    void loadDomainCandidates();
    return () => {
      active = false;
    };
  }, [activeProfileId, getToken, userId]);

  const categoryPresets = useMemo(() => {
    const dynamicPresets: DomainDokuPreset[] = resolveCosmosDomains(dynamicDomainIds)
      .filter((domain) => !DOMAIN_DOKU_PRESETS[domain.id])
      .map((domain) => ({
        id: domain.id,
        label: domain.label,
        perspective: inferPerspectiveForDomain(domain.id),
        topics: [
          `Wie funktioniert ${domain.label}?`,
          `Welche Geheimnisse stecken in ${domain.label}?`,
          `Warum ist ${domain.label} so spannend?`,
        ],
      }));

    const merged = [...CORE_DOMAIN_PRESETS, ...dynamicPresets];
    if (showMoreCategories) merged.push(...EXTRA_DOMAIN_PRESETS);
    const dedup = new Map<string, DomainDokuPreset>();
    for (const preset of merged) dedup.set(preset.id, preset);
    return Array.from(dedup.values());
  }, [dynamicDomainIds, showMoreCategories]);

  const selectedCategory = useMemo(
    () => categoryPresets.find((preset) => preset.id === selectedDomainId) || DOMAIN_DOKU_PRESETS[selectedDomainId],
    [categoryPresets, selectedDomainId]
  );

  const suggestionDomainId = useMemo(
    () => normalizeSuggestionDomain(selectedDomainId) ?? toDomainFromPerspective(state.perspective),
    [selectedDomainId, state.perspective]
  );

  const {
    suggestions: topicSuggestions,
    isLoading: isSuggestionsLoading,
    isRefreshing: isSuggestionsRefreshing,
    error: suggestionsError,
    lastInsertedSuggestionId,
    refreshOne: refreshOneSuggestion,
    selectSuggestion: selectSuggestionAndLog,
  } = useTopicSuggestions({
    domainId: suggestionDomainId,
    childId: activeProfileId || undefined,
    profileId: activeProfileId || undefined,
    enabled: activeStep === 0 && Boolean(suggestionDomainId),
  });

  const quickStartTopics = useMemo(
    () => Array.from(new Set(selectedCategory?.topics || [])).slice(0, 4),
    [selectedCategory]
  );

  useEffect(() => {
    setLanguage(toDokuLanguage(i18n.language));
  }, [i18n.language]);

  useEffect(() => {
    const loadProfile = async () => {
      if (!backend || !user) return;
      try {
        const profile = await backend.user.me();
        if (profile.preferredLanguage) setLanguage(toDokuLanguage(profile.preferredLanguage));
        setCredits((profile as any).billing?.dokuCredits ?? null);
        setDailyCredits((profile as any).billing?.dailyDokuCredits ?? null);
        setPermissions((profile as any).billing?.permissions ?? null);
      } catch (error) {
        console.error('[ModernDokuWizard] Failed to load profile:', error);
      }
    };
    void loadProfile();
  }, [backend, user]);

  const updateState = useCallback(
    (updates: Partial<DokuWizardState>) => setState((prev) => ({ ...prev, ...updates })),
    []
  );

  useEffect(() => {
    if (!selectedCategory) return;
    setState((prev) => {
      const domainChanged = lastAppliedDomainRef.current !== selectedCategory.id;
      lastAppliedDomainRef.current = selectedCategory.id;
      const nextTopic = domainChanged
        ? selectedCategory.topics[0] || prev.topic
        : prev.topic.trim().length > 0
        ? prev.topic
        : selectedCategory.topics[0] || prev.topic;
      const nextPerspective = selectedCategory.perspective;
      if (prev.topic === nextTopic && prev.perspective === nextPerspective) return prev;
      return { ...prev, perspective: nextPerspective, topic: nextTopic };
    });
  }, [selectedCategory]);

  const handleSelectSuggestion = useCallback(
    (item: TopicSuggestionItemDTO) => {
      updateState({ topic: item.topicTitle });
      void selectSuggestionAndLog(item);
    },
    [selectSuggestionAndLog, updateState]
  );

  const canProceed = activeStep === 0 ? state.topic.trim().length >= 3 : true;
  const monthlyBlocked = Boolean(credits && credits.remaining !== null && credits.remaining <= 0);
  const dailyBlocked = Boolean(dailyCredits && dailyCredits.remaining !== null && dailyCredits.remaining <= 0);
  const generationBlocked = monthlyBlocked || dailyBlocked;

  /** Polls the doku the cut-off request is still writing; null when it failed or never finished. */
  const waitForGeneratedDoku = async (dokuId: string): Promise<{ id: string } | null> => {
    for (let attempt = 0; attempt < RECOVERY_ATTEMPTS; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, RECOVERY_POLL_MS));
      try {
        const doku = await backend.doku.getDoku({ id: dokuId, profileId: activeProfileId || undefined });
        if (doku.status === 'complete') return doku;
        if (doku.status === 'error') return null;
      } catch {
        // Not saved yet or a short network hiccup: keep waiting.
      }
    }
    return null;
  };

  const createDoku = async () => {
    if (!userId || !state.topic.trim()) return;
    if (generationBlocked) {
      if (!monthlyBlocked) {
        setUpgradeMessage('Für heute sind alle Dokus erstellt. Morgen geht es weiter!');
      } else if (permissions && !permissions.freeTrialActive && credits?.limit !== null && (credits?.limit ?? 0) <= 1) {
        setUpgradeMessage('Deine kostenlose Doku für diesen Monat ist schon erstellt. Frag deine Eltern, ob sie einen Plan aussuchen möchten.');
      } else {
        setUpgradeMessage('Deine Doku-Münzen für diesen Monat sind aufgebraucht. Frag deine Eltern!');
      }
      setShowUpgradeModal(true);
      return;
    }

    let timer: ReturnType<typeof setInterval> | null = null;
    try {
      setGenerating(true);
      setPhase('text');
      setGenerationError(null);
      const startedAt = Date.now();
      timer = setInterval(() => {
        const elapsed = (Date.now() - startedAt) / 1000;
        const reached = PHASE_START_SECONDS.filter(([, start]) => elapsed >= start).pop();
        if (reached) setPhase(reached[0]);
      }, 1000);

      const effectiveDomainId =
        normalizeSuggestionDomain(suggestionDomainId || selectedDomainId) ||
        toDomainFromPerspective(state.perspective);

      const generationConfig = {
        topic: state.topic.trim(),
        ageGroup: state.ageGroup,
        depth: state.depth,
        perspective: state.perspective,
        tone: state.tone,
        length: state.length,
        includeInteractive: state.includeInteractive,
        quizQuestions: state.includeInteractive ? state.quizQuestions : 0,
        handsOnActivities: state.includeInteractive ? state.handsOnActivities : 0,
        language,
        domainId: effectiveDomainId,
      } as any;

      // Generation outlasts Railway's ~60 s edge timeout. With our own id the
      // finished doku can still be picked up after the request was cut off.
      const dokuId = createStoryGenerationId();
      let created: { id: string } | null = null;
      try {
        created = await backend.doku.generateDoku({
          userId,
          profileId: activeProfileId || undefined,
          config: generationConfig,
          dokuId,
        });
      } catch (requestError) {
        if (!shouldAttemptStoryGenerationRecovery(requestError)) throw requestError;
        console.warn('[ModernDokuWizard] request cut off, waiting for the doku in the background', requestError);
        created = await waitForGeneratedDoku(dokuId);
        if (!created) throw requestError;
      }

      const spendOne = (prev: DokuCredits | null) =>
        prev
          ? {
              ...prev,
              used: prev.used + 1,
              remaining: prev.remaining === null ? null : Math.max(0, prev.remaining - 1),
            }
          : prev;
      setCredits(spendOne);
      setDailyCredits(spendOne);

      if (timer) clearInterval(timer);
      setPhase('complete');
      await new Promise((resolve) => setTimeout(resolve, 850));
      const query = new URLSearchParams();
      const createdDomain = normalizeSuggestionDomain(effectiveDomainId);
      if (createdDomain) query.set('domain', createdDomain);
      navigate(`/doku-reader/${created.id}${query.toString() ? `?${query.toString()}` : ''}`);
    } catch (error) {
      console.error('[ModernDokuWizard] Error generating doku:', error);
      if (error instanceof Error && error.message.includes('Abo-Limit erreicht')) {
        setUpgradeMessage(error.message);
        setShowUpgradeModal(true);
      } else {
        setGenerationError('Das hat leider nicht geklappt. Deine Münze bekommst du zurück. Versuch es gleich nochmal!');
      }
    } finally {
      if (timer) clearInterval(timer);
      setGenerating(false);
      setPhase('text');
    }
  };

  const labelOf = (options: ReadonlyArray<{ value: string; label: string }>, value: string) => options.find((item) => item.value === value)?.label ?? '';
  const lines = [
    { label: 'Für', value: labelOf(ageOptions, state.ageGroup), done: activeStep >= 1 },
    { label: 'Tiefe', value: labelOf(depthOptions, state.depth), done: activeStep >= 1 },
    { label: 'Blick', value: labelOf(perspectiveOptions, state.perspective), done: activeStep >= 2 },
    { label: 'Ton', value: labelOf(toneOptions, state.tone), done: activeStep >= 2 },
    { label: 'Länge', value: labelOf(lengthOptions, state.length), done: activeStep >= LAST },
    { label: 'Mitmachen', value: state.includeInteractive ? `${state.quizQuestions} Fragen, ${state.handsOnActivities} ${state.handsOnActivities === 1 ? 'Aufgabe' : 'Aufgaben'}` : 'ohne', done: activeStep >= LAST },
  ];

  const go = (index: number) => {
    if (index < 0 || index > LAST || index === activeStep) return;
    if (index > activeStep && !canProceed) {
      document.getElementById('doku-topic')?.focus();
      return;
    }
    setActiveStep(index);
    playPaper('turn');
    if ((topRef.current?.getBoundingClientRect().top ?? 0) < 0) topRef.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <div className="relative min-h-screen pb-24 text-[var(--talea-text-primary)]">
      <AreaHeader area="dokus" title={generating ? 'Eure Doku entsteht' : 'Neue Doku'} back={{ label: 'Alle Dokus', onClick: () => navigate('/doku') }} />

      <div className={cn(taleaPageShellClass, 'relative z-10 pt-7')}>
        {generating ? (
          <GenerationView phase={phase} />
        ) : (
          <div ref={topRef} className="scroll-mt-4">
            <Stations stations={STATIONS} active={activeStep} reachable={canProceed} onGo={go} Icon={Search} />

            <div className="mt-8 flex flex-col gap-x-10 gap-y-8 lg:mt-9 lg:grid lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)] lg:items-start">
              <CheckPad worldId={selectedDomainId} topic={state.topic} lines={lines} className="lg:sticky lg:top-10" />

              <div className="min-w-0">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={activeStep} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }} className="space-y-9">
                    {activeStep === 0 && (
                      <>
                        <section>
                          <h2 className="studio-title mb-5">Welche Welt willst du checken?</h2>
                          <div className="check-cards">
                            {categoryPresets.map((preset) => (
                              <PictureCard
                                key={preset.id}
                                label={preset.label}
                                selected={selectedDomainId === preset.id}
                                onClick={() => {
                                  setSelectedDomainId(preset.id);
                                  updateState({ perspective: preset.perspective, topic: preset.topics[0] || state.topic });
                                }}
                              >
                                <TopicArt id={preset.id} />
                              </PictureCard>
                            ))}
                          </div>
                          {!showMoreCategories && (
                            <button type="button" onClick={() => setShowMoreCategories(true)} className="studio-key studio-key--quiet mt-6 w-full sm:w-auto"><Plus className="h-5 w-5" aria-hidden />Mehr Welten</button>
                          )}
                        </section>

                        <section>
                          <label htmlFor="doku-topic" className="studio-title mb-3 block !text-[1.5rem]">Deine Frage</label>
                          <input
                            id="doku-topic"
                            type="text"
                            value={state.topic}
                            maxLength={160}
                            onChange={(e) => updateState({ topic: e.target.value })}
                            placeholder={selectedCategory?.topics?.[0] || 'Zum Beispiel: Wie entsteht ein Vulkan?'}
                            className="studio-input"
                          />
                          {quickStartTopics.length > 0 && (
                            <div className="check-asks mt-3">
                              {quickStartTopics.map((topic) => (
                                <button key={topic} type="button" onClick={() => updateState({ topic })} aria-pressed={state.topic === topic} className="check-ask">{topic}</button>
                              ))}
                            </div>
                          )}
                        </section>

                        {suggestionDomainId && (
                          <section aria-labelledby="doku-ideas-heading">
                            <h3 id="doku-ideas-heading" className="studio-title mb-1 !text-[1.5rem]">Ideen für dich</h3>
                            <p className="mb-4 text-[16px] text-[var(--talea-text-secondary)]" role="status" aria-live="polite">
                              {isSuggestionsLoading ? 'Tavi sucht gerade spannende Fragen …' : 'Passend zu dem, was du schon gelesen hast.'}
                            </p>
                            {suggestionsError && <p role="alert" className="mb-3 text-[16px] text-[var(--talea-danger)]">{suggestionsError}</p>}
                            <SuggestionGrid
                              items={topicSuggestions?.items || []}
                              isLoading={isSuggestionsLoading}
                              lastInsertedSuggestionId={lastInsertedSuggestionId}
                              maxItems={6}
                              selectedTitle={state.topic}
                              onSelect={handleSelectSuggestion}
                            />
                            <button type="button" onClick={() => void refreshOneSuggestion()} disabled={isSuggestionsLoading || isSuggestionsRefreshing} className="idea-more">
                              <Plus className="h-5 w-5" aria-hidden />{isSuggestionsRefreshing ? 'Neue Idee kommt …' : 'Noch eine Idee'}
                            </button>
                          </section>
                        )}
                      </>
                    )}

                    {activeStep === 1 && (
                      <>
                        <section>
                          <h2 className="studio-title mb-5">Für wen ist die Doku?</h2>
                          <div className="check-cards" data-count="4">
                            {ageOptions.map((item) => (
                              <PictureCard key={item.value} label={item.label} selected={state.ageGroup === item.value} onClick={() => updateState({ ageGroup: item.value })}>
                                <span className="check-doll"><PaperDoll still look={{ ...PLAIN_LOOK, age: item.age, height: item.height, gender: 'female', hairStyle: item.hair }} /></span>
                              </PictureCard>
                            ))}
                          </div>
                        </section>
                        <section>
                          <h3 className="studio-title mb-5 !text-[1.5rem]">Wie tief tauchst du ein?</h3>
                          <div className="check-cards" data-count="3">
                            {depthOptions.map((item) => (
                              <PictureCard key={item.value} label={item.label} note={item.desc} selected={state.depth === item.value} onClick={() => updateState({ depth: item.value })}>
                                <ChoiceArt kind="depth" value={item.value} />
                              </PictureCard>
                            ))}
                          </div>
                        </section>
                      </>
                    )}

                    {activeStep === 2 && (
                      <>
                        <section>
                          <h2 className="studio-title mb-5">Mit wem gehst du los?</h2>
                          <div className="check-cards" style={{ '--card-width': '10rem' } as React.CSSProperties}>
                            {perspectiveOptions.map((item) => (
                              <PictureCard key={item.value} label={item.label} note={item.desc} selected={state.perspective === item.value} onClick={() => updateState({ perspective: item.value })}>
                                <ChoiceArt kind="view" value={item.value} />
                              </PictureCard>
                            ))}
                          </div>
                        </section>
                        <section>
                          <h3 className="studio-title mb-5 !text-[1.5rem]">Wie soll es klingen?</h3>
                          <div className="check-cards" data-count="3">
                            {toneOptions.map((item) => (
                              <PictureCard key={item.value} label={item.label} note={item.desc} selected={state.tone === item.value} onClick={() => updateState({ tone: item.value })}>
                                <ChoiceArt kind="mood" value={item.value} />
                              </PictureCard>
                            ))}
                          </div>
                        </section>
                      </>
                    )}

                    {activeStep === LAST && (
                      <>
                        <section>
                          <h2 className="studio-title mb-5">Wie lang soll sie sein?</h2>
                          <div className="check-cards" data-count="3">
                            {lengthOptions.map((item) => (
                              <PictureCard key={item.value} label={item.label} note={item.desc} selected={state.length === item.value} onClick={() => updateState({ length: item.value })}>
                                <ChoiceArt kind="length" value={item.value} />
                              </PictureCard>
                            ))}
                          </div>
                        </section>
                        <section>
                          <div className="flex items-center justify-between gap-4 pb-4">
                            <h3 id="doku-join" className="studio-title !text-[1.5rem]">Mit Quiz und Aufgaben?</h3>
                            <button type="button" role="switch" aria-checked={state.includeInteractive} aria-labelledby="doku-join" onClick={() => updateState({ includeInteractive: !state.includeInteractive })} className="check-switch" />
                          </div>
                          <AnimatePresence initial={false}>
                            {state.includeInteractive && (
                              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
                                <Counter label="Fragen" value={state.quizQuestions} onChange={(v) => updateState({ quizQuestions: v })} min={0} max={10} />
                                <Counter label="Aufgaben" value={state.handsOnActivities} onChange={(v) => updateState({ handsOnActivities: v })} min={0} max={5} />
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </section>
                        <section className="lg:hidden">
                          <h3 className="studio-title !text-[1.5rem]">Dein Check-Zettel</h3>
                          <CheckLines lines={lines} />
                        </section>
                      </>
                    )}
                  </motion.div>
                </AnimatePresence>

                {generationError && (
                  <p role="alert" className="mt-7 rounded-2xl bg-[var(--talea-danger-soft)] px-4 py-3 text-[16px] font-semibold">{generationError}</p>
                )}

                <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
                  {activeStep > 0 ? (
                    <button type="button" onClick={() => go(activeStep - 1)} className="studio-key studio-key--quiet"><ArrowLeft className="h-5 w-5" aria-hidden />Zurück</button>
                  ) : <span />}
                  {activeStep < LAST ? (
                    <button type="button" onClick={() => go(activeStep + 1)} className="studio-key">Weiter<ArrowRight className="h-5 w-5" aria-hidden /></button>
                  ) : (
                    <button type="button" onClick={createDoku} disabled={!canProceed} className="studio-key flex-1 sm:flex-none"><Search className="h-5 w-5" aria-hidden />{generationBlocked ? 'Münzen ansehen' : 'Check starten'}</button>
                  )}
                </div>
                {activeStep === LAST && (
                  <p className="mt-3 text-right text-[15.5px] text-[var(--talea-text-secondary)]">
                    Kostet 1 Doku-Münze.
                    {credits && credits.remaining !== null ? ` Du hast noch ${credits.remaining}.` : ''}
                    {dailyCredits && dailyCredits.remaining !== null && !monthlyBlocked ? ` Heute gehen noch ${dailyCredits.remaining}.` : ''}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <UpgradePlanModal
        open={showUpgradeModal}
        message={upgradeMessage}
        onClose={() => setShowUpgradeModal(false)}
      />
    </div>
  );
}

const GenerationView: React.FC<{ phase: GenerationPhase }> = ({ phase }) => {
  const phases: GenerationPhase[] = ['text', 'check', 'images', 'complete'];
  const currentIdx = phases.indexOf(phase);

  return (
    <div className="mx-auto w-full max-w-3xl pt-3">
      <BookInTheMaking kind="doku" />
      <p className="mx-auto mt-9 max-w-md text-center text-[17px] leading-relaxed text-[var(--talea-text-secondary)]">
        Eine gute Reportage braucht etwa ein bis zwei Minuten.
      </p>
      <ol className="mk-steps mx-auto mt-7 w-full max-w-md" aria-label="Das passiert gerade">
        {phases.map((item, index) => {
          const isDone = index < currentIdx;
          const isActive = index === currentIdx;
          return (
            <li key={item} className="mk-step" data-state={isDone ? 'done' : isActive ? 'now' : 'todo'} aria-current={isActive ? 'step' : undefined}>
              <span className="mk-step-mark text-[17px] [font-family:var(--talea-font-display)]" aria-hidden>
                {isDone ? <Check className="h-5 w-5" strokeWidth={3} /> : index + 1}
              </span>
              <span className="min-w-0">
                <span className={cn('block text-[16px] leading-tight', isActive ? 'font-bold' : 'font-medium')}>{phaseLabels[item]}</span>
                {isActive ? <span aria-hidden className="talea-indeterminate mt-2.5 block h-1.5 w-full max-w-[16rem]" /> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
