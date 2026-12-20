/* eslint-disable camelcase -- the names of the variables of Open-Meteo */
import { expect, test } from 'vitest';

import type { AnalysisLeman, NearAnalysis } from '../analysis.ts';
import type { Bulletin, BulletinInput } from '../bulletin.ts';
import { buildBulletin } from '../bulletin.ts';
import type { Hour } from '../goNoGo.ts';
import { lakeLimits, thresholdsOf } from '../goNoGo.ts';
import type { BulletinData } from '../zoneBulletin.ts';

// Sunday 22/11/2026, 08:00 UTC (09:00 at Saint-Quay).
const NOW = Date.UTC(2026, 10, 22, 8);
const HOUR = 3_600_000;

type Make = (hour: number) => Record<string, number | null>;

const calm: Make = (hour) => ({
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
  wind_wave_direction: 230,
  swell_wave_height: 1,
  swell_wave_period: 10,
  swell_wave_direction: 280,
  ocean_current_velocity: 1.5,
  ocean_current_direction: 60,
});

function dataOf(make: Make, start = NOW): BulletinData {
  const t = Array.from({ length: 120 }, (_, hour) => start + hour * HOUR);
  const v: Record<string, Array<number | null>> = {};
  for (const [index] of t.entries()) {
    for (const [name, value] of Object.entries(make(index))) {
      (v[name] ??= []).push(value);
    }
  }
  return {
    at: start,
    src: 'ECMWF IFS 0,25° (via Open-Meteo)',
    offset: 3600,
    t,
    v,
  };
}

/** The hours as the go / no-go reads them (no measure typed at sea). */
function hoursOf(data: BulletinData): Hour[] {
  const at = (name: string, index: number) => data.v[name]?.[index] ?? null;
  return data.t.map((t, index) => {
    const current = at('ocean_current_velocity', index);
    return {
      t,
      windKn: at('wind_speed_10m', index),
      windFrom: at('wind_direction_10m', index),
      gustKn: at('wind_gusts_10m', index),
      hs: at('wave_height', index),
      period: at('wave_period', index),
      windSeaHs: at('wind_wave_height', index),
      windSeaSteep: 0,
      windSeaDir: at('wind_wave_direction', index),
      swellHs: at('swell_wave_height', index),
      swellDir: at('swell_wave_direction', index),
      cape: at('cape', index),
      cin: at('convective_inhibition', index),
      pressure: at('pressure_msl', index),
      rain: at('precipitation', index),
      currentKn: current == null ? null : current / 1.852,
      currentToward: at('ocean_current_direction', index),
    };
  });
}

const limits = thresholdsOf({
  loa: 13.6,
  ce: '',
  kind: 'monocoque',
  smallCrew: false,
});

function bulletin(make: Make, over: Partial<BulletinInput> = {}): Bulletin {
  const data = dataOf(make);
  return buildBulletin({
    kind: 'manche',
    lat: 48.652,
    lon: -2.831,
    data,
    hours: hoursOf(data),
    limits,
    course: null,
    now: NOW,
    gradient: null,
    lakeAlerts: null,
    fetchKm: null,
    analysis: null,
    ...over,
  });
}

/** Words of a line (C2): a lone sign, such as « : », is not a word. */
const words = (line: string): number =>
  line.split(/\s+/u).filter((one) => /[\p{L}\p{N}]/u.test(one)).length;

const allText = (one: Bulletin): string =>
  [
    ...one.avis.map((line) => line.text),
    ...(one.official ?? []).map((line) => line.text),
    ...one.periods.flatMap((period) => [...period.lines, ...period.steps]),
    ...one.days.map((day) => day.text),
    ...one.situation.map((line) => line.text),
    ...one.missing,
  ].join(' ');

/** The rubric names of a period's lines, « VENT », « MER »… */
const rubrics = (lines: readonly string[] | undefined): string[] =>
  (lines ?? []).map((line) => line.split(' :', 1)[0] ?? '');

/** The line of a rubric. */
const rubric = (lines: readonly string[] | undefined, name: string) =>
  (lines ?? []).find((line) => line.startsWith(`${name} :`));

