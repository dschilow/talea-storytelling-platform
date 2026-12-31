import React from 'react';

import type { NavIconName } from '@/components/navigation/NavIcon';
import { TopicArt } from '@/components/notepad/TopicArt';
import { PaperDoll } from '@/components/paperdoll/PaperDoll';
import type { DollLook } from '@/components/paperdoll/dollLook';
import type { WorldName } from '@/components/popup/paperArt';
import { drawSvg } from '@/components/popup/drawSvg';
import type { PopupFigure, PopupSpread } from '@/components/popup/popupBook';
import { DAYLIGHT, mixLight, type Daylight } from '@/components/popup/daylight';
import { PlanetPlate } from '../Cosmos/PlanetPlate';

/**
 * What happens on the start page: one book, six chapters, and in every one of
 * them the child the visitor has just named and dressed. The little texts are
 * written by hand and carry no pronoun for the child, because nobody asks.
 */

const CAST = '/library/character-series';
const SERIES = '/library/series';

export interface Gain { trait: string; points: number; /** A field of knowledge that only appears once something was learned in it. */ field?: string; why: (name: string) => string }

export interface FilmWorld {
  id: string;
  label: string;
  art: WorldName;
  title: string;
  text: (name: string) => string;
  friend: PopupFigure;
  gains: Gain[];
}

export const WORLD_CHOICES: FilmWorld[] = [
  {
    id: 'castle', label: 'Burg', art: 'castle', title: 'Der Drache mit Schluckauf',
    text: (name) => `Bei jedem Hicks flog ein Turmdach davon. ${name} holte tief Luft und klopfte an.`,
    friend: { id: 'funkelflug', imageUrl: `${CAST}/leads/funkelflug.webp` },
    gains: [
      { trait: 'courage', points: 3, why: (name) => `${name} hat beim Drachen angeklopft.` },
      { trait: 'empathy', points: 2, why: () => 'Wer Schluckauf hat, braucht Hilfe und kein Schwert.' },
      { trait: 'knowledge', field: 'Burgen', points: 2, why: () => 'Burgen haben oft Wendeltreppen.' },
    ],
  },
  {
    id: 'forest', label: 'Wald', art: 'forest', title: 'Der Wald, der kicherte',
    text: (name) => `„Pssst“, machte die Tanne. ${name} blieb stehen. Seit wann können Bäume lachen?`,
    friend: { id: 'mucks', imageUrl: `${CAST}/characters/mucks.webp` },
    gains: [
      { trait: 'curiosity', points: 3, why: (name) => `${name} wollte wissen, wer da lacht.` },
      { trait: 'courage', points: 2, why: () => 'Weitergehen, obwohl der Wald kichert.' },
      { trait: 'knowledge', field: 'Tiere', points: 2, why: () => 'Murmeltiere pfeifen, wenn Gefahr droht.' },
    ],
  },
  {
    id: 'sea', label: 'Meer', art: 'sea', title: 'Das Boot ohne Paddel',
    text: (name) => `Die Möwe zeigte aufs Meer. ${name} nickte. „Dann nehmen wir eben den Regenschirm.“`,
    friend: { id: 'lotta', imageUrl: `${CAST}/characters/lotta-moewe.webp` },
    gains: [
      { trait: 'creativity', points: 3, why: (name) => `${name} hat mit einem Regenschirm gesegelt.` },
      { trait: 'teamwork', points: 2, why: () => 'Einer hält den Schirm, einer schaut nach vorn.' },
      { trait: 'knowledge', field: 'Meer', points: 2, why: () => 'Möwen können Salzwasser trinken.' },
    ],
  },
  {
    id: 'space', label: 'Weltall', art: 'space', title: 'Ein Brief vom Mond',
    text: (name) => `Er war krümelig und roch nach Käse. ${name} las ihn zweimal und packte die Zahnbürste ein.`,
    friend: { id: 'flusi', imageUrl: `${SERIES}/die-monster-muellabfuhr/characters/flusi.webp` },
    gains: [
      { trait: 'curiosity', points: 3, why: (name) => `${name} hat den Brief zweimal gelesen.` },
      { trait: 'persistence', points: 2, why: () => 'Zum Mond ist es weit.' },
      { trait: 'knowledge', field: 'Weltall', points: 2, why: () => 'Auf dem Mond weht kein Wind.' },
    ],
  },
];

