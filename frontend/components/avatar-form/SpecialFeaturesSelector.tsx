import React from 'react';

import { SPECIAL_FEATURES, type SpecialFeatureId } from '../../types/avatarForm';
import { FeaturePicture } from '../paperdoll/PaperDoll';
import { tileLabel } from '../paperdoll/dollLook';
import '../paperdoll/studio.css';

interface SpecialFeaturesSelectorProps {
  value: SpecialFeatureId[];
  onChange: (value: SpecialFeatureId[]) => void;
  maxSelections?: number;
  darkMode?: boolean;
}

/** The drawer with everything that can be stuck onto the figure. */
export const SpecialFeaturesSelector: React.FC<SpecialFeaturesSelectorProps> = ({ value, onChange, maxSelections = 5 }) => {
  const full = value.length >= maxSelections;
  return (
    <div data-cloth="mustard" role="group" aria-label="Besondere Merkmale">
      <p className="studio-legend">
        Zum Ankleben <small aria-live="polite">{full ? `${maxSelections} von ${maxSelections}: Nimm erst etwas weg.` : `${value.length} von ${maxSelections}`}</small>
      </p>
      <div className="studio-tiles" style={{ '--picture': '4.2rem' } as React.CSSProperties}>
        {SPECIAL_FEATURES.map((feature) => {
          const on = value.includes(feature.id);
          return (
            <button
              key={feature.id}
              type="button"
              className="studio-tile"
              aria-pressed={on}
              disabled={!on && full}
              onClick={() => onChange(on ? value.filter((id) => id !== feature.id) : [...value, feature.id])}
            >
              <FeaturePicture id={feature.id} />
              <span>{tileLabel(feature.labelDe)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default SpecialFeaturesSelector;