test('calm: no warning, a day, a night and a day, one line per rubric as the BMS, unrolled hour by hour (K1, K2, Q7)', () => {
  const one = bulletin(calm);
  expect(one.avis).toStrictEqual([]);
  // 09:00 on Sunday: the day until 18:00, the night, Monday's day.
  expect(one.periods.map((period) => period.span)).toStrictEqual([
    'Journée de dim. 22',
    'Nuit de dim. 22 à lun. 23',
    'Journée de lun. 23',
  ]);
  expect(one.periods.map((period) => period.label)).toStrictEqual([
    '09:00 → 18:00',
    '18:00 → dem. 06:00',
    'dem. 06:00 → dem. 18:00',
  ]);
  const [first] = one.periods;
  expect(rubrics(first?.lines)).toStrictEqual([
    'VENT',
    'MER',
    'HOULE',
    'COURANT',
    'TEMPS',
    'VISIBILITÉ',
    'TEMPÉRATURE',
  ]);
  expect(one.periods.map((period) => period.steps.length)).toStrictEqual([
    9, 12, 12,
  ]);
  expect(first?.lines).toStrictEqual([
    'VENT : Sud-Ouest 3 (8 nd).',
    'MER : belle (0,4 m).',
    'HOULE : moyenne d’Ouest 1 m, 10 s (156 m entre les crêtes, calculé).',
    'COURANT : jusqu’à 0,8 nd vers ENE.',
    'TEMPS : sec.',
    'VISIBILITÉ : bonne (déduite).',
    'TEMPÉRATURE : air 10 °C, ressenti 10 °C.',
  ]);
  // Today's light is in the Avis; Monday's on its period (Concision).
  expect(one.today?.light).toBe('go');
  expect(one.periods.map((period) => period.light)).toStrictEqual([
    null,
    null,
    'go',
  ]);
  expect(one.periods.map((period) => period.date)).toStrictEqual([
    '2026-11-22',
    null,
    '2026-11-23',
  ]);
  // The tendency starts after the last period: Monday is not said twice.
  expect(one.days[0]?.date).toBe('2026-11-24');
  expect(one.days.length).toBeGreaterThanOrEqual(3);
  expect(one.days.length).toBeLessThanOrEqual(4);
  expect(one.days[0]?.text).toMatch(/^Sud-Ouest 3, /u);
  expect(one.frise).toHaveLength(24);
  expect(one.old).toBe(false);
});

test('periods: a day ending in less than 3 hours joins the night (K2)', () => {
  // 16:00 at Saint-Quay: two hours of day left.
  const late = bulletin(calm, { now: NOW + 7 * HOUR });
  expect(late.periods[0]?.span).toBe(
    'Fin de journée et nuit de dim. 22 à lun. 23',
  );
  expect(late.periods[0]?.label).toBe('16:00 → dem. 06:00');
  expect(late.periods.map((period) => period.span).slice(1)).toStrictEqual([
    'Journée de lun. 23',
    'Nuit de lun. 23 à mar. 24',
  ]);
});

test('the words of the BMS: passagèrement, virant, averses, pluie, visibility deduced (K3 to K7)', () => {
  const one = bulletin((hour) => ({
    ...calm(hour),
    // A peak of 3 hours from 12:00, the wind veering at 21:00.
    wind_speed_10m: hour >= 3 && hour <= 5 ? 25 : 12,
    wind_gusts_10m: hour >= 3 && hour <= 5 ? 34 : 16,
    wind_direction_10m: hour >= 12 ? 300 : 230,
    // Showers in an unstable air at midday, a steady rain in the night.
    precipitation:
      hour >= 3 && hour <= 5 ? 1.5 : hour >= 14 && hour <= 20 ? 0.8 : 0,
    cape: hour >= 3 && hour <= 5 ? 300 : 0,
    cloud_cover: hour < 3 ? 30 : 95,
    swell_wave_height: hour >= 9 ? 0.6 : 1.6,
    swell_wave_period: 13,
  }));
  const [day, night, monday] = one.periods;
  expect(rubric(day?.lines, 'VENT')).toBe(
    'VENT : Sud-Ouest 4 (12 nd), passagèrement 6 (25 nd) à la mi-journée ; rafales 34 nd.',
  );
  expect(rubric(day?.lines, 'HOULE')).toBe(
    'HOULE : longue d’Ouest 1,6 m, 13 s (264 m entre les crêtes, calculé).',
  );
  expect(rubric(day?.lines, 'TEMPS')).toBe(
    'TEMPS : averses à la mi-journée (4,5 mm).',
  );
  expect(rubric(day?.lines, 'VISIBILITÉ')).toBe(
    'VISIBILITÉ : mauvaise sous averses (déduite).',
  );
  // Clockwise: virant; the force that does not change is not said again.
  expect(rubric(night?.lines, 'VENT')).toBe(
    'VENT : Sud-Ouest 4 (12 nd), virant Ouest-Nord-Ouest en première partie de nuit.',
  );
  expect(rubric(night?.lines, 'TEMPS')).toBe(
    'TEMPS : pluie en première partie de nuit (5,6 mm).',
  );
  expect(rubric(monday?.lines, 'TEMPS')).toBe('TEMPS : sec, ciel couvert.');
  expect(rubric(monday?.lines, 'VISIBILITÉ')).toBe(
    'VISIBILITÉ : bonne (déduite).',
  );
});

