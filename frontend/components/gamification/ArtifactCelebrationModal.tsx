import React from 'react';
import { Crown } from 'lucide-react';

import { PaperSheet, TreasureRound } from '@/components/book/PaperSheet';
import { TaleaActionButton } from '@/components/talea/TaleaPastelPrimitives';

// Types for the unlocked artifact from the pool system
export interface UnlockedArtifact {
  id: string;
  name: string;
  description: string;
  category: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary';
  emoji?: string;
  visualKeywords?: string[];
  imageUrl?: string;
}

interface ArtifactCelebrationModalProps {
  artifact: UnlockedArtifact | null;
  isVisible: boolean;
  onClose: () => void;
  onViewTreasureRoom?: () => void;
  /** When set, the modal celebrates a completed set whose crown reward this artifact is. */
  setName?: string;
}

const ArtifactCelebrationModal: React.FC<ArtifactCelebrationModalProps> = ({ artifact, isVisible, onClose, onViewTreasureRoom, setName }) => {
  if (!artifact) return null;
  return (
    <PaperSheet
      open={isVisible}
      onClose={onClose}
      cloth="mustard"
      title={setName ? 'Set vollendet!' : 'Ein neuer Schatz!'}
      subtitle={setName ? `Alle Schätze aus „${setName}“ gesammelt. Dafür gibt es diesen Kronen-Schatz.` : undefined}
    >
      <div className="text-center">
        <TreasureRound imageUrl={artifact.imageUrl} emoji={artifact.emoji || '💎'} cloth="mustard" />
        <p className="fin-lead inline-flex items-center gap-2">
          {setName ? <Crown className="h-6 w-6 text-[#a86f10] dark:text-[#eab95a]" aria-hidden /> : null}
          {artifact.name}
        </p>
        <p className="mt-2">{artifact.description}</p>
        <div className="mt-7 grid gap-2.5">
          {onViewTreasureRoom ? <TaleaActionButton onClick={onViewTreasureRoom} className="min-h-13 text-[16.5px]">Schatzkammer ansehen</TaleaActionButton> : null}
          <TaleaActionButton variant={onViewTreasureRoom ? 'secondary' : 'primary'} onClick={onClose} className="min-h-13 text-[16.5px]">
            {onViewTreasureRoom ? 'Weiter' : 'In die Schatzkammer legen'}
          </TaleaActionButton>
        </div>
      </div>
    </PaperSheet>
  );
};

export default ArtifactCelebrationModal;
