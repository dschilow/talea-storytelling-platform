/** What waits at a station of the map: the sheet that slides up when it is tapped. */
import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Check, Gift, X } from 'lucide-react';
import { TraitIcon } from '@/components/avatar/TraitIcon';
import { getRankForValue } from '../../utils/TaleaProgressionUtils';
import type { MapNode, NodeState } from './TaleaLearningPathTypes';
import { useLearningPathProgress } from './TaleaLearningPathProgressStore';
import { ROUTE_TO_TRAITS } from './constants/routeTraitMapping';
import { getTraitLabel } from '../../constants/traits';
import { STATION, StationIcon } from './components/GameMapNode';

interface Props {
  node: MapNode;
  state: NodeState;
  onClose: () => void;
  traitValues?: Record<string, number>;
  avatarId?: string | null;
}

const TaleaMapNodeSheet: React.FC<Props> = ({
  node,
  state,
  onClose,
  traitValues,
  avatarId,
}) => {
  const navigate = useNavigate();
  const {
    markNodeDone,
    registerNodeStart,
    setForkSelection,
  } = useLearningPathProgress(avatarId);

  const reduceMotion = useReducedMotion();
  const station = STATION[node.type];

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleStart = () => {
    if (node.action.type === 'navigate') {
      registerNodeStart(node.nodeId, node.type);
      const query = new URLSearchParams(node.action.params ?? {});
      if (avatarId) query.set('mapAvatarId', avatarId);
      query.set('mapNodeId', node.nodeId);
      navigate(`${node.action.to}${query.toString() ? `?${query.toString()}` : ''}`);
      onClose();
      return;
    }

    if (node.action.type === 'sheet') {
      // MemoryFire completion currently happens inline in the map flow.
      markNodeDone(node.nodeId);
      onClose();
    }
  };

  return (
    <>
      <motion.div className="map-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-talea-android-back onClick={onClose} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={node.title}
        className="map-sheet"
        data-cloth={station.cloth}
        initial={reduceMotion ? { opacity: 0 } : { y: '110%' }}
        animate={reduceMotion ? { opacity: 1 } : { y: 0 }}
        exit={reduceMotion ? { opacity: 0 } : { y: '110%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      >
        <div className="map-sheet-top">
          <span className="map-badge"><StationIcon type={node.type} className="map-badge-icon" /></span>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold opacity-90">{station.label}</p>
            <h2>{node.title}</h2>
          </div>
          <button type="button" autoFocus onClick={onClose} className="map-sheet-close" aria-label="Schließen"><X className="h-5 w-5" aria-hidden /></button>
        </div>

        <div className="map-sheet-body">
          {node.subtitle ? <p>{node.subtitle}</p> : null}
          {node.isEcho ? <p className="border-t border-[var(--talea-border-light)] pt-3"><strong>Passt zu deiner letzten Geschichte.</strong> Hier erfährst du, was davon es wirklich gibt.</p> : null}

          {ROUTE_TO_TRAITS[node.route] ? (
            <div>
              <p className="text-[15px] font-semibold text-[var(--talea-text-secondary)]">Das kann dabei wachsen</p>
              <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
                {ROUTE_TO_TRAITS[node.route].map((traitId) => (
                  <li key={traitId} className="flex items-center gap-2.5">
                    <TraitIcon id={traitId} className="h-10 w-10" />
                    <span className="leading-tight">
                      <span className="block font-bold">{getTraitLabel(traitId, 'de')}</span>
                      {traitValues ? <span className="text-[14px] text-[var(--talea-text-secondary)]">{getRankForValue(traitValues[traitId] ?? 0)} · {traitValues[traitId] ?? 0}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {node.rewardPreview ? (
            <p className="flex items-center gap-2.5 font-semibold"><Gift className="h-5 w-5 text-[var(--cloth-ink)]" aria-hidden />{node.rewardPreview.label ?? (node.rewardPreview.stamps ? `+${node.rewardPreview.stamps} Stempel` : 'Hier kann ein Fundstück liegen.')}</p>
          ) : null}

          {node.action.type === 'fork' ? (
            <div className="grid gap-2.5">
              <p className="font-semibold">Welchen Weg wählst du?</p>
              {node.action.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="map-choice"
                  onClick={() => {
                    setForkSelection(node.nodeId, opt.id, opt.nextSegmentId);
                    onClose();
                  }}
                >
                  <span aria-hidden>{opt.icon}</span>
                  <span className="flex-1">{opt.label}</span>
                  <ArrowRight className="h-5 w-5" aria-hidden />
                </button>
              ))}
            </div>
          ) : state === 'done' ? (
            <p className="flex items-center gap-3 font-bold"><span className="grid h-9 w-9 -rotate-12 place-items-center rounded-full border-[3px] border-[#4f6426] text-[#4f6426] dark:border-[#a9c56c] dark:text-[#a9c56c]"><Check className="h-5 w-5" strokeWidth={3.4} aria-hidden /></span>Geschafft!</p>
          ) : (
            <button type="button" onClick={handleStart} className="map-go">Los geht’s <ArrowRight className="h-5 w-5" aria-hidden /></button>
          )}
        </div>
      </motion.div>
    </>
  );
};

export default TaleaMapNodeSheet;
