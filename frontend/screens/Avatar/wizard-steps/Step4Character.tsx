import React from 'react';

import { NarrativeProfileFields } from '../../../components/avatar-form/NarrativeProfileFields';
import type { AvatarFormData } from '../../../types/avatarForm';
import { StepTitle } from './StepTitle';

interface Step4CharacterProps {
  formData: AvatarFormData;
  updateFormData: (updates: Partial<AvatarFormData>) => void;
}

export default function Step4Character({ formData, updateFormData }: Step4CharacterProps) {
  return (
    <div className="space-y-8">
      <StepTitle title="Wie ist dein Avatar so?">So spricht und handelt er in Geschichten. Alles hier ist freiwillig und ändert das Bild nicht.</StepTitle>
      <NarrativeProfileFields formData={formData} updateFormData={updateFormData} />
    </div>
  );
}
