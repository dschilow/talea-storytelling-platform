/**
 * The journey map: a sheet of paper unfolded on the table, read from top to
 * bottom. The avatar stands at the station it has reached.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Check, Loader2, Map as MapIcon, Sun, X } from 'lucide-react';
import { useLearningPathProgress, mergeBackendDoneIds } from './TaleaLearningPathProgressStore';
import { useMapFlowData, type FlatNode } from './hooks/useMapFlowData';
import { useMapSegmentGenerator } from './hooks/useMapSegmentGenerator';
import { useAvatarTraitsForMap } from './hooks/useAvatarTraitsForMap';
import { useDailyRecommendations } from './hooks/useDailyRecommendations';
import type { MapNode, MapSegment } from './TaleaLearningPathTypes';
import GameMapNode from './components/GameMapNode';
import MapPaper from './components/MapPaper';
import TaleaMapNodeSheet from './TaleaMapNodeSheet';
import TaleaChestReward from './components/TaleaChestReward';
import type { MapProgressEventDetail } from './TaleaLearningPathProgressStore';
import './PaperMap.css';

function filterSegmentsByForkChoices(
  segments: MapSegment[],
  forkSelectionsByNodeId: Record<string, { nextSegmentId: string }>,
): MapSegment[] {
  if (segments.length <= 1) return segments;

  const byId = new Map(segments.map((s) => [s.segmentId, s]));
  const sorted = [...segments].sort((a, b) => a.index - b.index);
  const visited = new Set<string>();
  const result: MapSegment[] = [];

  let current: MapSegment | undefined = sorted[0];

  while (current && !visited.has(current.segmentId)) {
    visited.add(current.segmentId);
    result.push(current);

    const forkNode: MapNode | undefined = current.nodes.find((n) => n.type === 'Fork' && n.action.type === 'fork');
    const chosenNext: string | undefined = forkNode
      ? forkSelectionsByNodeId[forkNode.nodeId]?.nextSegmentId
      : undefined;
    const chosenSegment: MapSegment | undefined = chosenNext ? byId.get(chosenNext) : undefined;

    if (chosenNext) {
      if (chosenSegment && !visited.has(chosenSegment.segmentId)) {
        current = chosenSegment;
        continue;
      }
      break;
    }

    const currentIndex: number = current.index;
    current = sorted.find((s) => !visited.has(s.segmentId) && s.index > currentIndex);
  }

  return result;
}

const TaleaLearningPathMapView: React.FC = () => {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion() ?? false;
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeReward, setActiveReward] = useState<{ id: string; rarity: 'common' | 'rare' | 'epic' } | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      const ev = e as CustomEvent<MapProgressEventDetail>;
      if (ev.detail.artifactId && ev.detail.rarity) {
        setActiveReward({ id: ev.detail.artifactId, rarity: ev.detail.rarity });
      }
    };
    window.addEventListener('talea:mapProgress', handler as EventListener);
    return () => window.removeEventListener('talea:mapProgress', handler as EventListener);
  }, []);

  const avatarIdParam = searchParams.get('avatarId');
  const avatarTraits = useAvatarTraitsForMap(avatarIdParam);
  const { progress } = useLearningPathProgress(avatarTraits.avatarId);

  const [selected, setSelected] = useState<FlatNode | null>(null);
  const [heuteMode, setHeuteMode] = useState(false);
  const [showKapitel, setShowKapitel] = useState(false);
  const lastActiveRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const endOfMapRef = useRef<HTMLDivElement | null>(null);

  const [visibleSegmentCount, setVisibleSegmentCount] = useState(6);

  useEffect(() => {
    if (avatarIdParam || !avatarTraits.avatarId) return;
    const next = new URLSearchParams(searchParams);
    next.set('avatarId', avatarTraits.avatarId);
    setSearchParams(next, { replace: true });
  }, [avatarIdParam, avatarTraits.avatarId, searchParams, setSearchParams]);

  const {
    segments: rawSegments,
    backendDoneNodeIds,
    loading: segmentsLoading,
  } = useMapSegmentGenerator(avatarTraits.avatarId ?? null, visibleSegmentCount);

  const mergedProgress = useMemo(
    () => mergeBackendDoneIds(progress, backendDoneNodeIds),
    [progress, backendDoneNodeIds],
  );

  const segments = useMemo(
    () => filterSegmentsByForkChoices(rawSegments, mergedProgress.forkSelectionsByNodeId),
    [rawSegments, mergedProgress.forkSelectionsByNodeId],
  );

  const seedHeuteIds = useMemo(() => {
    const ids = new Set<string>();
    for (const seg of segments) {
      if (seg.recommendedDailyStops) seg.recommendedDailyStops.forEach((id) => ids.add(id));
    }
    return ids;
  }, [segments]);

  const { flatNodes, flatEdges, segmentLabels, segmentBlocks, mapHeight } = useMapFlowData(
    segments,
    mergedProgress,
    seedHeuteIds,
    avatarTraits.loading ? undefined : avatarTraits.byId,
  );

  const smartHeuteIds = useDailyRecommendations(flatNodes, avatarTraits.byId);
  const heuteNodeIds = !avatarTraits.loading && Object.keys(avatarTraits.byId).length > 0
    ? smartHeuteIds
    : seedHeuteIds;

  const heuteDoneCount = useMemo(() => {
    let count = 0;
    heuteNodeIds.forEach((id) => {
      if (mergedProgress.doneNodeIds.includes(id)) count++;
    });
    return count;
  }, [heuteNodeIds, mergedProgress.doneNodeIds]);

  useEffect(() => {
    const el = endOfMapRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisibleSegmentCount((prev) => prev + 4);
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [mapHeight]);

  const scrollToActive = useCallback(() => {
    if (lastActiveRef.current) {
      lastActiveRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const firstAvail = flatNodes.find((f) => f.state === 'available');
    if (firstAvail && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: Math.max(0, firstAvail.mapY - window.innerHeight / 2),
        behavior: 'smooth',
      });
    }
  }, [flatNodes]);

  const [hasInitialScrolled, setHasInitialScrolled] = useState(false);

  useEffect(() => {
    if (!hasInitialScrolled && flatNodes.length > 0) {
      const t = setTimeout(() => {
        scrollToActive();
        setHasInitialScrolled(true);
      }, 600);
      return () => clearTimeout(t);
    }
  }, [hasInitialScrolled, flatNodes.length, scrollToActive]);

  /** Where the avatar stands: the last station it was at, else the first open one. */
  const hereId = (flatNodes.find((flat) => flat.node.nodeId === mergedProgress.lastActiveNodeId)
    ?? flatNodes.find((flat) => flat.state === 'available' || flat.state === 'echo'))?.node.nodeId;
  const todaySlots = Math.min(5, Math.max(3, heuteNodeIds.size));

  const handleNodeClick = useCallback((flat: FlatNode) => {
    setSelected(flat);
    if (scrollContainerRef.current) {
      const containerH = scrollContainerRef.current.clientHeight;
      scrollContainerRef.current.scrollTo({
        top: Math.max(0, flat.mapY - containerH / 3),
        behavior: 'smooth',
      });
    }
  }, []);

  const handleSheetClose = useCallback(() => {
    setSelected(null);
  }, []);

  const scrollToSegment = useCallback((segIdx: number) => {
    const first = flatNodes.find((f) => f.segmentIndex === segIdx);
    if (first && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: Math.max(0, first.mapY - 200),
        behavior: 'smooth',
      });
    }
  }, [flatNodes]);

  // Fills the window below the top bar of the app.
  const screenRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const place = () => screenRef.current?.style.setProperty('--map-top', `${screenRef.current.getBoundingClientRect().top + window.scrollY}px`);
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, []);

  useEffect(() => {
    if (!showKapitel) return undefined;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setShowKapitel(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showKapitel]);

  const slide = reduceMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : { initial: { y: '110%' }, animate: { y: 0 }, exit: { y: '110%' }, transition: { type: 'spring' as const, stiffness: 300, damping: 32 } };

  return (
    <div ref={screenRef} className="map-screen">
      <header className="map-head">
        <button type="button" onClick={() => navigate(-1)} className="map-key" aria-label="Zurück"><ArrowLeft aria-hidden /></button>
        <h1>Reisekarte</h1>
        <div className="map-today" role="img" aria-label={`Heute ${heuteDoneCount} von ${Math.max(3, heuteNodeIds.size)} Stationen geschafft`}>
          <span>Heute</span>
          {Array.from({ length: todaySlots }, (_, index) => <i key={index} data-done={index < heuteDoneCount || undefined}>{index < heuteDoneCount ? <Check strokeWidth={3.2} /> : null}</i>)}
        </div>
        <button type="button" onClick={() => setHeuteMode((mode) => !mode)} aria-pressed={heuteMode} title="Stationen für heute zeigen" className="map-key"><Sun aria-hidden /><span>Für heute</span></button>
        <button type="button" onClick={() => setShowKapitel(true)} title="Alle Gebiete" className="map-key"><MapIcon aria-hidden /><span>Gebiete</span></button>
      </header>

      <div ref={scrollContainerRef} className="map-table">
        <div className="map-paper" style={{ height: `${mapHeight}px` }}>
          <MapPaper mapHeight={mapHeight} segmentBlocks={segmentBlocks} nodes={flatNodes} edges={flatEdges} />
          <svg aria-hidden className="map-rose" viewBox="0 0 100 100">
            <g fill="none" stroke="#4a2d18" strokeWidth="1.4"><circle cx="50" cy="50" r="34" /><circle cx="50" cy="50" r="30" strokeDasharray="1 4" /></g>
            <path d="M50 22 55 45 78 50 55 55 50 78 45 55 22 50 45 45Z" fill="#fff6df" stroke="#4a2d18" strokeWidth="1.4" transform="rotate(45 50 50)" />
            <path d="M50 6 58 42 94 50 58 58 50 94 42 58 6 50 42 42Z" fill="#fff6df" stroke="#4a2d18" strokeWidth="1.6" />
            <path d="M50 6 58 42 50 50Z M94 50 58 58 50 50Z M50 94 42 58 50 50Z M6 50 42 42 50 50Z" fill="#4a2d18" />
            <path d="M50 6 58 42 50 50 42 42Z" fill="#b3402a" />
          </svg>

          {segmentLabels.map((seg) => (
            <div key={seg.segmentId} className="map-name" style={{ top: `${seg.y - 76}px` }}>
              <h2>{seg.title}</h2>
              <p>{seg.doneCount} von {seg.totalCount} geschafft</p>
            </div>
          ))}

          {flatNodes.map((flat) => (
            <GameMapNode
              key={flat.node.nodeId}
              ref={mergedProgress.lastActiveNodeId === flat.node.nodeId ? lastActiveRef : undefined}
              node={flat.node}
              state={flat.state}
              isHere={flat.node.nodeId === hereId}
              avatarName={avatarTraits.avatarName}
              avatarImage={avatarTraits.imageUrl}
              isToday={heuteMode && heuteNodeIds.has(flat.node.nodeId)}
              isSelected={selected?.node.nodeId === flat.node.nodeId}
              mapY={flat.mapY}
              xPercent={flat.xPercent}
              onClick={() => { if (flat.state !== 'locked') handleNodeClick(flat); }}
            />
          ))}

          {/* Coming near the lower edge unfolds the next regions. */}
          <div ref={endOfMapRef} className="absolute inset-x-0 grid h-16 place-items-center" style={{ top: `${mapHeight - 120}px` }}>
            {segmentsLoading ? <Loader2 className="h-6 w-6 motion-safe:animate-spin" aria-label="Die Karte wird weiter aufgefaltet" /> : null}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showKapitel ? [
          <motion.div key="veil" className="map-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-talea-android-back onClick={() => setShowKapitel(false)} />,
          <motion.div key="areas" role="dialog" aria-modal="true" aria-label="Gebiete der Karte" className="map-sheet" {...slide}>
            <div className="map-sheet-top" data-cloth="brick">
              <h2>Gebiete</h2>
              <button type="button" autoFocus className="map-sheet-close" onClick={() => setShowKapitel(false)} aria-label="Schließen"><X className="h-5 w-5" /></button>
            </div>
            <div className="px-5 pt-2">
              {segmentLabels.map((seg) => (
                <button
                  key={seg.segmentId}
                  type="button"
                  className="map-area-row"
                  onClick={() => {
                    setShowKapitel(false);
                    setTimeout(() => scrollToSegment(seg.index), 350);
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <strong>{seg.title}</strong>
                    <span aria-hidden className="map-steps">{Array.from({ length: seg.totalCount }, (_, index) => <i key={index} data-done={index < seg.doneCount || undefined} />)}</span>
                  </span>
                  <span className="text-[14.5px] font-semibold text-[var(--talea-text-secondary)]">{seg.doneCount} von {seg.totalCount}</span>
                </button>
              ))}
            </div>
          </motion.div>,
        ] : null}
      </AnimatePresence>

      <AnimatePresence>
        {selected && (
          <TaleaMapNodeSheet
            key="node-sheet"
            node={selected.node}
            state={selected.state}
            onClose={handleSheetClose}
            traitValues={avatarTraits.loading ? undefined : avatarTraits.byId}
            avatarId={avatarTraits.avatarId}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeReward && (
          <TaleaChestReward
            artifactId={activeReward.id}
            rarity={activeReward.rarity}
            onClose={() => setActiveReward(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default TaleaLearningPathMapView;
