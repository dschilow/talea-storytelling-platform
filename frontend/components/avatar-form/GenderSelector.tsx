import React from 'react';

import { GENDERS, type GenderId } from '../../types/avatarForm';
import { PaperDoll } from '../paperdoll/PaperDoll';
import { PLAIN_LOOK, tileLabel, type DollLook } from '../paperdoll/dollLook';
import '../paperdoll/studio.css';

interface GenderSelectorProps {
  value: GenderId;
  onChange: (value: GenderId) => void;
  darkMode?: boolean;
  look?: DollLook;
}

export const GenderSelector: React.FC<GenderSelectorProps> = ({ value, onChange, look = PLAIN_LOOK }) => (
  <div className="grid max-w-md grid-cols-2 gap-3" data-cloth="mustard" role="group" aria-label="Geschlecht">
    {GENDERS.map((gender) => (
      <button key={gender.id} type="button" className="studio-tile" style={{ '--picture': '7.4rem' } as React.CSSProperties} aria-pressed={value === gender.id} onClick={() => onChange(gender.id)}>
        <PaperDoll look={{ ...look, gender: gender.id, hairStyle: look.hairStyle === 'short' && gender.id === 'female' ? 'braids' : look.hairStyle }} still />
        <span>{tileLabel(gender.labelDe)}</span>
      </button>
    ))}
  </div>
);

export default GenderSelector;
