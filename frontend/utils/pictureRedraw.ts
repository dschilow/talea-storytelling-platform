import { toast } from 'sonner';

/**
 * Pictures for a finished story that has none (backend/story/story-pictures-api.ts). Drawing takes one to three
 * minutes and the family reads on meanwhile: the reader unmounts the page with the button, so the waiting lives here
 * and not in a component.
 */
export type RedrawPhase = 'idle' | 'drawing' | 'done' | 'failed';
export interface RedrawState { phase: RedrawPhase; message?: string }

export interface PictureRedrawPort {
  start: () => Promise<unknown>;
  /** The state story.get reports in metadata.pictureRedraw; undefined while it is unknown. */
  read: () => Promise<Exclude<RedrawPhase, 'idle'> | undefined>;
  wait?: (ms: number) => Promise<void>;
}

const IDLE: RedrawState = { phase: 'idle' };
const POLL_MS = 8_000;
/** The backend frees a crashed redraw after 12 minutes; nobody waits longer than that here either. */
const MAX_POLLS = 90;
const FAILED = 'Die Bilder konnten gerade nicht gemalt werden. Bitte versucht es später noch einmal.';

const states = new Map<string, RedrawState>();
const listeners = new Set<() => void>();

export const subscribePictureRedraw = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const pictureRedrawState = (storyId: string): RedrawState => states.get(storyId) ?? IDLE;

function set(storyId: string, state: RedrawState) {
  states.set(storyId, state);
  listeners.forEach((listener) => listener());
}

/** Starts the drawing (or only waits for one that already runs) and reports the end wherever the family is by then. */
export async function redrawPictures(storyId: string, port: PictureRedrawPort, alreadyRunning = false): Promise<RedrawPhase> {
  if (pictureRedrawState(storyId).phase === 'drawing') return 'drawing';
  set(storyId, { phase: 'drawing' });
  const wait = port.wait ?? ((ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); }));
  if (!alreadyRunning) {
    try {
      await port.start();
    } catch (error) {
      // The backend's refusals are written for families ("Die Bilder werden gerade gemalt."); anything else is not.
      const { code, message } = (error ?? {}) as { code?: string; message?: string };
      set(storyId, { phase: 'failed', message: (code === 'failed_precondition' || code === 'unavailable') && message ? message : FAILED });
      return 'failed';
    }
  }
  for (let poll = 0; poll < MAX_POLLS; poll++) {
    await wait(POLL_MS);
    // A lost connection is no answer; the next poll asks again.
    const phase = await port.read().catch(() => undefined);
    if (phase === 'done') {
      set(storyId, { phase });
      toast.success('Die Bilder sind fertig gemalt.', { duration: 20_000, action: { label: 'Ansehen', onClick: () => window.location.reload() } });
      return phase;
    }
    if (phase === 'failed') break;
  }
  set(storyId, { phase: 'failed', message: FAILED });
  return 'failed';
}
