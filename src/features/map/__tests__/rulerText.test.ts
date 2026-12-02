import { describe, expect, it, test } from 'vitest';

import {
  directText,
  rulerText,
  segmentLines,
  segmentsSummary,
  totalLines,
  totalText,
} from '../rulerText.ts';

test('a short gap is also given in metres, the course on three digits', () => {
  expect(rulerText({ lat: 46.45, lon: 6.6 }, { lat: 46.4545, lon: 6.6 })).toBe(
    '0,27 NM (500 m) · cap 000°',
  );
});

test('a long one in nautical miles only', () => {
  expect(rulerText({ lat: 43, lon: 5 }, { lat: 43, lon: 6 })).toMatch(
    /^43,\d NM · cap 09[01]°$/u,
  );
});

/** The miles written in a text. */
function nm(text: string): number {
  return Number(/(?<nm>[\d,]+) NM/u.exec(text)?.groups?.nm?.replace(',', '.'));
}

describe('the measure in several segments', () => {
  const points = [
    { lat: 48.65, lon: -2.83 },
    { lat: 48.7, lon: -2.75 },
    { lat: 48.6, lon: -2.7 },
  ];

  it('gives the total of the segments, without course', () => {
    expect(totalText(points)).toMatch(/^Total \d+,\d+ NM$/u);
  });

  it('gives apart the couple distance and course straight from the first point to the last', () => {
    const first = points[0] as (typeof points)[number];
    const last = points[2] as (typeof points)[number];
    expect(directText(points)).toBe(`Direct ${rulerText(first, last)}`);
    // Straight is never longer than the way followed.
    expect(nm(directText(points))).toBeLessThan(nm(totalText(points)));
  });

  it('sums up the bar: how many segments, the total', () => {
    expect(segmentsSummary(points)).toBe(`2 segments · ${totalText(points)}`);
    expect(segmentsSummary(points.slice(0, 2))).toMatch(/^1 segment · /u);
  });

  it('lists the segments, then the total and the couple on two lines', () => {
    expect(segmentLines(points)).toHaveLength(2);
    expect(totalLines(points)).toStrictEqual([
      `${totalText(points)} (somme des segments)`,
      `${directText(points)} du départ à l’arrivée`,
    ]);
  });
});
