import { expect, test } from 'vitest';

import type { Bulletin } from '../../../model/bulletin.ts';
import { mapsOfArg, whyName, windOfLine } from '../whyLink.ts';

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
