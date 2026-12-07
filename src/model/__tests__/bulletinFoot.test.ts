/* eslint-disable camelcase -- the names of the variables of Open-Meteo */
import { expect, test } from 'vitest';

import { measuredLine, runLine } from '../bulletinFoot.ts';
import type { BulletinData } from '../zoneBulletin.ts';

// Monday 7/12/2026, 09:00 UTC (10:00 at Rolle).
const NOW = Date.UTC(2026, 11, 7, 9);
const HOUR = 3_600_000;
const MIN = 60_000;

const data: BulletinData = {
  at: NOW - 30 * MIN,
  src: 'MeteoSwiss ICON-CH2 (via Open-Meteo)',
  offset: 3600,
  t: [-4, -3, -2, -1, 0, 1].map((hour) => NOW + hour * HOUR),
  v: {
    wind_speed_10m: [6, 7, 8, 8, 9, 9],
    wind_direction_10m: [40, 45, 45, 50, 45, 45],
  },
};

const pully = { name: 'Pully', net: 'MeteoSwiss', km: 4.2 };

test('forecast against measured: the last measure, and the mean gap over 3 h', () => {
  const points = [-170, -110, -50, -10].map((minutes, index) => ({
    t: NOW + minutes * MIN,
    avg: [11, 12, 12, 13][index] ?? 0,
    dir: 50,
  }));
  expect(measuredLine(pully, points, data, NOW)).toBe(
    'Prévu contre mesuré : Pully (MeteoSwiss, à 4 km) : mesuré 13 nd NE à 09:50, prévu 9 nd NE ; le vent mesuré dépasse la prévision de 4 nd en moyenne sur 3 h.',
  );
});

test('forecast against measured: right, below, turned, or nothing to compare', () => {
  const one = (avg: number, dir: number) => [{ t: NOW - 20 * MIN, avg, dir }];
  expect(measuredLine(pully, one(10, 45), data, NOW)).toContain(
    'conforme à la prévision (écart 1 nd)',
  );
  expect(measuredLine(pully, one(4, 45), data, NOW)).toContain(
    'le vent mesuré reste sous la prévision de 5 nd',
  );
  expect(measuredLine(pully, one(9, 230), data, NOW)).toContain(
    'direction décalée de 175°',
  );
  expect(measuredLine(pully, [], data, NOW)).toBe(
    'Prévu contre mesuré : Pully (MeteoSwiss, à 4 km) : aucune mesure des 3 dernières heures.',
  );
  expect(
    measuredLine(
      pully,
      [{ t: NOW - 2 * HOUR - 45 * MIN, avg: 9 }],
      {
        ...data,
        t: [NOW],
        v: { wind_speed_10m: [9] },
      },
      NOW,
    ),
  ).toContain('comparaison impossible');
});

test('the hour of the run, and a forecast read before the last run', () => {
  const run = { init: Date.UTC(2026, 11, 7, 3), available: NOW - HOUR };
  expect(runLine(data.src, run, data.at, NOW, data.offset)).toBe(
    'Run : MeteoSwiss ICON-CH2 (via Open-Meteo), run de 04:00 (le dernier publié), prévision lue à 09:30.',
  );
  expect(
    runLine(
      data.src,
      { ...run, available: NOW - 10 * MIN },
      data.at,
      NOW,
      3600,
    ),
  ).toBe(
    'Run : prévision lue à 09:30, avant le run de 04:00 de MeteoSwiss ICON-CH2 (via Open-Meteo), publié à 09:50 : à relire.',
  );
  expect(runLine(data.src, null, data.at, NOW, 3600)).toContain(
    'heure du dernier run de MeteoSwiss ICON-CH2 (via Open-Meteo) non lue',
  );
});
