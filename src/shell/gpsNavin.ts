import { makeTwoFaces } from '../lib/twoFaces.ts';
import { tabletSideways } from '../lib/useWide.ts';

import { setBodyClass } from './bodyClass.ts';

export { TWICE_MS } from '../lib/twoFaces.ts';

/** What the shared button of X is: the boat (on the GPS) or NavIn. */
export type RailFace = 'gps' | 'navin';

/**
 * On X sideways the boat and NavIn share one button, under the clock (rule
 * G13, Corban 12/12/2026). Every launch starts on the GPS.
 */
const faces = makeTwoFaces<RailFace>('gps', 'navin', {
  active: tabletSideways,
  onSet: (face) => setBodyClass('rail-navin', face === 'navin'),
});

/** The face of the shared button of X now. */
export const railFace = faces.face;

/**
 * Show one face of the shared button (body class `rail-navin` for NavIn).
 * @param face - The boat or NavIn.
 */
export function setRailFace(face: RailFace): void {
  faces.set(face);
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
  return faces.touch(face, now);
}