export interface FilmSeries { id: string; title: string; short: string; art: WorldName; text: string; cover: string; figures: PopupFigure[] }

export const SERIES_CHOICES: FilmSeries[] = [
  {
    id: 'bruno', title: 'Bruno, der Flunkerfisch', short: 'Bruno', art: 'town', cover: `${SERIES}/bruno-der-flunkerfisch/cover.webp`,
    text: 'Jede Flunkerei vor seinem Glas wird wahr. Wörtlich.',
    figures: [
      { id: 'ella', imageUrl: `${SERIES}/bruno-der-flunkerfisch/characters/ella.webp` },
      { id: 'bruno', imageUrl: `${SERIES}/bruno-der-flunkerfisch/characters/bruno.webp`, place: [0.74, 0.16, 0.5, -0.12] },
    ],
  },
  {
    id: 'monster', title: 'Die Monster-Müllabfuhr', short: 'Monster-Müllabfuhr', art: 'town', cover: `${SERIES}/die-monster-muellabfuhr/cover.webp`,
    text: 'Oma Hilde sammelt nachts Monster ein. Jona darf mit.',
    figures: [
      { id: 'jona', imageUrl: `${SERIES}/die-monster-muellabfuhr/characters/jona.webp` },
      { id: 'hilde', imageUrl: `${SERIES}/die-monster-muellabfuhr/characters/oma-hilde.webp`, place: [0.75, 0.1, 0.86, -0.14] },
    ],
  },
];

export interface FilmQuestion { id: string; topic: string; art: WorldName; question: string; answer: string }

export const QUESTION_CHOICES: FilmQuestion[] = [
  { id: 'kraken', topic: 'oceans', art: 'sea', question: 'Schlafen Kraken?', answer: 'Ja, und dabei wechseln sie manchmal die Farbe. Ob sie träumen, weiß noch niemand.' },
  { id: 'stille', topic: 'space', art: 'space', question: 'Warum ist es im All so still?', answer: 'Geräusche brauchen Luft, die sie weiterträgt. Zwischen den Planeten ist fast keine.' },
  { id: 'vulkan', topic: 'earth', art: 'science', question: 'Was steckt in einem Vulkan?', answer: 'Geschmolzenes Gestein. Unter der Erde heißt es Magma, und sobald es herausfließt, Lava.' },
];

/* ── Who has made what so far ─────────────────────────────────────────────── */

export interface FilmState { name: string; look: DollLook; world: FilmWorld; series: FilmSeries; question: FilmQuestion }

