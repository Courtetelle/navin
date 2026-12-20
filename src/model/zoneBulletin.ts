/*
 * What the bulletin of a zone reads at its point, by rules and without AI:
 * the kind of the zone (a lake, the Channel and the Atlantic, the
 * Mediterranean), the general situation told by the barometer and by the
 * gradients of the regional winds, and the names of these winds. The
 * bulletin itself is written by `bulletin.ts`.
 */

import { fmtWhen } from '../lib/format.ts';
import { angDiff, distKm } from '../lib/geo.ts';
import { sunTimes } from '../lib/sun.ts';
import { bft } from '../lib/wind.ts';

import type { AnalysisLeman } from './analysis.ts';
import { kmRounded, towardWords } from './positionWords.ts';

/** The kind of a zone, for its bulletin. */
export type ZoneKind = 'lac' | 'manche' | 'med';

/** The hourly forecast read at the point (the same as the go / no-go). */
export interface BulletinData {
  /** When it was read, epoch ms. */
  at: number;
  /** Source of the weather. */
  src: string;
  /** Offset of local time, seconds. */
  offset: number;
  /** Hourly times, epoch ms (UTC). */
  t: number[];
  /** Variable → hourly values. */
  v: Record<string, Array<number | null>>;
}

/** The pressure at the places that tell the regional winds. */
export interface Gradient {
  /** Hourly times, epoch ms. */
  t: number[];
  /** Place → pressure at sea level, hPa. */
  p: Record<string, Array<number | null>>;
}

/** A warning of MeteoSwiss for a lake, as NavIn read it. */
export interface LakeAlert {
  name: string;
  level: number;
  onset: number;
  expires: number;
}

/** What the general situation is read from. */
export interface SituationInput {
  kind: ZoneKind;
  data: BulletinData;
  now: number;
  /** Pressures at the places of the regional winds, null if unread. */
  gradient: Gradient | null;
  /**
   * The nearest low of the analysis now, from the point: its distance (km)
   * and its rhumb bearing (degrees); null or absent without a fresh one.
   */
  low?: { km: number; dir: number } | null;
}

/** A low nearer than this explains a weak gradient on the Plateau (km). */
export const LOW_NEAR_KM = 800;

/** The axis of the Plateau, Genève → Zurich, degrees. */
const PLATEAU_AXIS = 54;

/**
 * A weak gradient on the Plateau although a low is near (Corban,
 * 20/12/2026): « gradient faible : place aux brises » would contradict it.
 * A low to the north-west or the south-east lowers the pressure across the
 * Plateau, not along it, so Zurich and Genève stay level.
 * @param low - The nearest low, from the point.
 * @param low.km - Its distance, km.
 * @param low.dir - Its bearing, degrees.
 * @returns The words after the gap.
 */
function weakDespite(low: { km: number; dir: number }): string {
  const apart = angDiff(low.dir, PLATEAU_AXIS);
  const across = Math.min(apart, 180 - apart) > 45;
  const head = `gradient faible le long du Plateau malgré la dépression à ${fr(kmRounded(low.km))} km ${towardWords(low.dir)}`;
  return across
    ? `${head}, qui creuse la pression en travers du Plateau et non le long : ni bise ni vent d’ouest canalisé`
    : `${head} : ni bise ni vent d’ouest canalisé pour l’instant`;
}

/** The scales of the Situation block, from the largest (A4). */
export type Scale = 'hemisphere' | 'europe' | 'region' | 'zone';

/** One line of the Situation block. */
export interface SituationLine {
  scale: Scale;
  text: string;
}

/** Hours of forecast the bulletin speaks of. */
export const BULLETIN_HOURS = 48;

/** Places whose pressures tell the winds of the lakes and of Provence. */
export const GRADIENT_PLACES = {
  geneve: { lat: 46.24, lon: 6.11, name: 'Genève' },
  zurich: { lat: 47.46, lon: 8.55, name: 'Zurich' },
  lugano: { lat: 46, lon: 8.96, name: 'Lugano' },
  genes: { lat: 44.4, lon: 8.93, name: 'Gênes' },
  // The cold air of the joran comes over the Jura from France (J2).
  besancon: { lat: 47.24, lon: 6.02, name: 'Besançon' },
} as const;

/** The places read for a kind of zone. */
export function gradientPlaces(
  kind: ZoneKind,
): Array<keyof typeof GRADIENT_PLACES> {
  if (kind === 'lac') return ['geneve', 'zurich', 'lugano', 'besancon'];
  if (kind === 'med') return ['genes'];
  return [];
}

