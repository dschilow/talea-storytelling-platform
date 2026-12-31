import { useCallback, useState } from 'react';
import { TEXT_SCALE_STEPS, type TextScaleId } from './readerText';
import type { PageAnchor } from '../../../components/pagebook/typeset';
import { READING_MODE_KEY, storedReadingMode, type ReadingMode } from '../../../components/pagebook/readingMode';

// Browser storage can be blocked (private mode, embedded webviews) or throw on
// quota — the reader must work identically without it.
function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

const TEXT_SCALE_KEY = 'talea.reader.textScale.v1';

/** Reading text size, remembered across stories on this device. */
export function useTextScale() {
  const [scaleId, setScaleId] = useState<TextScaleId>(() => {
    const stored = readStorage(TEXT_SCALE_KEY);
    return TEXT_SCALE_STEPS.some((step) => step.id === stored) ? (stored as TextScaleId) : 'medium';
  });

  const update = useCallback((next: TextScaleId) => {
    setScaleId(next);
    writeStorage(TEXT_SCALE_KEY, next);
  }, []);

  const scale = TEXT_SCALE_STEPS.find((step) => step.id === scaleId)?.scale ?? 1;
  return { scaleId, scale, setScaleId: update };
}

export type { ReadingMode };

export function useReadingMode(): [ReadingMode, (mode: ReadingMode) => void] {
  const [mode, setMode] = useState<ReadingMode>(storedReadingMode);
  const update = useCallback((next: ReadingMode) => {
    setMode(next);
    writeStorage(READING_MODE_KEY, next === 'pages' ? null : next);
  }, []);
  return [mode, update];
}

const placeKey = (storyId: string) => `talea.reader.place.v1.${storyId}`;

/** The exact page, kept as a place in the text so it survives another letter size. */
export function savePlace(storyId: string, anchor: PageAnchor): void {
  writeStorage(placeKey(storyId), [anchor.section, anchor.block, anchor.at.toFixed(3)].join(':'));
}

/** The saved page, as long as it lies in the chapter the bookmark names (another reader may have moved it). */
export function readPlace(storyId: string, chapter: number | null, chapterCount: number): PageAnchor | null {
  const [section, block, at] = (readStorage(placeKey(storyId)) ?? '').split(':').map(Number);
  const known = [section, block, at].every(Number.isFinite) && section >= 0 && section < chapterCount;
  if (known && section === (chapter ?? 0) && (section > 0 || block > 0)) return { section, block, at };
  return chapter !== null ? { section: chapter, block: 0, at: 0 } : null;
}

const positionKey = (storyId: string) => `talea.reader.position.v1.${storyId}`;

/** Which chapter a reader left off at, so "Weiterlesen" can pick up there. */
export function readSavedChapter(storyId: string, chapterCount: number): number | null {
  const stored = Number.parseInt(readStorage(positionKey(storyId)) ?? '', 10);
  // Chapter 0 is the start of the story — nothing to resume.
  return Number.isInteger(stored) && stored > 0 && stored < chapterCount ? stored : null;
}

export function saveChapterPosition(storyId: string, chapterIndex: number): void {
  writeStorage(positionKey(storyId), String(chapterIndex));
}

export function clearChapterPosition(storyId: string): void {
  writeStorage(positionKey(storyId), null);
  writeStorage(placeKey(storyId), null);
}
