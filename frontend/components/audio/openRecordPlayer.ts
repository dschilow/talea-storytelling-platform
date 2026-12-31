export const OPEN_RECORD_PLAYER = 'talea:open-record-player';

/** Shows the record player for whatever is playing (GlobalAudioPlayer listens). */
export function openRecordPlayer(): void {
  window.dispatchEvent(new Event(OPEN_RECORD_PLAYER));
}
