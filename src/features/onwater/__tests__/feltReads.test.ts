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
  stationHistory: () => Promise.resolve([]),
}));

const { readMeasured } = await import('../bulletinFoot.ts');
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
