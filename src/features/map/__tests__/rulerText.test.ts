import { describe, expect, it, test } from 'vitest';

import { rulerText, segmentsSummary, totalText } from '../rulerText.ts';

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

describe('the measure in several segments', () => {
  const points = [
    { lat: 48.65, lon: -2.83 },
    { lat: 48.7, lon: -2.75 },
    { lat: 48.6, lon: -2.7 },
  ];

  it('gives the total and the course from the first point to the last', () => {
    expect(totalText(points)).toMatch(/^Total \d+,\d NM · cap \d{3}°$/u);
  });

  it('sums up the bar: how many segments, the total', () => {
    expect(segmentsSummary(points)).toBe(`2 segments · ${totalText(points)}`);
    expect(segmentsSummary(points.slice(0, 2))).toMatch(/^1 segment · /u);
  });
});
