import React from 'react';
import { Trash2 } from 'lucide-react';

import { TaleaCardMenu } from '@/components/talea/TaleaCardMenu';
import { useCutout } from '@/components/popup/useCutout';
import './FamilyStage.css';

interface FamilyMember { id: string; name: string; imageUrl?: string; avatarRole?: 'child' | 'companion' }

interface FamilyStageProps<T extends FamilyMember> {
  avatars: T[];
  label: string;
  newLabel: string;
  deleteLabel: string;
  actionsLabel: string;
  onOpen: (avatar: T) => void;
  onDelete: (avatar: T) => void;
  onCreate: () => void;
}

const height = (avatar: FamilyMember) => {
  if (avatar.avatarRole === 'child') return 100;
  const sum = Array.from(avatar.id).reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return 82 + (sum % 5) * 3;
};

const Member: React.FC<{ avatar: FamilyMember; index: number; onOpen: () => void }> = ({ avatar, index, onOpen }) => {
  const cut = useCutout(avatar.imageUrl);
  return (
    <button type="button" onClick={onOpen} className="family-hit hero-hit" style={{ '--h': height(avatar) / 100, '--i': index } as React.CSSProperties}>
      <span className="family-figure">
        {cut ? <img src={cut.url} alt="" draggable={false} className="hero-stage-cut" />
          : cut === null && avatar.imageUrl ? <img src={avatar.imageUrl} alt="" draggable={false} className="family-photo" />
            : null}
      </span>
      <span className="family-tag talea-hand">{avatar.name}</span>
    </button>
  );
};

/** All figures of the family in one landscape of cut paper. The gap at the end waits for the next one. */
export const FamilyStage = <T extends FamilyMember>({ avatars, label, newLabel, deleteLabel, actionsLabel, onOpen, onDelete, onCreate }: FamilyStageProps<T>) => (
  <div className="family">
    <svg aria-hidden className="family-scene" viewBox="0 0 1200 340" preserveAspectRatio="xMidYMax slice">
      <circle className="fs-sun" cx="742" cy="96" r="62" />
      <g className="fs-cloud">
        <path d="M150 92a17 17 0 0 1 3-34 29 29 0 0 1 54-10 24 24 0 0 1 38 14 15 15 0 0 1 0 30Z" />
        <path d="M932 64a13 13 0 0 1 2-26 22 22 0 0 1 42-7 19 19 0 0 1 29 11 11 11 0 0 1 0 22Z" />
        <path d="M486 58a10 10 0 0 1 2-20 17 17 0 0 1 31-6 14 14 0 0 1 22 9 8.5 8.5 0 0 1 0 17Z" />
      </g>
      <g className="fs-far"><path d="M-20 214c130-62 262-66 402-26 150 42 236 22 372-10 168-40 318-32 466 22v160H-20Z" /></g>
      <g className="fs-trees">
        {[[58, 236, 1.15], [128, 250, 0.82], [346, 226, 0.72], [612, 236, 0.86], [864, 214, 0.78], [1076, 234, 0.92], [1152, 250, 1.24]].map(([x, y, s]) => (
          <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M-4 34V-20c-17 3-29-8-28-22-13-9-11-29 3-34 2-19 25-28 39-16 17-4 31 12 25 27 12 11 6 31-9 33-3 9-13 14-22 12v54Z" />
        ))}
      </g>
      <g className="fs-firs">
        {[[236, 262, 0.86], [282, 268, 0.62], [508, 262, 0.7], [742, 254, 0.74], [962, 256, 0.9], [1006, 262, 0.64]].map(([x, y, s]) => (
          <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0-112 23-72H13l21 34H20l24 40H6v32H-6V2h-38l24-40h-14l21-34h-10Z" />
        ))}
      </g>
      <g className="fs-mid"><path d="M-20 268c180-34 340-22 520-8 210 16 420-16 720 2v98H-20Z" /></g>
    </svg>
    <ul className="family-row" aria-label={label}>
      {avatars.map((avatar, index) => (
        <li key={avatar.id} className="group family-member">
          <Member avatar={avatar} index={index} onOpen={() => onOpen(avatar)} />
          <TaleaCardMenu actions={[{ label: deleteLabel, icon: <Trash2 className="h-4 w-4" />, onSelect: () => onDelete(avatar), destructive: true }]} label={`${actionsLabel}: ${avatar.name}`} tone="surface" revealOnHover className="family-menu !absolute" />
        </li>
      ))}
      <li className="family-member">
        <button type="button" onClick={onCreate} className="family-hit" style={{ '--h': 0.88, '--i': avatars.length } as React.CSSProperties}>
          <span className="family-figure">
            <svg aria-hidden viewBox="0 0 120 220" className="family-gap">
              <path d="M60 8c21 0 35 15 35 34 0 12-6 22-14 28 18 6 25 20 28 40l6 34c2 10-12 14-15 4l-8-26-2 34 6 48c1 9-5 12-12 12H71c-5 0-7-3-7-8l-4-34-4 34c0 5-2 8-7 8H36c-7 0-13-3-12-12l6-48-2-34-8 26c-3 10-17 6-15-4l6-34c3-20 10-34 28-40-8-6-14-16-14-28C25 23 39 8 60 8Z" />
              <path className="family-plus" d="M60 92v44M38 114h44" />
            </svg>
          </span>
          <span className="family-tag family-tag--new">{newLabel}</span>
        </button>
      </li>
    </ul>
    <svg aria-hidden className="family-grass" viewBox="0 0 1200 70" preserveAspectRatio="xMidYMax slice">
      <path d="M-20 34c60-6 100-4 150-4l-6-22 13 20 4-28 7 28 13-18-5 21c90 2 150 6 240 4l-8-20 13 18 3-25 7 26 13-17-5 20c80 0 160-8 260-6l-6-21 12 19 5-27 6 28 14-19-6 22c90 2 170 8 250 5l-7-19 12 17 4-24 7 25 12-16-5 19c70 0 160-4 230-2v60H-20Z" />
    </svg>
  </div>
);

export default FamilyStage;
