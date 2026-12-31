const LOST_KEY = 'talea.popup.lost';

/** The browser took the graphics context away: use the flat pages for the rest of the visit. */
export function rememberLostStage(): void {
  try { sessionStorage.setItem(LOST_KEY, '1'); } catch { /* private mode */ }
}

/** The pop-up book needs WebGL 2 and a device that is not short of memory or data. Everything else gets flat pages. */
export function canStandUp(): boolean {
  try { if (sessionStorage.getItem(LOST_KEY)) return false; } catch { /* private mode */ }
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (device.connection?.saveData || (device.deviceMemory !== undefined && device.deviceMemory < 3)) return false;
  try {
    const probe = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: !import.meta.env.DEV });
    probe?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!probe;
  } catch { return false; }
}
