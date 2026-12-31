/**
 * CosmosHudOverlay.tsx - the atlas sheet of one world: its plate, how far it has
 * grown, its moons (topics) and the way to the next doku.
 */

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, BookOpen, Clock3, HelpCircle, X } from "lucide-react";
import type { CosmosDomain, DomainProgress, TopicIsland } from "./CosmosTypes";
import type { TopicTimelineDTO } from "./apiCosmosClient";
import { getStageLabel } from "./CosmosProgressMapper";
import { MAX_EVOLUTION_STAGE, STAR_POINT_RULES, getStageCopy, type PlanetEvolution } from "./CosmosEvolution";
import { MOON_STAGE_COLORS } from "./CosmosPlanetThemes";
import { formatTopicTitle } from "./CosmosPlanetDomain";
import { AtlasIcon } from "./AtlasFrame";
import { PlanetPlate, plateInk } from "./PlanetPlate";

interface Props {
  domain: CosmosDomain | null;
  progress: DomainProgress | null;
  evolution: PlanetEvolution | null;
  activeIslands: TopicIsland[];
  otherTopics: TopicIsland[];
  selectedTopic: TopicIsland | null;
  selectedTopicTimeline: TopicTimelineDTO | null;
  isLoadingTopics?: boolean;
  isLoadingTopicTimeline?: boolean;
  isVisible: boolean;
  isTransitioning?: boolean;
  isDetailMode?: boolean;
  onClose: () => void;
  onOpenDetail: () => void;
  onBackFromDetail: () => void;
  canFocusCycle?: boolean;
  onFocusPrev?: () => void;
  onFocusNext?: () => void;
  onOpenSuggestions: (domainId: string) => void;
  onStartTopicDoku: (topic: TopicIsland, entry?: TopicTimelineDTO["docs"][number] | null) => void;
  onStartTopicQuiz: (topic: TopicIsland, entry?: TopicTimelineDTO["docs"][number] | null) => void;
  onSelectTopic: (topic: TopicIsland) => void;
}

