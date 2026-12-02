import type { LatLon } from '../../lib/geo.ts';
import { deliver, fileName, toast } from '../../state/index.ts';
import { printInHolder } from '../publish/printHolder.tsx';

import { RulerSheet } from './RulerSheet.tsx';
import type { PlanContent } from './planImage.ts';
import { planImage } from './planImage.ts';
import {
  directText,
  rulerText,
  segmentLines,
  totalLines,
  totalText,
} from './rulerText.ts';

/** The colour of the dividers, on the map and on the plan. */
const RULER_COLOR = '#e6007e';

/**
 * The plan of a measure (Corban 2/12/2026): the dashed line, each segment
 * with its distance and course, the start in green, the end in red with the
 * total when there are several segments.
 * @param points - The points, in order.
 * @returns What the plan shows.
 */
export function rulerPlanContent(points: readonly LatLon[]): PlanContent {
  const several = points.length > 2;
  const tags: Array<LatLon & { text: string }> = [];
  for (let rank = 1; rank < points.length; rank++) {
    const a = points[rank - 1] as LatLon;
    const b = points[rank] as LatLon;
    tags.push({
      lat: (a.lat + b.lat) / 2,
      lon: (a.lon + b.lon) / 2,
      text: `${several ? `${rank}. ` : ''}${rulerText(a, b)}`,
    });
  }
  const last = points.length - 1;
  return {
    lines: [points],
    line: { color: RULER_COLOR, dashed: true },
    pins: points.map((point, rank) => ({
      ...point,
      color: rank === 0 ? '#00a040' : rank === last ? '#d00000' : RULER_COLOR,
      label:
        several && rank === last
          ? `${totalText(points)}\n${directText(points)}`
          : undefined,
    })),
    tags,
    maxZoom: 15,
  };
}

/**
 * Share the plan of a measure as a picture, to read as it is in WhatsApp.
 * @param points - The points, in order.
 */
export async function shareRulerImage(
  points: readonly LatLon[],
): Promise<void> {
  toast('Plan en préparation…');
  const plan = await planImage(rulerPlanContent(points));
  if (!plan) {
    toast('Plan impossible à dessiner');
    return;
  }
  const response = await fetch(plan);
  const picture = await response.blob();
  await deliver(picture, fileName('-compas', 'png'), 'image/png');
}

/**
 * Share a measure in several segments as a PDF: the plan on the first page,
 * the list of the segments, the total and the couple straight from the
 * first point to the last on the second.
 * @param points - The points, in order.
 */
export async function shareRulerPdf(points: readonly LatLon[]): Promise<void> {
  toast('Plan en préparation…');
  const plan = await planImage(rulerPlanContent(points));
  printInHolder({
    className: 'print-only book lx-print ruler-print',
    content: (
      <RulerSheet
        plan={plan}
        segments={segmentLines(points)}
        totals={totalLines(points)}
      />
    ),
    title: fileName('-compas', 'pdf').replace(/\.pdf$/, ''),
    delay: 80,
    removeStale: true,
  });
}
