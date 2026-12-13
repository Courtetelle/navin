import { expect, test } from 'vitest';

import { autoNamed, autoRouteName, placeNear } from '../routeName.ts';
import { legLines } from '../routeSolid.ts';

/** Portrieux, the test point of the Atlantic zone (Corban 20/11/2026). */
const PORTRIEUX = { lat: 48.652, lon: -2.8306 };
/** Off St Helier, Jersey. */
const ST_HELIER = { lat: 49.17, lon: -2.11 };

test('a route is named by the places nearest its ends (Corban 13/12/2026)', () => {
  expect(autoRouteName([PORTRIEUX, ST_HELIER])).toBe('Portrieux - Jersey');
  expect(
    autoRouteName([
      { lat: 46.508, lon: 6.497 },
      { lat: 46.4, lon: 6.4 },
      { lat: 46.457, lon: 6.338 },
    ]),
  ).toBe('Morges - Rolle');
  expect(
    autoRouteName([
      { lat: 43.1, lon: 5.93 },
      { lat: 43.005, lon: 6.21 },
    ]),
  ).toBe('Toulon - Porquerolles');
});

test('an island takes its waters, a point far from every place has no name', () => {
  expect(placeNear({ lat: 49.25, lon: -2.25 })).toBe('Jersey');
  expect(placeNear({ lat: 49.43, lon: -2.55 })).toBe('Guernesey');
  expect(placeNear({ lat: 47.5, lon: -6 })).toBeNull();
  expect(autoRouteName([PORTRIEUX])).toBeNull();
  expect(autoRouteName([PORTRIEUX, { lat: 47.5, lon: -6 }])).toBeNull();
});

test('the name follows the ends until it is named by hand, its code kept', () => {
  const points = [PORTRIEUX, ST_HELIER];
  expect(autoNamed({ name: '' }, points)).toStrictEqual({
    name: 'Portrieux - Jersey',
    autoName: 'Portrieux - Jersey',
  });
  expect(autoNamed({ name: 'S26-03 R2' }, points)?.name).toBe(
    'S26-03 R2 · Portrieux - Jersey',
  );
  expect(autoNamed({ name: 'Route 3' }, points)?.name).toBe(
    'Portrieux - Jersey',
  );
  // The last point moved: the name it gave itself follows.
  expect(
    autoNamed(
      {
        name: 'S26-03 R2 · Portrieux - Bréhat',
        autoName: 'Portrieux - Bréhat',
      },
      points,
    )?.name,
  ).toBe('S26-03 R2 · Portrieux - Jersey');
  // Named by hand: kept.
  expect(
    autoNamed(
      { name: 'S26-03 R2 · Vers Jersey', autoName: 'Portrieux - Jersey' },
      points,
    ),
  ).toBeNull();
});

test('the bar of a route shown solid lists its legs', () => {
  expect(legLines({ points: [PORTRIEUX, ST_HELIER] })).toStrictEqual([
    'P1 → P2 · 042° · 42,1 NM',
  ]);
});
