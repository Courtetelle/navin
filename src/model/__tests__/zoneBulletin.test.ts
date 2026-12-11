/* eslint-disable camelcase -- the names of the variables of Open-Meteo */
import { expect, test } from 'vitest';

import type { BulletinData, SituationInput } from '../zoneBulletin.ts';
import {
  lemanWind,
  provenceWind,
  situationLines,
  tendencyWords,
  zoneKindOf,
} from '../zoneBulletin.ts';

const NOW = Date.UTC(2026, 10, 22, 8);

function data(
  make: (hour: number) => Record<string, number | null>,
): BulletinData {
  const t = Array.from({ length: 96 }, (_, hour) => NOW + hour * 3_600_000);
  const v: Record<string, Array<number | null>> = {};
  for (const [index] of t.entries()) {
    for (const [name, value] of Object.entries(make(index))) {
      (v[name] ??= []).push(value);
    }
  }
  return {
    at: NOW,
    src: 'ECMWF IFS 0,25° (via Open-Meteo)',
    offset: 3600,
    t,
    v,
  };
}

const calm = (hour: number) => ({
  wind_speed_10m: 8,
  wind_direction_10m: 230,
  wind_gusts_10m: 12,
  pressure_msl: 1018,
  precipitation: 0,
  cape: 0,
  convective_inhibition: 0,
  temperature_2m: 10 + (hour % 24 > 12 ? 2 : 0),
  dew_point_2m: 5,
  wave_height: 1.2,
  wave_period: 8,
  wind_wave_height: 0.4,
  wind_wave_period: 3,
  swell_wave_height: 1,
  swell_wave_period: 10,
  swell_wave_direction: 280,
});

function input(over: Partial<SituationInput>): SituationInput {
  return {
    kind: 'manche',
    data: data(calm),
    now: NOW,
    gradient: null,
    ...over,
  };
}

test('the barometer and its tendency, said shortly', () => {
  const { lines } = situationLines(input({}));
  expect(lines[0]?.scale).toBe('zone');
  expect(lines[0]?.text).toMatch(/^Baromètre 1018 hPa, stationnaire/u);
});

test('a trough: the pressure dips and the wind veers', () => {
  const trough = data((hour) => ({
    ...calm(hour),
    pressure_msl: 1010 - 6 + Math.abs(hour - 20) * 0.6,
    wind_direction_10m: hour < 20 ? 210 : 300,
    wind_speed_10m: 15,
  }));
  expect(
    situationLines(input({ data: trough }))
      .lines.map((line) => line.text)
      .join(' '),
  ).toContain('Talweg');
});

test('lake: the gradient of the bise; its pressures said when unread', () => {
  const lake = situationLines(
    input({
      kind: 'lac',
      gradient: {
        t: [NOW],
        p: { geneve: [1016], zurich: [1021], lugano: [1015] },
      },
    }),
  );
  const bise = lake.lines.find((line) => line.text.includes('bise forte'));
  expect(bise?.scale).toBe('region');
  expect(situationLines(input({ kind: 'lac' })).missing.join(' ')).toContain(
    'Zurich',
  );
});

test('the kinds of zone', () => {
  expect(zoneKindOf({ lat: 46.46, lon: 6.34 }, true)).toBe('lac');
  expect(zoneKindOf({ lat: 43, lon: 6.2 }, false)).toBe('med');
  expect(zoneKindOf({ lat: 48.65, lon: -2.83 }, false)).toBe('manche');
});

