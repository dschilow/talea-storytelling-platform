import type { AvatarFormData } from '../../types/avatarForm';

export type DollLook = Pick<
  AvatarFormData,
  'characterType' | 'age' | 'height' | 'gender' | 'bodyBuild' | 'hairColor' | 'hairStyle' | 'eyeColor' | 'skinTone' | 'specialFeatures'
>;

export const PLAIN_LOOK: DollLook = {
  characterType: 'human', age: 8, height: 130, gender: 'male', bodyBuild: 'normal',
  hairColor: 'brown', hairStyle: 'short', eyeColor: 'brown', skinTone: 'medium', specialFeatures: [],
};

/** The child on the start page before anybody has dressed it. */
export const FIRST_LOOK: DollLook = { ...PLAIN_LOOK, hairStyle: 'curly', hairColor: 'red', eyeColor: 'green', skinTone: 'light', age: 7, height: 124, specialFeatures: ['scarf'] };

/** Paper colours of the choices; ids as in types/avatarForm. */
export const SKIN: Record<string, string> = {
  very_light: '#f9dfc6', light: '#f3c9a4', medium: '#dfa67c', olive: '#c79a6b', tan: '#b07a4e', brown: '#8a5734', dark: '#5f3b27',
};
export const FUR: Record<string, string> = {
  white: '#f4ece0', cream: '#ecd6a8', golden: '#e0a63c', orange: '#d9772f', brown: '#8d5a35', gray: '#93897f', black: '#453e3a', spotted: '#f1e6d4', striped: '#dd8a3c',
};
export const HAIR: Record<string, string> = {
  blonde: '#e5b950', brown: '#6f4426', black: '#2f2724', red: '#b1492a', gray: '#a79f96', colorful: '#c8553a', none: '#6f4426',
};
export const EYES: Record<string, [string, string]> = {
  blue: ['#3f7fb0', '#3f7fb0'], green: ['#4d8a4a', '#4d8a4a'], brown: ['#6f4426', '#6f4426'], gray: ['#7d858a', '#7d858a'], amber: ['#c98420', '#c98420'], other: ['#2a8b84', '#c98420'],
};

const BREAKS: Record<string, string> = { Pferdeschwanz: 'Pferde\u00ADschwanz', Sommersprossen: 'Sommer\u00ADsprossen', 'Mädchen / Weiblich': 'Mädchen', 'Junge / Männlich': 'Junge' };
/** A label that breaks where a German word may break, short enough for a small tile. */
export const tileLabel = (label: string) => BREAKS[label] ?? label;

export const isPerson = (type: string) => type === 'human' || type === 'fairy' || type === 'wizard' || type === 'other';

/** Mixes two hex colours; `t` is the share of the second one. */
export function mix(a: string, b: string, t: number): string {
  const part = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  return `#${[1, 3, 5].map((at) => Math.round(part(a, at) * (1 - t) + part(b, at) * t).toString(16).padStart(2, '0')).join('')}`;
}

export const GROUND = 440;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Where the measuring rod shows a height in centimetres (in the units of the drawing). */
export const rodY = (cm: number) => GROUND - (250 + ((clamp(cm, 50, 220) - 50) * 155) / 170);

/** The three numbers a figure is built from; they are what the picture glides between. */
export function proportions(look: DollLook): [height: number, grown: number, build: number] {
  if (look.characterType === 'human') {
    const build = look.bodyBuild === 'slim' ? 0.84 : look.bodyBuild === 'sturdy' ? 1.26 : 1;
    return [GROUND - rodY(look.height), clamp((look.age - 2) / 16, 0, 1), build];
  }
  if (isPerson(look.characterType)) {
    const grown = clamp((look.age - 2) / 16, 0, 1);
    return [275 + grown * 70, grown, 1];
  }
  const grown = clamp(look.age / 8, 0, 1);
  return [270 + grown * 60, grown * 0.18, 1.12];
}

export interface Measures {
  cx: number; r: number; headY: number; neckY: number; hipY: number; shoulder: number; hip: number; leg: number; arm: number; armLength: number;
}

export function measure([height, grown, build]: number[], person: boolean): Measures {
  const cx = 160;
  const r = height * (person ? 0.196 - 0.064 * grown : 0.205 - 0.05 * grown);
  const headY = GROUND - height + r;
  const neckY = headY + r * 0.86;
  const legLength = (GROUND - neckY) * (0.36 + 0.13 * grown);
  const hipY = GROUND - legLength;
  const shoulder = r * (0.62 + 0.34 * grown) * build;
  return {
    cx, r, headY, neckY, hipY, shoulder,
    hip: shoulder * (build > 1.1 ? 1.12 : 0.98),
    leg: shoulder * 0.66,
    arm: shoulder * 0.5,
    armLength: (hipY - neckY) * 1.02 + r * 0.1,
  };
}
