import { expect, test } from 'vitest';

import type { Bulletin } from '../../../model/bulletin.ts';
import {
  layerTrail,
  mapsOfArg,
  planOfArg,
  whyName,
  windOfLine,
} from '../whyLink.ts';

const wind = (from: number, name: string | null) => ({
  t: 0,
  from,
  kn: 14,
  name,
});

const bulletin = {
  periods: [{ wind: wind(45, 'bise') }],
  avis: [{ wind: null }, { wind: wind(320, null) }],
  days: [{ wind: wind(200, 'vent (SO à O)') }],
} as unknown as Bulletin;

test('the wind of a line, and the name of its layer', () => {
  expect(windOfLine(bulletin, 'p0')?.name).toBe('bise');
  expect(windOfLine(bulletin, 'a0')).toBeNull();
  expect(windOfLine(bulletin, 'a1')?.from).toBe(320);
  expect(windOfLine(bulletin, 'd0')?.from).toBe(200);
  expect(windOfLine(bulletin, 'p4')).toBeNull();
  expect(windOfLine(bulletin, 'x0')).toBeNull();
  expect(windOfLine(bulletin, 'pz')).toBeNull();
  const bise = windOfLine(bulletin, 'p0');
  const north = windOfLine(bulletin, 'a1');
  expect(bise ? whyName(bise) : '').toBe('Bise');
  expect(north ? whyName(north) : '').toBe('Vent de NO');
});

test('the argument of the viewer « Cartes annotées »: scale, time, layer it comes from', () => {
  expect(mapsOfArg('europe')).toStrictEqual({
    scale: 'europe',
    t: null,
    line: null,
  });
  expect(mapsOfArg('region:1765123200000:p0')).toStrictEqual({
    scale: 'region',
    t: 1_765_123_200_000,
    line: 'p0',
  });
  expect(mapsOfArg('nowhere:soon:x9')).toStrictEqual({
    scale: 'region',
    t: null,
    line: null,
  });
});

test('the argument of the screen « Plan et coupe »: wind, time of the plan, line (lot 4)', () => {
  expect(planOfArg('vent-est:1765195200000:p2')).toStrictEqual({
    wind: 'vent-est',
    valid: 1_765_195_200_000,
    line: 'p2',
  });
  expect(planOfArg('bise:1765195200000')).toBeNull();
  expect(planOfArg('bise:demain:p0')).toBeNull();
  expect(planOfArg('Bise:1765195200000:p0')).toBeNull();
  expect(planOfArg('bise:1765195200000:x0')).toBeNull();
});

test('the layers above a layer, for the way under the title line (H3, E8)', () => {
  expect(layerTrail().map((step) => step.name)).toStrictEqual([
    'Météo',
    'Prévisions',
  ]);
  const steps = layerTrail({ name: 'Bise', line: 'p0' });
  expect(steps.map((step) => [step.name, step.key])).toStrictEqual([
    ['Météo', 'weather'],
    ['Prévisions', 'forecast'],
    ['Bise', 'why:p0'],
  ]);
});
