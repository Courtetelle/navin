/* eslint-disable camelcase -- the names of the variables of Open-Meteo */
import { expect, test } from 'vitest';

import type { AnalysisLeman } from '../analysis.ts';
import type {
  BulletinData,
  LemanAir,
  LemanHour,
  SituationInput,
} from '../zoneBulletin.ts';
import {
  JORAN_SHARE,
  alplakesAt,
  joranFront,
  joranStorm,
  lemanHourAt,
  lemanSlopeOf,
  lemanWaterOf,
  lemanWind,
  morgetHours,
  provenceWind,
  situationLines,
  tendencyWords,
  zoneKindOf,
} from '../zoneBulletin.ts';

const NOW = Date.UTC(2026, 10, 22, 8);

/** An hour where nothing of the morget nor of the joran is read. */
const NO_AIR: LemanHour = {
  night: false,
  lakeOverLand: null,
  zurichOverGeneve: null,
  besanconOverGeneve: null,
  cooling850: null,
  from850: null,
  kn850: null,
  from700: null,
  cape: null,
  cin: null,
  lpi: null,
  joranShare: null,
  frontNear: false,
};

/** A night of morget: the lake 4 °C over the slope, no bise. */
const MORGET_AIR: LemanHour = {
  ...NO_AIR,
  night: true,
  lakeOverLand: 4,
  zurichOverGeneve: 0.5,
};

/** A cold front over the Jura: −4 °C in 6 h, Besançon + 2 hPa, NW 25 kn. */
const FRONT_AIR: LemanHour = {
  ...NO_AIR,
  cooling850: 4,
  besanconOverGeneve: 2,
  from850: 310,
  kn850: 25,
};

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

