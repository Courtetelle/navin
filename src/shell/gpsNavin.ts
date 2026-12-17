import { makeTwoFaces } from '../lib/twoFaces.ts';
import { railsScreen } from '../lib/useWide.ts';
import { store } from '../storage/store.ts';

import { setBodyClass } from './bodyClass.ts';

export { TWICE_MS } from '../lib/twoFaces.ts';

/** What the shared button is: the boat (on the GPS) or NavIn. */
export type RailFace = 'gps' | 'navin';

/** The face last chosen, on this device only (never synchronised). */
const FACE_KEY = 'ldb.railFace';

/**
 * The boat and NavIn share one button, under the clock, on X and, since
 * 17/12/2026, on T and P too: wherever the buttons stand around the map
 * (rule G13, Corban 12/12 and 17/12/2026). The button stays on the face
 * last chosen, even when the system closes NavIn and opens it again
 * (Corban, 13/12): nothing brings it back to the GPS but two touches.
 */
const faces = makeTwoFaces<RailFace>('gps', 'navin', {
  active: railsScreen,
  onSet: (face) => {
    setBodyClass('rail-navin', face === 'navin');
    store.setRaw(FACE_KEY, face);
  },
});
if (store.raw(FACE_KEY) === 'navin') faces.set('navin');

/** The face of the shared button now. */
export const railFace = faces.face;

/**
 * Show one face of the shared button (body class `rail-navin` for NavIn).
 * @param face - The boat or NavIn.
 */
export function setRailFace(face: RailFace): void {
  faces.set(face);
}

/**
 * A touch on the boat or on NavIn. Where they share one button (the
 * buttons around the map), the second touch within 2 s on the same face
 * turns the button into the other one, and acts as a touch on it.
 * @param face - The face touched.
 * @param now - Time of the touch (ms).
 * @returns The face the touch acts as.
 */
export function touchFace(face: RailFace, now = Date.now()): RailFace {
  return faces.touch(face, now);
}