test('force 7 in 3 h: a red warning of wind, imminent, in 15 words at most', () => {
  const one = bulletin((hour) => ({
    ...calm(hour),
    wind_speed_10m: hour >= 3 ? 30 : 12,
    wind_gusts_10m: hour >= 3 ? 40 : 18,
  }));
  const [first] = one.avis;
  expect(first?.gravity).toBe('nogo');
  expect(first?.theme).toBe('vent');
  expect(first?.text).toMatch(
    /^Vent, imminent : SO 7 \(30 nd\), rafales 40 nd dès 12:00, durable\.$/u,
  );
  for (const line of one.avis) expect(words(line.text)).toBeLessThanOrEqual(15);
  expect(one.today?.light).toBe('nogo');
  // From 12:00: the BMS names the part of the day (K3).
  expect(one.periods[0]?.lines[0]).toBe(
    'VENT : Sud-Ouest 4 (12 nd), fraîchissant 7 (30 nd) à la mi-journée ; rafales 40 nd.',
  );
});

test('warnings by gravity, then delay, then theme; three at most', () => {
  const one = bulletin((hour) => ({
    ...calm(hour),
    // Rain soon, fog later, wind past the red threshold tomorrow.
    precipitation: hour >= 7 && hour <= 9 ? 3 : 0,
    temperature_2m: hour >= 14 && hour <= 16 ? 6 : 10,
    dew_point_2m: hour >= 14 && hour <= 16 ? 5.5 : 5,
    wind_speed_10m: hour >= 30 && hour <= 34 ? 30 : 8,
    wind_gusts_10m: hour >= 30 && hour <= 34 ? 38 : 12,
  }));
  expect(one.avis.map((line) => line.gravity)).toStrictEqual([
    'nogo',
    'attention',
    'attention',
  ]);
  expect(one.avis.map((line) => line.theme)).toStrictEqual([
    'vent',
    'pluie',
    'visibilite',
  ]);
  // Each says its start and its end (B7); the day is not said twice.
  expect(one.avis[1]?.text).toBe('Pluie, bientôt : 9 mm en 3 h, 16:00–19:00.');
  expect(one.avis[2]?.text).toMatch(
    /^Visibilité, plus tard : .*, 23:00–dem\. 02:00\.$/u,
  );
  expect(one.avis[0]?.text).toBe(
    'Vent, dem. : SO 7 (30 nd), rafales 38 nd, 15:00–20:00.',
  );
  for (const line of one.avis) expect(words(line.text)).toBeLessThanOrEqual(15);
});

test('wind against current: said in the period, and a warning past the thresholds', () => {
  const one = bulletin((hour) => ({
    ...calm(hour),
    wind_speed_10m: 22,
    wind_gusts_10m: 26,
    wind_direction_10m: 230,
    // 2,5 nd going where the wind comes from.
    ocean_current_velocity: 4.6,
    ocean_current_direction: 230,
  }));
  expect(rubric(one.periods[0]?.lines, 'COURANT')).toContain(
    'vent contre courant',
  );
  expect(one.avis.some((line) => line.theme === 'courants')).toBe(true);
});

test('lake: no word of the sea, gusts in km/h, the lights of MeteoSwiss, the chop', () => {
  const one = bulletin(
    (hour) => ({
      ...calm(hour),
      wind_speed_10m: hour >= 2 ? 26 : 10,
      wind_gusts_10m: hour >= 2 ? 36 : 14,
      wind_direction_10m: 50,
      wave_height: null,
      wind_wave_height: null,
      swell_wave_height: null,
      ocean_current_velocity: null,
    }),
    {
      kind: 'lac',
      lat: 46.46,
      lon: 6.338,
      fetchKm: () => 12,
      lakeAlerts: [
        {
          name: 'Grand Lac',
          level: 2,
          onset: NOW - HOUR,
          expires: NOW + 6 * HOUR,
        },
      ],
    },
  );
  const text = allText(one);
  for (const sea of [/\bmer\b/iu, /houle/iu, /marée/iu, /\bBMS\b/u]) {
    expect(text).not.toMatch(sea);
  }
  expect(one.official?.[0]?.text).toBe(
    'Feux d’avis MétéoSuisse, Grand Lac : vent fort (40 éclats/min), en vigueur, jusqu’à 15:00.',
  );
  expect(one.avis[0]?.text).toContain('km/h');
  expect(rubrics(one.periods[0]?.lines)).toStrictEqual([
    'VENT',
    'RAFALES',
    'PLAN D’EAU',
    'TEMPS',
    'VISIBILITÉ',
    'TEMPÉRATURE',
  ]);
  expect(one.periods[0]?.lines[0]).toBe(
    'VENT : Bise, Nord-Est 3 (10 nd), fraîchissant 6 (26 nd) en fin de matinée.',
  );
  // The gusts in their own rubric, not in the wind.
  expect(one.periods[0]?.lines[1]).toMatch(
    /^RAFALES : 14 à 36 nd \(26 à 67 km\/h\), seuil de tempête \(33 nd\) vers /u,
  );
});