/**
 * The kind of zone of a point.
 * @param point - The point.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @param lake - The point is on a lake.
 * @returns lake, Mediterranean, else Channel and Atlantic.
 */
export function zoneKindOf(
  point: { lat: number; lon: number },
  lake: boolean,
): ZoneKind {
  if (lake) return 'lac';
  const { lat, lon } = point;
  if (lat > 30 && lat < 44.5 && lon > 2.9 && lon < 37) return 'med';
  return 'manche';
}

/**
 * On the Léman (its local winds have names).
 * @param point - The point.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @returns Whether it is.
 */
export function onLeman(point: { lat: number; lon: number }): boolean {
  return (
    point.lat > 46.15 &&
    point.lat < 46.56 &&
    point.lon > 6.1 &&
    point.lon < 6.95
  );
}

/** A number with its sign, « +2 », « −1,5 ». */
const signed = (value: number, digits = 0): string =>
  `${value >= 0 ? '+' : ''}${fr(value, digits)}`;

const fr = (value: number, digits = 0): string =>
  (Math.round(value * 10 ** digits) / 10 ** digits)
    .toString()
    .replace('.', ',')
    .replace('-', '−');

/** One hour, read. */
interface H {
  t: number;
  /** Local hour 0–23. */
  hour: number;
  wind: number | null;
  from: number | null;
  gust: number | null;
  p: number | null;
  rain: number | null;
  cape: number | null;
  cin: number | null;
  temp: number | null;
  dew: number | null;
  hs: number | null;
  period: number | null;
  windSeaHs: number | null;
  windSeaPeriod: number | null;
  swellHs: number | null;
  swellPeriod: number | null;
  swellDir: number | null;
}

function hoursOf(data: BulletinData, now: number): H[] {
  const at = (name: string, index: number): number | null => {
    const value = data.v[name]?.[index];
    return value == null || !Number.isFinite(value) ? null : value;
  };
  const first = data.t.findIndex((t) => t > now - 3_600_000);
  if (first === -1) return [];
  const out: H[] = [];
  for (
    let index = first;
    index < data.t.length && index < first + BULLETIN_HOURS;
    index++
  ) {
    const t = data.t[index] ?? 0;
    out.push({
      t,
      hour: new Date(t + data.offset * 1000).getUTCHours(),
      wind: at('wind_speed_10m', index),
      from: at('wind_direction_10m', index),
      gust: at('wind_gusts_10m', index),
      p: at('pressure_msl', index),
      rain: at('precipitation', index),
      cape: at('cape', index),
      cin: at('convective_inhibition', index),
      temp: at('temperature_2m', index),
      dew: at('dew_point_2m', index),
      hs: at('wave_height', index),
      period: at('wave_period', index),
      windSeaHs: at('wind_wave_height', index),
      windSeaPeriod: at('wind_wave_period', index),
      swellHs: at('swell_wave_height', index),
      swellPeriod: at('swell_wave_period', index),
      swellDir: at('swell_wave_direction', index),
    });
  }
  return out;
}

/**
 * A time of the forecast, local to the place (rule F3): « 14:00 » today,
 * « dem. 14:00 », else the day, « sam. 14:00 »; in UTC, « 14:00 UTC », when
 * the top bar clock shows UTC.
 * @param t - Epoch ms.
 * @param now - Epoch ms.
 * @param offset - Offset of local time, s.
 * @param mark - Write « UTC » after a UTC hour (not in a table, whose head
 * says it).
 * @returns The words.
 */
export function whenLocal(
  t: number,
  now: number,
  offset: number,
  mark = true,
): string {
  return fmtWhen(t, now, offset, !mark);
}

