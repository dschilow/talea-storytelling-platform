import React from 'react';
import { Check, Paintbrush, RefreshCw } from 'lucide-react';

import {
  CHARACTER_TYPES,
  EYE_COLORS,
  FUR_COLORS_ANIMAL,
  HAIR_COLORS,
  HAIR_STYLES,
  NARRATIVE_TRAIT_OPTIONS,
  SKIN_TONES_HUMAN,
  SPECIAL_FEATURES,
  growsHair,
  hasSkin,
  isAnimalCharacter,
  isHumanCharacter,
  type AvatarFormData,
} from '../../../types/avatarForm';
import { StepTitle } from './StepTitle';

interface Step5PreviewProps {
  formData: AvatarFormData;
  previewUrl?: string;
  isGeneratingPreview: boolean;
  onGeneratePreview: () => void;
  onCreateAvatar: () => void;
  isCreating: boolean;
  childMode?: boolean;
}

const labelOf = (list: ReadonlyArray<{ id: string; labelDe: string }>, id: string) => list.find((entry) => entry.id === id)?.labelDe;
const traitOf = (id: string) => NARRATIVE_TRAIT_OPTIONS.find((entry) => entry.id === id)?.label ?? id;

/** The passport of the new figure, and the two last steps: have it painted, then keep it. */
export default function Step5Preview({ formData, previewUrl, isGeneratingPreview, onGeneratePreview, onCreateAvatar, isCreating, childMode = false }: Step5PreviewProps) {
  const human = isHumanCharacter(formData.characterType);
  const skin = hasSkin(formData.characterType);
  const bald = formData.hairStyle === 'none' || formData.hairColor === 'none';
  const traits = [formData.dominantPersonality, ...formData.characterTraits].filter((trait, index, all) => trait && all.indexOf(trait) === index).map(traitOf);
  const rows: Array<[string, string | undefined | false]> = [
    ['Wesen', formData.characterType === 'other' ? formData.customCharacterType || 'Anderes' : labelOf(CHARACTER_TYPES, formData.characterType)],
    ['Alter', formData.age < 1 ? `${Math.round(formData.age * 12)} Monate` : `${formData.age.toLocaleString('de-DE')} ${formData.age === 1 ? 'Jahr' : 'Jahre'}`],
    ['Größe', human && `${formData.height} cm`],
    [skin ? 'Haut' : isAnimalCharacter(formData.characterType) ? 'Fell' : 'Farbe', labelOf(skin ? SKIN_TONES_HUMAN : FUR_COLORS_ANIMAL, formData.skinTone)],
    ['Haare', growsHair(formData.characterType) && (bald ? 'keine' : `${labelOf(HAIR_COLORS, formData.hairColor)}, ${labelOf(HAIR_STYLES, formData.hairStyle)?.toLowerCase()}`)],
    ['Augen', labelOf(EYE_COLORS, formData.eyeColor)],
    ['Dazu', formData.specialFeatures.map((id) => labelOf(SPECIAL_FEATURES, id)).join(', ')],
    ['Ist', traits.join(', ')],
    ['Eigenart', formData.quirk.trim()],
  ];
  const nameless = !formData.name.trim();

  return (
    <div className="space-y-7">
      <StepTitle title={isGeneratingPreview ? 'Der Pinsel ist schon unterwegs' : previewUrl ? `Das ist ${formData.name.trim() || 'dein Avatar'}!` : 'Jetzt wird gemalt'}>
        {isGeneratingPreview
          ? 'Aus deiner Papierfigur entsteht gerade das Bild. Das dauert einen Moment.'
          : previewUrl
            ? 'Gefällt dir das Bild? Dann stell den Avatar zu deinen Figuren.'
            : 'Deine Papierfigur ist fertig. Talea malt daraus das Bild für alle Geschichten.'}
      </StepTitle>

      <dl className="studio-pass">
        {rows.filter((row): row is [string, string] => Boolean(row[1])).map(([term, text]) => (
          <div key={term}><dt>{term}</dt><dd>{text}</dd></div>
        ))}
      </dl>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <button type="button" onClick={onGeneratePreview} disabled={isGeneratingPreview || nameless} className={`studio-key ${previewUrl ? 'studio-key--quiet order-2' : ''}`}>
          {isGeneratingPreview ? <RefreshCw className="h-5 w-5 motion-safe:animate-spin" aria-hidden /> : <Paintbrush className="h-5 w-5" aria-hidden />}
          <span aria-live="polite">{isGeneratingPreview ? 'Wird gemalt …' : previewUrl ? 'Noch einmal malen' : 'Bild malen lassen'}</span>
        </button>
        <button type="button" onClick={onCreateAvatar} disabled={isCreating || isGeneratingPreview || nameless} className={`studio-key ${previewUrl ? '' : 'studio-key--quiet'}`}>
          <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
          {previewUrl ? (childMode ? 'Kind-Avatar anlegen' : 'Avatar anlegen') : 'Ohne Bild anlegen'}
        </button>
      </div>

      <p className="text-[15.5px] leading-snug text-[var(--talea-text-secondary)]">Alle Eigenschaften beginnen bei 0. Mit jeder Geschichte und jeder Doku wächst dein Avatar.</p>
    </div>
  );
}
