import React from 'react';

import { EyeColorSelector, HairColorSelector, HairStyleSelector, SkinFurColorSelector } from '../../../components/avatar-form/ColorSelector';
import { growsHair, type AvatarFormData } from '../../../types/avatarForm';
import { StepTitle } from './StepTitle';

interface Step3AppearanceProps {
  formData: AvatarFormData;
  updateFormData: (updates: Partial<AvatarFormData>) => void;
}

export default function Step3Appearance({ formData, updateFormData }: Step3AppearanceProps) {
  return (
    <div className="space-y-8">
      <StepTitle title="Wie sieht dein Avatar aus?">Probier aus, was passt. Die Figur zeigt dir jede Farbe sofort.</StepTitle>
      <SkinFurColorSelector value={formData.skinTone} onChange={(skinTone) => updateFormData({ skinTone })} characterType={formData.characterType} />
      {growsHair(formData.characterType) ? (
        <>
          <HairStyleSelector value={formData.hairStyle} onChange={(hairStyle) => updateFormData({ hairStyle })} look={formData} />
          <HairColorSelector value={formData.hairColor} onChange={(hairColor) => updateFormData({ hairColor })} />
        </>
      ) : null}
      <EyeColorSelector value={formData.eyeColor} onChange={(eyeColor) => updateFormData({ eyeColor })} />
    </div>
  );
}