/** The smallest angle between two directions, degrees. */
export function turn(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

export const inSector = (
  from: number | null,
  low: number,
  high: number,
): boolean =>
  from != null &&
  (low <= high ? from >= low && from <= high : from >= low || from <= high);

function maxOf(hours: readonly H[], key: keyof H): H | null {
  let best: H | null = null;
  for (const hour of hours) {
    const value = hour[key];
    if (value == null) continue;
    if (!best || (best[key] ?? -Infinity) < value) best = hour;
  }
  return best;
}

// ── 2 · General situation ───────────────────────────────────────────────

/** The tendency over 3 h, as the barometer reads it (WMO). */
export function tendencyWords(change3h: number): string {
  const size = Math.abs(change3h);
  if (size < 0.1) return 'stationnaire';
  const way = change3h > 0 ? 'hausse' : 'baisse';
  if (size <= 1.5) return `${way} lente`;
  if (size <= 3.5) return way;
  if (size <= 6) return `${way} rapide`;
  return `${way} très rapide`;
}

function regimeWords(p: number): string {
  if (p < 1000) return 'régime dépressionnaire marqué';
  if (p < 1010) return 'régime plutôt dépressionnaire';
  if (p <= 1020) return 'pression moyenne, pas de régime marqué';
  if (p <= 1030) return 'régime anticyclonique';
  return 'régime anticyclonique marqué';
}

/**
 * The passage of a trough or a cold front: a low of the pressure, falling
 * then rising, with the wind veering (clockwise) across it.
 */
function troughOf(hours: readonly H[]): H | null {
  for (let index = 6; index < hours.length - 6; index++) {
    const here = hours[index];
    const low = here?.p;
    if (here == null || low == null) continue;
    const before = hours[index - 6]?.p;
    const after = hours[index + 6]?.p;
    if (before == null || after == null) continue;
    const lowest = hours
      .slice(index - 3, index + 4)
      .every((hour) => hour.p == null || hour.p >= low - 1e-9);
    if (!lowest || before - low < 2 || after - low < 2) continue;
    const fromBefore = hours[index - 3]?.from;
    const fromAfter = hours[index + 3]?.from;
    if (fromBefore == null || fromAfter == null) continue;
    if (turn(fromBefore, fromAfter) >= 40) return here;
  }
  return null;
}

function nearestIndex(times: readonly number[], t: number): number {
  let best = 0;
  for (const [index, time] of times.entries()) {
    if (Math.abs(time - t) < Math.abs((times[best] ?? 0) - t)) best = index;
  }
  return best;
}

/**
 * The lines of the general situation read at the point: the barometer and
 * its tendency, a trough passing, the gradients of the regional winds.
 * @param input - What it is read from.
 * @returns The lines, and what could not be read.
 */
export function situationLines(input: SituationInput): {
  lines: SituationLine[];
  missing: string[];
} {
  const { kind, now, data, gradient, low } = input;
  const hours = hoursOf(data, now);
  const lines: SituationLine[] = [];
  const zone = (text: string) => lines.push({ scale: 'zone', text });
  const region = (text: string) => lines.push({ scale: 'region', text });
  const missing: string[] = [];
  const first = hours.find((hour) => hour.p != null);
  const in3 = hours[3]?.p;
  const in24 = hours[24]?.p;
  if (first?.p != null) {
    const parts = [`Baromètre ${fr(first.p)} hPa`];
    if (in3 != null) {
      parts.push(
        `${tendencyWords(in3 - first.p)} (${signed(in3 - first.p, 1)} hPa en 3 h${in24 == null ? '' : `, ${signed(in24 - first.p)} en 24 h`})`,
      );
    }
    const fast = in24 != null && Math.abs(in24 - first.p) >= 10;
    zone(
      `${parts.join(', ')} : ${regimeWords(first.p)}${fast ? ', évolution rapide' : ''}.`,
    );
  } else {
    missing.push('Pression du modèle absente pour ce point.');
  }
  const trough = troughOf(hours);
  if (trough) {
    zone(
      `Talweg ou front froid probable vers ${whenLocal(trough.t, now, data.offset)} : creux de pression à ${fr(trough.p ?? 0)} hPa, vent tournant à droite.`,
    );
  }
  const minP = maxOf(
    hours.map((hour) => ({ ...hour, p: hour.p == null ? null : -hour.p })),
    'p',
  );
  if (!trough && minP?.p != null && first?.p != null && -minP.p < first.p - 4) {
    zone(
      `Baisse jusqu’à ${fr(-minP.p)} hPa vers ${whenLocal(minP.t, now, data.offset)} : dépression ou perturbation en approche.`,
    );
  }
  if (gradient) {
    const at = nearestIndex(gradient.t, now);
    const p = (place: string) => gradient.p[place]?.[at] ?? null;
    if (kind === 'lac') {
      const ge = p('geneve');
      const zh = p('zurich');
      const lu = p('lugano');
      if (ge != null && zh != null) {
        const diff = zh - ge;
        const words =
          diff >= 4
            ? 'bise forte probable sur le Plateau et le Léman'
            : diff >= 2
              ? 'bise probable'
              : diff <= -3
                ? 'flux d’ouest à sud-ouest sur le Plateau'
                : low && low.km <= LOW_NEAR_KM
                  ? weakDespite(low)
                  : 'gradient faible : place aux brises et aux effets locaux';
        region(`Zurich − Genève : ${signed(diff, 1)} hPa, ${words}.`);
      }
      if (lu != null && zh != null && lu - zh >= 4) {
        region(
          `Lugano − Zurich : ${signed(lu - zh, 1)} hPa, fœhn du sud possible (vaudaire sur le Haut-Lac).`,
        );
      }
    }
    if (kind === 'med') {
      const genoa = p('genes');
      const later =
        gradient.p.genes?.[Math.min(at + 12, gradient.t.length - 1)];
      if (genoa != null && first?.p != null) {
        const diff = first.p - genoa;
        region(
          `Gênes ${fr(genoa)} hPa (${signed(-diff)} par rapport au point)${diff >= 4 ? ' : dépression du golfe de Gênes, mistral favorisé' : ''}.`,
        );
      }
      if (genoa != null && later != null && genoa - later >= 4) {
        region(
          `Creusement dans le golfe de Gênes : −${fr(genoa - later)} hPa en 12 h, mistral à surveiller.`,
        );
      }
    }
  } else if (kind !== 'manche') {
    missing.push(
      kind === 'lac'
        ? 'Pressions de Genève, Zurich, Lugano et Besançon non lues (gradient de bise, de fœhn et de joran).'
        : 'Pression de Gênes non lue (creusement du golfe de Gênes).',
    );
  }
  return { lines, missing };
}

// ── 3 · Wind ─────────────────────────────────────────────────────────────

/**
 * The middle of the Léman, west to east, `[lon, lat]`: from Geneva to
 * Villeneuve, half-way between the two shores.
 */
const LEMAN_MIDDLE: ReadonlyArray<readonly [number, number]> = [
  [6.17, 46.24],
  [6.24, 46.36],
  [6.33, 46.395],
  [6.45, 46.42],
  [6.55, 46.455],
  [6.65, 46.455],
  [6.75, 46.43],
  [6.85, 46.41],
  [6.94, 46.39],
];

/**
 * The latitude of the middle of the lake at a longitude.
 * @param lon - The longitude, within {@link LEMAN_MIDDLE}.
 * @returns The latitude.
 */
function middleLat(lon: number): number {
  let [lon0, lat0] = LEMAN_MIDDLE[0] ?? [lon, 0];
  for (const [lon1, lat1] of LEMAN_MIDDLE) {
    if (lon1 >= lon) {
      return lon1 === lon0
        ? lat1
        : lat0 + ((lat1 - lat0) * (lon - lon0)) / (lon1 - lon0);
    }
    [lon0, lat0] = [lon1, lat1];
  }
  return lat0;
}

/**
 * The north shore of the Léman, the shore of Vaud from Coppet to
 * Villeneuve, Morges and Lausanne in it: where the night breeze down from
 * the land is the morget (Corban, 11/12/2026: « sur toute la côte nord,
 * dont Morges », not only the shore of Rolle).
 * @param place - The point.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @returns Whether it is there.
 */
export function onMorgetShore(place: { lat: number; lon: number }): boolean {
  return (
    onLeman(place) &&
    place.lon >= 6.19 &&
    place.lon <= 6.94 &&
    place.lat > middleLat(place.lon)
  );
}

/**
 * The Petit-Lac, from Geneva to the narrows between Promenthoux (Nyon) and
 * Yvoire: the water of the séchard and of the môlan.
 * @param place - The point.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @returns Whether it is there.
 */
export function onPetitLac(place: { lat: number; lon: number }): boolean {
  return onLeman(place) && place.lat < 46.39 && place.lon < 6.32;
}

/** June to August, the summer of the séchard, the bornan and the môlan. */
const summer = (month: number | null | undefined): boolean =>
  month != null && month >= 6 && month <= 8;

/**
 * Points of the Léman where the Swiss model ICON-CH2 has water, west to
 * east: its surface stays at the temperature of the lake day and night
 * (checked on 17/12/2026; the narrow Petit-Lac has none, its shore reads the
 * water off Rolle).
 */
export const LEMAN_WATER: ReadonlyArray<{ lat: number; lon: number }> = [
  { lat: 46.42, lon: 6.36 }, // off Rolle
  { lat: 46.45, lon: 6.55 }, // off Morges and Saint-Sulpice
  { lat: 46.45, lon: 6.7 }, // off Lutry and Cully
  { lat: 46.44, lon: 6.8 }, // off Vevey
];

/** Over the Jura vaudois, where the joran comes from (as `vents.py`). */
export const JURA_VAUDOIS = { lat: 46.62, lon: 6.2 } as const;

/** The slope of M2 is this far inland, north of a place of the shore. */
const SLOPE_KM = 5;

/**
 * The water of the lake nearest a place.
 * @param place - The place.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @returns The point of {@link LEMAN_WATER}.
 */
export function lemanWaterOf(place: { lat: number; lon: number }): {
  lat: number;
  lon: number;
} {
  let best = LEMAN_WATER[0] ?? place;
  for (const water of LEMAN_WATER) {
    if (
      distKm(place.lat, place.lon, water.lat, water.lon) <
      distKm(place.lat, place.lon, best.lat, best.lon)
    ) {
      best = water;
    }
  }
  return best;
}

/**
 * The slope above a place of the north shore, 5 km inland, where the air
 * of the morget cools (M2).
 * @param place - The place.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @returns The point.
 */
export function lemanSlopeOf(place: { lat: number; lon: number }): {
  lat: number;
  lon: number;
} {
  return { lat: place.lat + SLOPE_KM / 111.2, lon: place.lon };
}

/** The air of the lake and of the Jura, as NavIn reads it on the Léman. */
export interface LemanAir {
  /** Hours of the lake and of the slope, epoch ms. */
  t: number[];
  /** Surface of the lake, °C (ICON-CH2). */
  lake: Array<number | null>;
  /** Air at 2 m on the slope, °C (ICON-CH2). */
  slope: Array<number | null>;
  /** Hours over the Jura, epoch ms. */
  juraT: number[];
  /** Over the Jura vaudois (ICON-D2): 850 hPa (≈ 1 500 m), 700 hPa (≈ 3 000 m), storms. */
  jura: {
    t850: Array<number | null>;
    from850: Array<number | null>;
    kn850: Array<number | null>;
    from700: Array<number | null>;
    cape: Array<number | null>;
    cin: Array<number | null>;
    /** Lightning potential index, J/kg. */
    lpi: Array<number | null>;
  };
}

/** What the morget and the joran are read from, at one hour. */
export interface LemanHour {
  /** From sunset − 2 h to sunrise + 2 h (M1). */
  night: boolean;
  /** The lake warmer than the air of the slope by, °C (M2). */
  lakeOverLand: number | null;
  /** Pressure at Zurich minus Genève, hPa (M4). */
  zurichOverGeneve: number | null;
  /** Pressure at Besançon minus Genève, hPa (J2). */
  besanconOverGeneve: number | null;
  /** Fall of the air at 850 hPa over the Jura in the 6 hours before, °C (J1). */
  cooling850: number | null;
  /** Wind at 850 hPa over the Jura: from, degrees, and knots (J3). */
  from850: number | null;
  kn850: number | null;
  /** Wind at 700 hPa over the Jura: from, degrees (O1). */
  from700: number | null;
  /** CAPE and CIN over the Jura, J/kg (O1). */
  cape: number | null;
  cin: number | null;
  /** Lightning potential over the Jura, J/kg (O2). */
  lpi: number | null;
  /**
   * Share of the scenarios of the ensemble that meet J1 to J3, %, or null
   * when the analysis does not cover the hour (J4).
   */
  joranShare: number | null;
  /** A cold front of the DWD maps within 100 km of the Jura, ± 3 h (J1). */
  frontNear: boolean;
}

const HOUR_MS = 3_600_000;

/** A DWD map shows the front within this of its valid time (J1). */
const FRONT_MS = 3 * HOUR_MS;

/** The joran is possible from this share of the scenarios, % (J4). */
export const JORAN_SHARE = 30;

/**
 * The lake of Alplakes at an hour, at the point nearest the place, read
 * within its step of 3 hours.
 * @param lake - The lake of the analysis, or null.
 * @param place - The place.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @param t - The hour, epoch ms.
 * @returns °C, or null.
 */
export function alplakesAt(
  lake: AnalysisLeman['lake'],
  place: { lat: number; lon: number },
  t: number,
): number | null {
  if (!lake) return null;
  const water = lemanWaterOf(place);
  let point = lake.points[0];
  for (const one of lake.points) {
    if (
      point &&
      distKm(water.lat, water.lon, one.lat, one.lon) <
        distKm(water.lat, water.lon, point.lat, point.lon)
    ) {
      point = one;
    }
  }
  if (!point || distKm(water.lat, water.lon, point.lat, point.lon) > 5) {
    return null;
  }
  const index = nearestIndex(point.t, t);
  const time = point.t[index];
  if (time == null || Math.abs(time - t) > 1.5 * HOUR_MS) return null;
  return point.v[index] ?? null;
}

/** The value of a series at the hour of a time (within half an hour). */
function atHour(
  times: readonly number[],
  values: ReadonlyArray<number | null> | undefined,
  t: number,
): number | null {
  if (!values || times.length === 0) return null;
  const index = nearestIndex(times, t);
  const time = times[index];
  if (time == null || Math.abs(time - t) > HOUR_MS / 2) return null;
  const found = values[index];
  return found == null || !Number.isFinite(found) ? null : found;
}

/**
 * From sunset − 2 h to sunrise + 2 h at a place (M1, Corban 17/12/2026).
 * @param t - The hour, epoch ms.
 * @param place - The place.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @returns Whether it is.
 */
export function morgetHours(
  t: number,
  place: { lat: number; lon: number },
): boolean {
  const sun = sunTimes(t, place.lat, place.lon);
  if (!sun) return false;
  return t >= sun.set - 2 * HOUR_MS || t <= sun.rise + 2 * HOUR_MS;
}

/**
 * What the morget and the joran are read from at an hour.
 * @param t - The hour, epoch ms.
 * @param place - The place of the bulletin.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @param air - The air of the lake and of the Jura, or null.
 * @param gradient - The pressures of the regional winds, or null.
 * @param analysis - The lake of Alplakes, the scenarios of the joran and
 * the fronts of the DWD read by the analysis (lot 2), or null.
 * @returns The values; null where they were not read.
 */
export function lemanHourAt(
  t: number,
  place: { lat: number; lon: number },
  air: LemanAir | null,
  gradient: Gradient | null,
  analysis: AnalysisLeman | null = null,
): LemanHour {
  // The lake of reference is Alplakes; ICON-CH2 when it does not cover the hour.
  const lake =
    alplakesAt(analysis?.lake ?? null, place, t) ??
    (air ? atHour(air.t, air.lake, t) : null);
  const slope = air ? atHour(air.t, air.slope, t) : null;
  const p = (name: string) =>
    gradient ? atHour(gradient.t, gradient.p[name], t) : null;
  const ge = p('geneve');
  const zh = p('zurich');
  const be = p('besancon');
  const jura = (values: ReadonlyArray<number | null>, at = t) =>
    air ? atHour(air.juraT, values, at) : null;
  const t850 = air ? jura(air.jura.t850) : null;
  let warmest: number | null = null;
  if (air && t850 != null) {
    for (let back = 1; back <= 6; back += 1) {
      const before = jura(air.jura.t850, t - back * HOUR_MS);
      if (before != null && (warmest == null || before > warmest)) {
        warmest = before;
      }
    }
  }
  return {
    night: morgetHours(t, place),
    lakeOverLand: lake != null && slope != null ? lake - slope : null,
    zurichOverGeneve: zh != null && ge != null ? zh - ge : null,
    besanconOverGeneve: be != null && ge != null ? be - ge : null,
    cooling850: warmest != null && t850 != null ? warmest - t850 : null,
    from850: air ? jura(air.jura.from850) : null,
    kn850: air ? jura(air.jura.kn850) : null,
    from700: air ? jura(air.jura.from700) : null,
    cape: air ? jura(air.jura.cape) : null,
    cin: air ? jura(air.jura.cin) : null,
    lpi: air ? jura(air.jura.lpi) : null,
    joranShare: analysis?.joran
      ? atHour(analysis.joran.t, analysis.joran.p, t)
      : null,
    frontNear:
      analysis?.fronts?.near.some((at) => Math.abs(at - t) <= FRONT_MS) ??
      false,
  };
}

/**
 * The joran of a cold front (Corban 17/12/2026, J1 to J3): the air at
 * 850 hPa (≈ 1 500 m) over the Jura vaudois falls by 3 °C or more within
 * 6 hours, or a cold front of the DWD maps reaches the Jura; the pressure
 * at Besançon is 1 hPa or more above Genève; the wind at 850 hPa over the
 * crest blows from 290 to 360°, 15 kn or more. One scenario: the ensemble
 * of the analysis gives the share of them (J4, {@link lemanWind}).
 * @param air - The hour.
 * @returns Whether it is possible.
 */
export function joranFront(air: LemanHour): boolean {
  return (
    ((air.cooling850 != null && air.cooling850 >= 3) || air.frontNear) &&
    air.besanconOverGeneve != null &&
    air.besanconOverGeneve >= 1 &&
    air.from850 != null &&
    inSector(air.from850, 290, 360) &&
    air.kn850 != null &&
    air.kn850 >= 15
  );
}

/**
 * The joran of a storm (Corban 17/12/2026, O1): in summer, a storm over the
 * Jura vaudois (CAPE ≥ 500 J/kg, CIN > −50, the thresholds of the bornan)
 * with the wind at 700 hPa (≈ 3 000 m) from 250 to 340°, which pushes the
 * storms towards the lake.
 * @param air - The hour.
 * @param month - The local month, 1 to 12.
 * @returns Whether it is possible.
 */
export function joranStorm(
  air: LemanHour,
  month: number | null | undefined,
): boolean {
  return (
    summer(month) &&
    air.cape != null &&
    air.cape >= 500 &&
    (air.cin == null || air.cin > -50) &&
    air.from700 != null &&
    inSector(air.from700, 250, 340)
  );
}

/**
 * The morget (Corban 17/12/2026, M1 to M5): from sunset − 2 h to sunrise
 * + 2 h; the lake 3 °C or more warmer than the air of the slope 5 km
 * inland; at most 60 % of cloud (« possible » only until the rules are
 * checked against the stations); no general wind: less than 7 kn on the
 * lake and less than 2 hPa from Zurich to Genève, a strong wind on the
 * crest not stopping it; from 280 to 40° on the north shore, down from
 * the land (less than 2 km of water before the point). All the year (M6).
 * @param hour - The hour.
 * @param hour.from - Where the wind comes from, degrees.
 * @param hour.wind - Mean wind, knots.
 * @param hour.fetchKm - Its fetch over the lake, km.
 * @param hour.place - The point.
 * @param hour.cloud - The cloud cover, %.
 * @param air - What the morget is read from at that hour.
 * @returns Whether it is possible.
 */
export function morget(
  hour: {
    from: number;
    wind: number;
    fetchKm: number;
    place: { lat: number; lon: number };
    cloud?: number | null;
  },
  air: LemanHour,
): boolean {
  const { from, wind, fetchKm, place, cloud } = hour;
  return (
    air.night &&
    air.lakeOverLand != null &&
    air.lakeOverLand >= 3 &&
    cloud != null &&
    cloud <= 60 &&
    wind < 7 &&
    air.zurichOverGeneve != null &&
    air.zurichOverGeneve < 2 &&
    fetchKm < 2 &&
    onMorgetShore(place) &&
    inSector(from, 280, 40)
  );
}

/**
 * The vent blanc as Corban described it (11/12/2026): the « vent » of the
 * south-west in its summer form, thermal and of fine weather, under a clear
 * or nearly clear sky, without rain, in the afternoon, force 3 to 4.
 * @param hour - The hour, in summer, without a storm.
 * @param hour.from - Where the wind comes from, degrees.
 * @param hour.wind - Mean wind, knots.
 * @param hour.hour - Local hour.
 * @param hour.cloud - The cloud cover, %, when known.
 * @param hour.rain - The rain of the hour, mm, when known.
 * @returns Whether it is the vent blanc.
 */
function ventBlanc(hour: {
  from: number;
  wind: number;
  hour: number;
  cloud?: number | null;
  rain?: number | null;
}): boolean {
  const { from, wind, cloud, rain } = hour;
  const force = bft(wind);
  return (
    hour.hour >= 12 &&
    hour.hour <= 18 &&
    inSector(from, 200, 285) &&
    force >= 3 &&
    force <= 4 &&
    // Clear or nearly clear: at most 2 octas, as for the séchard; dry.
    cloud != null &&
    cloud <= 25 &&
    (rain ?? 0) < 0.1
  );
}

/**
 * The local winds of the Léman as Corban described them (7/12/2026): the
 * séchard, a thermal breeze of the north-east (40 to 60°) on the Petit-Lac
 * alone, in summer, under the sun and a high, from 10:00 to 16:00, force 1
 * to 3; the bornan and the môlan, winds of the summer storms from the south
 * to the south-east, the bornan on the Grand-Lac down to the Haut-Lac, the
 * môlan on the Petit-Lac; the vent blanc (11/12/2026), the « vent » of the
 * summer afternoons under a clear sky.
 * @param hour - The hour.
 * @returns The name, or null.
 */
function lemanLocalWind(hour: {
  from: number;
  wind: number;
  hour: number;
  place?: { lat: number; lon: number } | null;
  month?: number | null;
  storm?: boolean;
  cloud?: number | null;
  pressure?: number | null;
  rain?: number | null;
}): string | null {
  const { from, wind, place, month, storm, cloud, pressure } = hour;
  if (!place || !summer(month)) return null;
  const petit = onPetitLac(place);
  if (storm) {
    if (!inSector(from, 135, 180)) return null;
    return petit ? 'môlan possible' : 'bornan possible';
  }
  const force = bft(wind);
  if (
    petit &&
    hour.hour >= 10 &&
    hour.hour <= 16 &&
    inSector(from, 40, 60) &&
    force >= 1 &&
    force <= 3 &&
    // Sunny: at most 2 octas of cloud; anticyclonic: above 1020 hPa, the
    // « régime anticyclonique » of the barometer line.
    cloud != null &&
    cloud <= 25 &&
    pressure != null &&
    pressure > 1020
  ) {
    return 'séchard possible';
  }
  if (ventBlanc(hour)) return 'vent blanc possible';
  return null;
}

/**
 * The name of a wind of the Léman, by its direction, speed and hour (lot 2
 * of the bulletins, 7/12/2026). With the fetch of the wind over the lake,
 * the light breezes get their names: the rebat by day, blowing from the
 * open lake; the morget by night, down from the land on the shore of Vaud,
 * when the lake is warmer than the land (Corban 17/12/2026, M1 to M5).
 * In summer the séchard, the bornan, the môlan and the vent blanc come first
 * (lot 5; the vent blanc 11/12/2026: never in winter nor under the rain).
 * The joran is named by the air over the Jura (J1 to J3, O1), never by the
 * direction alone.
 * @param hour - The hour.
 * @param hour.from - Where the wind comes from, degrees.
 * @param hour.wind - Mean wind, knots.
 * @param hour.hour - Local hour.
 * @param hour.fetchKm - Its fetch over the lake, km, when known.
 * @param hour.place - The point, when known.
 * @param hour.month - The local month, 1 to 12, when known.
 * @param hour.storm - A storm is possible that hour.
 * @param hour.cloud - The cloud cover, %, when known.
 * @param hour.pressure - The pressure at sea level, hPa, when known.
 * @param hour.rain - The rain of the hour, mm, when known.
 * @param hour.air - The lake, the land and the Jura at that hour, when read.
 * @returns The name, or null.
 */
export function lemanWind(hour: {
  from: number | null;
  wind: number | null;
  hour: number;
  fetchKm?: number | null;
  place?: { lat: number; lon: number } | null;
  month?: number | null;
  storm?: boolean;
  cloud?: number | null;
  pressure?: number | null;
  rain?: number | null;
  air?: LemanHour | null;
}): string | null {
  const { from, wind, fetchKm, place, air, month, cloud } = hour;
  if (from == null || wind == null) return null;
  const local = lemanLocalWind({ ...hour, from, wind });
  if (local) return local;
  if (air && joranStorm(air, month)) return 'joran d’orage possible';
  // J4: the scenarios of the ensemble decide the hours they cover.
  if (air?.joranShare != null) {
    if (air.joranShare >= JORAN_SHARE) {
      return `joran possible (${Math.round(air.joranShare)} % des scénarios)`;
    }
  } else if (air && joranFront(air)) {
    return 'joran possible';
  }
  if (wind < 7 && fetchKm != null) {
    if (hour.hour >= 12 && hour.hour <= 18 && fetchKm >= 4) {
      return 'rebat possible';
    }
    if (air && place && morget({ from, wind, fetchKm, place, cloud }, air)) {
      return 'morget possible';
    }
  }
  if (wind < 5) {
    return hour.hour >= 10 && hour.hour <= 18
      ? 'brise thermique de jour'
      : 'brise de terre de nuit';
  }
  if (inSector(from, 20, 80)) return 'bise';
  if (inSector(from, 100, 165)) return 'vaudaire possible';
  if (inSector(from, 200, 285)) return 'vent (SO à O)';
  return null;
}

/**
 * The name of a wind of Provence, by its direction and speed: brise de mer,
 * mistral, labé (south-west), vent d’est.
 */
export function provenceWind(hour: {
  from: number | null;
  wind: number | null;
  hour: number;
}): string | null {
  const { from, wind } = hour;
  if (from == null || wind == null) return null;
  if (
    wind < 8 &&
    hour.hour >= 10 &&
    hour.hour <= 18 &&
    inSector(from, 120, 250)
  ) {
    return 'brise de mer';
  }
  if (wind >= 12 && inSector(from, 270, 350)) return 'mistral';
  if (wind >= 12 && inSector(from, 200, 250)) return 'labé';
  if (wind >= 10 && inSector(from, 40, 140)) return 'vent d’est';
  return null;
}
