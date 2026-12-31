import React from 'react';
import { motion } from 'framer-motion';

import { CHARACTER_TYPES, startingLook, type CharacterTypeId } from '../../types/avatarForm';
import { PaperDoll } from '../paperdoll/PaperDoll';
import { PLAIN_LOOK, type DollLook } from '../paperdoll/dollLook';
import '../paperdoll/studio.css';

interface CharacterTypeSelectorProps {
  value: CharacterTypeId;
  onChange: (value: CharacterTypeId) => void;
  customValue?: string;
  onCustomChange?: (value: string) => void;
  darkMode?: boolean;
  allowedTypes?: CharacterTypeId[];
}

/** Every kind of figure in the colours it starts with. */
const TYPICAL: Partial<Record<CharacterTypeId, Partial<DollLook>>> = {
  human: { skinTone: 'light' }, unicorn: { hairColor: 'colorful', hairStyle: 'long' }, fairy: { gender: 'female', hairStyle: 'ponytail', hairColor: 'red' },
  robot: { eyeColor: 'amber' }, alien: { eyeColor: 'green' }, wizard: { age: 60 }, dragon: { eyeColor: 'green' },
};
const typical = Object.fromEntries(CHARACTER_TYPES.map(({ id }) => [id, { ...PLAIN_LOOK, age: 5, ...startingLook(id), ...TYPICAL[id], characterType: id }])) as Record<CharacterTypeId, DollLook>;

export const CharacterTypeSelector: React.FC<CharacterTypeSelectorProps> = ({ value, onChange, customValue, onCustomChange, allowedTypes }) => (
  <div data-cloth="mustard">
    <div className="studio-tiles" role="group" aria-label="Art der Figur">
      {CHARACTER_TYPES.filter((type) => !allowedTypes || allowedTypes.includes(type.id)).map((type) => (
        <button key={type.id} type="button" className="studio-tile" aria-pressed={value === type.id} onClick={() => onChange(type.id)}>
          <PaperDoll look={typical[type.id]} crop="bust" still />
          <span>{type.labelDe}</span>
        </button>
      ))}
    </div>
    {value === 'other' && onCustomChange ? (
      <motion.label initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 block">
        <span className="studio-legend">Was für ein Wesen ist es?</span>
        <input type="text" value={customValue || ''} onChange={(event) => onCustomChange(event.target.value)} placeholder="Zum Beispiel ein sprechender Baum" className="studio-input" />
      </motion.label>
    ) : null}
  </div>
);

export default CharacterTypeSelector;
