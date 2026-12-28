import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Crown, Footprints, Gem, MapPin, Star } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { useBackend } from '../../hooks/useBackend';
import { PaperSheet, TreasureRound } from '@/components/book/PaperSheet';
import { TaleaActionButton } from '@/components/talea/TaleaPastelPrimitives';
import { cn } from '@/lib/utils';
import ArtifactCelebrationModal, { UnlockedArtifact } from './ArtifactCelebrationModal';

// ---------------------------------------------------------------------------
// Types (mirror backend/story/artifact-treasury-api.ts)
// ---------------------------------------------------------------------------

interface TreasuryArtifactView {
  id: string;
  name: string;
  description: string;
  category: string;
  rarity: string;
  emoji?: string;
  imageUrl?: string;
  storyRole?: string;
  owned: boolean;
  isCrown: boolean;
  level: number;
  journeys: number;
  journeysUntilNextLevel?: number;
  nextLevel?: number;
}

interface TreasurySetView {
  id: string;
  name: string;
  description: string;
  emoji?: string;
  accentColor?: string;
  ownedCount: number;
  totalCount: number;
  crownArtifactId?: string;
  crownOwned: boolean;
  completed: boolean;
  artifacts: TreasuryArtifactView[];
}

interface ShardOfferArtifactView {
  id: string;
  name: string;
  description: string;
  category: string;
  rarity: string;
  emoji?: string;
  imageUrl?: string;
  storyRole?: string;
  setName?: string;
}

interface ShardOfferView {
  offerId: string;
  artifacts: ShardOfferArtifactView[];
  cost: number;
}

interface TreasuryOverview {
  avatarId: string;
  avatarName: string;
  shards: number;
  shardsForChoice: number;
  choiceReady: boolean;
  totalOwned: number;
  ownedInSets?: number;
  totalArtifacts: number;
  sets: TreasurySetView[];
  unsortedArtifacts: TreasuryArtifactView[];
  pendingOffer?: ShardOfferView;
}

interface JournalEntry {
  id: string;
  event: string;
  note?: string;
  storyId?: string;
  storyTitle?: string;
  createdAt: string;
}

interface TreasureMuseumProps {
  avatarId: string;
  avatarName: string;
}

// ---------------------------------------------------------------------------
// Small shared bits
// ---------------------------------------------------------------------------

const RARITY_LABELS: Record<string, string> = {
  common: 'Häufig',
  uncommon: 'Besonders',
  rare: 'Selten',
  legendary: 'Legendär',
};

const EVENT_META: Record<string, { label: string; icon: React.FC<{ className?: string }> }> = {
  found: { label: 'Gefunden', icon: MapPin },
  journey: { label: 'Reise', icon: Footprints },
  levelup: { label: 'Stufenaufstieg', icon: Star },
  set_crown: { label: 'Set-Krönung', icon: Crown },
  shard_choice: { label: 'Aus Fundstücken gewählt', icon: Gem },
};

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
};

const LevelStars: React.FC<{ level: number }> = ({ level }) => (
  <span className="inline-flex items-center gap-0.5" role="img" aria-label={`Stufe ${level}`}>
    {[...Array(Math.max(1, Math.min(5, level)))].map((_, i) => (
      <Star key={i} className="h-4 w-4 fill-current text-[#dfa030]" aria-hidden />
    ))}
  </span>
);

// ---------------------------------------------------------------------------
// Museum
// ---------------------------------------------------------------------------

