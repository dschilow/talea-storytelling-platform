import React from 'react';

import { BODY_BUILDS, type BodyBuildId } from '../../types/avatarForm';
import { PaperDoll } from '../paperdoll/PaperDoll';
import { PLAIN_LOOK, type DollLook } from '../paperdoll/dollLook';
import '../paperdoll/studio.css';

interface BodyBuildSelectorProps {
  value: BodyBuildId;
  onChange: (value: BodyBuildId) => void;
  darkMode?: boolean;
  look?: DollLook;
}

export const BodyBuildSelector: React.FC<BodyBuildSelectorProps> = ({ value, onChange, look = PLAIN_LOOK }) => (
  <div className="grid max-w-lg grid-cols-3 gap-3" data-cloth="mustard" role="group" aria-label="Körperbau">
    {BODY_BUILDS.map((build) => (
      <button key={build.id} type="button" className="studio-tile" style={{ '--picture': '7rem' } as React.CSSProperties} aria-pressed={value === build.id} onClick={() => onChange(build.id)}>
        <PaperDoll look={{ ...look, bodyBuild: build.id }} still />
        <span>{build.labelDe}</span>
      </button>
    ))}
  </div>
);

export default BodyBuildSelector;
