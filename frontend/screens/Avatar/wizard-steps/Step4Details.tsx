import React from 'react';

import { ImageUploadCamera } from '../../../components/avatar-form/ImageUploadCamera';
import { SpecialFeaturesSelector } from '../../../components/avatar-form/SpecialFeaturesSelector';
import type { AvatarFormData } from '../../../types/avatarForm';
import { StepTitle } from './StepTitle';

interface Step4DetailsProps {
  formData: AvatarFormData;
  updateFormData: (updates: Partial<AvatarFormData>) => void;
  referenceImageUrl?: string;
  onReferenceImageChange: (url?: string) => void;
}

export default function Step4Details({ formData, updateFormData, referenceImageUrl, onReferenceImageChange }: Step4DetailsProps) {
  return (
    <div className="space-y-8">
      <StepTitle title="Was gehört noch dazu?">Brille, Krone, Flügel: Kleb an, was deinen Avatar besonders macht.</StepTitle>
      <SpecialFeaturesSelector value={formData.specialFeatures} onChange={(specialFeatures) => updateFormData({ specialFeatures })} />

      <label className="block">
        <span className="studio-legend">Noch etwas, das man immer sieht? <small>wenn du magst</small></span>
        <textarea
          value={formData.additionalDescription || ''}
          onChange={(event) => updateFormData({ additionalDescription: event.target.value })}
          placeholder="Zum Beispiel: eine Zahnlücke und gelbe Gummistiefel"
          rows={3}
          className="studio-input resize-none"
        />
      </label>

      <div>
        <p className="studio-legend">Foto als Vorlage <small>wenn du magst</small></p>
        <p className="-mt-1.5 mb-3 text-[15.5px] text-[var(--talea-text-secondary)]">Auch ein Foto von deinem Kuscheltier geht.</p>
        <ImageUploadCamera onImageSelected={onReferenceImageChange} currentImage={referenceImageUrl} onClearImage={() => onReferenceImageChange(undefined)} />
      </div>
    </div>
  );
}