test('lake: a weak gradient although a low is near says why (Corban, 20/12)', () => {
  const level = {
    kind: 'lac' as const,
    gradient: {
      t: [NOW],
      p: { geneve: [1001.4], zurich: [1001], lugano: [1003] },
    },
  };
  const region = (low: { km: number; dir: number } | null) =>
    situationLines(input({ ...level, low })).lines.find(
      (line) => line.scale === 'region',
    )?.text;
  expect(region(null)).toBe(
    'Zurich − Genève : −0,4 hPa, gradient faible : place aux brises et aux effets locaux.',
  );
  // Too far to say it: the breezes again.
  expect(region({ km: 1200, dir: 315 })).toContain('place aux brises');
  // To the north-west, the low lowers the pressure across the Plateau.
  expect(region({ km: 511, dir: 319 })).toBe(
    'Zurich − Genève : −0,4 hPa, gradient faible le long du Plateau malgré la dépression à 500 km au nord-ouest, qui creuse la pression en travers du Plateau et non le long : ni bise ni vent d’ouest canalisé.',
  );
  // Along the Plateau, to the south-west: not yet a channelled wind.
  expect(region({ km: 620, dir: 235 })).toBe(
    'Zurich − Genève : −0,4 hPa, gradient faible le long du Plateau malgré la dépression à 600 km au sud-ouest : ni bise ni vent d’ouest canalisé pour l’instant.',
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
  // A north-west wind alone is not the joran any more (Corban, 17/12/2026).
  expect(lemanWind({ from: 320, wind: 15, hour: 20 })).toBeNull();
  expect(provenceWind({ from: 320, wind: 25, hour: 12 })).toBe('mistral');
  expect(provenceWind({ from: 225, wind: 18, hour: 12 })).toBe('labé');
  // The breezes of the Léman, by their fetch: rebat by day from the open
  // lake, morget by night down from the land at Rolle when the lake is
  // warmer than the land (Corban, 17/12/2026).
  const rolle = { lat: 46.46, lon: 6.338 };
  expect(
    lemanWind({ from: 190, wind: 5, hour: 15, fetchKm: 12, place: rolle }),
  ).toBe('rebat possible');
  expect(
    lemanWind({
      from: 340,
      wind: 4,
      hour: 23,
      fetchKm: 0.5,
      place: rolle,
      cloud: 20,
      air: MORGET_AIR,
    }),
  ).toBe('morget possible');
  // Without the lake and the land, NavIn does not say morget.
  expect(
    lemanWind({ from: 340, wind: 4, hour: 23, fetchKm: 0.5, place: rolle }),
  ).toBe('brise de terre de nuit');
  expect(
    lemanWind({
      from: 340,
      wind: 4,
      hour: 23,
      fetchKm: 0.5,
      place: { lat: 46.2, lon: 6.16 },
      cloud: 20,
      air: MORGET_AIR,
    }),
  ).toBe('brise de terre de nuit');
  // The morget on all the shore of Vaud (Corban, 11/12/2026), not the south.
  const night = {
    from: 350,
    wind: 4,
    hour: 2,
    fetchKm: 0.5,
    cloud: 20,
    air: MORGET_AIR,
  };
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

test('the morget, as Corban chose it (17/12/2026, M1 to M5)', () => {
  const rolle = { lat: 46.46, lon: 6.338 };
  const hour = {
    from: 350,
    wind: 4,
    hour: 21,
    fetchKm: 0.5,
    place: rolle,
    cloud: 20,
  };
  expect(lemanWind({ ...hour, air: MORGET_AIR })).toBe('morget possible');
  // M1: only from sunset − 2 h to sunrise + 2 h.
  expect(lemanWind({ ...hour, air: { ...MORGET_AIR, night: false } })).toBe(
    'brise de terre de nuit',
  );
  // M2: the lake 3 °C or more over the air of the slope.
  expect(
    lemanWind({ ...hour, air: { ...MORGET_AIR, lakeOverLand: 2.5 } }),
  ).toBe('brise de terre de nuit');
  // M3: at most 60 % of cloud.
  expect(lemanWind({ ...hour, cloud: 61, air: MORGET_AIR })).toBe(
    'brise de terre de nuit',
  );
  expect(lemanWind({ ...hour, cloud: 60, air: MORGET_AIR })).toBe(
    'morget possible',
  );
  // M4: no bise (Zurich 2 hPa or more over Genève).
  expect(
    lemanWind({ ...hour, air: { ...MORGET_AIR, zurichOverGeneve: 2 } }),
  ).toBe('brise de terre de nuit');
  // M5: from 280 to 40°, down from the land.
  expect(lemanWind({ ...hour, from: 200, air: MORGET_AIR })).toBe(
    'brise de terre de nuit',
  );
});

test('the hours of the morget (M1): sunset − 2 h to sunrise + 2 h', () => {
  const rolle = { lat: 46.46, lon: 6.338 };
  // At Rolle on 17/12/2026 the sun sets near 15:50 UTC, rises near 07:15 UTC.
  expect(morgetHours(Date.UTC(2026, 11, 17, 12), rolle)).toBe(false);
  expect(morgetHours(Date.UTC(2026, 11, 17, 14), rolle)).toBe(true);
  expect(morgetHours(Date.UTC(2026, 11, 17, 23), rolle)).toBe(true);
  expect(morgetHours(Date.UTC(2026, 11, 17, 9), rolle)).toBe(true);
  expect(morgetHours(Date.UTC(2026, 11, 17, 10), rolle)).toBe(false);
});

test('the joran of a cold front (J1 to J3) and of a storm (O1)', () => {
  expect(joranFront(FRONT_AIR)).toBe(true);
  expect(joranFront({ ...FRONT_AIR, cooling850: 2.9 })).toBe(false);
  expect(joranFront({ ...FRONT_AIR, besanconOverGeneve: 0.9 })).toBe(false);
  expect(joranFront({ ...FRONT_AIR, from850: 250 })).toBe(false);
  expect(joranFront({ ...FRONT_AIR, kn850: 14 })).toBe(false);
  expect(joranFront(NO_AIR)).toBe(false);
  // Named whatever the wind at the place, which the model may miss.
  expect(lemanWind({ from: 240, wind: 8, hour: 15, air: FRONT_AIR })).toBe(
    'joran possible',
  );
  const storm: LemanHour = { ...NO_AIR, cape: 800, cin: -10, from700: 280 };
  expect(joranStorm(storm, 7)).toBe(true);
  expect(joranStorm(storm, 12)).toBe(false);
  expect(joranStorm({ ...storm, cape: 400 }, 7)).toBe(false);
  expect(joranStorm({ ...storm, cin: -80 }, 7)).toBe(false);
  expect(joranStorm({ ...storm, from700: 200 }, 7)).toBe(false);
  expect(
    lemanWind({ from: 300, wind: 12, hour: 18, month: 7, air: storm }),
  ).toBe('joran d’orage possible');
});

test('what the morget and the joran are read from, hour by hour', () => {
  const rolle = { lat: 46.46, lon: 6.338 };
  // The lake off Rolle, the slope 5 km north (Gimel side).
  expect(lemanWaterOf(rolle)).toEqual({ lat: 46.42, lon: 6.36 });
  expect(lemanWaterOf({ lat: 46.46, lon: 6.84 })).toEqual({
    lat: 46.44,
    lon: 6.8,
  });
  expect(lemanSlopeOf(rolle).lat).toBeCloseTo(46.505, 3);
  const start = Date.UTC(2026, 11, 17, 12);
  const t = Array.from({ length: 12 }, (_, hour) => start + hour * 3_600_000);
  const fill = (value: number) => t.map(() => value);
  const air: LemanAir = {
    t,
    lake: fill(7.5),
    slope: fill(3.5),
    juraT: t,
    jura: {
      // 4 °C colder from 14:00 to 18:00 UTC.
      t850: t.map((_, hour) => (hour <= 2 ? 2 : hour >= 6 ? -2 : 2 - hour + 2)),
      from850: fill(310),
      kn850: fill(25),
      from700: fill(300),
      cape: fill(0),
      cin: fill(0),
      lpi: fill(0),
    },
  };
  const gradient = {
    t,
    p: {
      geneve: fill(1015),
      zurich: fill(1015.5),
      besancon: fill(1017),
    },
  };
  const at18 = lemanHourAt(Date.UTC(2026, 11, 17, 18), rolle, air, gradient);
  expect(at18.lakeOverLand).toBe(4);
  expect(at18.zurichOverGeneve).toBe(0.5);
  expect(at18.besanconOverGeneve).toBe(2);
  expect(at18.cooling850).toBe(4);
  expect(at18.night).toBe(true);
  expect(joranFront(at18)).toBe(true);
  // Before the front: no cooling yet.
  expect(lemanHourAt(start, rolle, air, gradient).cooling850).toBeNull();
  // Nothing read: nothing said.
  const none = lemanHourAt(start, rolle, null, null);
  expect(none.lakeOverLand).toBeNull();
  expect(none.besanconOverGeneve).toBeNull();
});

test('the analysis of the lake (lot 2): Alplakes, the scenarios of the joran, the fronts of the DWD', () => {
  const rolle = { lat: 46.46, lon: 6.338 };
  const start = Date.UTC(2026, 11, 19, 6);
  const t = Array.from({ length: 12 }, (_, hour) => start + hour * 3_600_000);
  const fill = (value: number) => t.map(() => value);
  const air: LemanAir = {
    t,
    lake: fill(7.4),
    slope: fill(3.5),
    juraT: t,
    jura: {
      t850: fill(2),
      from850: fill(310),
      kn850: fill(25),
      from700: fill(300),
      cape: fill(0),
      cin: fill(0),
      lpi: fill(0),
    },
  };
  const gradient = { t, p: { geneve: fill(1015), besancon: fill(1017) } };
  const three = [0, 3, 6, 9].map((step) => start + step * 3_600_000);
  const analysis: AnalysisLeman = {
    at: start,
    lake: {
      source: 'Alplakes (Eawag), CC BY 4.0',
      points: [
        { lat: 46.42, lon: 6.36, t: three, v: [8.5, 8.5, 8.6, 8.6] },
        { lat: 46.44, lon: 6.8, t: three, v: [8.1, 8.1, 8.1, 8.1] },
      ],
    },
    measured: null,
    joran: {
      model: 'ECMWF IFS ENS',
      members: 51,
      t,
      p: t.map((_, h) => h * 5),
    },
    // A cold front within 100 km of the Jura at 12:00 UTC.
    fronts: { read: [start + 6 * 3_600_000], near: [start + 6 * 3_600_000] },
  };
  // The lake of reference is Alplakes, read within its step of 3 hours.
  expect(alplakesAt(analysis.lake, rolle, start + 1 * 3_600_000)).toBe(8.5);
  expect(alplakesAt(analysis.lake, { lat: 46.46, lon: 6.84 }, start)).toBe(8.1);
  expect(alplakesAt(analysis.lake, rolle, start + 11 * 3_600_000)).toBeNull();
  const at = (hour: number) =>
    lemanHourAt(start + hour * 3_600_000, rolle, air, gradient, analysis);
  expect(at(1).lakeOverLand).toBeCloseTo(5, 5);
  // ICON-CH2 when Alplakes does not cover the hour.
  expect(at(11).lakeOverLand).toBeCloseTo(3.9, 5);
  expect(at(4).joranShare).toBe(20);
  // J1: the front of the DWD within 3 hours, without the cooling at 850 hPa.
  expect(at(3).frontNear).toBe(true);
  expect(at(9).frontNear).toBe(true);
  expect(at(10).frontNear).toBe(false);
  expect(at(3).cooling850).toBe(0);
  expect(joranFront(at(3))).toBe(true);
  expect(joranFront(at(10))).toBe(false);
  // J4: the scenarios decide the hours they cover, from 30 %.
  expect(JORAN_SHARE).toBe(30);
  const wind = { from: 240, wind: 8, hour: 15 };
  expect(lemanWind({ ...wind, air: at(6) })).toBe(
    'joran possible (30 % des scénarios)',
  );
  // 25 %: below the share, the joran is not named.
  expect(lemanWind({ ...wind, air: at(5) })).toBe('vent (SO à O)');
  // Without the scenarios, one scenario: the rules of lot 1.
  expect(lemanWind({ ...wind, air: { ...at(5), joranShare: null } })).toBe(
    'joran possible',
  );
  // Without the analysis, the lake of ICON-CH2 and no front.
  const alone = lemanHourAt(start + 3_600_000, rolle, air, gradient);
  expect(alone.lakeOverLand).toBeCloseTo(3.9, 5);
  expect(alone.joranShare).toBeNull();
  expect(alone.frontNear).toBe(false);
});
