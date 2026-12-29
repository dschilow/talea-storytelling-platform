import type { PopupLight } from './popupBook';

export type Daypart = 'morning' | 'day' | 'evening' | 'night';

export interface Daylight extends PopupLight {
  /** Lettering that stands on the table. */
  ink: string;
  inkSoft: string;
}

/** The room follows the clock: sun through the window by day, a lamp at night. */
export const DAYLIGHT: Record<Daypart, Daylight> = {
  morning: {
    ground: '#f6d08a', sun: '#fff1d6', sunPower: 2.9, sky: '#fff0e2', skyPower: 1.45,
    position: [-5.4, 5.0, 3.6], window: 1, shade: 0.5, shadeTint: '#ffc9b0', ink: '#3e281f', inkSoft: '#6e4d35',
  },
  day: {
    ground: '#a9d6d0', sun: '#fffaf0', sunPower: 2.9, sky: '#f0fbff', skyPower: 1.5,
    position: [-4.4, 6.0, 4.0], window: 1, shade: 0.48, shadeTint: '#c9e6ff', ink: '#173c42', inkSoft: '#3b5f63',
  },
  evening: {
    ground: '#f0b190', sun: '#ffe2ba', sunPower: 3.0, sky: '#ffdcd6', skyPower: 1.35,
    position: [-6.0, 3.9, 3.4], window: 1, shade: 0.46, shadeTint: '#ffb0a6', ink: '#35160c', inkSoft: '#5e2a17',
  },
  night: {
    ground: '#566279', sun: '#ffe0b0', sunPower: 3.3, sky: '#c9d3e2', skyPower: 1.0,
    position: [-3.4, 5.4, 3.6], window: 0, shade: 0.28, shadeTint: '#c3cbdc', ink: '#fff3df', inkSoft: '#d8dbe6',
  },
};

export function daypartFor(hour: number): Daypart {
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'evening';
  return 'night';
}