/** A summer storm from 16:00 local, the wind turning to the south-south-east. */
const summerStorm: Make = (hour) => ({
  ...calm(hour),
  wind_speed_10m: hour >= 2 && hour <= 5 ? 14 : 6,
  wind_direction_10m: hour >= 2 ? 160 : 230,
  cape: hour >= 2 && hour <= 5 ? 1500 : 0,
  convective_inhibition: 0,
  precipitation: hour >= 2 && hour <= 5 ? 3 : 0,
  wave_height: null,
  wind_wave_height: null,
  swell_wave_height: null,
  ocean_current_velocity: null,
});

test('Léman in summer: the storms bring the bornan on the Grand-Lac, the môlan on the Petit-Lac', () => {
  // Wednesday 15/7/2027, 12:00 UTC; a storm from 16:00 local.
  const start = Date.UTC(2027, 6, 15, 12);
  const lake = (lat: number, lon: number): Bulletin => {
    const data = dataOf(summerStorm, start);
    return buildBulletin({
      kind: 'lac',
      lat,
      lon,
      data,
      hours: hoursOf(data),
      limits,
      course: null,
      now: start,
      gradient: null,
      lakeAlerts: null,
      fetchKm: () => 12,
      analysis: null,
    });
  };
  const rolle = lake(46.46, 6.338);
  const grand = rolle.avis.find((line) => line.theme === 'orages');
  expect(grand?.text).toContain(
    'bornan possible, rafales jusqu’à 40 nd (74 km/h)',
  );
  expect(words(grand?.text ?? '')).toBeLessThanOrEqual(15);
  expect(rolle.periods[0]?.lines[0]).toMatch(/^VENT : Bornan possible, Sud/u);
  const nyon = lake(46.3, 6.2);
  const petit = nyon.avis.find((line) => line.theme === 'orages');
  expect(petit?.text).toContain('môlan possible, parfois tempétueux');
  expect(nyon.periods[0]?.lines[0]).toMatch(/^VENT : Môlan possible, Sud/u);
  // In November, the same storm says nothing of them.
  const late = bulletin(summerStorm, {
    kind: 'lac',
    lat: 46.46,
    lon: 6.338,
    fetchKm: () => 12,
  });
  expect(allText(late)).not.toMatch(/bornan|môlan/u);
});

test('Léman in summer: the storms of the Jura pushed to the lake bring the joran (O1, O2)', () => {
  const start = Date.UTC(2027, 6, 15, 12);
  const t = Array.from({ length: 48 }, (_, hour) => start + hour * HOUR);
  const fill = (value: number) => t.map(() => value);
  const jura = (lpi: number) => ({
    t,
    lake: fill(22),
    slope: fill(20),
    juraT: t,
    jura: {
      t850: fill(16),
      from850: fill(270),
      kn850: fill(10),
      from700: fill(290),
      cape: fill(1200),
      cin: fill(-5),
      lpi: fill(lpi),
    },
  });
  const rolle = (lpi: number): Bulletin => {
    const data = dataOf(summerStorm, start);
    return buildBulletin({
      kind: 'lac',
      lat: 46.46,
      lon: 6.338,
      data,
      hours: hoursOf(data),
      limits,
      course: null,
      now: start,
      gradient: null,
      lakeAlerts: null,
      fetchKm: () => 12,
      analysis: null,
      leman: jura(lpi),
    });
  };
  const storm = rolle(2).avis.find((line) => line.theme === 'orages');
  expect(storm?.text).toContain(
    'joran d’orage possible, foudre prévue sur le Jura',
  );
  expect(words(storm?.text ?? '')).toBeLessThanOrEqual(15);
  expect(
    rolle(0).avis.find((line) => line.theme === 'orages')?.text,
  ).not.toContain('foudre');
  expect(rolle(0).missing.join(' ')).not.toContain('morget');
  // Without the lake and the Jura, the bulletin says so.
  const none = bulletin(calm, {
    kind: 'lac',
    lat: 46.46,
    lon: 6.338,
    fetchKm: () => 12,
  });
  expect(none.missing).toContain(
    'Lac, air de la pente et Jura non lus : morget et joran non nommés.',
  );
});

