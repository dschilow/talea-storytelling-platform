import React, { useId, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Eye,
  FlaskConical,
  MapPin,
  RotateCcw,
  ShieldAlert,
  Target,
} from 'lucide-react';

import type { DokuActivityItem, DokuExpert, DokuGuess, DokuKeyFact, DokuSection } from '../../../types/doku';
import { cn } from '../../../lib/utils';
import {
  calculateScore,
  normalizeQuestions,
  useQuizResultSubmit,
  type NormalizedQuestion,
  type QuizDokuMetadata,
} from '../../../components/reader/quizModel';

/*
 * Building blocks of the doku reader in the reportage format: the assignment
 * (Leitfrage), the "Rate mal" guess resolved in the finale, station chapters
 * with their expert, wow cards, the experiment, the Zwischen-Check and the
 * "Das hab ich heute gecheckt" checklist. Older dokus without these fields
 * render as plain chapters with the same cards.
 */

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

/* Marks a child would make with a pencil. They draw themselves when the sheet shows. */
export const PencilTick: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 28 26" className={cn('rp-pencil', className)} aria-hidden="true">
    <path pathLength={1} d="M3.5 14.2c2.4 2 4.2 4.6 5.7 8.1C12.8 13.5 17.7 7.2 25 2.6" />
  </svg>
);

const PencilRing: React.FC = () => (
  <svg viewBox="0 0 48 44" className="rp-pencil rp-pencil--ring" aria-hidden="true">
    <path pathLength={1} d="M30.5 4.8C18.4 1.7 5.6 8.3 4.2 20.3 2.9 32.4 14.7 40.6 26 39.9c11.6-.8 19.5-9.2 18-20.2C42.7 9.6 32.5 3.3 20.2 5.5" />
  </svg>
);

const PencilCross: React.FC = () => (
  <svg viewBox="0 0 30 30" className="rp-pencil rp-pencil--cross" aria-hidden="true">
    <path pathLength={1} d="M4.5 5.5C11 11.4 18.2 18.4 25.6 25.7" />
    <path pathLength={1} d="M25 4.2C17.7 10.8 10.6 18.3 4.8 26" />
  </svg>
);

export function splitParagraphs(text: string): string[] {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);
}

/** The sticker already says "Rate mal!"; the question should not repeat it. */
const stripGuessLabel = (question: string) => question.replace(/^\s*rate mal(?: mit)?\s*[:!,–-]\s*/i, '');

/**
 * Old dokus stored facts as plain strings; the backend converts them since
 * 2026-10-17, but offline copies saved earlier still hold them. A fact without
 * text would render as an empty card, so it is left out.
 */
function readableFacts(facts: unknown): DokuKeyFact[] {
  if (!Array.isArray(facts)) return [];
  return facts
    .map((fact) => (typeof fact === 'string' ? { title: '', fact } : (fact as DokuKeyFact | null)))
    .filter((fact): fact is DokuKeyFact => typeof fact?.fact === 'string' && fact.fact.trim().length > 0);
}

export const ReportAssignment: React.FC<{ question: string }> = ({ question }) => (
  <aside className="rp-assignment" aria-label="Die Leitfrage">
    <p className="rp-assignment-kicker">Die Leitfrage</p>
    <p className="rp-assignment-question">{question}</p>
  </aside>
);

export const GuessCard: React.FC<{ guess: DokuGuess; picked: number | null; onPick: (index: number) => void }> = ({
  guess,
  picked,
  onPick,
}) => {
  const questionId = useId();
  return (
    <section className="rp-guess" aria-labelledby={questionId}>
      <span className="rp-sticker" aria-hidden="true">Rate mal!</span>
      <p id={questionId} className="rp-guess-question">{stripGuessLabel(guess.question)}</p>
      <div role="radiogroup" aria-labelledby={questionId} className="rp-guess-options">
        {guess.options.map((option, index) => (
          <button
            key={`${index}-${option}`}
            type="button"
            role="radio"
            aria-checked={picked === index}
            onClick={() => onPick(index)}
            className={cn('rp-guess-opt', picked === index && 'rp-guess-opt--picked')}
          >
            <span className="rp-letter" aria-hidden="true">{LETTERS[index]}{picked === index ? <PencilRing /> : null}</span>
            <span>{option}</span>
          </button>
        ))}
      </div>
      <p className="rp-guess-note" aria-live="polite">
        {picked === null ? 'Wähl deinen Tipp. Auf dem letzten Blatt steht die Lösung.' : 'Dein Tipp steht. Auf dem letzten Blatt steht die Lösung.'}
      </p>
    </section>
  );
};