const TreasureMuseum: React.FC<TreasureMuseumProps> = ({ avatarId, avatarName }) => {
  const backend = useBackend();
  const navigate = useNavigate();

  const [overview, setOverview] = useState<TreasuryOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<TreasuryArtifactView | null>(null);
  const [journal, setJournal] = useState<JournalEntry[] | null>(null);
  const [journalLoading, setJournalLoading] = useState(false);
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [offer, setOffer] = useState<ShardOfferView | null>(null);
  const [offerLoading, setOfferLoading] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  /** Shown one after the other: the chosen treasure first, then the crown it completed. */
  const [celebrations, setCelebrations] = useState<Array<{ artifact: UnlockedArtifact; setName?: string }>>([]);

  const loadOverview = useCallback(async () => {
    try {
      setError(null);
      const data = await backend.story.treasuryOverview({ avatarId });
      setOverview(data as TreasuryOverview);
      if ((data as TreasuryOverview).pendingOffer) {
        setOffer((data as TreasuryOverview).pendingOffer!);
      }
    } catch (err) {
      console.error('[TreasureMuseum] Failed to load treasury overview:', err);
      setError('Die Schatzkammer konnte nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  }, [backend, avatarId]);

  useEffect(() => {
    setLoading(true);
    void loadOverview();
  }, [loadOverview]);

  const openDetail = useCallback(
    async (artifact: TreasuryArtifactView) => {
      if (!artifact.owned) return;
      setSelected(artifact);
      setJournal(null);
      setJournalLoading(true);
      try {
        const result = await backend.story.artifactJournal({ avatarId, artifactId: artifact.id });
        setJournal((result?.entries || []) as JournalEntry[]);
      } catch (err) {
        console.warn('[TreasureMuseum] Journal load failed:', err);
        setJournal([]);
      } finally {
        setJournalLoading(false);
      }
    },
    [backend, avatarId]
  );

  const openChoice = useCallback(async () => {
    setChoiceOpen(true);
    setPickedId(null);
    if (offer) return;
    setOfferLoading(true);
    try {
      const created = await backend.story.createShardOffer({ avatarId });
      setOffer(created as ShardOfferView);
    } catch (err) {
      console.error('[TreasureMuseum] Offer creation failed:', err);
      setChoiceOpen(false);
    } finally {
      setOfferLoading(false);
    }
  }, [backend, avatarId, offer]);

  const redeem = useCallback(async () => {
    if (!offer || !pickedId) return;
    setRedeeming(true);
    try {
      const result = await backend.story.redeemShardOffer({
        avatarId,
        offerId: offer.offerId,
        artifactId: pickedId,
      });
      setChoiceOpen(false);
      setOffer(null);
      setPickedId(null);
      const celebrate = (artifact: ShardOfferArtifactView, fallback: UnlockedArtifact['rarity']): UnlockedArtifact => ({
        id: artifact.id,
        name: artifact.name,
        description: artifact.description,
        category: artifact.category,
        rarity: (artifact.rarity as UnlockedArtifact['rarity']) || fallback,
        emoji: artifact.emoji,
        imageUrl: artifact.imageUrl,
      });
      const artifact = result?.artifact as ShardOfferArtifactView | undefined;
      const completed = (result?.completedSets || []) as Array<{ setName: string; crown: ShardOfferArtifactView }>;
      setCelebrations([
        ...(artifact ? [{ artifact: celebrate(artifact, 'rare') }] : []),
        ...completed.slice(0, 1).map((set) => ({ artifact: celebrate(set.crown, 'legendary'), setName: set.setName })),
      ]);
      await loadOverview();
    } catch (err) {
      console.error('[TreasureMuseum] Redeem failed:', err);
    } finally {
      setRedeeming(false);
    }
  }, [backend, avatarId, offer, pickedId, loadOverview]);

  const shardDots = useMemo(() => {
    const total = overview?.shardsForChoice || 5;
    const filled = Math.min(total, overview?.shards || 0);
    return { total, filled };
  }, [overview]);

  if (loading) {
    return (
      <div className="talea-fade-late py-14 text-center text-[15.5px] text-[var(--talea-text-secondary)]" role="status">
        <span className="leafing" aria-hidden><i /><i /><i /></span>
        <p className="mt-6">Die Schatzkammer wird aufgeschlossen …</p>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="py-12 text-center">
        <p className="text-[15.5px] text-[var(--talea-text-secondary)]">{error || 'Die Schatzkammer ist gerade nicht erreichbar.'}</p>
        <TaleaActionButton onClick={() => { setLoading(true); void loadOverview(); }} className="mt-5">Nochmal versuchen</TaleaActionButton>
      </div>
    );
  }

  const missingShards = Math.max(0, shardDots.total - shardDots.filled);

  return (
    <div className="space-y-14">
      <section className="grid items-end gap-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-12">
        <div>
          <h2 className="growth-title">{overview.totalOwned === 0 ? 'Hier ist noch alles leer' : overview.totalOwned === 1 ? 'Ein Schatz gefunden' : `${overview.totalOwned} Schätze gefunden`}</h2>
          <p className="mt-3 max-w-xl text-[16.5px] leading-relaxed text-[var(--talea-text-secondary)]">
            {overview.totalOwned === 0
              ? `${avatarName} findet Schätze in Geschichten. Lest eine zu Ende, dann füllt sich das erste Fach.`
              : `${avatarName} findet Schätze in Geschichten. Ist ein Kasten voll, gibt es den Kronen-Schatz dazu.`}
          </p>
        </div>
        <div className="trove-shards">
          <div className="flex items-center gap-2" role="img" aria-label={`${shardDots.filled} von ${shardDots.total} Fundstücken`}>
            {[...Array(shardDots.total)].map((_, i) => (
              <span key={i} className="stamp" data-on={i < shardDots.filled || undefined} style={{ '--i': i } as React.CSSProperties}><Gem className="h-4 w-4" aria-hidden /></span>
            ))}
          </div>
          <p className="text-[15px] leading-snug text-[var(--talea-text-secondary)]">
            {overview.choiceReady ? 'Genug Fundstücke gesammelt. Du darfst dir einen Schatz aussuchen!' : `Noch ${missingShards} ${missingShards === 1 ? 'Fundstück' : 'Fundstücke'}, dann darfst du dir einen Schatz aussuchen.`}
          </p>
          {overview.choiceReady ? (
            <TaleaActionButton onClick={() => void openChoice()} icon={<Gem className="h-5 w-5" aria-hidden />} className="min-h-12 w-fit text-[16px]">Schatz aussuchen</TaleaActionButton>
          ) : null}
        </div>
      </section>

      {overview.sets.map((set) => {
        const crown = set.artifacts.find((a) => a.isCrown);
        const missing = set.totalCount - set.ownedCount;
        return (
          <section key={set.id} aria-label={`Schätze im Set ${set.name}`}>
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
              <div className="min-w-0">
                <h3 className="text-[1.55rem] leading-tight tracking-[-0.018em] text-[var(--talea-text-primary)] [font-family:var(--talea-font-display)]">{set.name}</h3>
                <p className="mt-1 text-[15px] text-[var(--talea-text-secondary)]">{set.description}</p>
              </div>
              <p className="text-[15px] font-semibold text-[var(--talea-text-primary)]">{set.ownedCount} von {set.totalCount}</p>
            </div>
            <ul className="trove mt-5">
              {set.artifacts.map((artifact) => (
                <li key={artifact.id} className={cn('trove-cell', artifact.isCrown && 'trove-crown')} data-cloth={artifact.isCrown ? 'mustard' : undefined}>
                  <TroveItem artifact={artifact} onOpen={() => void openDetail(artifact)} />
                </li>
              ))}
            </ul>
            {crown && !crown.owned ? (
              <p className="mt-3 flex items-center gap-2 text-[15px] text-[var(--talea-text-secondary)]">
                <Crown className="h-5 w-5 shrink-0 text-[#a86f10] dark:text-[#eab95a]" aria-hidden />
                Noch {missing} {missing === 1 ? 'Schatz' : 'Schätze'} bis „{crown.name}“
              </p>
            ) : null}
          </section>
        );
      })}

      {overview.unsortedArtifacts.length > 0 ? (
        <section aria-label="Weitere Schätze">
          <h3 className="text-[1.55rem] leading-tight tracking-[-0.018em] text-[var(--talea-text-primary)] [font-family:var(--talea-font-display)]">Weitere Schätze</h3>
          <p className="mt-1 text-[15px] text-[var(--talea-text-secondary)]">Aus früheren Abenteuern, sie gehören zu keinem Kasten.</p>
          <ul className="trove mt-5">
            {overview.unsortedArtifacts.map((artifact) => (
              <li key={artifact.id} className="trove-cell"><TroveItem artifact={{ ...artifact, owned: true }} onOpen={() => void openDetail({ ...artifact, owned: true })} /></li>
            ))}
          </ul>
        </section>
      ) : null}

      {selected ? (
        <PaperSheet
          open
          onClose={() => setSelected(null)}
          cloth="mustard"
          title={selected.name}
          subtitle={`${selected.isCrown ? 'Kronen-Schatz · ' : ''}${RARITY_LABELS[selected.rarity] || selected.rarity}`}
        >
          <TreasureRound imageUrl={selected.imageUrl} emoji={selected.emoji || '❔'} cloth="mustard" size="sm" />
          <p>{selected.description}</p>
          {selected.storyRole ? (
            <div className="mt-5">
              <p className="text-[16px] font-bold text-[var(--talea-text-primary)]">So wirkt er in Geschichten</p>
              <p className="mt-1">{selected.storyRole}</p>
            </div>
          ) : null}
          <div className="mt-5">
            <p className="flex items-center gap-2.5 text-[16px] font-bold text-[var(--talea-text-primary)]">Stufe {selected.level} <LevelStars level={selected.level} /></p>
            <p className="mt-1">
              {selected.journeys} {selected.journeys === 1 ? 'Reise' : 'Reisen'} bisher.{' '}
              {selected.journeysUntilNextLevel
                ? `Noch ${selected.journeysUntilNextLevel} ${selected.journeysUntilNextLevel === 1 ? 'Reise' : 'Reisen'} bis Stufe ${selected.nextLevel}.`
                : 'Das ist die höchste Stufe.'}
            </p>
          </div>
          <TaleaActionButton
            onClick={() => navigate(`/story?bringArtifact=${encodeURIComponent(selected.id)}&bringAvatar=${encodeURIComponent(avatarId)}`)}
            icon={<BookOpen className="h-5 w-5" aria-hidden />}
            className="mt-6 min-h-13 w-full text-[16.5px]"
          >
            In eine neue Geschichte mitnehmen
          </TaleaActionButton>
          <div className="mt-7">
            <p className="text-[16px] font-bold text-[var(--talea-text-primary)]">Reisetagebuch</p>
            {journalLoading ? (
              <p className="mt-1">Wird aufgeschlagen …</p>
            ) : journal && journal.length > 0 ? (
              <ul className="mt-2">
                {journal.map((entry) => {
                  const meta = EVENT_META[entry.event] || EVENT_META.found;
                  const Icon = meta.icon;
                  return (
                    <li key={entry.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-2.5 border-t border-[var(--talea-border-light)] py-3 first:border-t-0">
                      <Icon className="mt-0.5 h-5 w-5 text-[#a86f10] dark:text-[#eab95a]" aria-hidden />
                      <span className="min-w-0">
                        <span className="block font-semibold text-[var(--talea-text-primary)]">{meta.label}{entry.storyTitle ? ` in „${entry.storyTitle}“` : ''}</span>
                        {entry.note ? <span className="block">{entry.note}</span> : null}
                        <span className="block text-[14px]">{formatDate(entry.createdAt)}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-1">Noch keine Einträge. Nehmt den Schatz in eine Geschichte mit!</p>
            )}
          </div>
        </PaperSheet>
      ) : null}

      <PaperSheet
        open={choiceOpen}
        onClose={() => setChoiceOpen(false)}
        cloth="mustard"
        wide
        busy={redeeming}
        title="Such dir einen Schatz aus"
        subtitle="Einer von diesen dreien zieht in deine Schatzkammer ein."
      >
        {offerLoading || !offer ? (
          <div className="py-10"><span className="leafing" aria-hidden><i /><i /><i /></span></div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {offer.artifacts.map((artifact) => (
              <button key={artifact.id} type="button" onClick={() => setPickedId(artifact.id)} className="trove-pick" aria-pressed={pickedId === artifact.id}>
                <span className="trove-pick-picture">
                  {artifact.imageUrl ? <img src={artifact.imageUrl} alt="" /> : <span className="text-5xl" aria-hidden>{artifact.emoji || '🎁'}</span>}
                </span>
                <span className="min-w-0">
                  <span className="block text-[16px] font-bold leading-snug text-[var(--talea-text-primary)]">{artifact.name}</span>
                  <span className="block text-[14px]">{[RARITY_LABELS[artifact.rarity] || artifact.rarity, artifact.setName].filter(Boolean).join(' · ')}</span>
                  <span className="mt-1 line-clamp-3 text-[14.5px] leading-snug">{artifact.description}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-6 grid gap-2.5 sm:grid-cols-[auto_minmax(0,1fr)]">
          <TaleaActionButton disabled={!pickedId || redeeming} onClick={() => void redeem()} className="min-h-13 text-[16.5px] sm:order-2">
            {redeeming ? 'Wird geholt …' : `Diesen Schatz nehmen (${offer?.cost ?? 5} Fundstücke)`}
          </TaleaActionButton>
          <TaleaActionButton variant="secondary" disabled={redeeming} onClick={() => setChoiceOpen(false)} className="min-h-13">Später entscheiden</TaleaActionButton>
        </div>
      </PaperSheet>

      <ArtifactCelebrationModal
        key={celebrations[0]?.artifact.id}
        artifact={celebrations[0]?.artifact ?? null}
        isVisible={celebrations.length > 0}
        onClose={() => setCelebrations((queue) => queue.slice(1))}
        setName={celebrations[0]?.setName}
      />
    </div>
  );
};

/** One compartment of the case: the treasure, or the dent it will lie in one day. */
const TroveItem: React.FC<{ artifact: TreasuryArtifactView; onOpen: () => void }> = ({ artifact, onOpen }) => (
  <button
    type="button"
    onClick={onOpen}
    disabled={!artifact.owned}
    className="trove-item"
    aria-label={artifact.owned ? `${artifact.name} ansehen` : `${artifact.name}, noch nicht gefunden`}
  >
    <span className="trove-thing">
      {artifact.owned && artifact.imageUrl ? <img src={artifact.imageUrl} alt="" loading="lazy" /> : <span aria-hidden>{artifact.emoji || '❔'}</span>}
    </span>
    <span className="trove-label">
      {artifact.isCrown ? <Crown className="h-4 w-4 shrink-0" aria-hidden /> : null}
      <span className="min-w-0">{artifact.name}</span>
    </span>
    {artifact.owned && artifact.level > 1 ? <LevelStars level={artifact.level} /> : null}
  </button>
);

export default TreasureMuseum;
