import { expect, test } from 'vitest';

import {
  mapPixel,
  nearestDay,
  northOnMap,
  parseMaps,
  versionDir,
} from '../analysisMaps.ts';

// A plate carrée of 750 × 470 px from 30° W to 45° E and from 25 to 72° N,
// its frame 10 px inside the image.
const geo = {
  w: 750,
  h: 470,
  frame: [10, 10, 740, 460],
  lon0: -30,
  lat0: 25,
  dlon: 75,
  dlat: 47,
  nlon: 2,
  nlat: 2,
  x: [0, 750, 0, 750],
  y: [470, 470, 0, 0],
};

const raw = {
  scales: {
    hemisphere: [
      {
        valid: '2026-12-08T12:00Z',
        annot: 'fig/nh_2026120812_annot.webp',
        base: 'fig/nh_2026120812_base.webp',
        geo: 0,
      },
      {
        valid: '2026-12-07T12:00Z',
        annot: 'fig/nh_annot.webp',
        base: 'fig/nh_base.webp',
        geo: 0,
      },
    ],
    europe: [{ valid: 'hier', annot: 'fig/eu.webp' }],
    region: [{ valid: '2026-12-07T15:00Z', annot: 'fig/reg.webp', geo: 3 }],
    zone: 'aucune',
  },
  geo: [geo],
};

test('the maps of a version: days in order, without what cannot be read', () => {
  const maps = parseMaps(raw);
  expect(maps?.hemisphere.map((day) => day.annot)).toStrictEqual([
    'fig/nh_annot.webp',
    'fig/nh_2026120812_annot.webp',
  ]);
  expect(maps?.hemisphere[0]?.geo?.w).toBe(750);
  expect(maps?.europe).toStrictEqual([]);
  expect(maps?.region[0]?.geo).toBeNull();
  expect(maps?.region[0]?.base).toBeNull();
  expect(maps?.zone).toStrictEqual([]);
  expect(parseMaps({ geo: [] })).toBeNull();
  expect(
    parseMaps({ scales: {}, geo: [{ ...geo, x: [1, 2] }] })?.region,
  ).toStrictEqual([]);
});

test('a place on a map: the grid read bilinearly, nothing outside the frame', () => {
  const map = parseMaps(raw)?.hemisphere[0]?.geo;
  if (!map) throw new Error('no map');
  const rolle = mapPixel(map, 46.46, 6.338);
  expect(rolle?.x).toBeCloseTo((36.338 / 75) * 750, 6);
  expect(rolle?.y).toBeCloseTo(470 - (21.46 / 47) * 470, 6);
  // In the image, but in the margin outside the frame.
  expect(mapPixel(map, 25.2, 6)).toBeNull();
  // Outside the grid.
  expect(mapPixel(map, 75, 6)).toBeNull();
  expect(mapPixel(map, 46, -40)).toBeNull();
  // A corner off the map (beyond the globe).
  expect(mapPixel({ ...map, x: [null, 750, 0, 750] }, 46, 6)).toBeNull();
  // North is up on this map; turned on a map that turns it.
  expect(northOnMap(map, 46, 6)).toBeCloseTo(0, 6);
  const turned = { ...map, x: [0, 750, 100, 850] };
  expect(northOnMap(turned, 46, 6)).toBeGreaterThan(5);
});

test('the day nearest a time, and the folder of a version', () => {
  const days = parseMaps(raw)?.hemisphere ?? [];
  expect(nearestDay(days, Date.UTC(2026, 11, 8, 3))).toBe(1);
  expect(nearestDay(days, Date.UTC(2026, 11, 1))).toBe(0);
  expect(nearestDay([], 0)).toBe(-1);
  expect(versionDir('/navin/', 'rolle/202612070740/index.html')).toBe(
    '/navin/analyse/v/rolle/202612070740/',
  );
});