/** Long enough for two first names, and nothing that would break a line. */
export const tidyName = (value: string) => value.replace(/[^\p{L}\p{M}\s'’.-]/gu, '').replace(/\s+/g, ' ').slice(0, 18);

/** The child has a name in the book even before somebody gave it one. */
export const nameOf = (state: Pick<FilmState, 'name'>) => state.name.trim() || 'Mila';

export const dollFigure = (look: DollLook, place: PopupFigure['place'], extra: DollLook['specialFeatures'] = []): PopupFigure => {
  const dressed = extra.length ? { ...look, specialFeatures: [...new Set([...look.specialFeatures, ...extra])] } : look;
  return { id: `doll:${JSON.stringify(dressed)}:${place?.join()}`, place, draw: () => drawSvg(<PaperDoll look={dressed} still />, { height: 640 }) };
};

const planet = (type: React.ComponentProps<typeof PlanetPlate>['planetType'], stage: number, place: PopupFigure['place']): PopupFigure => ({
  id: `planet:${type}`, place, draw: () => drawSvg(<PlanetPlate planetType={type} stage={stage} />, { height: 460 }),
});

/** `small`: on a phone only the titles can be read in the book; the sheet below prints the rest. */
export function filmSpreads(state: FilmState, small: boolean): PopupSpread[] {
  const { look, world, series, question } = state;
  const name = nameOf(state);
  const spreads: PopupSpread[] = [
    {
      key: 'hero', world: 'meadow', open: true, large: true, title: `Das ist ${name}.`, text: 'Zwei schnelle Füße, eine gute Nase für Abenteuer und viel zu viele Fragen.',
      figures: [dollFigure(look, [0.3, 0.06, 1.12, -0.05]), { id: 'kater', imageUrl: `${SERIES}/bruno-der-flunkerfisch/characters/kater-kaiser.webp`, place: [-0.52, 0.1, 0.56, 0.12] }],
      shot: { near: 1.01, tilt: -0.04, turn: 0.06 },
    },
    {
      key: `story-${world.id}`, world: world.art, open: true, large: true, title: world.title, text: world.text(name),
      figures: [dollFigure(look, [-0.36, 0.08, 0.9, 0.1]), { ...world.friend, place: [0.5, 0.06, 0.82, -0.14] }],
      shot: { near: 1.03, turn: -0.09, tilt: -0.02 },
    },
    {
      key: `series-${series.id}`, world: series.art, large: true, title: series.title, text: series.text, imageUrl: series.cover, figures: series.figures,
      shot: { near: 1.03, turn: 0.08 },
    },
    {
      key: `doku-${question.id}`, world: question.art, large: true, title: question.question, text: question.answer,
      drawPicture: () => drawSvg(<TopicArt id={question.topic} />, { height: 900, trim: false }),
      figures: [dollFigure(look, [-0.74, 0.14, 0.76, 0.14], look.characterType === 'human' ? ['glasses'] : []), { id: 'tavi', imageUrl: '/landing-assets/book/tavi.webp', place: [0.74, 0.12, 0.74, -0.14] }],
      shot: { near: 1.04, turn: -0.07 },
    },
    {
      key: 'audio', world: 'town', open: true, large: true, title: 'Psst, hör mal.', text: `Das ganze Haus schlief schon. Nur die Schallplatte war noch wach. Und ${name} natürlich.`,
      figures: [dollFigure(look, [0.34, 0.1, 0.92, -0.08]), { id: 'riko', imageUrl: `${CAST}/characters/riko-rabe.webp`, place: [-0.5, 0.08, 0.56, 0.14] }],
      shot: { near: 1.01, turn: 0.08, tilt: -0.03 },
    },
    {
      key: 'growth', world: 'space', open: true, large: true, title: 'Und oben am Himmel', text: 'Für jedes Thema, das ihr entdeckt, wächst ein eigener Planet.',
      figures: [dollFigure(look, [-0.3, 0.12, 0.84, 0.08]), planet('lush', 6, [0.36, -0.2, 0.66, -0.06]), planet('desert', 7, [0.84, 0.02, 0.5, -0.2])],
      shot: { near: 1.02, turn: -0.06, tilt: -0.03 },
    },
  ];
  return small ? spreads.map((spread) => ({ ...spread, text: undefined })) : spreads;
}

/* ── The day outside the window ───────────────────────────────────────────── */

/** Light for the closed book, the six chapters and the closed book again. */
const DAY: Daylight[] = [DAYLIGHT.morning, DAYLIGHT.morning, DAYLIGHT.day, DAYLIGHT.day, DAYLIGHT.evening, DAYLIGHT.night, DAYLIGHT.night, DAYLIGHT.night];

/** The day passes while the pages turn: `at` as in PopupBook.drive(). In the dark theme the lamp is on from the start. */
export function lightAt(at: number, dark: boolean): Daylight {
  if (dark) return DAYLIGHT.night;
  const place = Math.min(DAY.length - 1, Math.max(0, at + 1));
  const lower = Math.floor(place);
  return mixLight(DAY[lower], DAY[Math.min(DAY.length - 1, lower + 1)], place - lower);
}

/* ── The table of contents ────────────────────────────────────────────────── */

export interface Chapter { id: string; label: string; icon: NavIconName; cloth: string }

export const CHAPTERS: Chapter[] = [
  { id: 'avatare', label: 'Der Held', icon: 'avatars', cloth: 'mustard' },
  { id: 'geschichten', label: 'Die Geschichte', icon: 'stories', cloth: 'petrol' },
  { id: 'originals', label: 'Die Serien', icon: 'discover', cloth: 'berry' },
  { id: 'dokus', label: 'Das Wissen', icon: 'dokus', cloth: 'moss' },
  { id: 'audio-dokus', label: 'Das Zuhören', icon: 'listen', cloth: 'midnight' },
  { id: 'wachsen', label: 'Das Wachsen', icon: 'growth', cloth: 'brick' },
];
