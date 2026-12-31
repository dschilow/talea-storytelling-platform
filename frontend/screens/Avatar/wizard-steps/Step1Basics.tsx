import React from 'react';

import { CharacterTypeSelector } from '../../../components/avatar-form/CharacterTypeSelector';
import { GenderSelector } from '../../../components/avatar-form/GenderSelector';
import type { AvatarFormData } from '../../../types/avatarForm';
import { StepTitle } from './StepTitle';

interface Step1BasicsProps {
  formData: AvatarFormData;
  updateFormData: (updates: Partial<AvatarFormData>) => void;
  childMode?: boolean;
}

export default function Step1Basics({ formData, updateFormData, childMode = false }: Step1BasicsProps) {
  return (
    <div className="space-y-8">
      <StepTitle title={childMode ? 'So erscheint dein Kind in Geschichten' : 'Wer soll es werden?'}>
        {childMode ? 'Dieser Avatar ist dein Kind selbst. Er ist immer ein Mensch und gehört nur zu diesem Profil.' : 'Such dir ein Wesen aus und gib ihm einen Namen.'}
      </StepTitle>

      {childMode ? null : (
        <CharacterTypeSelector
          value={formData.characterType}
          onChange={(characterType) => updateFormData(characterType === 'other' ? { characterType } : { characterType, customCharacterType: undefined })}
          customValue={formData.customCharacterType}
          onCustomChange={(value) => updateFormData({ customCharacterType: value })}
        />
      )}

      <label className="block">
        <span className="studio-legend">Name</span>
        <input
          id="avatar-name"
          type="text"
          value={formData.name}
          readOnly={childMode}
          autoComplete="off"
          onChange={(event) => updateFormData({ name: event.target.value })}
          placeholder="Wie heißt dein Avatar?"
          className="studio-input !text-[1.2rem]"
        />
        {childMode ? <span className="mt-2 block text-[15px] text-[var(--talea-text-secondary)]">Der Name kommt aus dem Kinderprofil.</span> : null}
      </label>

      <div>
        <p className="studio-legend">Junge oder Mädchen?</p>
        <GenderSelector value={formData.gender} onChange={(gender) => updateFormData({ gender })} look={formData} />
      </div>
    </div>
  );
}