test('the words of the barometer, the winds and the storms', () => {
  expect(tendencyWords(-4)).toBe('baisse rapide');
  expect(tendencyWords(0.05)).toBe('stationnaire');
  expect(lemanWind({ from: 45, wind: 15, hour: 10 })).toBe('bise');
  expect(lemanWind({ from: 320, wind: 15, hour: 20 })).toBe('joran possible');
  expect(provenceWind({ from: 320, wind: 25, hour: 12 })).toBe('mistral');
  expect(provenceWind({ from: 225, wind: 18, hour: 12 })).toBe('labé');
  // The breezes of the Léman, by their fetch: rebat by day from the open
  // lake, morget by night down from the land at Rolle.
  const rolle = { lat: 46.46, lon: 6.338 };
  expect(
    lemanWind({ from: 190, wind: 5, hour: 15, fetchKm: 12, place: rolle }),
  ).toBe('rebat possible');
  expect(
    lemanWind({ from: 340, wind: 4, hour: 23, fetchKm: 0.5, place: rolle }),
  ).toBe('morget possible');
  expect(
    lemanWind({
      from: 340,
      wind: 4,
      hour: 23,
      fetchKm: 0.5,
      place: { lat: 46.2, lon: 6.16 },
    }),
  ).toBe('brise de terre de nuit');
  // The morget on all the shore of Vaud (Corban, 11/12/2026), not the south.
  const night = { from: 350, wind: 4, hour: 2, fetchKm: 0.5 };
  for (const place of [
    { lat: 46.505, lon: 6.5 }, // Morges
    { lat: 46.505, lon: 6.627 }, // Ouchy
    { lat: 46.38, lon: 6.24 }, // Nyon
    { lat: 46.46, lon: 6.84 }, // Vevey
  ]) {
    expect(lemanWind({ ...night, place })).toBe('morget possible');
  }
  for (const place of [
    { lat: 46.372, lon: 6.48 }, // Thonon
    { lat: 46.4, lon: 6.59 }, // Évian
    { lat: 46.37, lon: 6.33 }, // Yvoire
  ]) {
    expect(lemanWind({ ...night, place })).toBe('brise de terre de nuit');
  }
  // The local winds of the Léman as Corban described them (7/12/2026).
  const nyon = { lat: 46.3, lon: 6.2 };
  const sun = { cloud: 10, pressure: 1024, month: 7, place: nyon };
  expect(lemanWind({ from: 50, wind: 6, hour: 12, ...sun })).toBe(
    'séchard possible',
  );
  // Not in winter, not under the clouds, not off the Petit-Lac, not after 16:00.
  expect(lemanWind({ from: 50, wind: 6, hour: 12, ...sun, month: 12 })).toBe(
    'bise',
  );
  expect(lemanWind({ from: 50, wind: 6, hour: 12, ...sun, cloud: 70 })).toBe(
    'bise',
  );
  expect(lemanWind({ from: 50, wind: 6, hour: 12, ...sun, place: rolle })).toBe(
    'bise',
  );
  expect(lemanWind({ from: 50, wind: 6, hour: 17, ...sun })).toBe('bise');
  const storm = { month: 7, storm: true };
  expect(
    lemanWind({ from: 160, wind: 10, hour: 18, place: rolle, ...storm }),
  ).toBe('bornan possible');
  expect(
    lemanWind({ from: 160, wind: 10, hour: 18, place: nyon, ...storm }),
  ).toBe('môlan possible');
  // A storm wind from the west, or a south-east wind without a storm.
  expect(
    lemanWind({ from: 250, wind: 10, hour: 21, place: rolle, ...storm }),
  ).toBe('vent (SO à O)');
  expect(
    lemanWind({ from: 150, wind: 10, hour: 18, place: rolle, month: 7 }),
  ).toBe('vaudaire possible');
  // The vent blanc as Corban described it (11/12/2026): the summer « vent »
  // of the afternoons, clear sky, no rain, force 3 to 4.
  const blanc = { cloud: 10, rain: 0, month: 7, place: rolle, hour: 15 };
  expect(lemanWind({ from: 245, wind: 9, ...blanc })).toBe(
    'vent blanc possible',
  );
  // Rolle on 11/12/2026: an OSO 3 in December, under the rain, is the vent.
  expect(
    lemanWind({
      from: 245,
      wind: 9,
      ...blanc,
      month: 12,
      cloud: 100,
      rain: 0.9,
    }),
  ).toBe('vent (SO à O)');
  expect(lemanWind({ from: 245, wind: 9, ...blanc, month: 12 })).toBe(
    'vent (SO à O)',
  );
  expect(lemanWind({ from: 245, wind: 9, ...blanc, rain: 0.3 })).toBe(
    'vent (SO à O)',
  );
  expect(lemanWind({ from: 245, wind: 9, ...blanc, cloud: 60 })).toBe(
    'vent (SO à O)',
  );
  expect(lemanWind({ from: 245, wind: 9, ...blanc, hour: 9 })).toBe(
    'vent (SO à O)',
  );
  expect(lemanWind({ from: 245, wind: 20, ...blanc })).toBe('vent (SO à O)');
});
