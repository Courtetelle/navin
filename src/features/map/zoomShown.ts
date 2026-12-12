import { makeUnroll } from '../../lib/unroll.ts';

/** A record shown from its list: the map opens first. */
const MAP_OPENS_MS = 600;

const zoom = makeUnroll();

/** ＋ and − are shown (for a moment after the arrow). */
export const zoomShown = zoom.shown;
/** ＋ and − are fading out. */
export const zoomFading = zoom.fading;

/** Show ＋ and −: 3 s fully, then 3 s fading out; a touch starts again. */
export function showZoom(): void {
  zoom.show();
}

/** Roll ＋ and − back at once (the boat button turned into NavIn). */
export function hideZoom(): void {
  zoom.hide();
}

/** A mark or a trace shown on the map: ＋ and − for a moment once it is there. */
export function showZoomOnMap(): void {
  setTimeout(showZoom, MAP_OPENS_MS);
}
