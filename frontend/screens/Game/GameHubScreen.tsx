import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLocation, useSearchParams } from "react-router-dom";

import { AreaHeader } from "@/components/book/AreaHeader";
import "./game.css";
import { AlibiLauncher } from "./alibi/AlibiLauncher";
import { QuizArena } from "./quiz/QuizArena";

type TabId = "alibi" | "quiz";

const TABS: { id: TabId; title: string; sub: string; img: string }[] = [
  { id: "alibi", title: "Mitternachts-Alibi", sub: "Krimi-Partyspiel · 4–8 Spieler", img: "/game/keyart/alibi.webp" },
  { id: "quiz", title: "Wissens-Quiz", sub: "Fragen aus den Dokus · allein", img: "/game/keyart/quiz.webp" },
];

/**
 * Spielezimmer: Tab „Mitternachts-Alibi“ und Tab „Quiz“.
 * /spiel zeigt standardmäßig das Krimispiel, /quiz (Lernpfad-Links) direkt das Quiz.
 */
const GameHubScreen: React.FC = () => {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const fallback: TabId = location.pathname.startsWith("/quiz") ? "quiz" : "alibi";
  const tab: TabId = params.get("tab") === "quiz" ? "quiz" : params.get("tab") === "alibi" ? "alibi" : fallback;

  const setTab = (id: TabId) => {
    const next = new URLSearchParams(params);
    next.set("tab", id);
    setParams(next, { replace: true });
  };

  return (
    <div className="relative min-h-screen overflow-x-clip pb-28">
      <AreaHeader area="game" title="Spielezimmer" meta="Rätseln, raten, lachen: zusammen am Tisch oder allein mit dem Quiz." />
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 md:px-6 lg:px-8">
        {/* Two game boxes: the open one stands in front. */}
        <div className="relative z-10 -mt-3 grid grid-cols-2 gap-3.5 sm:gap-7" role="tablist" aria-label="Spiele">
          {TABS.map((t) => {
            const on = t.id === tab;
            return (
              <button key={t.id} type="button" role="tab" aria-selected={on} data-tab={t.id} data-cloth={t.id === "alibi" ? "berry" : "petrol"} onClick={() => setTab(t.id)} className="game-box">
                <span className="game-box-lid">
                  <img src={t.img} alt="" draggable={false} />
                  <span className="game-box-label">
                    <span className="block text-[1.02rem] leading-[1.08] tracking-[-0.01em] sm:text-[1.6rem]" style={{ fontFamily: "var(--talea-font-display)" }}>{t.title}</span>
                    <span className="mt-1 hidden text-[13px] opacity-85 sm:block">{t.sub}</span>
                  </span>
                </span>
                <span aria-hidden className="game-box-side" />
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
            {tab === "alibi" ? <AlibiLauncher /> : <QuizArena />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export default GameHubScreen;
