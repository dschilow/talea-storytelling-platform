import React, { useMemo, useState } from 'react';
import { Check, LockKeyhole } from 'lucide-react';

import { traitCloth } from '@/components/book/bookCloth';
import { formatTraitLabel, getSubcategoryIcon } from '../../constants/traits';
import { TraitIcon } from './TraitIcon';
import type { AvatarMemory, AvatarProgression, AvatarQuest } from '../../types/avatar';
import ConceptHelp from './ConceptHelp';

export interface GrowthTrait {
  id: string;
  label: string;
  value: number;
  subcategories: Array<{ name: string; value: number }>;
}

interface AvatarGrowthDashboardProps {
  avatarName: string;
  traits: GrowthTrait[];
  progression?: AvatarProgression | null;
  /** The diary entries; each one says which trait grew and why. */
  memories?: AvatarMemory[];
}

/** One "why did this trait grow" line, taken from a diary entry. */
type GrowthReason = {
  key: string;
  label: string;
  change: number;
  text: string;
  source: string;
  createdAt: number;
};

const REASONS_PER_TRAIT = 3;

type TraitCard = {
  id: string;
  label: string;
  value: number;
  progress: number;
  rankName: string;
  nextRankAt: number | null;
};

const TRAIT_HINTS: Record<string, string> = {
  knowledge: 'Wächst mit Dokus, Wissen und neuen Themen.',
  creativity: 'Wächst durch Ideen und kreative Entscheidungen.',
  vocabulary: 'Wächst beim Lesen, Zuhören und Sprechen.',
  courage: 'Wächst bei mutigen Entscheidungen.',
  curiosity: 'Wächst beim Fragen und Entdecken.',
  teamwork: 'Wächst, wenn Figuren gemeinsam Lösungen finden.',
  empathy: 'Wächst durch Mitgefühl und Perspektivwechsel.',
  persistence: 'Wächst beim Dranbleiben und Wiederholen.',
  logic: 'Wächst durch Rätsel, Pläne und Problemlösen.',
};

const LABELS: Record<string, string> = {
  knowledge: 'Wissen',
  creativity: 'Kreativit\u00e4t',
  Kreativitaet: 'Kreativit\u00e4t',
  vocabulary: 'Wortschatz',
  courage: 'Mut',
  curiosity: 'Neugier',
  teamwork: 'Teamgeist',
  empathy: 'Empathie',
  persistence: 'Ausdauer',
  logic: 'Logik',
  Geschichte: 'Geschichte',
  Biologie: 'Biologie',
  Astronomie: 'Astronomie',
  Chemie: 'Chemie',
};

/** From this value on the rank carries this name (backend/avatar/progression.ts, in the words of the app). */
const RANK_AT: Record<number, string> = {
  21: 'Lehrling', 41: 'Entdecker', 61: 'Könner', 81: 'Legende', 111: 'Profi', 146: 'Champion', 191: 'Meisterhaft', 251: 'Sagenhaft',
};

const RANK_NAMES: Record<string, string> = {
  Anfaenger: 'Anf\u00e4nger',
  Geselle: 'Entdecker',
  Meister: 'K\u00f6nner',
  Legende: 'Legende',
  Veteran: 'Profi',
  Ikone: 'Champion',
  Mythos: 'Meisterhaft',
  Transzendent: 'Sagenhaft',
};

const TEXT_REPLACEMENTS: Array<[string, string]> = [
  ['Gedaechtnis', 'Ged\u00e4chtnis'],
  ['Staerke', 'St\u00e4rke'],
  ['fuer', 'f\u00fcr'],
  ['handlungsfaehig', 'handlungsf\u00e4hig'],
  ['Herzensbruecke', 'Herzensbr\u00fccke'],
  ['Loesungswege', 'L\u00f6sungswege'],
  ['Loest', 'L\u00f6st'],
  ['Verstaendnis', 'Verst\u00e4ndnis'],
  ['Raetselloeser', 'R\u00e4tsell\u00f6ser'],
  ['Verknuepft', 'Verkn\u00fcpft'],
  ['fruehere', 'fr\u00fchere'],
  ['anstossen', 'ansto\u00dfen'],
  ['Fuehrt', 'F\u00fchrt'],
  ['Kapitaen', 'Kapit\u00e4n'],
  ['Kreativitaet', 'Kreativit\u00e4t'],
  ['Schluesselmomente', 'Schl\u00fcsselmomente'],
  ['Gefuehl', 'Gefühl'],
  ['frueh', 'früh'],
  ['staerk', 'stärk'],
  ['boegen', 'bögen'],
  ['Uebernimmt', 'Übernimmt'],
  ['Lektuere', 'Lekt\u00fcre'],
];

