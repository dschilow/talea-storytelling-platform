import React from 'react';
import { Minus, Plus, Ruler } from 'lucide-react';

import { isHumanCharacter, type CharacterTypeId } from '../../types/avatarForm';
import { PaperDoll } from '../paperdoll/PaperDoll';
import { PLAIN_LOOK, type DollLook } from '../paperdoll/dollLook';
import '../paperdoll/studio.css';

interface AgeHeightSlidersProps {
  age: number;
  height: number;
  characterType: CharacterTypeId;
  onAgeChange: (age: number) => void;
  onHeightChange: (height: number) => void;
  darkMode?: boolean;
  ageReadOnly?: boolean;
  look?: DollLook;
}

/** Usual height in centimetres at a full year of age. */
const USUAL_HEIGHT = [50, 75, 85, 95, 103, 110, 116, 122, 128, 133, 138, 143, 149, 156, 163, 170, 173, 175, 176];
export const usualHeight = (age: number) => USUAL_HEIGHT[Math.min(Math.max(Math.round(age), 0), USUAL_HEIGHT.length - 1)];

const PEOPLE = [['Baby', 1], ['Kleinkind', 3], ['Kind', 7], ['Schulkind', 10], ['Teenager', 15], ['Erwachsen', 30]] as const;
const ANIMALS = [['Baby', 0.5], ['Jung', 2], ['Erwachsen', 5], ['Alt', 10]] as const;

const ageText = (age: number) => (age < 1 ? `${Math.round(age * 12)} Monate` : `${age.toLocaleString('de-DE')} ${age === 1 ? 'Jahr' : 'Jahre'}`);

function heightWord(height: number, age: number): string {
  const off = height - usualHeight(age);
  if (off < -15) return 'sehr klein für das Alter';
  if (off < -5) return 'etwas kleiner als üblich';
  if (off <= 5) return 'passt zum Alter';
  if (off <= 15) return 'etwas größer als üblich';
  return 'sehr groß für das Alter';
}

const Measure: React.FC<{
  label: string; value: number; text: string; note?: string; min: number; max: number; step: number; disabled?: boolean; onChange: (value: number) => void;
}> = ({ label, value, text, note, min, max, step, disabled, onChange }) => (
  <div>
    <div className="flex items-center justify-between gap-3">
      <p>
        <span className="studio-legend !mb-0">{label}</span>
        <output className="block text-[1.75rem] leading-tight text-[var(--talea-text-primary)] [font-family:var(--talea-font-display)]">{text}</output>
        {note ? <span className="block text-[14.5px] text-[var(--talea-text-secondary)]">{note}</span> : null}
      </p>
      <span className="flex gap-2">
        <button type="button" className="studio-round" aria-label={`${label} verringern`} disabled={disabled || value <= min} onClick={() => onChange(Math.max(min, value - step))}><Minus className="h-5 w-5" aria-hidden /></button>
        <button type="button" className="studio-round" aria-label={`${label} erhöhen`} disabled={disabled || value >= max} onClick={() => onChange(Math.min(max, value + step))}><Plus className="h-5 w-5" aria-hidden /></button>
      </span>
    </div>
    <input type="range" className="studio-range mt-1" aria-label={label} aria-valuetext={text} min={min} max={max} step={step} value={value} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} />
  </div>
);

export const AgeHeightSliders: React.FC<AgeHeightSlidersProps> = ({ age, height, characterType, onAgeChange, onHeightChange, ageReadOnly = false, look = PLAIN_LOOK }) => {
  const human = isHumanCharacter(characterType);
  const presets: ReadonlyArray<readonly [string, number]> = human ? PEOPLE : ANIMALS;
  const nearest = presets.reduce((best, entry) => (Math.abs(entry[1] - age) < Math.abs(best[1] - age) ? entry : best));

  return (
    <div className="space-y-7" data-cloth="mustard">
      {ageReadOnly ? null : (
        <div className="studio-tiles" style={{ '--tile': '5.4rem', '--picture': '6.4rem' } as React.CSSProperties} role="group" aria-label="Lebensalter">
          {presets.map(([label, years]) => (
            <button key={label} type="button" className="studio-tile" aria-pressed={nearest[0] === label} onClick={() => { onAgeChange(years); if (human) onHeightChange(usualHeight(years)); }}>
              <PaperDoll look={{ ...look, characterType, age: years, height: usualHeight(years) }} still />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      <Measure label={ageReadOnly ? 'Alter aus dem Kinderprofil' : 'Alter'} value={age} text={ageText(age)} note={ageReadOnly ? 'Das Alter änderst du im Kinderprofil.' : undefined} min={human ? 1 : 0.5} max={human ? 150 : 20} step={human ? 1 : 0.5} disabled={ageReadOnly} onChange={onAgeChange} />

      {human ? (
        <div>
          <Measure label="Größe" value={height} text={`${height} cm`} note={heightWord(height, age)} min={50} max={220} step={1} onChange={onHeightChange} />
          {height === usualHeight(age) ? null : (
            <button type="button" onClick={() => onHeightChange(usualHeight(age))} className="mt-1 inline-flex min-h-11 items-center gap-2 text-[15.5px] font-bold text-[var(--primary)] hover:underline">
              <Ruler className="h-4.5 w-4.5" aria-hidden /> Größe passend zum Alter: {usualHeight(age)} cm
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
};

export default AgeHeightSliders;
