/* eslint-disable camelcase -- the names of the variables of Open-Meteo */
import { expect, test, vi } from 'vitest';

import type { WindReading } from '../windTypes.ts';

const NOW = Date.UTC(2026, 11, 17, 6, 0);
const HOUR = 3_600_000;

// Two stations on the water: the nearest measures no air (a beacon), the
// next one measures the air and its dew point (MeteoSwiss).
const stations: WindReading[] = [
  {
    name: 'Balise',
    net: 'OpenWindMap',
    km: 2,
    t: NOW,
    avg: 8,
    gust: 12,
    dir: 40,
  },
  {
    name: 'Pully',
    net: 'MeteoSwiss',
    km: 6,
    t: NOW - 10 * 60_000,
    avg: 6,
    gust: 9,
    dir: 50,
    air: 4.5,
    dew: 2.4,
  },
];
vi.mock('../liveStations.ts', () => ({
  liveStations: () => Promise.resolve(stations),
}));
vi.mock('../shoreFar.ts', () => ({
  nearSea500: (found: WindReading[]) => Promise.resolve(found),
}));
vi.mock('../stationHistory.ts', () => ({
  stationHistory: (station: { name: string }) =>
    Promise.resolve(
      station.name === 'Ploumanac’h'
        ? [{ t: NOW - 3 * HOUR, avg: 12, baro: 988.2 }]
        : [],
    ),
}));

const { readMeasured, readStations } = await import('../bulletinFoot.ts');
const { briefingDays } = await import('../briefing.ts');
const { thresholdsOf } = await import('../../../model/goNoGo.ts');

test('the air of « Maintenant »: the nearest station on the water that measures it, with its wind and dew point (C9)', async () => {
  const found = await readMeasured({ lat: 46.5, lon: 6.6 }, true, '', NOW);
  expect(found?.station.name).toBe('Balise');
  expect(found?.air).toStrictEqual({
    name: 'Pully',
    net: 'MeteoSwiss',
    km: 6,
    t: NOW - 10 * 60_000,
    airC: 4.5,
    windKn: 6,
    dewC: 2.4,
  });
});

test('GoNoGo: each day says the air and the felt temperature of its window (C9)', () => {
  // From 06:00 UTC (07:00 in Switzerland), 48 hours at 2 °C and 20 kn.
  const t = Array.from({ length: 48 }, (_, hour) => NOW + hour * HOUR);
  const days = briefingDays(
    {
      at: NOW,
      lat: 46.5,
      lon: 6.6,
      name: 'Rolle',
      src: 'test',
      offset: 3600,
      t,
      v: {
        wind_speed_10m: t.map(() => 20),
        wind_direction_10m: t.map(() => 40),
        wind_gusts_10m: t.map(() => 26),
        temperature_2m: t.map(() => 2),
        dew_point_2m: t.map(() => 0),
      },
    },
    thresholdsOf({ loa: 13.6, ce: '', kind: 'monocoque', smallCrew: false }),
    null,
    null,
    true,
    NOW,
  );
  expect(days[0]?.lines).toContain('Températures : air 2 °C, ressenti −4 °C.');
});

test('Observations (K9): the nearest stations on the water, their pressure 3 h before, their visibility', async () => {
  stations.push(
    {
      name: 'Ploumanac’h',
      net: 'Météo-France',
      km: 51,
      t: NOW,
      avg: 17,
      gust: 27,
      dir: 290,
      lat: 48.83,
      lon: -3.47,
      id: '22168001',
      air: 10,
      baro: 992,
    },
    {
      name: 'Lanvéoc',
      net: 'METAR',
      km: 126,
      t: NOW,
      avg: 21,
      gust: 33,
      dir: 340,
      lat: 48.28,
      lon: -4.45,
      id: 'LFRL',
      air: 9,
      metar: { visib: 2.2, wx: '-RA', dewp: 7 },
    },
    {
      name: 'Trop vieille',
      net: 'OpenWindMap',
      km: 60,
      t: NOW - 3 * HOUR,
      avg: 5,
      gust: 8,
      dir: 0,
    },
  );
  const read = await readStations(
    { lat: 48.652, lon: -2.831 },
    false,
    '',
    NOW,
    true,
  );
  expect(read.measured?.station.name).toBe('Balise');
  expect(read.observed.map((one) => one.name)).toStrictEqual([
    'Balise',
    'Pully',
    'Ploumanac’h',
    'Lanvéoc',
  ]);
  const [, , ploumanach, lanveoc] = read.observed;
  expect(ploumanach?.baro3h).toBeCloseTo(3.8, 5);
  expect(Math.round(ploumanach?.bearing ?? 0)).toBe(293);
  expect(Math.round(lanveoc?.visibilityM ?? 0)).toBe(3541);
  expect(lanveoc?.weather).toBe('pluie (faible)');
  expect(lanveoc?.dewC).toBe(7);
  // Without asking, no Observations.
  const plain = await readStations({ lat: 46.5, lon: 6.6 }, true, '', NOW);
  expect(plain.observed).toStrictEqual([]);
});