test('Léman: the analysis of the lake at the foot, Alplakes named (CC BY), what it lacks said (lot 2)', () => {
  const lake = {
    kind: 'lac' as const,
    lat: 46.46,
    lon: 6.338,
    fetchKm: () => 12,
  };
  const leman: AnalysisLeman = {
    at: NOW - HOUR,
    lake: {
      source: 'Alplakes (Eawag), CC BY 4.0',
      points: [
        {
          lat: 46.42,
          lon: 6.36,
          t: [NOW - HOUR, NOW + 2 * HOUR],
          v: [8.5, 8.6],
        },
      ],
    },
    measured: {
      source: 'LéXPLORE (Datalakes, Eawag)',
      lat: 46.5,
      lon: 6.67,
      t: NOW - 2 * HOUR,
      v: 9.6,
    },
    joran: { model: 'ECMWF IFS ENS', members: 51, t: [NOW], p: [0] },
    fronts: { read: [NOW + 24 * HOUR], near: [] },
  };
  const full = bulletin(calm, {
    ...lake,
    lemanAnalysis: { place: 'Rolle', leman },
  });
  expect(full.lemanSource).toContain(
    'lac du modèle 3D Alplakes (Eawag), CC BY 4.0 : 8,5 °C au plus près maintenant, 9,6 °C mesurés devant Pully à',
  );
  expect(full.lemanSource).toContain(
    'joran d’après 51 scénarios ECMWF IFS ENS',
  );
  expect(full.lemanSource).toContain('fronts froids des cartes du DWD');
  expect(
    full.lemanSource?.startsWith(
      'Morget et joran : analyse du Léman (Rolle) de ',
    ),
  ).toBe(true);
  expect(full.missing.join(' ')).not.toContain('analyse du Léman');
  const partial = bulletin(calm, {
    ...lake,
    lemanAnalysis: {
      place: 'Rolle',
      leman: { ...leman, lake: null, joran: null },
    },
  });
  expect(partial.missing).toContain('Lac d’Alplakes non lu : lac d’ICON-CH2.');
  expect(partial.missing).toContain(
    'Scénarios du joran non lus par l’analyse : joran sur un seul scénario.',
  );
  const none = bulletin(calm, lake);
  expect(none.lemanSource).toBeNull();
  expect(none.missing).toContain(
    'Aucune analyse du Léman de moins de 6 h : lac d’ICON-CH2, joran sur un seul scénario, sans les fronts du DWD.',
  );
  // Off the Léman, nothing.
  expect(bulletin(calm).lemanSource).toBeNull();
});

test('lake: the gusts of the warnings of MeteoSwiss light the GoNoGo (Q4)', () => {
  const lake = (gust: number) =>
    bulletin(
      (hour) => ({
        ...calm(hour),
        wind_speed_10m: 12,
        wind_gusts_10m: gust,
        wave_height: null,
        wind_wave_height: null,
        swell_wave_height: null,
        ocean_current_velocity: null,
      }),
      {
        kind: 'lac',
        lat: 46.46,
        lon: 6.338,
        fetchKm: () => 12,
        lakeAlerts: [],
        limits: lakeLimits(limits),
      },
    );
  expect(lake(24).avis).toStrictEqual([]);
  expect(lake(27).avis[0]?.gravity).toBe('prudence');
  expect(lake(34).avis[0]?.gravity).toBe('nogo');
  // At sea, the same 27 knots of gusts pass under the threshold of the boat.
  expect(
    bulletin((hour) => ({
      ...calm(hour),
      wind_speed_10m: 12,
      wind_gusts_10m: 27,
    })).avis,
  ).toStrictEqual([]);
});

test('Mediterranean: the labé named, a short sea said short', () => {
  const one = bulletin(
    (hour) => ({
      ...calm(hour),
      wind_speed_10m: 20,
      wind_direction_10m: 225,
      wave_height: 1.3,
      wave_period: 5,
    }),
    { kind: 'med', lat: 43, lon: 6.2 },
  );
  expect(one.periods[0]?.lines[0]).toBe('VENT : Labé, Sud-Ouest 5 (20 nd).');
  expect(rubric(one.periods[0]?.lines, 'MER')).toContain('courte et creuse');
});

test('Mediterranean: the mistral named, no current rubric', () => {
  const one = bulletin(
    (hour) => ({
      ...calm(hour),
      wind_speed_10m: 22,
      wind_direction_10m: 310,
    }),
    { kind: 'med', lat: 43, lon: 6.2 },
  );
  expect(one.periods[0]?.lines[0]).toBe(
    'VENT : Mistral, Nord-Ouest 6 (22 nd).',
  );
  expect(rubrics(one.periods[0]?.lines)).toStrictEqual([
    'VENT',
    'MER',
    'HOULE',
    'TEMPS',
    'VISIBILITÉ',
    'TEMPÉRATURE',
  ]);
});

test('the delay words, and an old forecast said old', () => {
  const at = (from: number) =>
    bulletin((hour) => ({
      ...calm(hour),
      wind_speed_10m: hour >= from && hour <= from + 3 ? 30 : 8,
      wind_gusts_10m: hour >= from && hour <= from + 3 ? 38 : 12,
    })).avis[0]?.text ?? '';
  expect(at(0)).toMatch(/^Vent, maintenant : .*nd jusqu’à 13:00\.$/u);
  expect(at(8)).toMatch(/^Vent, bientôt : /u);
  expect(at(15)).toMatch(/^Vent, plus tard : /u);
  expect(bulletin(calm, { now: NOW + 7 * HOUR }).old).toBe(true);
});

