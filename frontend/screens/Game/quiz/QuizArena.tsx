import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import confetti from "canvas-confetti";
import { ArrowLeft, ArrowRight, Play, RotateCcw } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { cn } from "@/lib/utils";
import { useBackend } from "@/hooks/useBackend";
import type { Doku } from "@/types/doku";
import { emitMapProgress } from "../../Journey/TaleaLearningPathProgressStore";
import { director } from "../alibi/audio";
import { GameIcon } from "../alibi/ui/primitives";
import { GameTray } from "../GameTray";
import { MAX_DOKUS_TO_SCAN, MAX_QUESTIONS_IN_DECK, extractCardsFromSections, matchesFilter, shuffle, type DeckFilter, type QuizCard } from "./quizDeck";

const CATEGORIES: { id: DeckFilter["perspective"]; label: string; img: string }[] = [
  { id: "all", label: "Alles", img: "/game/quiz/all.webp" },
  { id: "science", label: "Wissenschaft", img: "/game/quiz/science.webp" },
  { id: "history", label: "Geschichte", img: "/game/quiz/history.webp" },
  { id: "technology", label: "Technik", img: "/game/quiz/technology.webp" },
  { id: "nature", label: "Natur", img: "/game/quiz/nature.webp" },
  { id: "culture", label: "Kultur", img: "/game/quiz/culture.webp" },
];
const AGES: { id: DeckFilter["ageGroup"]; label: string }[] = [
  { id: "all", label: "Jedes Alter" },
  { id: "3-5", label: "3–5" },
  { id: "6-8", label: "6–8" },
  { id: "9-12", label: "9–12" },
  { id: "13+", label: "13+" },
];
const DEPTHS: { id: DeckFilter["depth"]; label: string }[] = [
  { id: "all", label: "Alle Stufen" },
  { id: "basic", label: "Basis" },
  { id: "standard", label: "Standard" },
  { id: "deep", label: "Experte" },
];
const ANSWER_STYLES = [
  { bg: "#b3402a", glyph: "▲" },
  { bg: "#23607c", glyph: "◆" },
  { bg: "#8f620d", glyph: "●" },
  { bg: "#4f6426", glyph: "■" },
  { bg: "#8a2f45", glyph: "★" },
  { bg: "#1c6b60", glyph: "✚" },
];
const LETTERS = "ABCDEF";

type Phase = "lobby" | "loading" | "play" | "result" | "review";

const AnimatedNumber: React.FC<{ value: number; className?: string }> = ({ value, className }) => {
  const mv = useMotionValue(0);
  const rounded = useTransform(mv, (v) => Math.round(v).toLocaleString("de-DE"));
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.8, ease: [0.22, 1, 0.36, 1] });
    return () => c.stop();
  }, [mv, value]);
  return <motion.span className={className}>{rounded}</motion.span>;
};

