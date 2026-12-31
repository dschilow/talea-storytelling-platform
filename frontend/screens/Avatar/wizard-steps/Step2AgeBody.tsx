import React from 'react';

import { AgeHeightSliders } from '../../../components/avatar-form/AgeHeightSliders';
import { BodyBuildSelector } from '../../../components/avatar-form/BodyBuildSelector';
import { isHumanCharacter, type AvatarFormData } from '../../../types/avatarForm';
import { StepTitle } from './StepTitle';

interface Step2AgeBodyProps {
  formData: AvatarFormData;
  updateFormData: (updates: Partial<AvatarFormData>) => void;
  childMode?: boolean;
}

export default function Step2AgeBody({ formData, updateFormData, childMode = false }: Step2AgeBodyProps) {
  const human = isHumanCharacter(formData.characterType);
  return (
    <div className="space-y-8">
      <StepTitle title={human ? 'Wie alt und wie groß?' : 'Wie alt ist es?'}>{human ? 'Die Messlatte neben der Figur zeigt die Größe.' : 'Kleine Figuren sind jung, große erwachsen.'}</StepTitle>
      <AgeHeightSliders
        age={formData.age}
        height={formData.height}
        characterType={formData.characterType}
        onAgeChange={(age) => updateFormData({ age })}
        onHeightChange={(height) => updateFormData({ height })}
        ageReadOnly={childMode}
        look={formData}
      />
      {human ? (
        <div>
          <p className="studio-legend">Körperbau</p>
          <BodyBuildSelector value={formData.bodyBuild} onChange={(bodyBuild) => updateFormData({ bodyBuild })} look={formData} />
        </div>
      ) : null}
    </div>
  );
}
