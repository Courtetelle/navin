import type { LatLon } from '../../lib/geo.ts';
import { bearing, distNM } from '../../lib/geo.ts';

/** Below this, the distance is also given in metres. */
const METRES_BELOW_NM = 1;
const METRES_PER_NM = 1852;

/**
 * What the dividers read between their two points: distance and course
 * from the first to the second.
 * @param from - First point.
 * @param to - Second point.
 * @returns For example « 0,42 NM (778 m) · cap 047° ».
 */
export function rulerText(from: LatLon, to: LatLon): string {
  const nm = distNM(from, to);
  const shown = nm.toFixed(nm < 10 ? 2 : 1).replace('.', ',');
  const metres =
    nm < METRES_BELOW_NM ? ` (${Math.round(nm * METRES_PER_NM)} m)` : '';
  const course = String(Math.round(bearing(from, to)) % 360).padStart(3, '0');
  return `${shown} NM${metres} · cap ${course}°`;
}

/**
 * The total of a measure in several segments and the course from its first
 * point to its last.
 * @param points - The points, in order.
 * @returns For example « Total 21,8 NM · cap 198° ».
 */
export function totalText(points: readonly LatLon[]): string {
  let total = 0;
  for (let rank = 1; rank < points.length; rank++) {
    total += distNM(points[rank - 1] as LatLon, points[rank] as LatLon);
  }
  const first = points[0];
  const last = points.at(-1);
  const course =
    first && last
      ? String(Math.round(bearing(first, last)) % 360).padStart(3, '0')
      : '000';
  return `Total ${total.toFixed(total < 10 ? 2 : 1).replace('.', ',')} NM · cap ${course}°`;
}

/**
 * The thin bar of a measure in several segments (Corban 2/12/2026): how many
 * segments, the total and the course from the first point to the last.
 * @param points - The points, in order.
 * @returns For example « 3 segments · Total 21,8 NM · cap 198° ».
 */
export function segmentsSummary(points: readonly LatLon[]): string {
  const count = Math.max(0, points.length - 1);
  return `${count} segment${count > 1 ? 's' : ''} · ${totalText(points)}`;
}
