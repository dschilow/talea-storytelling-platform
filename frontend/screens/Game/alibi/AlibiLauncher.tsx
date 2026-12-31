import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Play } from "lucide-react";

import { cn } from "@/lib/utils";
import { CASES, IMG } from "./content";
import { featherCount, loadVault, nextRank, rankFor } from "./vault";
import { GameIcon, type GameIconName } from "./ui/primitives";
import { AlibiController } from "./controller";
import { director } from "./audio";
import { useAlibiCharacters, useAlibiState, usePreviewFaces } from "./hooks";
import { AlibiStage } from "./AlibiStage";
import { TaviSprite } from "./live/TaviSprite";
import { AttractBoard } from "./live/AttractBoard";
import { GameTray, Standee } from "../GameTray";
import { useAndroidAlibi } from "../../../platform/alibi";

const FEATURES = [
  { img: IMG.icon("phone"), title: "Geheimtelefon", text: "Tavi flüstert jedem ins Ohr, wo er war, wen er gesehen hat und was dort los war. Niemand muss lesen können." },
  { img: IMG.icon("seal"), title: "Siegel und Duelle", text: "Jede Aussage hat eine versiegelte Beobachtung. Bricht das Siegel, fliegt jede Flunkerei auf." },
  { img: IMG.icon("story"), title: "Tathergang und Beute", text: "Am Ende erzählt Tavi, wie es wirklich war. Die Beute kommt in eure Sammlung, und der nächste Fall wartet schon." },
];
const STEPS = [
  { img: IMG.icon("file"), title: "Fall eröffnen", text: "Figuren ziehen, Tavi erzählt, was gestohlen wurde." },
  { img: IMG.icon("phone"), title: "Akte erleben", text: "Geheimtelefon, dann sagt jeder selbst, wo er war." },
  { img: IMG.icon("map"), title: "Ermitteln", text: "Wenige Züge bis zum Morgengrauen: Duell, Siegel, Labor." },
  { img: IMG.icon("vote"), title: "Anklagen", text: "Auf drei zeigen alle auf den Dieb. Dann: der Tathergang." },
];

