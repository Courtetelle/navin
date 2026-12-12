import { signal } from '@preact/signals-react';

import { tabletSideways } from '../lib/useWide.ts';

import { setBodyClass } from './bodyClass.ts';

/** What the shared button of X is: the boat (on the GPS) or NavIn. */
export type RailFace = 'gps' | 'navin';

/** Two touches closer than this turn the button (Corban 12/12/2026). */
export const TWICE_MS = 2000;

/**
 * On X sideways the boat and NavIn share one button, under the clock (rule
 * G13, Corban 12/12/2026): its face now. Every launch starts on the GPS.
 */
export const railFace = signal<RailFace>('gps');

let last: { face: RailFace; at: number } | null = null;

/**
 * Show one face of the shared button (body class `rail-navin` for NavIn).
 * @param face - The boat or NavIn.
 */
export function setRailFace(face: RailFace): void {
  last = null;
  railFace.value = face;
  setBodyClass('rail-navin', face === 'navin');
}

/**
 * A touch on the boat or on NavIn. Where they share one button (X
 * sideways), the second touch within 2 s on the same face turns the button
 * into the other one, and acts as a touch on it.
 * @param face - The face touched.
 * @param now - Time of the touch (ms).
 * @returns The face the touch acts as.
 */
export function touchFace(face: RailFace, now = Date.now()): RailFace {
  if (!tabletSideways()) return face;
  if (last?.face === face && now - last.at <= TWICE_MS) {
    const other = face === 'gps' ? 'navin' : 'gps';
    setRailFace(other);
    return other;
  }
  last = { face, at: now };
  return face;
}
