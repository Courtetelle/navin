import { expect, test } from 'vitest';

import { bearing, destination, distNM, rhumbBearing } from '../geo.ts';

test('a point set by course and distance reads back the same', () => {
  const from = { lat: 46.15, lon: -1.2 };
  const to = destination(from, 247, 3.5);
  expect(distNM(from, to)).toBeCloseTo(3.5, 6);
  expect(bearing(from, to)).toBeCloseTo(247, 4);
});

test('due north by 60 NM is one degree of latitude', () => {
  const to = destination({ lat: 43, lon: 5 }, 0, 60);
  expect(to.lat).toBeCloseTo(44, 2);
  expect(to.lon).toBeCloseTo(5, 6);
});

test('the rhumb line: a high east of the Azores is west-south-west of Morges (Corban, 20/12)', () => {
  const morges = { lat: 46.5093, lon: 6.4983 };
  const high = { lat: 38, lon: -24 };
  // The initial great-circle bearing says west, the chart west-south-west.
  expect(bearing(morges, high)).toBeGreaterThan(258.75);
  expect(rhumbBearing(morges, high)).toBeCloseTo(249, 0);
  // Over a short way, both agree.
  const near = { lat: 46.6, lon: 6.6 };
  expect(rhumbBearing(morges, near)).toBeCloseTo(bearing(morges, near), 1);
  // Across the antimeridian, the short way.
  expect(rhumbBearing({ lat: 0, lon: 179 }, { lat: 0, lon: -179 })).toBe(90);
});
