import React, { forwardRef, memo } from 'react';
import { Check, Flame, Gift, Headphones, HelpCircle, Lock, Signpost, Sun, type LucideIcon } from 'lucide-react';

import type { BookCloth } from '@/components/book/bookCloth';
import { NavIcon } from '@/components/navigation/NavIcon';
import { useCutout } from '@/components/popup/useCutout';
import type { MapNode, NodeState, NodeType } from '../TaleaLearningPathTypes';

/** Each kind of station wears the cloth and the picture of its area. */
export const STATION: Record<NodeType, { label: string; cloth: BookCloth; icon: LucideIcon | 'dokus' | 'stories' }> = {
  DokuStop: { label: 'Doku', cloth: 'moss', icon: 'dokus' },
  QuizStop: { label: 'Quiz', cloth: 'petrol', icon: HelpCircle },
  StoryGate: { label: 'Geschichte', cloth: 'brick', icon: 'stories' },
  StudioStage: { label: 'Zuhören', cloth: 'berry', icon: Headphones },
  MemoryFire: { label: 'Lagerfeuer', cloth: 'mustard', icon: Flame },
  Fork: { label: 'Wegweiser', cloth: 'midnight', icon: Signpost },
};

export const StationIcon: React.FC<{ type: NodeType; className?: string }> = ({ type, className }) => {
  const { icon: Icon } = STATION[type];
  return typeof Icon === 'string' ? <NavIcon name={Icon} active className={className} /> : <Icon className={className} strokeWidth={2} aria-hidden />;
};

const STATE_LABEL: Record<NodeState, string> = { locked: 'noch verschlossen', available: 'offen', done: 'geschafft', echo: 'offen, passt zu deiner Geschichte' };

/** The avatar as a paper figure next to the station it has reached. */
const Traveller: React.FC<{ imageUrl?: string | null; name?: string | null; flip: boolean }> = ({ imageUrl, name, flip }) => {
  const cut = useCutout(imageUrl, { size: 320 });
  return (
    <span className="map-traveller" data-flip={flip || undefined}>
      {imageUrl ? <img src={cut?.url ?? imageUrl} alt="" draggable={false} data-photo={cut ? undefined : ''} /> : null}
      <strong>{name ? `${name} ist hier` : 'Du bist hier'}</strong>
    </span>
  );
};

export interface GameMapNodeProps {
  node: MapNode;
  state: NodeState;
  /** The avatar stands here. */
  isHere: boolean;
  avatarName?: string | null;
  avatarImage?: string | null;
  isToday: boolean;
  isSelected: boolean;
  mapY: number;
  xPercent: number;
  onClick: () => void;
}

const GameMapNode = forwardRef<HTMLDivElement, GameMapNodeProps>(({ node, state, isHere, avatarName, avatarImage, isToday, isSelected, mapY, xPercent, onClick }, ref) => {
  const locked = state === 'locked';
  const done = state === 'done';
  return (
    <div
      ref={ref}
      className="map-station"
      data-state={state}
      data-cloth={STATION[node.type].cloth}
      data-side={xPercent < 30 ? 'left' : xPercent > 70 ? 'right' : undefined}
      data-selected={isSelected || undefined}
      style={{ top: mapY, left: `${xPercent}%` }}
    >
      {isHere ? <Traveller imageUrl={avatarImage} name={avatarName} flip={xPercent > 58} /> : null}
      <button type="button" onClick={onClick} disabled={locked} aria-label={`${STATION[node.type].label}: ${node.title}, ${STATE_LABEL[state]}`}>
        <span className="map-badge">
          <StationIcon type={node.type} className="map-badge-icon" />
        </span>
        {locked ? <span className="map-mark map-mark--lock"><Lock aria-hidden /></span> : null}
        {done ? <span className="map-mark map-mark--done"><Check strokeWidth={3.4} aria-hidden /></span> : null}
        {!locked && !done && node.rewardPreview?.chestPossible ? <span className="map-mark map-mark--gift"><Gift aria-hidden /></span> : null}
        {isToday && !locked ? <span className="map-mark map-mark--today"><Sun aria-hidden /></span> : null}
        <span className="map-label">{node.title}</span>
      </button>
    </div>
  );
});
GameMapNode.displayName = 'GameMapNode';

export default memo(GameMapNode);
