import { expect, test } from 'vitest';

import {
  mapPixel,
  nearestDay,
  northOnMap,
  parseMaps,
  plansFor,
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

const winds = {
  scales: {},
  geo: [geo],
  winds: [
    {
      id: 'vaudaire',
      name: 'Vaudaire',
      sector: [100, 200],
      rule: 'Turin − Genève ≥ +4 hPa',
      none: 'Pas de plan et coupe ce jour-là : règle non atteinte.',
    },
    { id: 'foehn', name: 'Fœhn', sector: [100, 220], rule: '', none: '' },
    {
      id: 'bise',
      name: 'Bise',
      sector: [20, 100],
      rule: 'Zurich − Genève ≥ +2 hPa',
      none: 'Pas de plan et coupe de bise ce jour-là.',
    },
    { id: 'joran', name: 'Joran', sector: [280, 20], rule: '', none: 'x' },
    { id: 'faux', name: 'Faux', sector: [10] },
  ],
  plans: [
    {
      id: 'foehn',
      name: 'Fœhn',
      sector: [100, 220],
      valid: '2026-12-09T12:00Z',
      strong: true,
      title: 'Fœhn fort',
      lines: ['Source de l’air : anticyclone 1024 hPa.', 3],
      notes: ['ECMWF IFS 0,25°.'],
      plan: {
        annot: 'fig/vent_foehn_2026120912_plan_annot.webp',
        base: 'fig/vent_foehn_2026120912_plan_base.webp',
        geo: 0,
      },
      coupe: {
        annot: 'fig/vent_foehn_2026120912_coupe_annot.webp',
        base: 'fig/vent_foehn_2026120912_coupe_base.webp',
        geo: 0,
      },
    },
    {
      id: 'foehn',
      name: 'Fœhn',
      sector: [100, 220],
      valid: '2026-12-08T15:00Z',
      title: 'Fœhn modéré',
      plan: { annot: 'a.webp' },
      coupe: { base: 'b.webp' },
    },
    { id: 'bise', valid: '2026-12-08T12:00Z', sector: [20, 100], plan: {} },
  ],
};

test('the regional winds of a version and their plans and sections (lot 4)', () => {
  const maps = parseMaps(winds);
  expect(maps?.winds.map((wind) => wind.id)).toStrictEqual([
    'vaudaire',
    'foehn',
    'bise',
    'joran',
  ]);
  expect(maps?.plans.map((plan) => plan.title)).toStrictEqual([
    'Fœhn modéré',
    'Fœhn fort',
  ]);
  const [first, second] = maps?.plans ?? [];
  expect(first?.strong).toBe(false);
  expect(second?.strong).toBe(true);
  expect(second?.lines).toStrictEqual([
    'Source de l’air : anticyclone 1024 hPa.',
  ]);
  expect(second?.plan.geo?.w).toBe(750);
  // The section is no map: nothing is placed on it.
  expect(second?.coupe.geo).toBeNull();
  expect(parseMaps({ scales: {} })?.plans).toStrictEqual([]);
});

test('the plans of a line: its direction in the sector, the nearest within 18 h, and why none', () => {
  const maps = parseMaps(winds);
  if (!maps) throw new Error('no maps');
  const t = Date.parse('2026-12-09T09:00Z');
  // A south-east wind on the Haut-Lac: the fœhn of the nearest time; the
  // vaudaire it names has no plan that day, and says why.
  const south = plansFor(maps, { t, from: 150, name: 'vaudaire possible' });
  expect(south.plans.map((plan) => plan.title)).toStrictEqual(['Fœhn fort']);
  expect(south.quiet?.id).toBe('vaudaire');
  // Too far in time: no plan.
  const later = plansFor(maps, {
    t: Date.parse('2026-12-10T12:00Z'),
    from: 150,
    name: null,
  });
  expect(later).toStrictEqual({ plans: [], quiet: null });
  // The bise named: its plan cannot be read, so it says why.
  expect(plansFor(maps, { t, from: 50, name: 'bise' }).quiet?.id).toBe('bise');
  // A sector across the north, and the names written either way.
  expect(plansFor(maps, { t, from: 350, name: 'Joran' }).quiet?.id).toBe(
    'joran',
  );
  expect(plansFor(maps, { t, from: 150, name: 'fœhn' }).quiet).toBeNull();
});

test('the other map of a day (H2, 11/12): jets and DWD fronts, georeferenced, else none', () => {
  const maps = parseMaps({
    scales: {
      hemisphere: [
        {
          valid: '2026-12-12T12:00Z',
          annot: 'fig/nh_annot.webp',
          layer: {
            kind: 'jets',
            img: 'fig/jet_nh_0_base.webp',
            valid: '2026-12-12T12:00Z',
            run: '2026-12-12T00:00Z',
            geo: 0,
          },
        },
        {
          valid: '2026-12-13T12:00Z',
          annot: 'fig/nh_b.webp',
          layer: { kind: 'jets', img: 'fig/x.webp', valid: 'demain', geo: 0 },
        },
      ],
      europe: [
        {
          valid: '2026-12-13T12:00Z',
          annot: 'fig/eu_annot.webp',
          layer: {
            kind: 'fronts',
            img: 'fig/dwd_tkb_036.webp',
            valid: '2026-12-13T00:00Z',
            geo: 0,
          },
        },
        {
          valid: '2026-12-14T12:00Z',
          annot: 'fig/eu_b.webp',
          layer: {
            kind: 'fronts',
            img: 'fig/y.webp',
            valid: '2026-12-14T00:00Z',
            geo: 4,
          },
        },
        {
          valid: '2026-12-15T12:00Z',
          annot: 'fig/eu_c.webp',
          layer: {
            kind: 'pluie',
            img: 'fig/z.webp',
            valid: '2026-12-15T00:00Z',
            geo: 0,
          },
        },
      ],
    },
    geo: [geo],
  });
  const jets = maps?.hemisphere[0]?.layer;
  expect(jets?.kind).toBe('jets');
  expect(jets?.img).toBe('fig/jet_nh_0_base.webp');
  expect(jets?.run).toBe(Date.parse('2026-12-12T00:00Z'));
  expect(jets?.geo.w).toBe(750);
  const fronts = maps?.europe[0]?.layer;
  expect(fronts?.kind).toBe('fronts');
  expect(fronts?.valid).toBe(Date.parse('2026-12-13T00:00Z'));
  expect(fronts?.run).toBeNull();
  // A bad time, no georeferencing or an unknown kind: the day keeps its map, without the other.
  expect(maps?.hemisphere[1]?.layer).toBeUndefined();
  expect(maps?.europe[1]?.layer).toBeUndefined();
  expect(maps?.europe[2]?.layer).toBeUndefined();
  expect(maps?.europe[2]?.annot).toBe('fig/eu_c.webp');
});
