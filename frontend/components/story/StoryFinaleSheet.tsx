import React, { useCallback, useEffect, useState } from 'react';
import { TraitIcon } from '../avatar/TraitIcon';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, BookOpen, Check, Gem, RotateCcw, Star } from 'lucide-react';

import { PaperSheet, TreasureRound } from '@/components/book/PaperSheet';
import { TaleaActionButton } from '@/components/talea/TaleaPastelPrimitives';
import { traitCloth, type RibbonCloth } from '@/components/book/bookCloth';

import { pickRewardSteps } from './finaleSteps';
import type { UnlockedArtifact } from '../gamification/ArtifactCelebrationModal';
import type { TreasureRewardsPayload } from '../gamification/TreasureRewardsOverlay';

/**
 * ONE calm completion experience for a finished story or doku.
 *
 * Before this component the reader fired up to eight competing surfaces at
 * once (two toasts, a growth modal, an artifact modal, a legacy artifact
 * toast, a level-up modal, the treasure overlay and a stack of agent cards).
 * A child cannot parse that. Here everything the completion produced becomes a
 * short sequence of single-idea cards inside one sheet, each advanced by one
 * big button (how many: finaleSteps.ts).
 *
 * Re-reads are silent: the backend reports `alreadyCompleted` and the sheet
 * simply does not open, because nothing was earned a second time. The same
 * goes for a completion that earned nothing (a child without an avatar).
 */

// ---------------------------------------------------------------------------
// Payload (mirror of MarkStoryReadResponse — see backend/story/markRead.ts)
// ---------------------------------------------------------------------------

