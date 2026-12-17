/* eslint-disable camelcase -- the names of the variables of Open-Meteo */
import { expect, test } from 'vitest';

import type { AirMeasured } from '../feelsLike.ts';
import {
  felt,
  humidex,
  nowLine,
  relativeHumidity,
  tempRange,
  vapourPressure,
  windChill,
} from '../feelsLike.ts';

const tenth = (value: number) => Math.round(value * 10) / 10;

test('wind chill: the table of Environment Canada (−15 °C, 20 km/h → −24)', () => {
  expect(Math.round(windChill(-15, 20))).toBe(-24);
  expect(Math.round(windChill(-30, 40))).toBe(-48);
});

test('wind chill: the same as MeteoSwiss (xchills0) to the tenth, 17/12/2026 at dawn', () => {
  // Station, air °C, mean wind km/h (fu3010z0), wind chill of MeteoSwiss.
  const measured: Array<[string, number, number, number]> = [
    ['Pully 05:40 UTC', 4.5, 5.8, 3.2],
    ['Pully 04:20 UTC', 5.2, 6.1, 3.9],
    ['Changins 05:20 UTC', 1.4, 6.1, -0.5],
    ['Genève 05:40 UTC', 1, 5, -0.5],
    ['Säntis 05:40 UTC', 0.2, 20.2, -5],
    ['Jungfraujoch 05:30 UTC', -6.5, 24.8, -14.2],
  ];
  for (const [, air, kmh, chill] of measured) {
    expect(tenth(windChill(air, kmh))).toBe(chill);
  }
});

test('wind chill under 5 km/h: the formula of light winds at 0 °C or below, else the air', () => {
  expect(windChill(5.5, 4.3)).toBe(5.5);
  expect(tenth(windChill(-5, 3))).toBe(-6.4);
  expect(windChill(-5, 0)).toBe(-5);
  // Never above the air.
  expect(windChill(9.9, 5)).toBeLessThan(9.9);
});

test('humidex: the table of Environment Canada (30 °C, dew point 15 °C → 34), never under the air', () => {
  expect(tenth(vapourPressure(15))).toBe(17.1);
  expect(Math.round(humidex(30, 15))).toBe(34);
  expect(humidex(30, 0)).toBe(30);
});

test('relative humidity from the dew point: 86 % at Pully (4,5 °C, dew point 2,4 °C)', () => {
  expect(Math.round(relativeHumidity(4.5, 2.4))).toBe(86);
  expect(relativeHumidity(10, 12)).toBe(100);
});

test('felt temperature as Météo-France: wind under 10 °C, humidex above 15 °C, the air between', () => {
  expect(felt(2, 20, 0)).toStrictEqual({ c: windChill(2, 37.04), by: 'vent' });
  expect(felt(12, 25, 5)).toStrictEqual({ c: 12, by: 'air' });
  expect(felt(10, 25, 5)?.by).toBe('air');
  expect(felt(15, 25, 14)?.by).toBe('air');
  expect(felt(28, 5, 20)?.by).toBe('humidex');
  expect(Math.round(felt(28, 5, 20)?.c ?? 0)).toBe(36);
  // Light wind: no chill. Dry heat: the air.
  expect(felt(6, 1, 2)).toStrictEqual({ c: 6, by: 'air' });
  expect(felt(25, 5, 0)).toStrictEqual({ c: 25, by: 'air' });
  // What it needs is missing.
  expect(felt(5, null, 2)).toBeNull();
  expect(felt(25, 5, null)).toBeNull();
  expect(felt(null, 5, 2)).toBeNull();
});

test('tempRange: « air 4 à 7 °C, ressenti −1 à 3 °C », a single value said once', () => {
  expect(
    tempRange([
      { airC: 4, windKn: 15, dewC: 1 },
      { airC: 7, windKn: 10, dewC: 2 },
    ]),
  ).toBe('air 4 à 7 °C, ressenti −1 à 4 °C');
  expect(tempRange([{ airC: 12, windKn: 10, dewC: 5 }])).toBe(
    'air 12 °C, ressenti 12 °C',
  );
  expect(tempRange([{ airC: null, windKn: 10, dewC: 5 }])).toBeNull();
  expect(tempRange([{ airC: 25, windKn: 10, dewC: null }])).toBe('air 25 °C');
});

const NOW = Date.UTC(2026, 11, 17, 6, 0);
const HOUR = 3_600_000;
const when = (t: number) =>
  `${String(new Date(t).getUTCHours()).padStart(2, '0')}:${String(new Date(t).getUTCMinutes()).padStart(2, '0')}`;

function forecast(air: number, wind: number, dew: number) {
  const t = [NOW - HOUR, NOW, NOW + HOUR];
  return {
    t,
    v: {
      temperature_2m: t.map(() => air),
      wind_speed_10m: t.map(() => wind),
      dew_point_2m: t.map(() => dew),
    },
  };
}

const pully: AirMeasured = {
  name: 'Pully',
  net: 'MeteoSwiss',
  km: 1.6,
  t: NOW - 20 * 60_000,
  airC: 4.5,
  windKn: 5.8 / 1.852,
  dewC: 2.4,
};

test('now: the air measured at the station and its felt temperature, with the wind that makes it', () => {
  expect(nowLine(pully, forecast(5, 4, 2), NOW, when, 15)).toBe(
    'Maintenant : air 5 °C, ressenti 3 °C (refroidissement éolien, vent 3 nd) · mesuré à Pully (MeteoSwiss, à 2 km), 05:40.',
  );
});

test('now in summer: the humidity measured, else the forecast one, said so', () => {
  const hot = { ...pully, airC: 29, windKn: 6, dewC: 21 };
  expect(nowLine(hot, forecast(28, 5, 18), NOW, when, 15)).toContain(
    'air 29 °C, ressenti 37 °C (humidex, humidité 62 %) · mesuré à Pully',
  );
  expect(
    nowLine({ ...hot, dewC: null }, forecast(28, 5, 18), NOW, when, 15),
  ).toContain('ressenti 35 °C (humidex, humidité 52 % prévue)');
});

test('now: between 10 and 15 °C, the air; a calm cold, the air too', () => {
  expect(
    nowLine({ ...pully, airC: 12 }, forecast(12, 5, 5), NOW, when, 15),
  ).toContain('air 12 °C, ressenti 12 °C (l’air, entre 10 et 15 °C)');
  expect(
    nowLine({ ...pully, windKn: 1 }, forecast(5, 1, 2), NOW, when, 15),
  ).toContain('(l’air, vent trop faible pour refroidir)');
});

test('now: no recent measure, the forecast of the hour, said so; nothing at all, said so', () => {
  const old = { ...pully, t: NOW - 2 * HOUR };
  expect(nowLine(old, forecast(3, 15, 0), NOW, when, 15)).toBe(
    'Maintenant : aucune température mesurée à moins de 15 km ; prévu à 06:00 : air 3 °C, ressenti −2 °C (refroidissement éolien, vent 15 nd).',
  );
  expect(nowLine(null, null, NOW, when, 15)).toBe(
    'Maintenant : aucune température mesurée à moins de 15 km, ni prévue.',
  );
});
