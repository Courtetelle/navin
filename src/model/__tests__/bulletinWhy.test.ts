import { expect, test } from 'vitest';

import type { AnalysisCentre } from '../analysis.ts';
import { whyWind } from '../bulletinWhy.ts';

// Monday 7/12/2026, 09:00 UTC (10:00 at Rolle).
const NOW = Date.UTC(2026, 11, 7, 9);
const HOUR = 3_600_000;

const centres: AnalysisCentre[] = [
  {
    type: 'D',
    hpa: 1004,
    lieu: 'sur le golfe de Gênes',
    lat: 44.2,
    lon: 9,
    km: 330,
  },
  {
    type: 'D',
    hpa: 990,
    lieu: 'à 400 km à l’ouest de l’Irlande, soit 500 km au nord-ouest de Brest',
    lat: 53,
    lon: -16,
    km: 1800,
  },
  {
    type: 'A',
    hpa: 1032,
    lieu: 'sur la mer du Nord',
    lat: 55,
    lon: 3,
    km: 980,
  },
  { type: 'A', hpa: 1025, lieu: 'sur les Açores', lat: 38, lon: -28, km: 2700 },
];

const input = {
  wind: { t: NOW + 4 * HOUR, from: 45, kn: 16, name: 'bise' },
  lat: 46.46,
  lon: 6.34,
  position: "ta position (Rolle, 46°27,6' N 006°20,4' E)",
  centres,
  valid: '2026-12-07T12:00:00',
  place: 'Rolle',
  region: [
    'Zurich − Genève : +4,2 hPa, bise forte probable sur le Plateau et le Léman.',
  ],
  now: NOW,
  offset: 3600,
};

test('the bise: the low of Genoa on its left, the high of the North Sea on its right, and the gap', () => {
  const why = whyWind(input);
  expect(why.title).toBe('Bise, vent de NE, 16 nd, 14:00');
  expect(why.low).toMatch(
    /^Dépression 1004 hPa à 350 km au SE de ta position \(Rolle, 46°27,6' N 006°20,4' E\), sur le golfe de Gênes\.$/u,
  );
  // The position said once, with the low (F25).
  expect(why.high).toMatch(
    /^Anticyclone 1032 hPa à 1\u202F0\d0 km au NNO de ta position, sur la mer du Nord\.$/u,
  );
  expect(why.gap).toContain('Écart de 28 hPa');
  expect(why.region).toHaveLength(1);
  expect(why.notes).toStrictEqual([
    'Centres au sol de 13:00 (analyse de Rolle, ECMWF IFS).',
  ]);
});

test('no centre where the rule puts it, a light wind, centres of another day', () => {
  const why = whyWind({
    ...input,
    wind: { t: NOW + 30 * HOUR, from: 225, kn: 5, name: null },
    centres: centres.filter((centre) => centre.lieu.includes('Gênes')),
  });
  expect(why.title).toBe('Vent de SO, 5 nd, dem. 16:00');
  expect(why.low).toBeNull();
  expect(why.high).toBeNull();
  expect(why.gap).toBeNull();
  expect(why.notes.join(' ')).toContain('effets du relief');
  expect(why.notes.join(' ')).toContain('la situation peut avoir changé');
});

test('without an analysis, it says so', () => {
  const why = whyWind({ ...input, centres: [], place: null });
  expect(why.notes).toStrictEqual([
    'Centres d’action non lus : aucune analyse récente près de la position ; « Analyse complète » pour en demander une.',
  ]);
});