/** An analysis of Saint-Quay made at a time, with its days. */
function analysisAt(
  at: number,
  km: number,
  jours: Array<Record<string, number | string>>,
): NearAnalysis {
  return {
    place: 'Saint-Quay',
    km,
    at,
    version: {
      id: 'v',
      label: 'v',
      at: new Date(at).toISOString(),
      path: 'saint-quay/v/index.html',
      auto: true,
      jours,
      situation: {
        valid: '2026-11-22T12:00:00',
        run: '2026112118',
        hemisphere: [
          'Dim. 22 midi : courant-jet de 120 nd à 250 hPa (≈ 10 400 m) à 250 km de Saint-Quay, au nord de La Corogne.',
        ],
        europe: [
          'Dépression la plus proche 998 hPa à 600 km à l’ouest de Brest.',
        ],
        altitude: [],
        evolution: null,
        centres: [],
        gouttes: [],
      },
    },
  };
}

test('situation: one line per scale, the large ones from the analysis, its age said (A4, E1)', () => {
  const near = analysisAt(NOW - 2 * HOUR, 3, []);
  const one = bulletin(calm, { analysis: near });
  // In the order they are read: at the ground, the zone, the altitude.
  expect(one.situation.map((line) => line.scale)).toStrictEqual([
    'europe',
    'zone',
    'hemisphere',
  ]);
  expect(one.situation[2]?.text).toContain('courant-jet de 120 nd');
  expect(one.analysisNote).toBe(
    'Hémisphère et Europe : analyse de Saint-Quay, faite à 07:00 (ECMWF IFS 21/11 18 UTC).',
  );
  const old = bulletin(calm, { analysis: analysisAt(NOW - 8 * HOUR, 40, []) });
  expect(old.analysisNote).toContain('à 40 km');
  expect(old.analysisNote).toContain('ancienne, plus de 6 h');
  const stale = bulletin(calm, {
    analysis: analysisAt(NOW - 30 * HOUR, 3, []),
  });
  expect(stale.situation.every((line) => line.scale === 'zone')).toBe(true);
  expect(stale.missing.join(' ')).toContain('trop ancienne');
  const none = bulletin(calm);
  expect(none.analysisNote).toBeNull();
  expect(none.missing.join(' ')).toContain(
    'aucune analyse lue à moins de 250 km',
  );
});

test('« Au sol » says the centres only, the position once (Corban, 20/12, photo of Morges)', () => {
  const near = analysisAt(NOW - 2 * HOUR, 3, []);
  const situation = near.version.situation;
  if (!situation) throw new Error('fixture');
  const morges = "ta position (Morges, 46°30,6' N 006°29,9' E)";
  // An analysis of before the BMS (no evolution): its lines of 20/12 13:22.
  const one = bulletin(calm, {
    analysis: {
      ...near,
      version: {
        ...near.version,
        situation: {
          ...situation,
          hemisphere: [],
          europe: [
            `Un talweg passe à 250 km à l'ouest-sud-ouest de ${morges}.`,
            `Dépression la plus proche 991 hPa à 500 km au nord-ouest de ${morges}, triangulée à 100 km au sud-ouest de Lille et à 130 km au nord-nord-ouest de Paris.`,
            `Anticyclone 1 036 hPa à 2 700 km à l'ouest-sud-ouest de ${morges}, situé à 300 km à l'est-sud-est des Açores.`,
            `Goutte froide confirmée à 500 hPa (≈ 5 600 m) à 500 km au nord-ouest de ${morges}, triangulée à 100 km au sud-ouest de Lille et à 130 km au nord-nord-ouest de Paris (cœur -26,8 °C, pourtour -24,4 °C).`,
          ],
        },
      },
    },
  });
  const said = one.situation.map((line) => `${line.scale}: ${line.text}`);
  expect(said[0]).toBe(
    `europe: Dépression la plus proche 991 hPa à 500 km au nord-ouest de ${morges}, triangulée à 100 km au sud-ouest de Lille et à 130 km au nord-nord-ouest de Paris.`,
  );
  expect(said[1]).toBe(
    "europe: Anticyclone 1 036 hPa à 2 700 km à l'ouest-sud-ouest de ta position, situé à 300 km à l'est-sud-est des Açores.",
  );
  expect(said.at(-2)).toBe(
    "hemisphere: Un talweg passe à 250 km à l'ouest-sud-ouest de ta position.",
  );
  expect(said.at(-1)).toMatch(
    /^hemisphere: Goutte froide confirmée à 500 hPa \(≈ 5 600 m\) à 500 km au nord-ouest de ta position, triangulée/u,
  );
  expect(said.join(' ').split('46°30,6').length).toBe(2);
});

