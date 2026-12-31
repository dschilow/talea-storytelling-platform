import React, { useMemo } from 'react';

import { NARRATIVE_TRAIT_OPTIONS, type AvatarFormData } from '../../types/avatarForm';
import '../paperdoll/studio.css';

interface NarrativeProfileFieldsProps {
  formData: AvatarFormData;
  updateFormData: (updates: Partial<AvatarFormData>) => void;
  compact?: boolean;
}

const MAX_TRAITS = 4;

export function NarrativeProfileFields({
  formData,
  updateFormData,
  compact = false,
}: NarrativeProfileFieldsProps) {
  const selectedTraits = useMemo(
    () => new Set(formData.characterTraits),
    [formData.characterTraits],
  );

  const toggleTrait = (trait: string) => {
    const next = new Set(selectedTraits);
    if (next.has(trait)) {
      next.delete(trait);
    } else if (next.size < MAX_TRAITS) {
      next.add(trait);
    }
    updateFormData({ characterTraits: [...next] });
  };

  return (
    <div className={compact ? 'space-y-6' : 'space-y-8'} data-cloth="mustard">
      <fieldset>
        <legend className="studio-legend">Vor allem ist dein Avatar …</legend>
        <div className="studio-words" role="radiogroup" aria-label="Kern der Persönlichkeit">
          {NARRATIVE_TRAIT_OPTIONS.map((option) => {
            const selected = formData.dominantPersonality === option.id;
            return (
              <button key={option.id} type="button" role="radio" aria-checked={selected} onClick={() => updateFormData({ dominantPersonality: selected ? '' : option.id })} className="studio-tile studio-word">
                {option.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="studio-legend">Und außerdem … <small>bis zu {MAX_TRAITS}</small></legend>
        <div className="studio-words">
          {NARRATIVE_TRAIT_OPTIONS.map((option) => {
            const selected = selectedTraits.has(option.id);
            return (
              <button key={option.id} type="button" aria-pressed={selected} disabled={!selected && selectedTraits.size >= MAX_TRAITS} onClick={() => toggleTrait(option.id)} className="studio-tile studio-word">
                {option.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label className="block">
        <span className="studio-legend">Eine kleine Eigenart</span>
        <textarea value={formData.quirk} onChange={(event) => updateFormData({ quirk: event.target.value })} maxLength={180} rows={2} placeholder="Zum Beispiel: sortiert vor jeder Antwort drei Dinge" className="studio-input resize-none" />
      </label>

      <label className="block">
        <span className="studio-legend">Lieblingssatz <small>höchstens einmal pro Geschichte</small></span>
        <input value={formData.catchphrase} onChange={(event) => updateFormData({ catchphrase: event.target.value })} maxLength={120} placeholder="Zum Beispiel: Ich habe da eine Idee!" className="studio-input" />
      </label>

      <label className="block">
        <span className="studio-legend">Was war früher? <small>ein Detail, das wichtig werden kann</small></span>
        <textarea value={formData.backstory} onChange={(event) => updateFormData({ backstory: event.target.value })} maxLength={520} rows={3} placeholder="Zum Beispiel: hütet eine Schachtel mit Fundstücken" className="studio-input resize-none" />
      </label>
    </div>
  );
}
