import { useSyncExternalStore } from 'react';

/**
 * The quiet sounds of the paper world: a page that turns, a needle on a record,
 * a stamp. Real recordings (CC0, see public/sounds/paper/CREDITS.md), played
 * softly and never twice the same. Off means off everywhere, on this device.
 */

const KEY = 'talea.paperSound.v1';

const TAKES = {
  turn: ['turn-1.mp3', 'turn-2.mp3', 'turn-3.mp3'],
  needle: ['needle.mp3'],
  stamp: ['stamp.mp3'],
} as const;

export type PaperSound = keyof typeof TAKES;

const VOLUME: Record<PaperSound, number> = { turn: 0.5, needle: 0.4, stamp: 0.45 };

let context: AudioContext | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let lastTake = -1;

const listeners = new Set<() => void>();

export function paperSoundOn(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setPaperSound(on: boolean): void {
  try {
    if (on) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, 'off');
  } catch {
    /* storage blocked: the choice lasts until the page is closed */
  }
  listeners.forEach((listener) => listener());
}

export function usePaperSound(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    paperSoundOn,
    () => true,
  );
  return [on, setPaperSound];
}

function load(file: string): Promise<AudioBuffer | null> {
  let buffer = buffers.get(file);
  if (!buffer) {
    buffer = fetch(`/sounds/paper/${file}`)
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
      .then((data) => context!.decodeAudioData(data))
      .catch(() => {
        // Offline before the first turn: try again next time instead of staying mute.
        buffers.delete(file);
        return null;
      });
    buffers.set(file, buffer);
  }
  return buffer;
}

/** Call it from a tap or a key press; browsers keep sound locked until then. */
export function playPaper(sound: PaperSound): void {
  if (!paperSoundOn() || typeof AudioContext === 'undefined') return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    const takes = TAKES[sound];
    let take = Math.floor(Math.random() * takes.length);
    if (takes.length > 1 && take === lastTake) take = (take + 1) % takes.length;
    lastTake = take;
    const asked = context.currentTime;
    void load(takes[take]).then((buffer) => {
      // A sound that arrives long after its page has landed is worse than none.
      if (!buffer || !context || context.currentTime - asked > 0.35) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = 0.94 + Math.random() * 0.12;
      gain.gain.value = VOLUME[sound] * (0.85 + Math.random() * 0.3);
      source.connect(gain).connect(context.destination);
      source.start();
    });
  } catch {
    /* no audio device: silence is fine */
  }
}

/** Loads the page sounds ahead of the first turn; needs a user gesture before it on some browsers. */
export function warmPaper(sound: PaperSound): void {
  if (!paperSoundOn() || typeof AudioContext === 'undefined') return;
  try {
    context ??= new AudioContext();
    TAKES[sound].forEach((file) => void load(file));
  } catch {
    /* see above */
  }
}

/** The tiny tick a sheet gives when it comes loose (Android; iPhones have no web vibration). */
export function feelPaper(): void {
  if (window.matchMedia?.('(pointer: coarse)').matches) navigator.vibrate?.(6);
}