export interface StoryCompletionResult {
  updatedAvatars?: number;
  alreadyCompleted?: boolean;
  personalityChanges?: Array<{
    avatarName?: string;
    changes?: Array<{ trait: string; change: number; description?: string }>;
  }>;
  unlockedArtifact?: UnlockedArtifact | null;
  treasureRewards?: TreasureRewardsPayload | null;
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

interface GrowthTrait {
  cloth: RibbonCloth;
  id: string;
  label: string;
  change: number;
  reason?: string;
}

type FinaleStep =
  | { kind: 'growth'; avatarName: string; traits: GrowthTrait[] }
  | { kind: 'artifact'; artifact: UnlockedArtifact }
  | { kind: 'crown'; avatarName: string; setName: string; crown: UnlockedArtifact }
  | { kind: 'journey'; avatarName: string; journey: NonNullable<TreasureRewardsPayload['perAvatar'][number]['journey']> }
  | { kind: 'shards'; avatarName: string; balance: number; needed: number; earned: number }
  | { kind: 'outro'; treasureAvatarId?: string };

/**
 * Turns a trait description into something a child can read.
 * The heuristic fallback in markRead writes "+3 Mut durch Geschichte \"X\"",
 * which only restates the number we already show as a badge — strip that part
 * and keep whatever real reason follows. AI-written reasons pass through.
 */
const humanizeReason = (raw?: string): string | undefined => {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  const withoutPoints = text.replace(/^[+-]?\d+\s+\S+\s+/, '').trim();
  const candidate = withoutPoints.length >= 12 ? withoutPoints : text;
  if (candidate.length < 12) return undefined;
  return candidate.charAt(0).toUpperCase() + candidate.slice(1);
};

async function buildGrowthSteps(result: StoryCompletionResult): Promise<FinaleStep[]> {
  const { getTraitLabel, getSubcategoryLabel } = await import('../../constants/traits');

  const steps: FinaleStep[] = [];
  for (const avatarChange of result.personalityChanges || []) {
    const changes = (avatarChange.changes || []).filter(
      (change) => change && typeof change.change === 'number' && change.change !== 0
    );
    if (changes.length === 0) continue;

    // Biggest gains first — a child should see the headline growth, not the
    // alphabetically first one.
    const traits: GrowthTrait[] = [...changes]
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
      .slice(0, 3)
      .map((change) => {
        const isSubcategory = change.trait.includes('.');
        const subcategory = isSubcategory ? change.trait.split('.')[1] : '';
        return {
          cloth: traitCloth(change.trait),
          id: change.trait,
          label: isSubcategory ? getSubcategoryLabel(subcategory, 'de') : getTraitLabel(change.trait, 'de'),
          change: change.change,
          reason: humanizeReason(change.description),
        };
      });

    steps.push({ kind: 'growth', avatarName: avatarChange.avatarName || 'Dein Held', traits });
  }
  return steps;
}

function buildTreasureSteps(result: StoryCompletionResult): FinaleStep[] {
  const steps: FinaleStep[] = [];
  const rewards = result.treasureRewards;

  if (result.unlockedArtifact) {
    steps.push({ kind: 'artifact', artifact: result.unlockedArtifact });
  }

  for (const entry of rewards?.perAvatar || []) {
    if (entry.journey) {
      steps.push({ kind: 'journey', avatarName: entry.avatarName, journey: entry.journey });
    }
  }

  for (const entry of rewards?.perAvatar || []) {
    for (const set of entry.completedSets || []) {
      steps.push({
        kind: 'crown',
        avatarName: entry.avatarName,
        setName: set.setName,
        crown: {
          id: set.crown.id,
          name: set.crown.name,
          description: set.crown.description,
          category: set.crown.category,
          rarity: (set.crown.rarity as UnlockedArtifact['rarity']) || 'legendary',
          emoji: set.crown.emoji,
          imageUrl: set.crown.imageUrl,
        },
      });
    }
  }

  // Fundstücke are the quiet reward — one summary card, never one per avatar.
  const shardEntry = (rewards?.perAvatar || []).find((entry) => entry.shardsEarned > 0);
  if (shardEntry && rewards) {
    steps.push({
      kind: 'shards',
      avatarName: shardEntry.avatarName,
      balance: shardEntry.shardBalance,
      needed: rewards.shardsForChoice,
      earned: shardEntry.shardsEarned,
    });
  }

  return steps;
}

// ---------------------------------------------------------------------------
// Sheet
// ---------------------------------------------------------------------------

interface StoryFinaleSheetProps {
  /** markRead response; null keeps the sheet closed. */
  result: StoryCompletionResult | null;
  storyTitle: string;
  /** A doku only gives knowledge, so its sheet ends with the last card. */
  kind?: 'story' | 'doku';
  onClose: () => void;
  /** Opens the avatar's treasury tab. */
  onOpenTreasury?: (avatarId?: string) => void;
  /** Starts a new adventure. */
  onNextStory?: () => void;
}

const StoryFinaleSheet: React.FC<StoryFinaleSheetProps> = ({
  result,
  storyTitle,
  kind = 'story',
  onClose,
  onOpenTreasury,
  onNextStory,
}) => {
  const [steps, setSteps] = useState<FinaleStep[] | null>(null);
  const [index, setIndex] = useState(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    // A re-read earns nothing, so it gets no celebration at all.
    if (!result || result.alreadyCompleted) {
      setSteps(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const growth = await buildGrowthSteps(result);
      const treasure = buildTreasureSteps(result);
      if (cancelled) return;

      const rewardSteps = pickRewardSteps(growth, treasure);
      if (rewardSteps.length === 0) {
        setSteps(null);
        return;
      }
      const treasureAvatarId =
        (result.treasureRewards?.perAvatar || []).find((entry) => entry.choiceReady)?.avatarId ||
        (result.treasureRewards?.perAvatar || [])[0]?.avatarId;

      setIndex(0);
      setSteps(kind === 'doku' ? rewardSteps : [...rewardSteps, { kind: 'outro', treasureAvatarId }]);
    })();
    return () => {
      cancelled = true;
    };
  }, [result, kind]);

  const step = steps?.[index];
  const isLast = Boolean(steps) && index >= (steps?.length ?? 0) - 1;

  const advance = useCallback(() => {
    setIndex((current) => current + 1);
  }, []);

  const close = useCallback(() => {
    setSteps(null);
    onClose();
  }, [onClose]);

  if (!steps || !step) return null;