test('situation générale et évolution, façon BMS: the centres at the ground, then the zone, then the altitude (K8, K10)', () => {
  const near = analysisAt(NOW - 2 * HOUR, 3, []);
  const situation = near.version.situation;
  if (!situation) throw new Error('fixture');
  const point = (hours: number, hpa: number, ou: string, lieu: string) => ({
    valid: new Date(NOW + hours * HOUR).toISOString().slice(0, 19),
    hpa,
    lat: 50 - hours / 12,
    lon: 0.5 + hours / 4,
    ou,
    lieu,
  });
  const one = bulletin(calm, {
    analysis: {
      ...near,
      version: {
        ...near.version,
        situation: {
          ...situation,
          altitude: ['Un talweg passe à 400 km à l’est de Saint-Quay.'],
          evolution: [
            {
              type: 'D',
              mouvement: 'se décalant vers le sud-est en se comblant',
              fin: true,
              suivi: [
                point(
                  -6,
                  983,
                  'à 300 km au nord-est de Saint-Quay (48°39,1′ N 002°49,9′ W), triangulée à 100 km au sud de Londres',
                  'à 100 km au sud de Londres',
                ),
                point(
                  0,
                  986,
                  'à 300 km à l’est-nord-est de Saint-Quay (48°39,1′ N 002°49,9′ W), triangulée à 150 km à l’est de Cherbourg',
                  'à 150 km à l’est de Cherbourg',
                ),
                point(6, 993, 'à 400 km à l’est', 'au-dessus de Paris'),
                point(12, 999, 'à 500 km à l’est', 'à 150 km à l’est de Paris'),
              ],
            },
            {
              type: 'A',
              mouvement: 'quasi stationnaire',
              fin: false,
              suivi: [
                point(
                  0,
                  1035,
                  'à 2 000 km à l’ouest-sud-ouest de Saint-Quay (48°39,1′ N 002°49,9′ W), situé à 300 km à l’est des Açores',
                  'à 300 km à l’est des Açores',
                ),
              ],
            },
          ],
        },
      },
    },
  });
  // The hour nearest now, its position placed then triangulated; the
  // positions to come by one place each (K8).
  expect(one.situation.map((line) => line.scale)).toStrictEqual([
    'europe',
    'europe',
    'zone',
    'hemisphere',
    'hemisphere',
  ]);
  expect(one.situation[0]?.text).toBe(
    'À 09:00, dépression 986 hPa à 300 km à l’est-nord-est de Saint-Quay (48°39,1′ N 002°49,9′ W), triangulée à 150 km à l’est de Cherbourg, se décalant vers le sud-est en se comblant : prévue 993 hPa à 15:00 au-dessus de Paris, puis 999 hPa à 21:00 à 150 km à l’est de Paris, puis disparaissant.',
  );
  expect(one.situation[1]?.text).toBe(
    'Anticyclone 1035 hPa à 2 000 km à l’ouest-sud-ouest de Saint-Quay, situé à 300 km à l’est des Açores, quasi stationnaire.',
  );
  expect(one.situation[3]?.text).toBe(
    'Un talweg passe à 400 km à l’est de Saint-Quay.',
  );
  expect(one.situation[4]?.text).toContain('courant-jet de 120 nd');
});

test('fiabilité: the strongest wind against ICON-EU of the analysis, uncertain beyond 8 knots (E4)', () => {
  const agree = bulletin(calm, {
    analysis: analysisAt(NOW - HOUR, 3, [
      { date: '2026-11-23', vent_kn: 10 },
      { date: '2026-11-24', vent_kn: 6 },
    ]),
  });
  expect(agree.agreement).toBe(
    'Fiabilité : vent moyen maximal de 8 h à 18 h, ECMWF IFS 0,25° (via Open-Meteo) contre DWD ICON-EU (analyse de Saint-Quay) : d’accord les 2 jours comparés, écart de 2 nd au plus.',
  );
  expect(agree.days.every((day) => day.uncertain === null)).toBe(true);
  const apart = bulletin(calm, {
    analysis: analysisAt(NOW - HOUR, 3, [{ date: '2026-11-23', vent_kn: 19 }]),
  });
  expect(apart.agreement).toContain('incertain lun. (8 contre 19 nd)');
  // Monday is a period now: the doubt goes with it (K1).
  expect(
    apart.periods.find((period) => period.date === '2026-11-23')?.uncertain,
  ).toBe('incertain, 8 à 19 nd selon les modèles');
  expect(apart.periods[0]?.uncertain).toBeNull();
  // Too far from the analysis: no comparison.
  const far = bulletin(calm, {
    analysis: analysisAt(NOW - HOUR, 60, [{ date: '2026-11-23', vent_kn: 19 }]),
  });
  expect(far.agreement).toBeNull();
});

test('pourquoi (H1): each period, each day and each warning of wind carry their wind', () => {
  const windy = bulletin((hour) => ({
    ...calm(hour),
    wind_speed_10m: hour < 30 ? 22 : 8,
    wind_gusts_10m: hour < 30 ? 32 : 12,
  }));
  expect(windy.periods[0]?.wind).toStrictEqual({
    t: NOW,
    from: 230,
    kn: 22,
    name: null,
  });
  const avis = windy.avis.find((line) => line.theme === 'vent');
  expect(avis?.wind?.kn).toBe(22);
  expect(
    windy.avis
      .filter((line) => line.theme !== 'vent')
      .every((line) => line.wind === null),
  ).toBe(true);
  expect(windy.days[0]?.wind?.from).toBe(230);
});

