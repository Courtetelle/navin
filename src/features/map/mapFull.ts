import type { Map as LeafletMap } from 'leaflet';

import { showZoom } from './zoomShown.ts';

/** The map on screen (search, the cross of a tap, the column buttons). */
const shown: { map: LeafletMap | null } = { map: null };

/**
 * Remember the map on screen. A map that comes on screen, from wherever,
 * shows ＋ and − beside the boat for a moment (Corban 13/12/2026).
 * @param map - Leaflet map, or `null` when it leaves the screen.
 */
export function setShownMap(map: LeafletMap | null): void {
  shown.map = map;
  if (map) showZoom();
}

/**
 * The map on screen, if any.
 * @returns The Leaflet map, or `null`.
 */
export function shownMap(): LeafletMap | null {
  return shown.map;
}
