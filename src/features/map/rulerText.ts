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
 * The total of a measure in several segments: the sum of its segments, the
 * way followed.
 * @param points - The points, in order.
 * @returns For example « Total 28,7 NM ».
 */
export function totalText(points: readonly LatLon[]): string {
  let total = 0;
  for (let rank = 1; rank < points.length; rank++) {
    total += distNM(points[rank - 1] as LatLon, points[rank] as LatLon);
  }
  return `Total ${total.toFixed(total < 10 ? 2 : 1).replace('.', ',')} NM`;
}

/**
 * The couple straight from the first point to the last: the distance in a
 * straight line and its course, apart from the total (Corban 2/12/2026).
 * @param points - The points, in order.
 * @returns For example « Direct 21,2 NM · cap 200° ».
 */
export function directText(points: readonly LatLon[]): string {
  const first = points[0];
  const last = points.at(-1);
  return first && last
    ? `Direct ${rulerText(first, last)}`
    : 'Direct 0,00 NM · cap 000°';
}

/**
 * The thin bar of a measure in several segments (Corban 2/12/2026): how many
 * segments and their total; the couple straight to the end goes under it.
 * @param points - The points, in order.
 * @returns For example « 3 segments · Total 28,7 NM ».
 */
export function segmentsSummary(points: readonly LatLon[]): string {
  const count = Math.max(0, points.length - 1);
  return `${count} segment${count > 1 ? 's' : ''} · ${totalText(points)}`;
}

/**
 * Each segment of a measure, numbered.
 * @param points - The points, in order.
 * @returns The lines.
 */
export function segmentLines(points: readonly LatLon[]): string[] {
  const lines: string[] = [];
  for (let rank = 1; rank < points.length; rank++) {
    const a = points[rank - 1] as LatLon;
    const b = points[rank] as LatLon;
    lines.push(`${rank}. ${rulerText(a, b)}`);
  }
  return lines;
}

/**
 * The end of a measure in several segments, two lines apart (Corban
 * 2/12/2026): the total of the segments, then the couple distance and course
 * straight from the first point to the last.
 * @param points - The points, in order.
 * @returns The two lines.
 */
export function totalLines(points: readonly LatLon[]): [string, string] {
  return [
    `${totalText(points)} (somme des segments)`,
    `${directText(points)} du départ à l’arrivée`,
  ];
}