export const GuessReveal: React.FC<{ guess: DokuGuess; picked: number | null }> = ({ guess, picked }) => {
  const questionId = useId();
  const pickedText = picked === null ? undefined : guess.options[picked];
  const right = picked === guess.answerIndex;
  return (
    <section className="rp-reveal" aria-labelledby={questionId}>
      <p className="rp-kicker">Die Auflösung</p>
      <p id={questionId} className="rp-reveal-question">{stripGuessLabel(guess.question)}</p>
      <p className="rp-reveal-answer">
        <span className="rp-letter" aria-hidden="true">{LETTERS[guess.answerIndex]}<PencilRing /></span>
        {guess.options[guess.answerIndex]}
      </p>
      {guess.reveal && <p className="rp-reveal-text">{guess.reveal}</p>}
      {pickedText !== undefined && (
        <p className={cn('rp-reveal-you', right && 'rp-reveal-you--right')}>
          {right ? 'Du hast richtig getippt!' : `Dein Tipp war „${pickedText}“.`}
        </p>
      )}
    </section>
  );
};

export const RecapChecklist: React.FC<{ points: string[] }> = ({ points }) => {
  const titleId = useId();
  return (
    <section className="rp-recap" aria-labelledby={titleId}>
      <h3 id={titleId} className="rp-recap-title">Das hab ich heute gecheckt</h3>
      <ul className="rp-recap-list">
        {points.map((point, index) => (
          <li key={`${index}-${point}`} style={{ '--at': index } as React.CSSProperties}>
            <span className="rp-box" aria-hidden="true"><PencilTick /></span>
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </section>
  );
};

export const TaviLine: React.FC<{ text: string; label?: string }> = ({ text, label = 'Tavi zum Schluss' }) => (
  <figure className="rp-tavi">
    <span className="rp-tavi-mark" aria-hidden="true">T</span>
    <div className="rp-tavi-body">
      <figcaption className="rp-tavi-name">{label}</figcaption>
      <blockquote className="rp-tavi-bubble">{text}</blockquote>
    </div>
  </figure>
);

export const WowList: React.FC<{ facts: DokuKeyFact[] }> = ({ facts }) => (
  <ul className="rp-wow-list">
    {facts.map((fact, index) => (
      <li key={`${index}-${fact.fact}`} className="rp-wow" data-tone={index % 4}>
        <span className="rp-wow-label">{fact.title || 'Gut zu wissen'}</span>
        <p className="rp-wow-fact">{fact.fact}</p>
        {fact.comparison && <p className="rp-wow-compare">{fact.comparison}</p>}
        {fact.whyItMatters && <p className="rp-wow-note">Warum das zählt: {fact.whyItMatters}</p>}
      </li>
    ))}
  </ul>
);

export const ExperimentCard: React.FC<{ item: DokuActivityItem }> = ({ item }) => {
  const titleId = useId();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const tick = (key: string) => setTicked((before) => {
    const after = new Set(before);
    if (!after.delete(key)) after.add(key);
    return after;
  });
  return (
    <article className="rp-lab" aria-labelledby={titleId}>
      <header className="rp-lab-head">
        <span className="rp-lab-icon" aria-hidden="true">
          <FlaskConical className="h-5 w-5" />
        </span>
        <div>
          <p className="rp-kicker">Probier's selbst</p>
          <h4 id={titleId} className="rp-lab-title">{item.title}</h4>
        </div>
        {item.durationMinutes != null && (
          <span className="rp-chip">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {item.durationMinutes} min
          </span>
        )}
      </header>
      {item.description && <p className="rp-lab-desc">{item.description}</p>}
      {item.materials && item.materials.length > 0 && (
        <ul className="rp-materials" aria-label="Das brauchst du: antippen zum Abhaken">
          {item.materials.map((material, index) => (
            <li key={`${index}-${material}`}>
              <button type="button" className="rp-todo" aria-pressed={ticked.has(`m${index}`)} onClick={() => tick(`m${index}`)}>
                <span className="rp-box" aria-hidden="true">{ticked.has(`m${index}`) ? <PencilTick /> : null}</span>
                {material}
              </button>
            </li>
          ))}
        </ul>
      )}
      {item.steps && item.steps.length > 0 && (
        <ol className="rp-steps">
          {item.steps.map((step, index) => (
            <li key={`${index}-${step}`}>
              <button type="button" className="rp-step" aria-pressed={ticked.has(`s${index}`)} onClick={() => tick(`s${index}`)}>
                <span className="rp-step-no" aria-hidden="true">{index + 1}{ticked.has(`s${index}`) ? <PencilTick /> : null}</span>
                <span>{step}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {item.observe && (
        <div className="rp-observe">
          <Eye className="h-4 w-4" aria-hidden="true" />
          <p>
            <strong>Was passiert?</strong> {item.observe}
          </p>
        </div>
      )}
      {item.safetyNote && (
        <div className="rp-warn" role="note">
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          <p>{item.safetyNote}</p>
        </div>
      )}
    </article>
  );
};

type QuizContext = {
  avatarId?: string;
  dokuTitle?: string;
  dokuId?: string;
  dokuTopic?: string;
  dokuMetadata?: QuizDokuMetadata;
};

/** Zwischen-Check: one question at a time, check, explanation, next. */
export const CheckQuiz: React.FC<{ section: DokuSection } & QuizContext> = ({ section, ...context }) => {
  const labelId = useId();
  const questions = useMemo<NormalizedQuestion[]>(() => {
    const quiz = section.interactive?.quiz;
    if (!quiz?.enabled || !Array.isArray(quiz.questions)) return [];
    return normalizeQuestions(quiz.questions as unknown[]);
  }, [section.interactive?.quiz]);
  const submitResult = useQuizResultSubmit({ sectionTitle: section.title, questions, ...context });

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Array<number | null>>(() => Array(questions.length).fill(null));
  const [checked, setChecked] = useState(false);
  const [finished, setFinished] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (questions.length === 0) return null;

  const total = questions.length;
  const current = questions[index];
  const picked = answers[index] ?? null;
  const isLast = index === total - 1;
  const doneCount = finished ? total : index;
  const { correctAnswers, percentage } = calculateScore(questions, answers);

  const pick = (option: number) => {
    if (checked || finished) return;
    setAnswers((previous) => {
      const next = [...previous];
      next[index] = option;
      return next;
    });
  };

  const goOn = async () => {
    if (!checked || submitting) return;
    if (!isLast) {
      setIndex((value) => value + 1);
      setChecked(false);
      return;
    }
    setFinished(true);
    setSubmitting(true);
    try {
      await submitResult(answers);
    } finally {
      setSubmitting(false);
    }
  };

  const restart = () => {
    setIndex(0);
    setAnswers(Array(total).fill(null));
    setChecked(false);
    setFinished(false);
  };

  const verdict =
    percentage >= 80 ? 'Stark gecheckt!' : percentage >= 50 ? 'Gut dabei, fast alles sitzt.' : 'Kein Problem, beim nächsten Mal sitzt es.';

  return (
    <section className="rp-check" aria-labelledby={labelId}>
      <div className="rp-check-head">
        <p id={labelId} className="rp-check-label">
          <Target className="h-4 w-4" aria-hidden="true" />
          Zwischen-Check
        </p>
        {!finished && (
          <span className="rp-check-count">
            Frage {index + 1} von {total}
          </span>
        )}
      </div>
      <div className="rp-check-bar" aria-hidden="true">
        {questions.map((question, barIndex) => (
          <span
            key={question.id}
            className={cn(barIndex < doneCount && 'is-done', barIndex === index && !finished && 'is-current')}
          />
        ))}
      </div>

      {finished ? (
        <div className="rp-result" aria-live="polite">
          <p className="rp-result-score">{correctAnswers}<small> von {total}</small></p>
          <p className="rp-result-text">
            {verdict}
          </p>
          <button type="button" onClick={restart} className="rp-btn rp-btn--ghost">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Nochmal checken
          </button>
        </div>
      ) : (
        <>
          <p className="rp-check-q">{current.question}</p>
          <div className="rp-check-opts">
            {current.options.map((option, optionIndex) => {
              const isPicked = picked === optionIndex;
              const isRight = checked && optionIndex === current.answerIndex;
              const isWrong = checked && isPicked && !isRight;
              return (
                <button
                  key={`${index}-${optionIndex}`}
                  type="button"
                  onClick={() => pick(optionIndex)}
                  disabled={checked}
                  aria-pressed={isPicked}
                  className={cn(
                    'rp-opt',
                    isPicked && !checked && 'rp-opt--picked',
                    isRight && 'rp-opt--right',
                    isWrong && 'rp-opt--wrong',
                    checked && !isRight && !isWrong && 'rp-opt--dim',
                  )}
                >
                  <span className="rp-letter" aria-hidden="true">
                    {LETTERS[optionIndex]}
                    {isRight ? <PencilRing /> : isWrong ? <PencilCross /> : null}
                  </span>
                  <span>{option}</span>
                </button>
              );
            })}
          </div>
          <div aria-live="polite">
            {checked && (
              <p className="rp-check-explain">
                <strong>{picked === current.answerIndex ? 'Genau!' : `Nicht ganz – richtig ist ${LETTERS[current.answerIndex]}.`}</strong>
                {current.explanation}
              </p>
            )}
          </div>
          <div className="rp-check-actions">
            {checked ? (
              <button type="button" className="rp-btn rp-btn--ink" onClick={goOn} disabled={submitting}>
                {isLast ? 'Check abschließen' : 'Nächste Frage'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button type="button" className="rp-btn rp-btn--ink" onClick={() => setChecked(true)} disabled={picked === null}>
                Antwort prüfen
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
};

// The experts are invented explainers; the badge must not suggest a real interview.
const ExpertBadge: React.FC<{ expert: DokuExpert }> = ({ expert }) => (
  <p className="rp-expert" title="Eine erfundene Figur, die das Thema erklärt. Die Fakten in der Doku sind geprüft.">
    <span className="rp-expert-mark" aria-hidden="true">
      {(expert.name || expert.role).trim().charAt(0).toUpperCase()}
    </span>
    <span className="rp-expert-text">
      <span className="rp-expert-label">Erfundene Erklärfigur</span>
      {[expert.role, expert.name].filter(Boolean).join(' ')}
    </span>
  </p>
);

export const ReportChapter: React.FC<{
  section: DokuSection;
  index: number;
  total: number;
  quiz: QuizContext;
  onOpenImage: (src: string, alt: string) => void;
}> = ({ section, index, total, quiz, onOpenImage }) => {
  const titleId = useId();
  const paragraphs = useMemo(() => splitParagraphs(section.content), [section.content]);
  const [imageFailed, setImageFailed] = useState(false);
  const facts = readableFacts(section.keyFacts);
  const experiments = section.interactive?.activities?.enabled ? section.interactive.activities.items ?? [] : [];
  const imageAlt = `${section.title} – Bild`;

  return (
    <article className="rp-chapter" aria-labelledby={titleId}>
      <header className="rp-chapter-head">
        <p className="rp-kicker-row">
          <span className="rp-hand">{chapterKicker(section, index, total)}</span>
          {section.place && (
            <span className="rp-place">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {section.place}
            </span>
          )}
        </p>
        <h2 id={titleId} className="rp-chapter-title">{section.title}</h2>
      </header>

      <div className="rp-body">
        {section.imageUrl && !imageFailed && (
          <figure className="rp-figure" data-lean={index % 2 ? 'left' : 'right'}>
            <button type="button" className="rp-print" onClick={() => onOpenImage(section.imageUrl!, imageAlt)} aria-label={`${imageAlt} – vergrößern`}>
              <span className="rp-tape rp-tape--a" aria-hidden="true" />
              <span className="rp-tape rp-tape--b" aria-hidden="true" />
              <img src={section.imageUrl} alt="" loading={index < 2 ? 'eager' : 'lazy'} decoding="async" draggable={false} onError={() => setImageFailed(true)} />
            </button>
          </figure>
        )}
        {section.expert && <ExpertBadge expert={section.expert} />}
        {section.miniQuestion && (
          <p className="rp-miniq">
            <span className="rp-visually-hidden">Frage dieses Kapitels: </span>
            <mark>{section.miniQuestion}</mark>
          </p>
        )}
        <div className="rp-prose">
          {paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}
        </div>
      </div>

      {facts.length > 0 && <WowList facts={facts} />}
      {experiments.map((item, itemIndex) => <ExperimentCard key={`${itemIndex}-${item.title}`} item={item} />)}
      <CheckQuiz section={section} {...quiz} />
    </article>
  );
};

/** "Station 2", "Check-Wissen" or, in older dokus, "Kapitel 2 von 5". */
export function chapterKicker(section: DokuSection, index: number, total: number): string {
  if (section.kind === 'wissen') return 'Check-Wissen';
  if (section.kind === 'station' || section.place) return `Station ${index + 1}`;
  return `Kapitel ${index + 1} von ${total}`;
}