const Chip: React.FC<{ group: string; on: boolean; onClick: () => void; children: React.ReactNode }> = ({ group, on, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={on}
    className={cn("relative min-h-11 rounded-full px-4 py-2 text-[15px] font-bold transition-colors", on ? "text-[#3e281f]" : "bg-black/20 text-[#fff8ea] hover:bg-black/30")}
  >
    {on ? <motion.span layoutId={`chip-${group}`} className="absolute inset-0 rounded-full bg-[#fffaf0]" transition={{ type: "spring", stiffness: 420, damping: 32 }} /> : null}
    <span className="relative">{children}</span>
  </button>
);

export const QuizArena: React.FC = () => {
  const backend = useBackend();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const mapAvatarId = searchParams.get("mapAvatarId");

  const [filters, setFilters] = useState<DeckFilter>({ query: searchParams.get("tags") ?? "", ageGroup: "all", depth: "all", perspective: "all" });
  const [publicDokus, setPublicDokus] = useState<Doku[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("lobby");
  const [deck, setDeck] = useState<QuizCard[]>([]);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [gain, setGain] = useState(0);

  const filtered = useMemo(() => publicDokus.filter((d) => matchesFilter(d, filters)), [filters, publicDokus]);
  /** Wie viele Dokus je Kategorie zu den übrigen Filtern passen (für die Kacheln) */
  const perCategory = useMemo(() => {
    const out: Record<string, number> = {};
    CATEGORIES.forEach((c) => (out[c.id] = publicDokus.filter((d) => matchesFilter(d, { ...filters, perspective: c.id })).length));
    return out;
  }, [filters, publicDokus]);
  const card = deck[idx];
  const picked = card ? answers[card.id] : undefined;
  const answered = picked !== undefined;
  const correctCount = useMemo(() => deck.reduce((n, c) => (answers[c.id] === c.answerIndex ? n + 1 : n), 0), [answers, deck]);

  const topRef = useRef<HTMLDivElement>(null);
  const verdictRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const behavior = reducedMotion ? "auto" : "smooth";
  // A new question starts at its top; after an answer "Weiter" comes into view above the tab bar.
  useEffect(() => {
    const top = topRef.current?.getBoundingClientRect().top ?? 0;
    if (phase !== "lobby" && top < 0) topRef.current?.scrollIntoView({ behavior, block: "start" });
  }, [behavior, idx, phase]);
  useEffect(() => {
    if (answered) verdictRef.current?.scrollIntoView({ behavior, block: "nearest" });
  }, [answered, behavior]);

  const loadPublicDokus = useCallback(async () => {
    setListLoading(true);
    setError(null);
    try {
      const result = await backend.doku.listPublicDokus({ limit: 120, offset: 0 });
      const next = (result.dokus as unknown as Doku[]) ?? [];
      setPublicDokus(next);
      return next;
    } catch (e) {
      console.error(e);
      setError("Die Community-Dokus konnten nicht geladen werden.");
      return [] as Doku[];
    } finally {
      setListLoading(false);
    }
  }, [backend]);

  useEffect(() => {
    void loadPublicDokus();
  }, [loadPublicDokus]);

  const buildDeck = async () => {
    director.ctx();
    setPhase("loading");
    setError(null);
    try {
      let source = publicDokus.length ? publicDokus : await loadPublicDokus();
      if (!source.length) throw new Error("Die Community-Dokus konnten nicht geladen werden.");
      const active = filters.query.trim() || filters.ageGroup !== "all" || filters.depth !== "all" || filters.perspective !== "all";
      const matching = source.filter((d) => matchesFilter(d, filters));
      source = (active ? matching : matching.length ? matching : source).slice(0, MAX_DOKUS_TO_SCAN);
      if (!source.length) throw new Error("Zu dieser Auswahl gibt es noch keine Dokus. Probiere eine andere Kategorie.");
      const collected: QuizCard[] = [];
      for (const d of shuffle(source)) {
        if (collected.length >= MAX_QUESTIONS_IN_DECK * 2) break;
        try {
          const full = (await backend.doku.getDoku({ id: d.id })) as unknown as Doku;
          collected.push(...extractCardsFromSections(full));
        } catch (e) {
          console.error("Doku für das Quiz nicht geladen", d.id, e);
        }
      }
      const next = shuffle(collected).slice(0, MAX_QUESTIONS_IN_DECK);
      if (!next.length) throw new Error("In diesen Dokus stecken noch keine Quizfragen. Probiere eine andere Auswahl.");
      setDeck(next);
      setAnswers({});
      setIdx(0);
      setScore(0);
      setStreak(0);
      setBestStreak(0);
      setPhase("play");
      director.sfx("sparkle");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Das Quiz konnte nicht erstellt werden.");
      setPhase("lobby");
    }
  };

  const choose = (option: number) => {
    if (!card || answered) return;
    setAnswers((prev) => ({ ...prev, [card.id]: option }));
    if (option === card.answerIndex) {
      const nextStreak = streak + 1, points = 100 + (nextStreak - 1) * 25;
      setStreak(nextStreak);
      setBestStreak((b) => Math.max(b, nextStreak));
      setScore((s) => s + points);
      setGain(points);
      director.sfx("chime");
      void confetti({ particleCount: 36, spread: 60, startVelocity: 28, origin: { y: 0.7 }, colors: ["#a9c56c", "#efb53f", "#fffaf0"], scalar: 0.8, zIndex: 50 });
    } else {
      setStreak(0);
      setGain(0);
      director.sfx("boo");
    }
  };

  const next = () => {
    if (idx < deck.length - 1) {
      setIdx((i) => i + 1);
      director.sfx("swoosh");
      return;
    }
    setPhase("result");
    director.sfx("fanfare");
    emitMapProgress({ avatarId: mapAvatarId, source: "quiz", quizId: `community-${deck.length}`, correctCount, totalCount: deck.length });
    if (correctCount / deck.length >= 0.5) {
      const end = Date.now() + 900;
      const frame = () => {
        void confetti({ particleCount: 5, angle: 60, spread: 55, origin: { x: 0 }, colors: ["#efb53f", "#b3402a", "#a9c56c"], zIndex: 50 });
        void confetti({ particleCount: 5, angle: 120, spread: 55, origin: { x: 1 }, colors: ["#efb53f", "#6fb0b8", "#e58b7a"], zIndex: 50 });
        if (Date.now() < end) requestAnimationFrame(frame);
      };
      frame();
    }
  };

  const ratio = deck.length ? correctCount / deck.length : 0;
  const trophy = ratio >= 0.8 ? "gold" : ratio >= 0.5 ? "silver" : "bronze";
  const verdict = ratio >= 0.8 ? "Wissens-Champion!" : ratio >= 0.5 ? "Stark gemacht!" : "Gut geübt!";

  return (
    <GameTray cloth="petrol">
      <div ref={topRef} className="scroll-mt-20" />
      <AnimatePresence mode="wait">
        {phase === "lobby" ? (
          <motion.div key="lobby" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.3 }}>
            <div className="relative flex items-end justify-between gap-4 px-5 pt-6 md:px-9 md:pt-8">
              <div className="min-w-0 pb-5 md:pb-8">
                <h2 className="game-title">Wie viel weißt du?</h2>
                <p className="mt-2 max-w-md text-[16px] leading-snug">{MAX_QUESTIONS_IN_DECK} Fragen aus den Dokus. Jede richtige Antwort bringt Punkte, Serien bringen noch mehr.</p>
              </div>
              <motion.img
                src="/game/tavi/quizmaster.webp"
                alt=""
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 160, damping: 16, delay: 0.15 }}
                className="h-[130px] w-auto shrink-0 self-end drop-shadow-[0_10px_12px_rgba(0,0,0,0.4)] sm:h-[180px]"
              />
            </div>

            <div className="flex flex-col gap-6 border-t border-white/15 p-5 md:p-9 md:pt-7">
              <div>
                <p className="mb-3 text-[16px] font-semibold">Wovon sollen die Fragen handeln?</p>
                <div className="grid grid-cols-3 gap-3 md:grid-cols-6 md:gap-4">
                  {CATEGORIES.map((c) => {
                    const on = filters.perspective === c.id, n = perCategory[c.id] ?? 0, empty = !listLoading && publicDokus.length > 0 && n === 0;
                    return (
                      <motion.button
                        key={c.id}
                        type="button"
                        data-cat={c.id}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setFilters((f) => ({ ...f, perspective: c.id }))}
                        aria-pressed={on}
                        data-empty={empty ? "" : undefined}
                        className="game-card"
                      >
                        <img src={c.img} alt="" />
                        <span>{c.label}</span>
                        {!listLoading && publicDokus.length ? (
                          <i>{n}</i>
                        ) : null}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {AGES.map((a) => (
                    <Chip key={a.id} group="age" on={filters.ageGroup === a.id} onClick={() => setFilters((f) => ({ ...f, ageGroup: a.id }))}>
                      {a.label}
                    </Chip>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DEPTHS.map((d) => (
                    <Chip key={d.id} group="depth" on={filters.depth === d.id} onClick={() => setFilters((f) => ({ ...f, depth: d.id }))}>
                      {d.label}
                    </Chip>
                  ))}
                </div>
              </div>
              <label className="relative block">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"><GameIcon name="search" size={22} /></span>
                <input
                  type="text"
                  value={filters.query}
                  onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
                  placeholder="Thema suchen, zum Beispiel Weltraum"
                  className="h-13 w-full rounded-2xl bg-[#fffaf0] pl-12 pr-4 text-[16px] text-[#3e281f] outline-none placeholder:text-[#6f5a4c] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#fff8ea]"
                />
              </label>
              {error ? <div className="rounded-xl bg-[#fffaf0] px-4 py-3 text-[15.5px] font-semibold text-[#8a2d18]">{error}</div> : null}
              <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-center md:justify-between">
                <p className="text-[15px]">{listLoading ? "Dokus werden geladen …" : `${filtered.length} ${filtered.length === 1 ? "Doku passt" : "Dokus passen"} zu deiner Auswahl`}</p>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => void buildDeck()}
                  disabled={listLoading}
                  className="game-key"
                >
                  <Play className="h-5 w-5" fill="currentColor" aria-hidden />
                  Quiz starten
                </motion.button>
              </div>
            </div>
          </motion.div>
        ) : null}

        {phase === "loading" ? (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex min-h-[460px] flex-col items-center justify-center gap-6 p-8">
            <div className="relative h-40 w-32">
              {[0, 1, 2].map((k) => (
                <motion.div
                  key={k}
                  className="absolute inset-0 rounded-xl border-4 border-[#fffaf0]"
                  style={{ background: ANSWER_STYLES[k].bg }}
                  animate={{ rotate: [-14 + k * 14, 14 - k * 10, -14 + k * 14], x: [-20 + k * 20, 20 - k * 20, -20 + k * 20] }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut", delay: k * 0.12 }}
                />
              ))}
            </div>
            <p className="game-title !text-[1.8rem]">Fragen werden gemischt …</p>
          </motion.div>
        ) : null}

        {phase === "play" && card ? (
          <motion.div key="play" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-5 p-4 md:p-7">
            <div className="flex items-center justify-between gap-3">
              <span className="rounded-full bg-black/20 px-4 py-2 text-[15px] font-bold">
                Frage {idx + 1} / {deck.length}
              </span>
              <div className="flex items-center gap-2">
                <AnimatePresence>
                  {streak >= 2 ? (
                    <motion.span key="streak" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} className="flex items-center gap-1 rounded-full bg-[#fffaf0] py-1 pl-1 pr-3 text-[15px] font-bold text-[#8a3a16]">
                      <img src="/game/quiz/streak.webp" alt="" className="h-7 w-7 rounded-full object-cover" />
                      {streak}er-Serie
                    </motion.span>
                  ) : null}
                </AnimatePresence>
                <span className="flex items-center gap-1.5 rounded-full bg-black/20 px-4 py-2 text-[16px] font-bold text-[#ffe08a]">
                  <GameIcon name="star" size={22} /> <AnimatedNumber value={score} />
                </span>
              </div>
            </div>
            <div className="flex gap-1">
              {deck.map((c, k) => {
                const a = answers[c.id];
                const color = a === undefined ? (k === idx ? "#ffffff" : "rgba(255,255,255,0.16)") : a === c.answerIndex ? "#a9c56c" : "#f0917f";
                return <motion.span key={c.id} className="h-2 flex-1 rounded-full" animate={{ backgroundColor: color, opacity: k === idx ? 1 : 0.9 }} />;
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.div key={card.id} initial={{ opacity: 0, x: 60, rotate: 2 }} animate={{ opacity: 1, x: 0, rotate: 0 }} exit={{ opacity: 0, x: -60, rotate: -2 }} transition={{ type: "spring", stiffness: 240, damping: 26 }} className="flex flex-col gap-4">
                <div className="relative overflow-hidden game-question">
                  {card.coverImageUrl ? <img src={card.coverImageUrl} alt="" className="pointer-events-none absolute -right-6 -top-6 hidden h-36 w-36 rotate-6 rounded-[26px] object-cover opacity-20 md:block" /> : null}
                  <div className="relative flex flex-wrap items-center gap-2 text-[14px] font-bold">
                    <span className="rounded-full bg-[#dcebec] px-3 py-1 text-[#1b4d5c]">{card.dokuTopic}</span>
                    <span className="text-[#6f5a4c]">{card.sectionTitle}</span>
                  </div>
                  <h3 className="relative mt-3 text-balance text-[clamp(1.5rem,1.1rem+2vw,2.2rem)] leading-[1.12] [font-family:var(--talea-font-display)]">{card.question}</h3>
                </div>

                <div className={cn("grid gap-2.5", card.options.length > 2 ? "md:grid-cols-2" : "")}>
                  {card.options.map((option, n) => {
                    const st = ANSWER_STYLES[n % ANSWER_STYLES.length];
                    const isRight = n === card.answerIndex, isPicked = picked === n;
                    const state = !answered ? "idle" : isRight ? "right" : isPicked ? "wrong" : "fade";
                    return (
                      <motion.button
                        key={n}
                        type="button"
                        onClick={() => choose(n)}
                        disabled={answered}
                        initial={{ opacity: 0, y: 18 }}
                        animate={
                          state === "wrong"
                            ? { opacity: 1, y: 0, x: [0, -10, 10, -6, 6, 0] }
                            : state === "right"
                              ? { opacity: 1, y: 0, scale: [1, 1.04, 1] }
                              : { opacity: state === "fade" ? 0.35 : 1, y: 0 }
                        }
                        transition={{ duration: state === "idle" ? 0.3 : 0.5, delay: state === "idle" ? n * 0.06 : 0 }}
                        whileTap={answered ? undefined : { scale: 0.97 }}
                        className={cn("relative flex min-h-[68px] items-center gap-3 rounded-2xl px-3 py-3 text-left text-[17px] font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_4px_0_0_rgba(0,0,0,0.3)] disabled:cursor-default", state === "right" && "ring-4 ring-white", state === "wrong" && "ring-4 ring-[#ffd2d8]")}
                        style={{ background: st.bg }}
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/20 text-[17px]">
                          {st.glyph}
                          <span className="sr-only">{LETTERS[n]}</span>
                        </span>
                        <span className="min-w-0 flex-1 leading-snug ">{option}</span>
                        {state === "right" ? <span className="text-[22px]">✓</span> : state === "wrong" ? <span className="text-[22px]">✕</span> : null}
                      </motion.button>
                    );
                  })}
                </div>

                <AnimatePresence>
                  {answered ? (
                    <motion.div ref={verdictRef} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex scroll-mb-28 flex-col gap-3 rounded-2xl bg-black/20 p-4 md:flex-row md:items-center md:justify-between">
                      <div className="min-w-0">
                        <p className={cn("text-[1.5rem] [font-family:var(--talea-font-display)]", picked === card.answerIndex ? "text-[#d3e8a0]" : "text-[#ffc9ba]")}>
                          {picked === card.answerIndex ? `Richtig! +${gain}` : "Knapp daneben."}
                        </p>
                        {card.explanation ? <p className="mt-1 text-[16px] leading-normal">{card.explanation}</p> : null}
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button type="button" onClick={() => navigate(`/doku-reader/${card.dokuId}`)} className="game-key game-key--quiet">
                          <GameIcon name="book2" size={22} /> Quelle
                        </button>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={next}
                          className="game-key"
                        >
                          {idx < deck.length - 1 ? "Weiter" : "Ergebnis"} <ArrowRight className="h-5 w-5" aria-hidden />
                        </motion.button>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        ) : null}

        {phase === "result" ? (
          <motion.div key="result" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-5 p-6 text-center md:p-10">
            <div className="relative h-44 w-44">
              <span className="quiz-burst rounded-full opacity-60" />
              <motion.img
                src={`/game/quiz/trophy-${trophy}.webp`}
                alt=""
                initial={{ scale: 0.3, rotate: -20, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 200, damping: 12 }}
                className="relative h-full w-full rounded-full object-cover shadow-[0_14px_24px_-8px_rgba(0,0,0,0.6)]"
              />
            </div>
            <h2 className="game-title">{verdict}</h2>
            <p className="text-[16.5px]">
              {correctCount} von {deck.length} Fragen richtig
            </p>
            <div className="grid w-full max-w-[520px] grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-black/20 p-3">
                <p className="text-[14px] font-semibold">Punkte</p>
                <AnimatedNumber value={score} className="text-[1.8rem] text-[#ffe08a] [font-family:var(--talea-font-display)]" />
              </div>
              <div className="rounded-xl bg-black/20 p-3">
                <p className="text-[14px] font-semibold">Treffer</p>
                <p className="text-[1.8rem] text-[#d3e8a0] [font-family:var(--talea-font-display)]">{Math.round(ratio * 100)} %</p>
              </div>
              <div className="rounded-xl bg-black/20 p-3">
                <p className="text-[14px] font-semibold">Beste Serie</p>
                <p className="text-[1.8rem] text-[#ffd0a8] [font-family:var(--talea-font-display)]">{bestStreak}</p>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={() => void buildDeck()} className="game-key">
                <RotateCcw className="h-5 w-5" aria-hidden />
                Nochmal spielen
              </motion.button>
              <button type="button" onClick={() => setPhase("review")} className="game-key game-key--quiet">
                <GameIcon name="list" size={26} /> Antworten ansehen
              </button>
              <button type="button" onClick={() => setPhase("lobby")} className="game-key game-key--quiet">
                <GameIcon name="target" size={26} /> Andere Kategorie
              </button>
            </div>
          </motion.div>
        ) : null}

        {phase === "review" ? (
          <motion.div key="review" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-3 p-5 md:p-7">
            <div className="flex items-center justify-between gap-3">
              <h2 className="game-title !text-[1.9rem]">Deine Antworten</h2>
              <button type="button" onClick={() => setPhase("result")} className="game-key game-key--quiet">
                <ArrowLeft className="h-5 w-5" aria-hidden /> Zurück
              </button>
            </div>
            {deck.map((c, k) => {
              const a = answers[c.id], ok = a === c.answerIndex;
              return (
                <div key={c.id} className="rounded-xl bg-black/20 p-4">
                  <p className="text-[14px] font-semibold opacity-85">
                    Frage {k + 1} · {c.dokuTopic}
                  </p>
                  <p className="mt-1 text-[17px] font-bold">{c.question}</p>
                  <p className={cn("mt-2 text-[15.5px]", ok ? "text-[#d3e8a0]" : "text-[#ffc9ba]")}>
                    {ok ? "✓" : "✕"} Deine Antwort: {a === undefined ? "keine" : c.options[a]}
                  </p>
                  {!ok ? <p className="text-[15.5px] text-[#d3e8a0]">✓ Richtig: {c.options[c.answerIndex]}</p> : null}
                  <button type="button" onClick={() => navigate(`/doku-reader/${c.dokuId}`)} className="mt-1 inline-flex min-h-11 items-center text-left text-[15px] font-bold text-[#ffe08a] hover:underline">
                    <GameIcon name="book2" size={18} className="mr-1 inline-block align-[-4px]" />Zur Doku „{c.dokuTitle}“
                  </button>
                </div>
              );
            })}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </GameTray>
  );
};

export default QuizArena;