  return (
    <PaperSheet open onClose={close} cloth="petrol" title="Geschafft!" subtitle={`Du hast ${kind === 'doku' ? 'die Doku ' : ''}„${storyTitle}“ zu Ende gelesen.`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={index}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 28 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -28 }}
          transition={{ duration: 0.22 }}
          aria-live="polite"
        >
          <StepContent step={step} />
        </motion.div>
      </AnimatePresence>

      <div className="mt-7">
        {step.kind === 'outro' ? (
          <div className="grid grid-cols-2 gap-2.5">
            <TaleaActionButton onClick={() => onOpenTreasury?.(step.treasureAvatarId)} icon={<Gem className="h-5 w-5" aria-hidden />} className="col-span-2 min-h-13 text-[16.5px]">
              Schatzkammer ansehen
            </TaleaActionButton>
            <TaleaActionButton variant="secondary" onClick={onNextStory} icon={<BookOpen className="h-5 w-5" aria-hidden />}>
              Neue Geschichte
            </TaleaActionButton>
            <TaleaActionButton variant="secondary" onClick={close} icon={<Check className="h-5 w-5" aria-hidden />}>
              Fertig
            </TaleaActionButton>
          </div>
        ) : (
          <TaleaActionButton onClick={isLast ? close : advance} className="min-h-13 w-full text-[16.5px]">
            {isLast
              ? <span className="inline-flex items-center gap-2"><Check className="h-5 w-5" aria-hidden /> Fertig</span>
              : <span className="inline-flex items-center gap-2">Weiter <ArrowRight className="h-5 w-5" aria-hidden /></span>}
          </TaleaActionButton>
        )}
        {!isLast ? (
          <div className="mt-3 flex min-h-11 items-center justify-between gap-4">
            <span className="text-[14.5px] tabular-nums">{index + 1} von {steps.length}</span>
            <button type="button" onClick={close} className="min-h-11 rounded-xl px-2 text-[14.5px] font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
              Überspringen
            </button>
          </div>
        ) : null}
      </div>
    </PaperSheet>
  );
};

// ---------------------------------------------------------------------------
// Pages: one idea each, always with a sentence that says WHY it matters
// ---------------------------------------------------------------------------