export const CosmosHudOverlay: React.FC<Props> = ({
  domain,
  progress,
  evolution,
  activeIslands,
  otherTopics,
  selectedTopic,
  selectedTopicTimeline,
  isLoadingTopics = false,
  isLoadingTopicTimeline = false,
  isVisible,
  isTransitioning = false,
  isDetailMode = false,
  onClose,
  onOpenDetail,
  onBackFromDetail,
  canFocusCycle = false,
  onFocusPrev,
  onFocusNext,
  onOpenSuggestions,
  onStartTopicDoku,
  onStartTopicQuiz,
  onSelectTopic,
}) => {
  const [selectedTimelineDocId, setSelectedTimelineDocId] = React.useState<string | null>(null);
  const [showPointRules, setShowPointRules] = React.useState(false);

  React.useEffect(() => {
    const docs = selectedTopicTimeline?.docs ?? [];
    setSelectedTimelineDocId((current) =>
      current && docs.some((entry) => entry.contentId === current) ? current : docs[0]?.contentId ?? null
    );
  }, [selectedTopicTimeline]);

  if (!domain || !progress || !evolution) return null;

  const ink = plateInk(domain.planetType);
  const moonCount = Math.max(Number(progress.topicsExplored || 0), activeIslands.length);
  const isStardust = evolution.stage === 0;
  const docs = selectedTopicTimeline?.docs ?? [];
  const selectedEntry = docs.find((entry) => entry.contentId === selectedTimelineDocId) ?? docs[0] ?? null;
  const firstDoku = docs.find((entry) => entry.type === "doku") ?? null;
  const dueRecall = selectedTopicTimeline?.recallTasks?.some((task) => task.status === "pending") ?? false;

  return (
    <AnimatePresence>
      {isVisible && canFocusCycle && !isDetailMode && (
        <motion.div key="atlas-turn" className="atlas-turn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" onClick={onFocusPrev} aria-label="Vorherige Welt" className="atlas-round"><ArrowLeft /></button>
          <button type="button" onClick={onFocusNext} aria-label="Nächste Welt" className="atlas-round"><ArrowRight /></button>
        </motion.div>
      )}
      {isVisible && (
        <motion.section
          key="atlas-sheet"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 30 }}
          transition={{ type: "spring", stiffness: 240, damping: 30 }}
          className="atlas-sheet atlas-dock"
          data-cosmos-sheet
          aria-label={domain.label}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${domain.id}:${isDetailMode ? "detail" : "focus"}`}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -14 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="atlas-head">
                <PlanetPlate planetType={domain.planetType} stage={evolution.stage} className="atlas-head-plate" />
                <div className="min-w-0 flex-1">
                  <h2 className="atlas-title">{domain.label}</h2>
                  <p className="atlas-sub">
                    {isStardust ? "Noch Sternenstaub" : `Stufe ${evolution.stage}: ${evolution.current.name}`}
                    {moonCount > 0 && <><br />{moonCount === 1 ? "1 Wissensmond" : `${moonCount} Wissensmonde`}</>}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={isDetailMode ? onBackFromDetail : onClose}
                  aria-label={isDetailMode ? "Zurück zum Planeten" : "Zurück zur Sternkarte"}
                  className="atlas-round self-start"
                >
                  {isDetailMode ? <ArrowLeft /> : <X />}
                </button>
              </header>

              {!isDetailMode && (
                <>
                  {isStardust ? (
                    <p className="atlas-text mt-3">Lies eine erste Doku dazu. Dann wird aus dem Staub ein Planet.</p>
                  ) : (
                    <EvolutionTrack domain={domain} evolution={evolution} />
                  )}

                  <div className="mt-4">
                    <div
                      className="atlas-ruler"
                      role="progressbar"
                      aria-label="Sternenpunkte bis zur nächsten Stufe"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(evolution.progressToNext * 100)}
                      style={{ "--ink": ink.sea } as React.CSSProperties}
                    >
                      <motion.i
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: evolution.progressToNext }}
                        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPointRules((value) => !value)}
                      aria-expanded={showPointRules}
                      className="atlas-points"
                    >
                      <span>
                        {evolution.next
                          ? <>Noch <b>{evolution.pointsToNext}</b> {evolution.pointsToNext === 1 ? "Punkt" : "Punkte"} bis „{evolution.next.name}“</>
                          : "Fertig gewachsen: eine echte Sternenwelt!"}
                      </span>
                      <HelpCircle aria-hidden />
                      <span className="sr-only">Wofür gibt es Punkte?</span>
                    </button>
                    <AnimatePresence initial={false}>
                      {showPointRules && (
                        <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="atlas-rules">
                          {STAR_POINT_RULES.map((rule) => (
                            <li key={rule.label}><span>{rule.label}</span><b>{rule.points}</b></li>
                          ))}
                        </motion.ul>
                      )}
                    </AnimatePresence>
                  </div>
                </>
              )}

              {isDetailMode && !isTransitioning && (
                <div className="mt-4">
                  <h3 className="atlas-h3">Deine Monde</h3>
                  <div className="atlas-moons">
                    {activeIslands.map((topic) => (
                      <button
                        key={topic.topicId}
                        type="button"
                        onClick={() => onSelectTopic(topic)}
                        aria-pressed={selectedTopic?.topicId === topic.topicId}
                        className="atlas-row"
                      >
                        <i aria-hidden style={{ background: MOON_STAGE_COLORS[topic.stage] ?? ink.sea }} />
                        <span>
                          {formatTopicTitle(topic.topicTitle)}
                          <small>{getStageLabel(topic.stage)}, {topic.docsCount} {topic.docsCount === 1 ? "Inhalt" : "Inhalte"}</small>
                        </span>
                      </button>
                    ))}
                    {activeIslands.length === 0 && (
                      <p className="atlas-text">{isLoadingTopics ? "Die Monde gehen gerade auf …" : "Hier kreist noch kein Mond. Jedes Thema, das du liest, wird einer."}</p>
                    )}
                  </div>

                  {selectedTopic && (
                    <div className="atlas-topic">
                      <h3 className="atlas-h3">{formatTopicTitle(selectedTopic.topicTitle)}</h3>
                      {selectedTopic.recallDueAt && <p className="atlas-due"><Clock3 aria-hidden />Zeit zum Wiederholen</p>}
                      {docs.slice(0, 5).map((entry) => (
                        <button
                          key={entry.contentId}
                          type="button"
                          onClick={() => setSelectedTimelineDocId(entry.contentId)}
                          aria-pressed={selectedEntry?.contentId === entry.contentId}
                          className="atlas-row"
                        >
                          <BookOpen aria-hidden />
                          <span>{entry.title}<small>{entry.type === "story" ? "Geschichte" : "Doku"}</small></span>
                        </button>
                      ))}
                      {docs.length === 0 && <p className="atlas-text">{isLoadingTopicTimeline ? "Wird geladen …" : "Noch nichts gelesen."}</p>}
                      {selectedEntry && (
                        <div className="atlas-keys">
                          <button type="button" onClick={() => onStartTopicDoku(selectedTopic, selectedEntry)} className="atlas-key atlas-key--quiet">Öffnen</button>
                          {selectedEntry.type === "doku" && (
                            <button type="button" onClick={() => onStartTopicQuiz(selectedTopic, selectedEntry)} className="atlas-key atlas-key--quiet">Quiz</button>
                          )}
                        </div>
                      )}
                      {dueRecall && firstDoku && (
                        <button type="button" onClick={() => onStartTopicQuiz(selectedTopic, firstDoku)} className="atlas-key mt-2.5 w-full">Kurz wiederholen</button>
                      )}
                    </div>
                  )}

                  {otherTopics.length > 0 && (
                    <div className="mt-4">
                      <h3 className="atlas-h3">Weitere Themen</h3>
                      <div className="atlas-chips">
                        {otherTopics.map((topic) => (
                          <button key={topic.topicId} type="button" onClick={() => onSelectTopic(topic)}>{formatTopicTitle(topic.topicTitle)}</button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <footer className="atlas-foot" data-flow={isDetailMode || undefined}>
                {!isStardust && !isDetailMode && (
                  <button type="button" onClick={onOpenDetail} className="atlas-key atlas-key--quiet"><AtlasIcon name="moons" />Monde</button>
                )}
                <button type="button" onClick={() => onOpenSuggestions(domain.id)} className={`atlas-key flex-1${isDetailMode ? " atlas-key--quiet" : ""}`}><BookOpen aria-hidden />{isStardust ? "Erste Doku" : "Weiterlernen"}</button>
              </footer>
            </motion.div>
          </AnimatePresence>
        </motion.section>
      )}
    </AnimatePresence>
  );
};

/** The whole life of the world in one row: what was, what is, what comes next. */
const EvolutionTrack: React.FC<{ domain: CosmosDomain; evolution: PlanetEvolution }> = ({ domain, evolution }) => (
  <ol className="atlas-track">
    {Array.from({ length: MAX_EVOLUTION_STAGE }, (_, index) => {
      const stage = index + 1;
      const state = stage === evolution.stage ? "now" : stage < evolution.stage ? "done" : stage === evolution.stage + 1 ? "next" : "later";
      const name = getStageCopy(stage, domain.planetType).name;
      return (
        <li key={stage} data-state={state} title={name}>
          <PlanetPlate planetType={domain.planetType} stage={stage} outline={stage > evolution.stage} />
          <span className="sr-only">{name}{state === "now" ? ", erreicht" : ""}</span>
        </li>
      );
    })}
  </ol>
);
