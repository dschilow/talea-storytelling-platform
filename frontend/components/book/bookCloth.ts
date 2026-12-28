/** The book cloths Talea binds in; the colours live in styles/halbleinen.css. */
export const BOOK_CLOTHS = ['petrol', 'brick', 'moss', 'midnight', 'mustard', 'fir', 'berry', 'sky'] as const;
export type BookCloth = (typeof BOOK_CLOTHS)[number];

/** Ribbon colours of the nine strengths; two of them only exist as ribbons, never as a book. */
export type RibbonCloth = BookCloth | 'rose' | 'umber';

const TRAIT_CLOTH: Record<string, RibbonCloth> = {
  knowledge: 'petrol',
  creativity: 'berry',
  vocabulary: 'sky',
  courage: 'brick',
  curiosity: 'mustard',
  teamwork: 'moss',
  empathy: 'rose',
  persistence: 'umber',
  logic: 'midnight',
};

/** The ribbon colour of a strength, also for sub-topics like "knowledge.biology". */
export const traitCloth = (traitId: string): RibbonCloth => TRAIT_CLOTH[traitId.split('.')[0]] ?? 'petrol';

/** Areas of the app and their binding. Settings, mail and admin pages stay in the house colour. */
export type AppArea = 'home' | 'stories' | 'avatars' | 'dokus' | 'game';

export const AREA_CLOTH: Record<AppArea, BookCloth> = {
  home: 'brick',
  stories: 'petrol',
  avatars: 'mustard',
  dokus: 'moss',
  game: 'midnight',
};

export function areaForPath(pathname: string): AppArea {
  if (/^\/(stories|story|originals|episode-reader|character-life-story)/.test(pathname)) return 'stories';
  if (pathname.startsWith('/avatar')) return 'avatars';
  if (/^\/(doku|createaudiodoku)/.test(pathname)) return 'dokus';
  if (/^\/(spiel|quiz)/.test(pathname)) return 'game';
  return 'home';
}

/**
 * The cloth of one book, derived from its id: it never changes, whatever the
 * sorting or the filter, so a child finds "the green one" again. Episodes of a
 * series pass the series id and are bound alike.
 */
export function clothFor(id: string): BookCloth {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 15;
  return BOOK_CLOTHS[(hash >>> 0) % BOOK_CLOTHS.length];
}

/** Title size in cover widths: short titles are set large, long ones still fit three lines. */
export function coverTitleSize(title: string): string {
  const longestWord = Math.max(...title.split(/[\s-]+/).map((word) => word.length), 1);
  const byLength = title.length <= 12 ? 13 : title.length <= 22 ? 11 : title.length <= 34 ? 9.6 : title.length <= 48 ? 8.6 : 7.6;
  // 81 of 100 units are printable; a round serif needs about 0.56 em per letter.
  return `${Math.min(byLength, 81 / (longestWord * 0.56)).toFixed(2)}cqi`;
}