const StepContent: React.FC<{ step: FinaleStep }> = ({ step }) => {
  switch (step.kind) {
    case 'growth':
      return (
        <div>
          <p className="fin-lead">Das hat {step.avatarName} gelernt</p>
          <ul className="mt-5 space-y-4">
            {step.traits.map((trait, i) => (
              <li key={`${trait.label}-${i}`} className="fin-gain" data-cloth={trait.cloth} style={{ '--i': i } as React.CSSProperties}>
                <span className="fin-gain-band">
                  <TraitIcon id={trait.id} className="h-10 w-10" />
                  <b>{trait.change > 0 ? `+${trait.change}` : trait.change}</b>
                </span>
                <span className="min-w-0 pt-1">
                  <span className="block text-[17px] font-bold text-[var(--talea-text-primary)]">{trait.label}</span>
                  {trait.reason ? <span className="mt-0.5 block">{trait.reason}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      );

    case 'artifact':
      return (
        <div className="text-center">
          <p className="fin-lead">Du hast einen Schatz gefunden</p>
          <TreasureRound imageUrl={step.artifact.imageUrl} emoji={step.artifact.emoji || '💎'} cloth="mustard" />
          <h3 className="text-[1.15rem] font-bold text-[var(--talea-text-primary)]">{step.artifact.name}</h3>
          <p className="mt-1">{step.artifact.description}</p>
          <p className="mt-4 border-t border-[var(--talea-border-soft)] pt-4 text-[14.5px]">
            Er wartet jetzt in deiner Schatzkammer. Nimm ihn beim nächsten Abenteuer mit, dann sammelt er Reisen und wird stärker.
          </p>
        </div>
      );

    case 'journey':
      return (
        <div className="text-center">
          <p className="fin-lead">{step.journey.leveledUp ? 'Dein Schatz ist aufgestiegen' : 'Dein Schatz war dabei'}</p>
          <TreasureRound imageUrl={step.journey.imageUrl} emoji={step.journey.emoji || '🎒'} cloth="moss" />
          <h3 className="text-[1.15rem] font-bold text-[var(--talea-text-primary)]">{step.journey.artifactName}</h3>
          <div className="mt-2 flex items-center justify-center gap-1" aria-label={`Stufe ${step.journey.level}`}>
            {[...Array(Math.max(1, Math.min(5, step.journey.level)))].map((_, i) => (
              <Star key={i} className="h-6 w-6 fill-current text-[#dfa030]" aria-hidden />
            ))}
          </div>
          <p className="mt-2 font-semibold text-[var(--talea-text-primary)]">
            {step.journey.leveledUp ? `Jetzt Stufe ${step.journey.level}!` : `${step.journey.journeys}. Reise mit ${step.avatarName}`}
          </p>
          <p className="mt-1 text-[14.5px]">
            {step.journey.journeysUntilNextLevel
              ? `Noch ${step.journey.journeysUntilNextLevel} ${step.journey.journeysUntilNextLevel === 1 ? 'Reise' : 'Reisen'} bis Stufe ${step.journey.nextLevel}.`
              : 'Höchste Stufe erreicht. Mehr geht nicht!'}
          </p>
        </div>
      );

    case 'crown':
      return (
        <div className="text-center">
          <p className="fin-lead">Set vollendet</p>
          <TreasureRound imageUrl={step.crown.imageUrl} emoji={step.crown.emoji || '👑'} cloth="mustard" />
          <h3 className="text-[1.15rem] font-bold text-[var(--talea-text-primary)]">{step.crown.name}</h3>
          <p className="mt-1">{step.avatarName} hat alle Schätze aus „{step.setName}“ gesammelt. Dafür gibt es diesen Kronen-Schatz.</p>
        </div>
      );

    case 'shards': {
      const have = Math.min(step.needed, step.balance);
      const missing = Math.max(0, step.needed - step.balance);
      return (
        <div className="text-center">
          <p className="fin-lead">{step.earned === 1 ? 'Ein Fundstück' : `${step.earned} Fundstücke`}</p>
          <TreasureRound emoji="💎" cloth="sky" />
          <div className="flex items-center justify-center gap-2.5" role="img" aria-label={`${have} von ${step.needed} Fundstücken`}>
            {[...Array(step.needed)].map((_, i) => (
              <span key={i} className="stamp" data-on={i < have || undefined} style={{ '--i': i } as React.CSSProperties}><Gem className="h-4 w-4" aria-hidden /></span>
            ))}
          </div>
          <p className="mt-4">
            {missing === 0
              ? `${step.avatarName} hat genug gesammelt. Du darfst dir jetzt einen Schatz aussuchen!`
              : `Fundstücke sind Splitter von Schätzen. Sammle ${missing} ${missing === 1 ? 'weiteres' : 'weitere'}, dann darfst du dir in der Schatzkammer einen Schatz aussuchen.`}
          </p>
        </div>
      );
    }

    case 'outro':
      return (
        <div>
          <p className="fin-lead">Und jetzt?</p>
          <p className="mt-2">Alles ist gespeichert. Deine Helden nehmen mit, was sie erlebt haben: in die nächste Geschichte.</p>
        </div>
      );

    default:
      return null;
  }
};

/**
 * Small inline note for a story the child has finished before. It replaces the
 * old "0 Avatare entwickelt" toast: honest, friendly, and free of any reward
 * promise.
 */
export const StoryAlreadyReadNote: React.FC = () => (
  <motion.p
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    className="mx-auto mt-4 flex w-fit max-w-full items-center gap-2.5 rounded-2xl bg-[var(--talea-surface-inset)] px-4 py-2.5 text-[15px] font-medium text-[var(--talea-text-secondary)]"
  >
    <RotateCcw className="h-4 w-4 shrink-0" aria-hidden />
    Diese Geschichte kennst du schon. Schön, dass du sie nochmal gelesen hast!
  </motion.p>
);

export default StoryFinaleSheet;
