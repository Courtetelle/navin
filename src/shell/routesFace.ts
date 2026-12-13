import { makeTwoFaces } from '../lib/twoFaces.ts';

/**
 * The argument of the screen of the routings that opens it on their list,
 * under the buttons that make one (long press of « Tous les routages »).
 */
export const ROUTINGS_LIST = 'liste';

/** What the button of the routes is: Nouvelle route or Tous les routages. */
export type RoutesFace = 'route' | 'routing';

/**
 * The button of the routes has two faces at one place (rule G14, Corban
 * 13/12/2026): « Nouvelle route » and « Tous les routages », two touches
 * within 2 s turn it into the other one, as the boat and NavIn of X (G13).
 * Every launch starts on « Nouvelle route ».
 */
const faces = makeTwoFaces<RoutesFace>('route', 'routing');

/** The face shown now. */
export const routesFace = faces.face;

/**
 * Show one face of the button of the routes.
 * @param face - Nouvelle route or Tous les routages.
 */
export function setRoutesFace(face: RoutesFace): void {
  faces.set(face);
}

/**
 * A touch on the button of the routes: the second within 2 s turns it into
 * the other face, and acts as a touch on it.
 * @param face - The face touched.
 * @param now - Time of the touch (ms).
 * @returns The face the touch acts as.
 */
export function touchRoutesFace(
  face: RoutesFace,
  now = Date.now(),
): RoutesFace {
  return faces.touch(face, now);
}

/** A touch that left a mode (the red cross): the next one is a first touch. */
export function forgetRoutesTouch(): void {
  faces.forget();
}
