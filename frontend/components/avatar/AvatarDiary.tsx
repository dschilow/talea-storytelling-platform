import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  FileText,
  Heart,
  Lightbulb,
  LoaderCircle,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';

import { traitCloth } from '@/components/book/bookCloth';
import ConceptHelp from './ConceptHelp';
import type { AvatarMemory } from '../../types/avatar';
import { formatTraitLabel } from '../../constants/traits';
import { TraitIcon } from './TraitIcon';

type DiaryFilter = 'all' | 'story' | 'doku';

interface AvatarDiaryProps {
  avatarName: string;
  memories: AvatarMemory[];
  loading: boolean;
  error?: string | null;
  deletingId?: string | null;
  canDelete: boolean;
  onDelete: (memoryId: string) => Promise<void>;
  onRetry: () => void;
}

// Entries saved before 24.10.2026 carry a summary cut off after 240 characters,
// often mid-word. Then the full experience text is shortened at a sentence.
const DIARY_TEXT_MAX = 320;
const diaryText = (memory: AvatarMemory): string => {
  const summary = memory.summary?.trim() || '';
  const experience = memory.experience?.trim() || '';
  const summaryWasCut = summary.length > 0 && !/[.!?…"“”)]$/.test(summary) && experience.length > summary.length;
  const text = summaryWasCut || !summary ? experience : summary;
  if (text.length <= DIARY_TEXT_MAX) return text;
  const window = text.slice(0, DIARY_TEXT_MAX);
  const sentenceEnd = Math.max(window.lastIndexOf('. '), window.lastIndexOf('! '), window.lastIndexOf('? '));
  if (sentenceEnd >= DIARY_TEXT_MAX / 2) return window.slice(0, sentenceEnd + 1);
  return `${window.slice(0, Math.max(0, window.lastIndexOf(' '))).replace(/[\s,;:–-]+$/, '')}…`;
};

const sourceMeta = (type?: AvatarMemory['contentType']): { label: string; icon: typeof BookOpen } => {
  if (type === 'doku') return { label: 'Doku', icon: FileText };
  if (type === 'quiz') return { label: 'Quiz', icon: Lightbulb };
  if (type === 'activity') return { label: 'Aktivität', icon: Heart };
  return { label: 'Geschichte', icon: BookOpen };
};
const memoryTierMeta = (tier?: AvatarMemory['memoryTier']) => {
  if (tier === 'core') return { label: 'Bleibt wichtig', explanation: 'Diese Erinnerung gehört zum Langzeitgedächtnis und darf spätere Geschichten prägen.' };
  if (tier === 'episodic') return { label: 'Im Tagebuch', explanation: 'Dieses Erlebnis bleibt als wichtige Episode erhalten.' };
  return { label: 'Gerade erlebt', explanation: 'Diese frische Erinnerung hilft vor allem bei den nächsten Abenteuern.' };
};

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Datum unbekannt';
  return date.toLocaleDateString('de-DE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const AvatarDiary: React.FC<AvatarDiaryProps> = ({
  avatarName,
  memories,
  loading,
  error,
  deletingId,
  canDelete,
  onDelete,
  onRetry,
}) => {
  const [filter, setFilter] = useState<DiaryFilter>('all');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const sorted = [...memories].sort(
      (a, b) =>
        new Date(b.createdAt || b.timestamp || '').getTime() -
        new Date(a.createdAt || a.timestamp || '').getTime()
    );

    if (filter === 'story') return sorted.filter((memory) => !memory.contentType || memory.contentType === 'story');
    if (filter === 'doku') return sorted.filter((memory) => memory.contentType === 'doku');
    return sorted;
  }, [filter, memories]);

  if (loading) {
    return (
      <section className="diary py-16 text-center" aria-busy="true">
        <LoaderCircle className="mx-auto h-7 w-7 animate-spin" style={{ color: 'var(--primary)' }} />
        <p className="mt-3 text-sm" style={{ color: 'var(--talea-text-tertiary)' }}>Tagebuch wird ge&ouml;ffnet &hellip;</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="rounded-2xl bg-[var(--talea-surface-inset)] px-5 py-12 text-center">
        <BookOpen className="mx-auto h-8 w-8" style={{ color: 'var(--talea-text-tertiary)' }} />
        <h2 className="growth-title mt-3">Das Tagebuch konnte nicht geladen werden</h2>
        <p className="mx-auto mt-1 max-w-md text-sm" style={{ color: 'var(--talea-text-tertiary)' }}>{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="talea-key mt-5 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[var(--primary)] px-5 text-[15px] font-bold text-[var(--primary-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
        >
          <RotateCcw className="h-4 w-4" />
          Noch einmal versuchen
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="diary-heading">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex items-start gap-2">
          <h2 id="diary-heading" className="growth-title">Das hat {avatarName} erlebt</h2>
          <ConceptHelp title={`So merkt sich ${avatarName} etwas`} align="left" className="mt-1.5">
            Frische Erlebnisse helfen zuerst bei den nächsten Geschichten. Wichtiges bleibt für immer im Gedächtnis, Kleinigkeiten verblassen.
          </ConceptHelp>
        </div>
        {memories.length > 0 ? (
          <div className="flex gap-2" role="group" aria-label="Tagebuch filtern">
            <FilterButton active={filter === 'all'} onClick={() => setFilter('all')}>Alles</FilterButton>
            <FilterButton active={filter === 'story'} onClick={() => setFilter('story')}>Geschichten</FilterButton>
            <FilterButton active={filter === 'doku'} onClick={() => setFilter('doku')}>Dokus</FilterButton>
          </div>
        ) : null}
      </div>

      <div className="diary mt-7">
        {filtered.length === 0 ? (
          <div className="max-w-md">
            <h3 className="diary-title">{memories.length === 0 ? 'Noch steht hier nichts' : 'Hier passt kein Eintrag'}</h3>
            <p className="diary-text">
              {memories.length === 0
                ? 'Nach der ersten Geschichte oder Doku schreibt sich der erste Eintrag von selbst.'
                : 'Wählt oben etwas anderes aus.'}
            </p>
          </div>
        ) : (
          <ol aria-label="Tagebucheinträge">
            {filtered.map((memory) => {
              const meta = sourceMeta(memory.contentType);
              const SourceIcon = meta.icon;
              const confirming = confirmingId === memory.id;
              const deleting = deletingId === memory.id;
              const tier = memoryTierMeta(memory.memoryTier);
              return (
                <li key={memory.id} className="diary-entry">
                  <article>
                    <span className="diary-mark"><SourceIcon className="h-[1.35rem] w-[1.35rem]" aria-hidden="true" /></span>
                    <p className="diary-date">
                      <time dateTime={memory.createdAt || memory.timestamp}>{formatDate(memory.createdAt || memory.timestamp || '')}</time>
                      <span aria-hidden="true"> · </span>{meta.label}
                      <span aria-hidden="true"> · </span><span title={tier.explanation}>{tier.label}</span>
                    </p>
                    <h3 className="diary-title">{memory.storyTitle}</h3>
                    <p className="diary-text">{diaryText(memory)}</p>
                    {memory.personalityChanges?.length > 0 ? (
                      <ul className="mt-[1.9rem] flex flex-wrap gap-x-3 gap-y-[0.55rem]" aria-label="Dabei gewachsen">
                        {memory.personalityChanges.map((change, index) => (
                          <li key={`${memory.id}-${change.trait}-${index}`} className="diary-gain" data-cloth={traitCloth(change.trait)}>
                            <TraitIcon id={change.trait} className="h-6 w-6" />
                            <b>{change.change >= 0 ? '+' : ''}{change.change}</b> {formatTraitLabel(change.trait)}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {canDelete ? (
                      <div className="mt-3">
                        {confirming ? (
                          <div className="flex flex-wrap items-center gap-2 bg-[var(--talea-surface-primary)] py-1" role="group" aria-label="Löschen bestätigen">
                            <span className="mr-1 max-w-sm text-[14.5px] font-semibold leading-snug text-[var(--talea-text-primary)]">Wirklich löschen? Punkte und Lesestatus bleiben erhalten.</span>
                            <button
                              type="button"
                              onClick={() => setConfirmingId(null)}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--talea-surface-inset)] px-4 text-[14.5px] font-semibold text-[var(--talea-text-primary)]"
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                              Behalten
                            </button>
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={async () => {
                                await onDelete(memory.id);
                                setConfirmingId(null);
                              }}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--talea-danger)] px-4 text-[14.5px] font-semibold text-white disabled:opacity-60"
                            >
                              {deleting ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
                              Löschen
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmingId(memory.id)}
                            className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[14px] text-[var(--talea-text-secondary)] hover:text-[var(--talea-danger)] focus-visible:outline-2 focus-visible:outline-[var(--talea-danger)]"
                            aria-label={`Eintrag „${memory.storyTitle}“ löschen`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                            Löschen
                          </button>
                        )}
                      </div>
                    ) : null}
                  </article>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
};

const FilterButton: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({ active, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`min-h-11 shrink-0 rounded-xl px-4 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${active ? 'bg-[var(--key,var(--primary))] text-[#fff7ec]' : 'bg-[var(--talea-surface-inset)] text-[var(--talea-text-primary)]'}`}
  >
    {children}
  </button>
);

export default AvatarDiary;
