import { metricsFor } from './typeset';

export const READING_MODE_KEY = 'talea.reader.mode.v1';

/** Turn pages like a book, or scroll one long column. */
export type ReadingMode = 'pages' | 'scroll';

export function storedReadingMode(): ReadingMode {
  try {
    return window.localStorage.getItem(READING_MODE_KEY) === 'scroll' ? 'scroll' : 'pages';
  } catch {
    return 'pages';
  }
}

/** Title bar and arrows around the book, see .pb-head-bar and .pb-foot. */
const HEAD_REM = 4.05;
const FOOT_REM = 4.95;
/** On a phone held sideways the controls stand beside the book (same query in PagedBook.css). */
const SIDEWAYS = '(max-height: 540px) and (min-aspect-ratio: 13/10)';
const SIDE_REM = 3.6;

/** Where the open book will lie on this screen: the spot a book from the shelf flies to. */
export function bookLanding(figureAspect = 1): { spine: number; top: number; pageW: number; pageH: number; double: boolean } {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const vw = document.documentElement.clientWidth;
  const sideways = window.matchMedia(SIDEWAYS).matches;
  const stageW = sideways ? vw - 2 * SIDE_REM * rem : vw;
  const head = sideways ? 0 : HEAD_REM * rem;
  const stageH = window.innerHeight - (sideways ? 0 : (HEAD_REM + FOOT_REM) * rem);
  const { double, pageW, pageH } = metricsFor(stageW, stageH, 1, figureAspect);
  return {
    spine: double ? vw / 2 : (vw - pageW) / 2,
    top: head + (stageH - pageH) / 2,
    pageW,
    pageH,
    double,
  };
}