const germanize = (value: string) => {
  const directMatch = RANK_NAMES[value] || LABELS[value];
  if (directMatch) return directMatch;

  return TEXT_REPLACEMENTS.reduce(
    (text, [source, replacement]) => text.replaceAll(source, replacement),
    value
  );
};

const clamp = (value: number) => Math.min(100, Math.max(0, Math.round(value)));

/**
 * The reason without the "+3 Mut" the badge already shows: stored fallback
 * reasons read "+3 Mut durch die Geschichte \u201e\u2026\u201c".
 */
const reasonText = (description: string | undefined, source: string): string => {
  const text = germanize((description || '').trim());
  if (!text) return `aus \u201e${source}\u201c`;
  // "+3 Mut durch \u2026" \u2192 "durch \u2026", read after the badge: "+3 Mut durch \u2026".
  const afterAmount = text.match(/^[+\u2212-]\s*\d+\s+.*?\s(durch\s[\s\S]*)$/);
  if (afterAmount) return afterAmount[1];
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Newest first, grouped by base trait ("knowledge.history" counts for Wissen). */
const reasonsByTrait = (memories: AvatarMemory[]): Map<string, GrowthReason[]> => {
  const grouped = new Map<string, GrowthReason[]>();
  for (const memory of memories) {
    const createdAt = Date.parse(memory.createdAt || memory.timestamp || '') || 0;
    (memory.personalityChanges || []).forEach((change, index) => {
      if (!change?.trait || !Number.isFinite(change.change) || change.change === 0) return;
      const baseId = change.trait.split('.')[0];
      const list = grouped.get(baseId) || [];
      list.push({
        key: `${memory.id}-${change.trait}-${index}`,
        label: formatTraitLabel(change.trait),
        change: change.change,
        text: reasonText(change.description, memory.storyTitle),
        source: memory.storyTitle,
        createdAt,
      });
      grouped.set(baseId, list);
    });
  }
  for (const list of grouped.values()) list.sort((a, b) => b.createdAt - a.createdAt);
  return grouped;
};

const fallbackRank = (value: number) => {
  if (value >= 81) return 'Legende';
  if (value >= 61) return 'K\u00f6nner';
  if (value >= 41) return 'Entdecker';
  if (value >= 21) return 'Lehrling';
  return 'Anf\u00e4nger';
};

const nextRankFor = (value: number) => Object.keys(RANK_AT).map(Number).find((limit) => limit > value) ?? null;

const toCards = (traits: GrowthTrait[], progression?: AvatarProgression | null): TraitCard[] => {
  if (progression?.traitMastery?.length) {
    return progression.traitMastery.map((entry) => ({
      id: entry.trait,
      label: germanize(entry.label),
      value: Math.round(entry.value),
      progress: clamp(entry.progressToNext),
      rankName: germanize(entry.rank.name),
      nextRankAt: entry.nextRankAt,
    }));
  }

  return traits.map((trait) => ({
    id: trait.id,
    label: LABELS[trait.id] || germanize(trait.label),
    value: Math.round(trait.value),
    progress: clamp(trait.value),
    rankName: fallbackRank(trait.value),
    nextRankAt: nextRankFor(trait.value),
  }));
};

const goalUnit = (id: string, amount: number) => {
  const singular = amount === 1;
  if (id.includes('story')) return singular ? 'Geschichte' : 'Geschichten';
  if (id.includes('doku')) return singular ? 'Doku' : 'Dokus';
  if (id.includes('memory')) return singular ? 'Erinnerung' : 'Erinnerungen';
  if (id.includes('knowledge')) return singular ? 'Wissensgebiet' : 'Wissensgebiete';
  return singular ? 'Schritt' : 'Schritte';
};

const AvatarGrowthDashboard: React.FC<AvatarGrowthDashboardProps> = ({ avatarName, traits, progression, memories = [] }) => {
  const cards = useMemo(() => toCards(traits, progression), [traits, progression]);
  const reasons = useMemo(() => reasonsByTrait(memories), [memories]);
  const subcategoriesById = useMemo(
    () => new Map(traits.map((trait) => [trait.id, trait.subcategories.filter((entry) => entry.value > 0)])),
    [traits],
  );
  const strongest = useMemo(() => [...cards].sort((a, b) => b.value - a.value)[0], [cards]);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = cards.find((card) => card.id === picked) ?? strongest;
  const started = strongest?.value > 0;
  // Early on every ribbon would be a stub against 100, so the longest one sets the measure.
  const longest = Math.max(30, strongest?.value ?? 0);

  const goals = progression?.quests ?? [];
  const activeGoals = goals
    .filter((goal) => goal.status === 'active')
    .sort((a, b) => b.progress / Math.max(1, b.target) - a.progress / Math.max(1, a.target));
  const doneGoals = goals.filter((goal) => goal.status === 'completed');
  const unlockedTalents = progression?.perks?.filter((perk) => perk.unlocked) ?? [];
  const nextTalents = (progression?.perks ?? [])
    .filter((perk) => !perk.unlocked)
    .sort((a, b) => a.requiredValue - a.currentValue - (b.requiredValue - b.currentValue))
    .slice(0, 2);

  const detail = selected ? (
    <TraitDetail
      key={selected.id}
      card={selected}
      subcategories={subcategoriesById.get(selected.id) ?? []}
      reasons={(reasons.get(selected.id) ?? []).slice(0, REASONS_PER_TRAIT)}
    />
  ) : null;

  return (
    <div className="space-y-14 sm:space-y-20">
      <section aria-labelledby="growth-heading">
        <div className="flex items-start gap-2">
          <h2 id="growth-heading" className="growth-title">{started ? `Das hat ${avatarName} schon gelernt` : `${avatarName} fängt gerade an`}</h2>
          <ConceptHelp title="Was bedeuten die Punkte?" className="mt-1.5">
            Punkte zeigen, was {avatarName} in Geschichten und Dokus oft erlebt hat. Sie sind keine Noten und bewerten niemals das Kind.
          </ConceptHelp>
        </div>
        <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-[var(--talea-text-secondary)] sm:text-[17px]">
          {started ? 'Je länger das Band, desto stärker die Stärke. Tippt eines an, dann seht ihr, wofür es Punkte gab.' : 'Alle neun Bänder sind noch kurz. Nach der ersten Geschichte oder Doku wächst das erste.'}
        </p>

        <div className="rib-wrap"><div className="rib-layout">
          <ul className="rib-board" aria-label="Alle neun Stärken">
            {cards.map((card, index) => {
              const active = card.id === selected?.id;
              return (
                <li key={card.id}>
                  <button
                    type="button"
                    className="rib"
                    data-cloth={traitCloth(card.id)}
                    aria-pressed={active}
                    aria-label={`${card.label}: ${card.value} Punkte`}
                    onClick={() => setPicked(card.id)}
                    style={{ '--v': Math.min(1, card.value / longest), '--i': index } as React.CSSProperties}
                  >
                    <span className="rib-label">{card.label}</span>
                    <span className="rib-band">
                      <TraitIcon id={card.id} className="rib-icon" />
                      <span aria-hidden className="rib-value">{card.value}</span>
                    </span>
                  </button>
                  {active ? <div className="rib-inline">{detail}</div> : null}
                </li>
              );
            })}
          </ul>
          <div className="rib-aside">{detail}</div>
        </div></div>
      </section>

      {activeGoals.length || doneGoals.length ? (
        <section aria-labelledby="goals-heading">
          <h2 id="goals-heading" className="growth-title">Stempelkarten</h2>
          <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-[var(--talea-text-secondary)]">Sie füllen sich von selbst, wenn {avatarName} etwas erlebt.</p>
          <ul className="mt-6 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {[...activeGoals, ...doneGoals].map((goal) => <StampCard key={goal.id} goal={goal} />)}
          </ul>
        </section>
      ) : null}

      {unlockedTalents.length || nextTalents.length ? (
        <section aria-labelledby="talents-heading">
          <h2 id="talents-heading" className="growth-title">Talente</h2>
          <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-[var(--talea-text-secondary)]">Das kann {avatarName} in neuen Geschichten einsetzen.</p>
          <ul className="mt-6 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
            {[...unlockedTalents, ...nextTalents].map((talent) => {
              const base = talent.trait.split('.')[0];
              return (
                <li key={talent.id} className="flex items-start gap-4">
                  <span aria-hidden className="talent-patch" data-locked={!talent.unlocked || undefined} data-cloth={traitCloth(base)}>
                    {talent.unlocked ? <TraitIcon id={base} className="h-[78%] w-[78%]" /> : <LockKeyhole className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-[1.15rem] leading-tight text-[var(--talea-text-primary)] [font-family:var(--talea-font-display)]">{germanize(talent.title)}</h3>
                    <p className="mt-1 text-[14.5px] leading-snug text-[var(--talea-text-secondary)]">
                      {talent.unlocked
                        ? germanize(talent.description)
                        : `Noch ${Math.max(0, talent.requiredValue - talent.currentValue)} Punkte in ${germanize(formatTraitLabel(talent.trait))}`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="how-heading">
        <h2 id="how-heading" className="growth-title">So wächst {avatarName}</h2>
        <ol className="mt-6 grid gap-7 sm:grid-cols-3 sm:gap-10">
          {[
            ['Zu Ende lesen', 'Eine Geschichte oder Doku bis zum Schluss erleben.'],
            ['Punkte bekommen', 'Mutige, kluge oder nette Momente lassen das passende Band wachsen.'],
            ['Talente entdecken', 'Lange Bänder schalten Talente für neue Abenteuer frei.'],
          ].map(([title, text], index) => (
            <li key={title} className="flex gap-4">
              <span aria-hidden className="text-[2.7rem] leading-[0.95] text-[var(--primary)] [font-family:var(--talea-font-display)]">{index + 1}</span>
              <div>
                <p className="text-[16px] font-bold text-[var(--talea-text-primary)]">{title}</p>
                <p className="mt-1 text-[15px] leading-relaxed text-[var(--talea-text-secondary)]">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
};

/** The page that belongs to a ribbon: rank, sub-topics and what the points were given for. */
const TraitDetail: React.FC<{
  card: TraitCard;
  subcategories: Array<{ name: string; value: number }>;
  reasons: GrowthReason[];
}> = ({ card, subcategories, reasons }) => {
  const hint = TRAIT_HINTS[card.id] ?? TRAIT_HINTS.knowledge;
  const missing = card.nextRankAt ? card.nextRankAt - card.value : 0;
  const nextName = card.nextRankAt ? RANK_AT[card.nextRankAt] : null;
  const topValue = Math.max(1, ...subcategories.map((entry) => entry.value));
  return (
    <article className="rib-page" data-cloth={traitCloth(card.id)} aria-live="polite">
      <header className="flex items-start justify-between gap-4">
        <span className="rib-mark"><TraitIcon id={card.id} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[clamp(1.8rem,1.4rem+1.4vw,2.6rem)] leading-[1.02] tracking-[-0.02em] text-[var(--talea-text-primary)] [font-family:var(--talea-font-display)]">{card.label}</h3>
          <p className="mt-1.5 text-[15px] text-[var(--talea-text-secondary)]">{card.value > 0 ? card.rankName : 'Noch unentdeckt'}</p>
        </div>
        <p className="shrink-0 text-right">
          <span className="block text-[clamp(2.4rem,1.8rem+1.8vw,3.6rem)] leading-[0.9] tabular-nums text-[var(--rib-ink)] [font-family:var(--talea-font-display)]">{card.value}</span>
          <span className="text-[13.5px] text-[var(--talea-text-secondary)]">{card.value === 1 ? 'Punkt' : 'Punkte'}</span>
        </p>
      </header>

      <div
        className="mt-4 h-2.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--cloth)_18%,transparent)]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={card.progress}
        aria-label={`${card.label}: ${card.progress} Prozent bis zur nächsten Stufe`}
      >
        <span className="self-card-bar block h-full rounded-full bg-[var(--cloth)]" style={{ width: `${Math.max(card.value > 0 ? 4 : 0, card.progress)}%` }} />
      </div>
      {missing > 0 && nextName ? <p className="mt-2 text-[14px] text-[var(--talea-text-secondary)]">Noch {missing} {missing === 1 ? 'Punkt' : 'Punkte'} bis „{nextName}“</p> : null}

      {subcategories.length ? (
        <ul className="mt-6 space-y-2.5" aria-label={`Unterbereiche von ${card.label}`}>
          {subcategories.map((entry) => (
            <li key={entry.name} className="grid grid-cols-[1.6rem_minmax(0,7.5rem)_1fr_auto] items-center gap-2.5 text-[15px] text-[var(--talea-text-primary)]">
              <span aria-hidden className="text-[1.15rem] leading-none">{getSubcategoryIcon(entry.name)}</span>
              <span className="truncate">{formatTraitLabel(`${card.id}.${entry.name}`)}</span>
              <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--cloth)_14%,transparent)]">
                <span className="self-card-bar block h-full rounded-full bg-[color-mix(in_srgb,var(--cloth)_72%,#fff)]" style={{ width: `${(entry.value / topValue) * 100}%` }} />
              </span>
              <span className="tabular-nums [font-family:var(--talea-font-display)]">{Math.round(entry.value)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <h4 className="mt-7 text-[15px] font-bold text-[var(--talea-text-primary)]">{reasons.length ? 'Dafür gab es Punkte' : 'So wächst dieses Band'}</h4>
      {reasons.length ? (
        <ul className="mt-3 space-y-4">
          {reasons.map((reason) => (
            <li key={reason.key} className="grid grid-cols-[3.1rem_1fr] items-start gap-3">
              <span className="text-[1.65rem] leading-none tabular-nums [font-family:var(--talea-font-display)]" style={{ color: reason.change > 0 ? 'var(--rib-ink)' : 'var(--talea-accent-rose)' }}>
                {reason.change > 0 ? '+' : ''}{reason.change}
              </span>
              <span className="min-w-0 text-[15px] leading-snug text-[var(--talea-text-primary)]">
                {reason.label !== card.label ? <span className="font-bold">{reason.label}: </span> : null}
                {reason.text}
                {!reason.text.includes(reason.source) ? <span className="mt-0.5 block text-[14px] text-[var(--talea-text-secondary)]">in „{reason.source}“</span> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[15px] leading-relaxed text-[var(--talea-text-secondary)]">{hint}</p>
      )}
    </article>
  );
};

const STAMP_LIMIT = 12;

/** A goal as a stamp card: one stamp per step, so a child counts the empty places. */
const StampCard: React.FC<{ goal: AvatarQuest }> = ({ goal }) => {
  const done = goal.status === 'completed';
  const left = Math.max(0, goal.target - goal.progress);
  return (
    <li>
      <h3 className="text-[1.15rem] leading-tight text-[var(--talea-text-primary)] [font-family:var(--talea-font-display)]">{germanize(goal.title)}</h3>
      {goal.target <= STAMP_LIMIT ? (
        <span className="mt-3 flex max-w-[12.4rem] flex-wrap gap-1.5" role="img" aria-label={`${goal.progress} von ${goal.target} geschafft`}>
          {Array.from({ length: goal.target }, (_, index) => (
            <span key={index} className="stamp" data-on={index < goal.progress || undefined} style={{ '--i': index } as React.CSSProperties}>
              {index < goal.progress ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> : null}
            </span>
          ))}
        </span>
      ) : (
        <span className="mt-3.5 block h-3 overflow-hidden rounded-full bg-[var(--talea-surface-inset)]" role="img" aria-label={`${goal.progress} von ${goal.target} geschafft`}>
          <span className="self-card-bar block h-full rounded-full bg-[var(--primary)]" style={{ width: `${clamp((goal.progress / goal.target) * 100)}%` }} />
        </span>
      )}
      <p className="mt-2.5 text-[14.5px] leading-snug text-[var(--talea-text-secondary)]">
        {done ? 'Geschafft!' : `Noch ${left} ${goalUnit(goal.id, left)}`}
      </p>
    </li>
  );
};

export default AvatarGrowthDashboard;
