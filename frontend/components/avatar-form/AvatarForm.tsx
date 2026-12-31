import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Paintbrush, RefreshCw } from 'lucide-react';

import Step1Basics from '../../screens/Avatar/wizard-steps/Step1Basics';
import Step2AgeBody from '../../screens/Avatar/wizard-steps/Step2AgeBody';
import Step3Appearance from '../../screens/Avatar/wizard-steps/Step3Appearance';
import Step4Character from '../../screens/Avatar/wizard-steps/Step4Character';
import Step4Details from '../../screens/Avatar/wizard-steps/Step4Details';
import { StepTitle } from '../../screens/Avatar/wizard-steps/StepTitle';
import {
  DEFAULT_AVATAR_FORM_DATA,
  getAvatarVisualPromptSignature,
  startingLook,
  type AvatarFormData,
} from '../../types/avatarForm';
import { Studio } from '../paperdoll/Studio';

interface AvatarFormProps {
  initialData?: Partial<AvatarFormData>;
  onChange?: (data: AvatarFormData) => void;
  onPreview?: (data: AvatarFormData, referenceImageUrl?: string) => void;
  previewUrl?: string;
  isGeneratingPreview?: boolean;
  /** Shown above the choices for hair, eyes and skin. */
  lookTool?: React.ReactNode;
  childMode?: boolean;
  lockedName?: string;
  lockedAge?: number;
  onPreviewInvalidated?: () => void;
  onComplete?: () => void;
  isCompleting?: boolean;
}

const STATIONS = [
  { key: 'who', label: 'Wer?' },
  { key: 'body', label: 'Körper' },
  { key: 'look', label: 'Aussehen' },
  { key: 'character', label: 'Charakter' },
  { key: 'extras', label: 'Extras' },
  { key: 'picture', label: 'Bild' },
];

function enforceChildIdentity(
  data: AvatarFormData,
  childMode: boolean,
  lockedName?: string,
  lockedAge?: number
): AvatarFormData {
  if (!childMode) return data;

  return {
    ...data,
    name: lockedName ?? data.name,
    age: Number.isFinite(lockedAge) ? Number(lockedAge) : data.age,
    characterType: 'human',
    customCharacterType: undefined,
  };
}

export const AvatarForm: React.FC<AvatarFormProps> = ({
  initialData,
  onChange,
  onPreview,
  previewUrl,
  isGeneratingPreview = false,
  lookTool,
  childMode = false,
  lockedName,
  lockedAge,
  onPreviewInvalidated,
  onComplete,
  isCompleting = false,
}) => {
  const [formData, setFormData] = useState<AvatarFormData>(() =>
    enforceChildIdentity(
      { ...DEFAULT_AVATAR_FORM_DATA, ...initialData },
      childMode,
      lockedName,
      lockedAge
    )
  );
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | undefined>();
  const [station, setStation] = useState(0);

  const promptSignature = useMemo(
    () => getAvatarVisualPromptSignature(formData, referenceImageUrl),
    [formData, referenceImageUrl]
  );
  // The picture belongs to the look it was painted from; after a change the paper figure takes over again.
  const [painted, setPainted] = useState<{ url?: string; signature?: string }>({});
  useEffect(() => {
    if (previewUrl !== painted.url) {
      setPainted({ url: previewUrl, signature: promptSignature });
    } else if (previewUrl && painted.signature !== promptSignature) {
      onPreviewInvalidated?.();
    }
  }, [onPreviewInvalidated, painted, previewUrl, promptSignature]);
  const upToDate = Boolean(previewUrl) && (painted.url !== previewUrl || painted.signature === promptSignature);

  useEffect(() => {
    if (initialData) {
      setFormData((previous) =>
        enforceChildIdentity(
          { ...previous, ...initialData },
          childMode,
          lockedName,
          lockedAge
        )
      );
    }
  }, [childMode, initialData, lockedAge, lockedName]);

  // Two choices in one tap (an age and its usual height) build on each other.
  const latest = useRef(formData);
  useEffect(() => { latest.current = formData; }, [formData]);
  const updateFormData = useCallback(
    (updates: Partial<AvatarFormData>) => {
      const next = enforceChildIdentity({ ...latest.current, ...updates }, childMode, lockedName, lockedAge);
      latest.current = next;
      setFormData(next);
      onChange?.(next);
    },
    [childMode, lockedAge, lockedName, onChange]
  );

  const changeLook = useCallback(
    (updates: Partial<AvatarFormData>) => {
      updateFormData(updates.characterType ? { ...updates, ...startingLook(updates.characterType, formData) } : updates);
    },
    [formData, updateFormData]
  );

  const named = formData.name.trim().length > 0;
  const renderStation = () => {
    switch (STATIONS[station].key) {
      case 'who': return <Step1Basics formData={formData} updateFormData={changeLook} childMode={childMode} />;
      case 'body': return <Step2AgeBody formData={formData} updateFormData={updateFormData} childMode={childMode} />;
      case 'look': return <><Step3Appearance formData={formData} updateFormData={updateFormData} />{lookTool}</>;
      case 'character': return <Step4Character formData={formData} updateFormData={updateFormData} />;
      case 'extras': return <Step4Details formData={formData} updateFormData={updateFormData} referenceImageUrl={referenceImageUrl} onReferenceImageChange={setReferenceImageUrl} />;
      default:
        return (
          <div className="space-y-7">
            <StepTitle title={isGeneratingPreview ? 'Der Pinsel ist schon unterwegs' : upToDate ? 'Das Bild passt zur Figur' : 'Das Bild ist noch das alte'}>
              {isGeneratingPreview
                ? 'Aus deiner Papierfigur entsteht gerade das neue Bild.'
                : upToDate
                  ? 'So sieht dein Avatar in neuen Geschichten aus. Du kannst ihn jederzeit neu malen lassen.'
                  : 'Du hast das Aussehen geändert. Lass ein neues Bild malen, damit beides zusammenpasst.'}
            </StepTitle>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {onPreview ? (
                <button type="button" onClick={() => onPreview(formData, referenceImageUrl)} disabled={isGeneratingPreview || !named} className={`studio-key ${upToDate ? 'studio-key--quiet order-2' : ''}`}>
                  {isGeneratingPreview ? <RefreshCw className="h-5 w-5 motion-safe:animate-spin" aria-hidden /> : <Paintbrush className="h-5 w-5" aria-hidden />}
                  <span aria-live="polite">{isGeneratingPreview ? 'Wird gemalt …' : 'Bild neu malen lassen'}</span>
                </button>
              ) : null}
              {onComplete ? (
                <button type="button" onClick={onComplete} disabled={isCompleting || isGeneratingPreview || !named} className={`studio-key ${upToDate ? '' : 'studio-key--quiet'}`}>
                  <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
                  {isCompleting ? 'Wird gespeichert …' : 'Speichern'}
                </button>
              ) : null}
            </div>
          </div>
        );
    }
  };

  return (
    <Studio
      stations={STATIONS}
      active={station}
      onGo={setStation}
      missing={named ? undefined : { hint: 'Dein Avatar braucht einen Namen.', fieldId: 'avatar-name' }}
      stage={{ look: formData, name: formData.name.trim(), focus: STATIONS[station].key === 'look' ? 'head' : 'full', pictureUrl: upToDate ? previewUrl : undefined, painting: isGeneratingPreview }}
    >
      {renderStation()}
    </Studio>
  );
};

export default AvatarForm;
