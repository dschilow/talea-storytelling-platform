import React from 'react';

import {
  EYE_COLORS,
  FUR_COLORS_ANIMAL,
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES_HUMAN,
  isAnimalCharacter,
  hasSkin,
  type CharacterTypeId,
  type EyeColorId,
  type HairColorId,
  type HairStyleId,
} from '../../types/avatarForm';
import { PaperDoll } from '../paperdoll/PaperDoll';
import { EYES, FUR, HAIR, PLAIN_LOOK, SKIN, tileLabel, type DollLook } from '../paperdoll/dollLook';
import '../paperdoll/studio.css';

const strips = (...colours: string[]) => `linear-gradient(100deg, ${colours.map((c, i) => `${c} ${(i * 100) / colours.length}% ${((i + 1) * 100) / colours.length}%`).join(', ')})`;
const spots = 'radial-gradient(circle at 30% 34%, #8d5a35 0 17%, transparent 18%), radial-gradient(circle at 72% 62%, #8d5a35 0 14%, transparent 15%), radial-gradient(circle at 36% 80%, #8d5a35 0 9%, transparent 10%), #f1e6d4';
const stripes = 'repeating-linear-gradient(165deg, #dd8a3c 0 9px, #4b3021 9px 14px)';

const Dot: React.FC<{ colour: string; label: string; selected: boolean; eye?: boolean; onClick: () => void }> = ({ colour, label, selected, eye, onClick }) => (
  <button type="button" className="studio-dot" data-eye={eye ? '' : undefined} aria-pressed={selected} onClick={onClick}>
    <i style={{ '--dot': colour } as React.CSSProperties} />
    <span>{label}</span>
  </button>
);

const Drawer: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div role="group" aria-label={title} data-cloth="mustard">
    <p className="studio-legend">{title}</p>
    {children}
  </div>
);

export const HairColorSelector: React.FC<{ value: HairColorId; onChange: (value: HairColorId) => void; darkMode?: boolean }> = ({ value, onChange }) => (
  <Drawer title="Haarfarbe">
    <div className="studio-dots">
      {HAIR_COLORS.map((colour) => (
        <Dot
          key={colour.id}
          label={colour.labelDe}
          colour={colour.id === 'colorful' ? strips('#b8452a', '#e3ad3b', '#2f8f86') : colour.id === 'none' ? 'repeating-linear-gradient(135deg, #f6ecd8 0 6px, #e3d2b2 6px 8px)' : HAIR[colour.id]}
          selected={value === colour.id}
          onClick={() => onChange(colour.id)}
        />
      ))}
    </div>
  </Drawer>
);

export const HairStyleSelector: React.FC<{ value: HairStyleId; onChange: (value: HairStyleId) => void; darkMode?: boolean; look?: DollLook }> = ({ value, onChange, look = PLAIN_LOOK }) => (
  <Drawer title="Frisur">
    <div className="studio-tiles">
      {HAIR_STYLES.map((style) => (
        <button key={style.id} type="button" className="studio-tile" aria-pressed={value === style.id} onClick={() => onChange(style.id)}>
          <PaperDoll look={{ ...look, hairStyle: style.id, hairColor: look.hairColor === 'none' ? 'brown' : look.hairColor, specialFeatures: [] }} crop="bust" still />
          <span>{tileLabel(style.labelDe)}</span>
        </button>
      ))}
    </div>
  </Drawer>
);

export const EyeColorSelector: React.FC<{ value: EyeColorId; onChange: (value: EyeColorId) => void; darkMode?: boolean }> = ({ value, onChange }) => (
  <Drawer title="Augenfarbe">
    <div className="studio-dots">
      {EYE_COLORS.map((colour) => (
        <Dot key={colour.id} eye label={colour.labelDe} colour={EYES[colour.id][0] === EYES[colour.id][1] ? EYES[colour.id][0] : strips(...EYES[colour.id])} selected={value === colour.id} onClick={() => onChange(colour.id)} />
      ))}
    </div>
  </Drawer>
);

export const SkinFurColorSelector: React.FC<{ value: string; onChange: (value: string) => void; characterType: CharacterTypeId; darkMode?: boolean }> = ({ value, onChange, characterType }) => {
  const skin = hasSkin(characterType);
  const options = skin ? SKIN_TONES_HUMAN : FUR_COLORS_ANIMAL;
  return (
    <Drawer title={skin ? 'Hautfarbe' : isAnimalCharacter(characterType) ? 'Fellfarbe' : 'Farbe'}>
      <div className="studio-dots">
        {options.map((option) => (
          <Dot
            key={option.id}
            label={option.labelDe}
            colour={skin ? SKIN[option.id] : option.id === 'spotted' ? spots : option.id === 'striped' ? stripes : FUR[option.id]}
            selected={value === option.id}
            onClick={() => onChange(option.id)}
          />
        ))}
      </div>
    </Drawer>
  );
};