/** Sammlung auf der Startkarte: Rang, Beutestücke, Federn */
const VaultTeaser: React.FC = () => {
  const [v] = useState(loadVault);
  const rank = rankFor(v.solved), next = nextRank(v.solved), feathers = featherCount(v);
  return (
    <section className="relative overflow-hidden rounded-[1.4rem] border border-[var(--talea-border-light)] bg-[var(--talea-surface-primary)] p-5 md:p-6" aria-label="Eure Sammlung">
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <div className="flex items-center gap-4">
          <img src={IMG.icon("vault")} alt="" className="h-20 w-20 shrink-0 rounded-[20px] bg-[#f6ead0] object-cover" />
          <div>
            <h3 className="game-h3 text-[var(--talea-text-primary)]">Eure Sammlung</h3>
            <p className="text-[15px] text-[var(--talea-text-secondary)]">
              <GameIcon name={rank.icon as GameIconName} size={22} className="mr-1 inline-block align-[-5px]" />
              {rank.name} · {v.solved} gelöst{next ? ` · noch ${next.min - v.solved} bis ${next.name}` : ""}
            </p>
            <p className="text-[14.5px] text-[var(--talea-text-secondary)]"><GameIcon name="feather" size={18} className="mr-1 inline-block align-[-4px]" />Elster-Akte: {feathers} von {CASES.length} Federn</p>
          </div>
        </div>
        <div className="flex flex-1 flex-wrap items-center gap-2 md:justify-end">
          {CASES.map((c) => {
            const n = v.loot[c.id] || 0;
            return (
              <span key={c.id} title={n ? c.title : "noch offen"} className={cn("relative h-12 w-12 overflow-hidden rounded-full", n ? "shadow-[0_0_0_3px_#e9a93c]" : "bg-[var(--talea-surface-inset)]")}>
                <img src={IMG.loot(c.id)} alt="" className={cn("h-full w-full object-cover", !n && "opacity-20 grayscale")} />
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
};

/** A punched-out cardboard counter with one fact about the game. */
const Counter: React.FC<{ icon: GameIconName; big: string; small: string }> = ({ icon, big, small }) => (
  <li className="game-counter">
    <GameIcon name={icon} size={34} />
    <span><strong>{big}</strong>{small}</span>
  </li>
);

/** Eine Partie überlebt Tab-Wechsel und das Verlassen der Seite (bis zum Neuladen). */
let sharedCtrl: AlibiController | null = null;

/** Startkarte des Spiels im Tab „Mitternachts-Alibi“. Öffnet die Vollbild-Bühne. */
export const AlibiLauncher: React.FC<{ onController?: (ctrl: AlibiController) => void; onStageChange?: (open: boolean) => void }> = ({ onController, onStageChange }) => {
  const { chars, error, retry } = useAlibiCharacters();
  if (chars && !sharedCtrl) sharedCtrl = new AlibiController(chars);
  const ctrl = sharedCtrl;
  const [open, setOpen] = useState<null | { tour: boolean }>(null);
  useAndroidAlibi(ctrl, !!open);
  const faces = usePreviewFaces(chars, 24);
  const strip = useMemo(() => faces.concat(faces), [faces]);

  useEffect(() => { if (ctrl) onController?.(ctrl); }, [ctrl, onController]);
  useEffect(() => { onStageChange?.(!!open); }, [open, onStageChange]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (new URLSearchParams(window.location.search).get("alibiFast")) director.fast = true;
  }, []);
  useEffect(() => () => sharedCtrl?.pauseTimer(), []);

  return (
    <div className="flex flex-col gap-6">
      <GameTray cloth="berry" className="game-insert--alibi">
        <div className="game-leaflet">
          <h2>Einer von euch flunkert</h2>
          <p>In Kicherwald wurde heute Nacht etwas gestohlen. Alle sagen die Wahrheit, nur einer nicht. Findet ihn, bevor er entkommt!</p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {error ? (
              <div role="alert" className="flex flex-wrap items-center gap-3 text-[15.5px] font-semibold">
                {error}
                <button type="button" onClick={retry} className="game-key game-key--quiet">Nochmal versuchen</button>
              </div>
            ) : !ctrl ? (
              <p className="flex items-center gap-3 text-[15.5px]"><Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden />Die Verdächtigen kommen …</p>
            ) : (
              <LauncherButtons ctrl={ctrl} onPlay={() => setOpen({ tour: false })} onTour={() => setOpen({ tour: true })} />
            )}
          </div>
        </div>
        <div className="game-standees" aria-hidden>
          {faces.slice(0, 5).map((face, place) => <Standee key={face.key} name={face.n} img={face.img} place={place} />)}
        </div>
        <ul className="game-counters">
          <Counter icon="players" big="4 bis 8" small="Spieler" />
          <Counter icon="age" big="ab 5" small="Jahren" />
          <Counter icon="time" big="20 bis 30" small="Minuten" />
          <Counter icon="onephone" big="ein Handy" small="reicht für alle" />
        </ul>
      </GameTray>

      {chars && !open ? (
        <section className="relative overflow-hidden rounded-[1.4rem] bg-[#0b0d1c] p-3 text-white md:p-5" aria-label="Kicherwald live">
          <div className="mb-3 flex flex-col gap-x-6 gap-y-0.5 px-2 pt-1 sm:flex-row sm:items-baseline sm:justify-between">
            <h3 className="game-h3 text-[#fbe7b4]">Kicherwald lebt</h3>
            <span className="text-[14.5px] text-white/75">Tippt auf eine Figur oder aufs Wasser</span>
          </div>
          <div className="mx-auto max-w-[620px]">
            <AttractBoard chars={chars} />
          </div>
        </section>
      ) : null}

      {strip.length ? (
        <section className="relative overflow-hidden rounded-[1.4rem] border border-[var(--talea-border-light)] bg-[var(--talea-surface-primary)] py-5" aria-label="Verdächtige aus dem Charakter-Pool">
          <div className="mb-3 flex flex-col gap-x-6 gap-y-0.5 px-5 sm:flex-row sm:items-baseline sm:justify-between">
            <h3 className="game-h3 text-[var(--talea-text-primary)]">Die Verdächtigen</h3>
            <span className="text-[14.5px] text-[var(--talea-text-secondary)]">{chars?.length} Figuren aus den Talea-Geschichten</span>
          </div>
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[var(--talea-surface-primary)] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[var(--talea-surface-primary)] to-transparent" />
          <div className="game-marquee flex w-max gap-4 px-5">
            {strip.map((c, k) => (
              <div key={`${c.key}-${k}`} className="flex w-[92px] shrink-0 flex-col items-center gap-1.5">
                <img src={c.img} alt={c.n} loading="lazy" className="h-[84px] w-[84px] rounded-full object-cover shadow-md ring-4 ring-[var(--talea-surface-inset)]" />
                <span className="line-clamp-1 text-center text-[13.5px] font-semibold text-[var(--talea-text-secondary)]">{c.n}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <VaultTeaser key={open ? "offen" : "zu"} />

      <section className="grid gap-3 md:grid-cols-3">
        {FEATURES.map((f, k) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 + k * 0.08, type: "spring", stiffness: 200, damping: 22 }}
            className="flex items-center gap-4 rounded-[1.4rem] border border-[var(--talea-border-light)] bg-[var(--talea-surface-primary)] p-4"
          >
            <img src={f.img} alt="" className="h-20 w-20 shrink-0 rounded-[20px] bg-[#f6ead0] object-cover" />
            <div>
              <h4 className="text-[16px] font-bold text-[var(--talea-text-primary)]">{f.title}</h4>
              <p className="mt-1 text-[15px] leading-snug text-[var(--talea-text-secondary)]">{f.text}</p>
            </div>
          </motion.div>
        ))}
      </section>

      <section className="relative overflow-hidden rounded-[1.4rem] border border-[var(--talea-border-light)] bg-[var(--talea-surface-primary)] p-5 md:p-7">
        <div className="flex flex-col gap-5 md:flex-row md:items-center">
          <TaviSprite pose="kommissar" alt="Kommissar Tavi" className="mx-auto h-40 md:mx-0" />
          <div className="flex-1">
            <h3 className="game-h3 text-[var(--talea-text-primary)]">So läuft ein Abend mit Kommissar Tavi</h3>
            <ol className="mt-4 grid gap-3 sm:grid-cols-2">
              {STEPS.map((st, k) => (
                <li key={st.title} className="flex items-center gap-3">
                  <span className="relative shrink-0">
                    <img src={st.img} alt="" className="h-14 w-14 rounded-2xl bg-[#f6ead0] object-cover" />
                    <span className="absolute -left-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--primary)] text-[12px] font-black text-[var(--primary-foreground)]">{k + 1}</span>
                  </span>
                  <span>
                    <span className="block text-[16px] font-bold text-[var(--talea-text-primary)]">{st.title}</span>
                    <span className="block text-[14.5px] leading-snug text-[var(--talea-text-secondary)]">{st.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <AnimatePresence>{open && ctrl ? <AlibiStage key="stage" ctrl={ctrl} startWithTour={open.tour} onExit={() => setOpen(null)} /> : null}</AnimatePresence>
    </div>
  );
};

const LauncherButtons: React.FC<{ ctrl: AlibiController; onPlay: () => void; onTour: () => void }> = ({ ctrl, onPlay, onTour }) => {
  const s = useAlibiState(ctrl);
  const running = s.phase !== "setup" && s.phase !== "end";
  return (
    <>
      <motion.button
        type="button"
        data-a="launch"
        whileTap={{ scale: 0.96 }}
        onClick={() => {
          director.ctx();
          onPlay();
        }}
        className="game-key"
      >
        <Play className="h-5 w-5" fill="currentColor" aria-hidden />
        {running ? "Partie fortsetzen" : "Jetzt spielen"}
      </motion.button>
      {running ? (
        <button
          type="button"
          onClick={() => {
            ctrl.quit();
            onPlay();
          }}
          className="game-key game-key--quiet"
        >
          <GameIcon name="dice" size={26} /> Neu starten
        </button>
      ) : (
        <button type="button" onClick={onTour} className="game-key game-key--quiet">
          <GameIcon name="film" size={26} /> So geht’s
        </button>
      )}
    </>
  );
};