/** The same analysis, with a confirmed cold drop. */
function withDrop(
  near: NearAnalysis,
  drop: { lat: number; lon: number; niveau: number },
): NearAnalysis {
  const { situation } = near.version;
  if (!situation) return near;
  return {
    ...near,
    version: {
      ...near.version,
      situation: {
        ...situation,
        gouttes: [{ valid: '2026-11-23T12:00:00', ...drop }],
      },
    },
  };
}

/** Storms tomorrow, from 14:00 to 17:00 UTC. */
const stormsTomorrow: Make = (hour) => ({
  ...calm(hour),
  ...(hour >= 30 && hour <= 33
    ? { cape: 900, convective_inhibition: -10, precipitation: 1 }
    : {}),
});

test('a cold drop is a warning only when it triggers something here within 72 h (B4)', () => {
  const near = analysisAt(NOW - 2 * HOUR, 3, []);
  // Level 3: 400 km to the south-west, slow; storms in its hours.
  const close = withDrop(near, { lat: 46.2, lon: -6.8, niveau: 3 });
  const one = bulletin(stormsTomorrow, { analysis: close });
  const cold = one.avis.find((line) => line.theme === 'gouttefroide');
  expect(cold?.gravity).toBe('prudence');
  expect(cold?.text).toBe(
    'Goutte froide, dem. : cœur 400 km SO, orages possibles, 15:00–19:00.',
  );
  expect(words(cold?.text ?? '')).toBeLessThanOrEqual(15);
  // Nothing triggered: it stays in the Situation.
  const quiet = bulletin(calm, { analysis: close });
  expect(quiet.avis.some((line) => line.theme === 'gouttefroide')).toBe(false);
  // Too far, or an analysis too old to trust.
  const far = withDrop(near, { lat: 35, lon: -10, niveau: 1 });
  expect(
    bulletin(stormsTomorrow, { analysis: far }).avis.some(
      (line) => line.theme === 'gouttefroide',
    ),
  ).toBe(false);
  const old = withDrop(analysisAt(NOW - 25 * HOUR, 3, []), {
    lat: 46.2,
    lon: -6.8,
    niveau: 3,
  });
  expect(
    bulletin(stormsTomorrow, { analysis: old }).avis.some(
      (line) => line.theme === 'gouttefroide',
    ),
  ).toBe(false);
  // A lower level: attention.
  const level1 = withDrop(near, { lat: 46.2, lon: -6.8, niveau: 1 });
  expect(
    bulletin(stormsTomorrow, { analysis: level1 }).avis.find(
      (line) => line.theme === 'gouttefroide',
    )?.gravity,
  ).toBe('attention');
});

test('navigation (D5): one line a day on a validated basin, none on a no-go day nor elsewhere', () => {
  const one = bulletin(calm);
  expect(one.navigation.length).toBeGreaterThanOrEqual(3);
  expect(one.navigation[0]?.label).toBe('aujourd’hui');
  // The calm wind of the fixture comes from the south-west: the coast to Binic.
  expect(one.navigation[0]?.text).toMatch(/^mer plate de Saint-Quay à Binic/u);
  const stormy = bulletin((hour) => ({
    ...calm(hour),
    wind_speed_10m: 30,
    wind_gusts_10m: 40,
  }));
  expect(stormy.today?.light).toBe('nogo');
  expect(stormy.navigation).toStrictEqual([]);
  // Saint-Malo has no validated table.
  expect(bulletin(calm, { lat: 48.65, lon: -2.03 }).navigation).toStrictEqual(
    [],
  );
});

test('temperatures (Corban, 17/12): air and felt in each period, each hour, the frieze and the days (C9)', () => {
  // 2 °C and 20 kn: the wind chill of JAG/TI, −4 °C.
  const one = bulletin((hour) => ({
    ...calm(hour),
    wind_speed_10m: 20,
    wind_gusts_10m: 26,
    temperature_2m: 2,
    dew_point_2m: 0,
  }));
  const [first] = one.periods;
  expect(first?.lines.at(-1)).toBe('TEMPÉRATURE : air 2 °C, ressenti −4 °C.');
  expect(first?.steps[0]).toMatch(/ · air 2 °C, ressenti −4 °C$/u);
  expect(one.profile.frise.slice(-2)).toStrictEqual(['air', 'ressenti']);
  expect(one.frise[0]?.cells.air).toBe('2');
  expect(one.frise[0]?.cells.ressenti).toBe('−4');
  expect(one.days[0]?.text).toMatch(/ ; air 2 °C, ressenti −4 °C$/u);
});

test('temperatures: without the air of the model (light packet), nothing is said and the frieze shows –', () => {
  const one = bulletin((hour) => ({
    ...calm(hour),
    temperature_2m: null,
    dew_point_2m: null,
  }));
  expect(rubrics(one.periods[0]?.lines)).not.toContain('TEMPÉRATURE');
  expect(one.frise[0]?.cells.air).toBe('–');
  expect(one.frise[0]?.cells.ressenti).toBe('–');
});
