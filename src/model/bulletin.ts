/*
 * The bulletin of a zone (recadrage des bulletins, lots 1 and 2, Corban
 * 3/12/2026),
 * written by rules and without AI, in four fixed blocks read from the top:
 * Avis (0 to 3 lines, by gravity then delay), Prévision (periods of 0–6 h,
 * 6–12 h and 12–24 h with the fixed rubrics of the water, each unrolled in
 * steps of 2 h; a frieze of 24 h; one line per day up to J+4), Situation
 * (lot 3: one line per scale, the hemisphere and Europe from the analysis
 * of the workflow, the region and the zone from the gradients and the
 * barometer) and the foot (lot 3: the agreement of the models, forecast
 * against measured, the hour of the run, the sources, what NavIn could not
 * read). The words follow the official
 * marine bulletins: figures first, a fixed lexicon (fraîchissant,
 * mollissant, s'orientant…), nothing explained in the text. The thresholds
 * are those of the boat of rule B5, the same as the go / no-go.
 */

import { utcMark } from '../lib/clockMode.ts';
import { fmtHourAt, fmtWeekday, fmtWhen } from '../lib/format.ts';
import { bearing, distNM } from '../lib/geo.ts';
import { bft, compassPoint, kmh } from '../lib/wind.ts';

import type { NearAnalysis, NearLeman } from './analysis.ts';
import { COMPARE_KM, analysisDays } from './analysis.ts';
import { degreeOfHeight } from './beaufortDouglas.ts';
import { navWords } from './bulletinNav.ts';
import type { BulletinProfile, FriseRow } from './bulletinProfiles.ts';
import { PROFILES } from './bulletinProfiles.ts';
import type { WhyWind } from './bulletinWhy.ts';
import { degrees, felt, tempRange } from './feelsLike.ts';
import { fetchSea } from './fetchWaves.ts';
import type { Hour, Light, Thresholds } from './goNoGo.ts';
import { LAKE_GUSTS, dayVerdict, hourHits, hourLight } from './goNoGo.ts';
import { crestWords } from './waveLength.ts';
import type {
  BulletinData,
  Gradient,
  LakeAlert,
  LemanAir,
  LemanHour,
  SituationLine,
  ZoneKind,
} from './zoneBulletin.ts';
import {
  alplakesAt,
  joranStorm,
  lemanHourAt,
  lemanWind,
  onLeman,
  onPetitLac,
  provenceWind,
  situationLines,
  turn,
} from './zoneBulletin.ts';

/** The three gravities of a warning, those of the go / no-go (B1). */
export type Gravity = 'attention' | 'prudence' | 'nogo';

/** The word of each gravity, written beside its light (G4: all red at night). */
export const GRAVITY_WORDS: Readonly<Record<Gravity, string>> = {
  attention: 'À surveiller',
  prudence: 'Prudence',
  nogo: 'No-go',
};

/** The themes of the warnings, in their order at equal gravity (B3). */
export const THEMES = [
  'vent',
  'orages',
  'mer',
  'courants',
  'visibilite',
  'pluie',
  'gouttefroide',
] as const;
/** A theme of the warnings. */
export type Theme = (typeof THEMES)[number];

/** One warning. */
export interface Avis {
  gravity: Gravity;
  theme: Theme;
  /** When it starts, epoch ms. */
  t: number;
  /** The line, at most 15 words. */
  text: string;
  /** A warning of wind: the wind its « pourquoi » speaks of (H1). */
  wind: WhyWind | null;
}

/** An official warning in force or to come (the lights of MeteoSwiss). */
export interface OfficialAvis {
  gravity: Gravity;
  text: string;
}

/** One period of the forecast. */
export interface Period {
  /** « 0–6 h », « 6–12 h », « 12–24 h ». */
  span: string;
  /** From when to when. */
  label: string;
  /** The rubrics of the water, at most 4 lines. */
  lines: string[];
  /** The same, hour by hour. */
  steps: string[];
  /** The strongest wind of the period, for its « pourquoi » (H1). */
  wind: WhyWind | null;
}

/** One hour of the frieze. */
export interface FriseColumn {
  t: number;
  /** The hour, `14:00`. */
  head: string;
  /** The day, on the first hour of a new day (`dem.`, `sam.`), else ''. */
  day: string;
  /** The light of the hour for the boat. */
  light: Light;
  /** Where the wind comes from, degrees, or null. */
  windFrom: number | null;
  /** Where the current goes, degrees, or null. */
  currentToward: number | null;
  /** The values, by row. */
  cells: Readonly<Record<FriseRow, string>>;
}

/** The light of the sailing day. */
export interface DayLight {
  /** « aujourd’hui », or « dem. » once today's window is over. */
  label: string;
  light: Light;
  reasons: string[];
}

/** One line of tendency, for a day after today. */
export interface DayLine {
  /** `YYYY-MM-DD`, local. */
  date: string;
  /** « lun. 8 ». */
  label: string;
  light: Light;
  text: string;
  /** The models disagree on the strongest wind (E4): the range, or null. */
  uncertain: string | null;
  /** The strongest wind of the day, for its « pourquoi » (H1). */
  wind: WhyWind | null;
}

/** The recommendation of a day (D5), on a basin whose table is validated. */
export interface NavLine {
  /** `YYYY-MM-DD`, local. */
  date: string;
  /** « aujourd’hui », « sam. 12 ». */
  label: string;
  /** Where it is pleasant, then what to avoid. */
  text: string;
}

/** The bulletin. */
export interface Bulletin {
  kind: ZoneKind;
  profile: BulletinProfile;
  /** The warnings, at most 3, by gravity, delay, theme. */
  avis: Avis[];
  /** Warnings found beyond the 3 shown. */
  moreAvis: number;
  /** The official warnings read (lakes), null when they could not be read. */
  official: OfficialAvis[] | null;
  today: DayLight | null;
  periods: Period[];
  frise: FriseColumn[];
  days: DayLine[];
  /** One line of sailing per day that is not no-go (D5). */
  navigation: NavLine[];
  /** One or more lines per scale, from the hemisphere to the zone (A4). */
  situation: SituationLine[];
  /** Which analysis the large scales come from, and its age (E1). */
  analysisNote: string | null;
  /** The agreement of the models on the strongest wind (E4), or null. */
  agreement: string | null;
  /** On the Léman, what the morget and the joran are read from, or null. */
  lemanSource: string | null;
  /** What NavIn could not read, said once, at the foot. */
  missing: string[];
  /** The forecast is older than 6 h. */
  old: boolean;
}

/** What the bulletin is made from. */
export interface BulletinInput {
  kind: ZoneKind;
  lat: number;
  lon: number;
  data: BulletinData;
  /** The hours as the go / no-go reads them (same order as `data.t`). */
  hours: readonly Hour[];
  limits: Thresholds;
  course: number | null;
  now: number;
  gradient: Gradient | null;
  /** Warnings of MeteoSwiss on the lake: null when they could not be read. */
  lakeAlerts: LakeAlert[] | null;
  /** The fetch (km) of a wind coming from a direction, null without map. */
  fetchKm: ((from: number) => number | null) | null;
  /** The newest analysis near the point, or null (none, or not read). */
  analysis: NearAnalysis | null;
  /** On the Léman, the lake, the slope and the Jura (morget, joran), or null. */
  leman?: LemanAir | null;
  /**
   * On the Léman, the lake of Alplakes, the scenarios of the joran and the
   * fronts of the DWD read by the newest analysis of the lake (lot 2), or null.
   */
  lemanAnalysis?: NearLeman | null;
}

/** Hours scanned for the warnings. */
const AVIS_HOURS = 48;
/** At most this many warnings are shown (A2). */
const AVIS_MOST = 3;
/** Older than this, the forecast is said old. */
const OLD_MS = 6 * 3_600_000;
const HOUR = 3_600_000;
/** The sailing window of a day, local hours (the same as the go / no-go). */
const WINDOW = { from: 8, to: 18 } as const;
/** Days of tendency after today (J+1 to J+4). */
const DAYS_AFTER = 4;
/** An analysis older than this is said old (E1). */
const ANALYSIS_OLD_MS = 6 * HOUR;
/** Older than this, its lines are not shown any more. */
const ANALYSIS_STALE_MS = 24 * HOUR;
/** Two models further apart than this on the wind are said to disagree (E4). */
const DISAGREE_KN = 8;

/** Douglas degree → the words of the official bulletins. */
const DOUGLAS_WORDS = [
  'calme',
  'ridée',
  'belle',
  'peu agitée',
  'agitée',
  'forte',
  'très forte',
  'grosse',
  'très grosse',
  'énorme',
] as const;

const RANK: Readonly<Record<Gravity, number>> = {
  attention: 0,
  prudence: 1,
  nogo: 2,
};

/** The theme of each criterion of the go / no-go. */
const THEME_OF_KEY: Readonly<Record<string, Theme>> = {
  wind: 'vent',
  gust: 'vent',
  fall: 'vent',
  ce: 'vent',
  cape: 'orages',
  hs: 'mer',
  short: 'mer',
  steep: 'mer',
  cross: 'mer',
  tide: 'courants',
};

const fr = (value: number, digits = 0): string =>
  (Math.round(value * 10 ** digits) / 10 ** digits)
    .toString()
    .replace('.', ',')
    .replace('-', '−');

const range = (low: string, high: string): string =>
  low === high ? low : `${low} à ${high}`;

/** One hour of the bulletin. */
interface Row {
  t: number;
  hour: Hour;
  /** Local hour 0–23. */
  localHour: number;
  /** Local date, `YYYY-MM-DD`. */
  date: string;
  temp: number | null;
  dew: number | null;
  /** Cloud cover, %. */
  cloud: number | null;
  swellPeriod: number | null;
  /** Chop of a lake, from the wind and the fetch: cm and s, or null. */
  chop: { cm: number; s: number } | null;
}

function value(data: BulletinData, name: string, index: number): number | null {
  const found = data.v[name]?.[index];
  return found == null || !Number.isFinite(found) ? null : found;
}

function rowsOf(input: BulletinInput): Row[] {
  const { data, hours, now, fetchKm, kind } = input;
  const rows: Row[] = [];
  for (const [index, t] of data.t.entries()) {
    const hour = hours[index];
    if (!hour || t <= now - HOUR) continue;
    const local = new Date(t + data.offset * 1000);
    const km =
      kind === 'lac' && fetchKm && hour.windFrom != null
        ? fetchKm(hour.windFrom)
        : null;
    const sea =
      km != null && hour.windKn != null ? fetchSea(hour.windKn, km) : null;
    rows.push({
      t,
      hour,
      localHour: local.getUTCHours(),
      date: local.toISOString().slice(0, 10),
      temp: value(data, 'temperature_2m', index),
      dew: value(data, 'dew_point_2m', index),
      cloud: value(data, 'cloud_cover', index),
      swellPeriod: value(data, 'swell_wave_period', index),
      chop: sea ? { cm: sea.hs * 100, s: sea.period } : null,
    });
  }
  return rows;
}

/** A time of the forecast, `14:00`, `dem. 14:00` (rule F3), with « UTC ». */
function when(input: BulletinInput, t: number): string {
  return fmtWhen(t, input.now, input.data.offset);
}

/** The delay words of B2, from the time a warning starts. */
function delayWords(input: BulletinInput, t: number): string {
  const ahead = t - input.now;
  if (ahead <= HOUR) return 'maintenant';
  if (ahead < 6 * HOUR) return 'imminent';
  if (ahead < 12 * HOUR) return 'bientôt';
  if (ahead < 24 * HOUR) return 'plus tard';
  const words = fmtWhen(t, input.now, input.data.offset, true);
  return words.includes(' ') ? (words.split(' ', 1)[0] ?? words) : words;
}

const douglas = (hs: number): string =>
  DOUGLAS_WORDS[degreeOfHeight(hs)] ?? 'énorme';

const stormy = (hour: Hour): boolean =>
  (hour.cape ?? 0) >= 500 && (hour.cin == null || hour.cin > -50);

/** The temperatures of some hours: « air 4 à 7 °C, ressenti −1 à 3 °C » (C9). */
const tempsOf = (rows: readonly Row[]): string | null =>
  tempRange(
    rows.map((row) => ({
      airC: row.temp,
      windKn: row.hour.windKn,
      dewC: row.dew,
    })),
  );

const foggy = (row: Row): boolean =>
  row.temp != null &&
  row.dew != null &&
  row.temp - row.dew <= 1 &&
  (row.hour.rain ?? 0) < 0.2;

/**
 * The row where a value is the highest.
 * @param rows - The rows.
 * @param pick - The value of a row, or null.
 * @returns The row, or null when no row has a value.
 */
function topBy(
  rows: readonly Row[],
  pick: (row: Row) => number | null | undefined,
): Row | null {
  let best: Row | null = null;
  let high = -Infinity;
  for (const row of rows) {
    const found = pick(row);
    if (found != null && found > high) {
      best = row;
      high = found;
    }
  }
  return best;
}

function strongest(rows: readonly Row[]): Row | null {
  let best: Row | null = null;
  for (const row of rows) {
    if (row.hour.windKn == null) continue;
    if (!best || (best.hour.windKn ?? 0) < row.hour.windKn) best = row;
  }
  return best;
}

function maxOf(
  values: ReadonlyArray<number | null | undefined>,
): number | null {
  const kept = values.filter(
    (one): one is number => one != null && Number.isFinite(one),
  );
  return kept.length > 0 ? Math.max(...kept) : null;
}

function minOf(
  values: ReadonlyArray<number | null | undefined>,
): number | null {
  const kept = values.filter(
    (one): one is number => one != null && Number.isFinite(one),
  );
  return kept.length > 0 ? Math.min(...kept) : null;
}

/** The local month of a row, 1 to 12. */
const monthOf = (row: Row): number => Number(row.date.slice(5, 7));

/**
 * The lake, the land and the Jura at an hour, on the Léman.
 * @param input - What the bulletin is made from.
 * @param row - The hour.
 * @returns What the morget and the joran are read from.
 */
function lemanAirAt(input: BulletinInput, row: Row): LemanHour {
  return lemanHourAt(
    row.t,
    input,
    input.leman ?? null,
    input.gradient,
    input.lemanAnalysis?.leman ?? null,
  );
}

/**
 * What the morget and the joran are read from, at the foot (the licence of
 * Alplakes asks its name): the analysis of the lake, its sources.
 * @param input - What the bulletin is made from.
 * @returns The line, or null off the Léman or without analysis.
 */
function lemanSourceOf(input: BulletinInput): string | null {
  const { lemanAnalysis: near, kind, now, data } = input;
  if (kind !== 'lac' || !onLeman(input) || !near) return null;
  const { leman, place } = near;
  const model = alplakesAt(leman.lake, input, now);
  const lake = [
    leman.lake && model != null
      ? `${fr(model, 1)} °C au plus près maintenant`
      : null,
    leman.measured
      ? `${fr(leman.measured.v, 1)} °C mesurés devant Pully à ${fmtWhen(leman.measured.t, now, data.offset)} (${leman.measured.source})`
      : null,
  ].filter((part): part is string => part != null);
  const parts = [
    leman.lake
      ? `lac du modèle 3D ${leman.lake.source}${lake.length > 0 ? ` : ${lake.join(', ')}` : ''}`
      : lake.length > 0
        ? `lac : ${lake.join(', ')}`
        : null,
    leman.joran
      ? `joran d’après ${leman.joran.members} scénarios ${leman.joran.model}`
      : null,
    leman.fronts ? 'fronts froids des cartes du DWD' : null,
  ].filter((part): part is string => part != null);
  return `Morget et joran : analyse du Léman (${place}) de ${fmtWhen(leman.at, now, data.offset)} ; ${parts.join(' ; ')}.`;
}

/** The name of a wind of the Léman, the « vent » included, or null. */
function lemanName(input: BulletinInput, row: Row): string | null {
  if (input.kind !== 'lac' || !onLeman(input)) return null;
  const fetchKm =
    input.fetchKm && row.hour.windFrom != null
      ? input.fetchKm(row.hour.windFrom)
      : null;
  return lemanWind({
    from: row.hour.windFrom,
    wind: row.hour.windKn,
    hour: row.localHour,
    fetchKm,
    place: input,
    month: monthOf(row),
    storm: stormy(row.hour),
    cloud: row.cloud,
    pressure: row.hour.pressure,
    rain: row.hour.rain,
    air: lemanAirAt(input, row),
  });
}

/** The name of a regional wind, on the Léman and in Provence. */
function windName(input: BulletinInput, row: Row): string | null {
  if (input.kind === 'med') {
    return provenceWind({
      from: row.hour.windFrom,
      wind: row.hour.windKn,
      hour: row.localHour,
    });
  }
  const name = lemanName(input, row);
  // The « vent » of the Léman says nothing more than its direction.
  return name === 'vent (SO à O)' ? null : name;
}

/**
 * The wind of an hour, as the layer « pourquoi » reads it.
 * @param input - What the bulletin is made from.
 * @param row - The hour.
 * @returns The wind, or null without one.
 */
function windOf(input: BulletinInput, row: Row | null): WhyWind | null {
  const from = row?.hour.windFrom;
  const kn = row?.hour.windKn;
  if (!row || from == null || kn == null) return null;
  return { t: row.t, from, kn, name: windName(input, row) };
}

/** The gusts said in km/h too, on the lakes (Q3). */
function gustWords(input: BulletinInput, gust: number, upTo = ''): string {
  const profile = PROFILES[input.kind];
  return `rafales ${upTo}${fr(gust)} nd${profile.kmh ? ` (${fr(kmh(gust))} km/h)` : ''}`;
}

// ── Avis ────────────────────────────────────────────────────────────────

/** The criteria the go / no-go finds in an hour. */
type Hits = ReturnType<typeof hourHits>;

/**
 * Whether the theme of a warning still holds at an hour (B7).
 * @param theme - The theme.
 * @param row - The hour.
 * @param hits - What the go / no-go finds in it.
 * @returns Whether it does.
 */
function holds(theme: Theme, row: Row, hits: Hits): boolean {
  if (hits.some((hit) => THEME_OF_KEY[hit.key] === theme)) return true;
  const rain = row.hour.rain ?? 0;
  if (theme === 'orages') return stormy(row.hour) && rain >= 0.2;
  if (theme === 'visibilite') return foggy(row);
  if (theme === 'pluie') return rain >= 0.2;
  return false;
}

/**
 * The end of a warning (B7): the hour after the last one where its theme
 * still holds, one quiet hour forgiven.
 * @param theme - The theme.
 * @param scanned - The hours scanned.
 * @param hits - What the go / no-go finds in each.
 * @param from - The index of its hour.
 * @returns Epoch ms, or null when it lasts beyond the hours scanned.
 */
function endOf(
  theme: Theme,
  scanned: readonly Row[],
  hits: readonly Hits[],
  from: number,
): number | null {
  let last = from;
  for (let index = from + 1; index < scanned.length; index++) {
    const row = scanned[index];
    const next = scanned[index + 1];
    if (row && holds(theme, row, hits[index] ?? [])) last = index;
    else if (!next || !holds(theme, next, hits[index + 1] ?? [])) break;
  }
  const end = scanned[last];
  return last >= scanned.length - 1 || !end ? null : end.t + HOUR;
}

/** The hour of a time of the forecast (`dem. 14:00` → `14:00`). */
const hourOfWhen = (words: string): string => words.slice(-5);
/** Its day (`dem. 14:00` → `dem.`), '' today. */
const dayOfWhen = (words: string): string => words.slice(0, -5).trim();

/**
 * When a warning starts and ends (B2, B7), in as few words as C2 allows:
 * « jusqu’à 20:00 » when it is already there, « 14:00–20:00 », « dem.
 * 02:00–08:00 », « 22:00–dem. 04:00 »; « dès 14:00, durable » when it lasts
 * beyond the hours scanned. The day is not said again after its delay word.
 * @param input - What the bulletin is made from.
 * @param delay - Its delay word.
 * @param start - Its start, epoch ms.
 * @param end - Its end, or null.
 * @returns The words, starting with their separator.
 */
function spanWords(
  input: BulletinInput,
  delay: string,
  start: number,
  end: number | null,
): string {
  // One « UTC » at the end of the range (rule F23).
  const at = (t: number) => fmtWhen(t, input.now, input.data.offset, true);
  const mark = utcMark();
  if (delay === 'maintenant') {
    return end == null ? ', durable' : ` jusqu’à ${at(end)}${mark}`;
  }
  const dayWord = !['imminent', 'bientôt', 'plus tard'].includes(delay);
  const from = dayWord ? hourOfWhen(at(start)) : at(start);
  if (end == null) return ` dès ${from}${mark}, durable`;
  const to =
    dayOfWhen(at(end)) === dayOfWhen(at(start)) ? hourOfWhen(at(end)) : at(end);
  return `, ${from}–${to}${mark}`;
}

interface Found {
  gravity: Gravity;
  row: Row;
  keys: Set<string>;
}

function keep(
  found: Map<Theme, Found>,
  theme: Theme,
  gravity: Gravity,
  row: Row,
  key: string,
): void {
  const known = found.get(theme);
  if (!known || RANK[gravity] > RANK[known.gravity]) {
    found.set(theme, { gravity, row, keys: new Set([key]) });
  } else if (known.gravity === gravity && known.row === row) {
    known.keys.add(key);
  }
}

function avisDetail(
  input: BulletinInput,
  theme: Theme,
  { row, keys }: Found,
): string {
  const { hour } = row;
  switch (theme) {
    case 'vent': {
      if (hour.windKn == null) return 'vent fort';
      const from =
        hour.windFrom == null ? '' : `${compassPoint(hour.windFrom)} `;
      const gust =
        hour.gustKn == null ? '' : `, ${gustWords(input, hour.gustKn)}`;
      return `${from}${bft(hour.windKn)} (${fr(hour.windKn)} nd)${gust}`;
    }
    case 'orages':
      return stormWords(input, row);
    case 'mer': {
      if (input.kind === 'lac') return 'clapot fort';
      const parts = [
        hour.hs == null
          ? 'mer formée'
          : `${douglas(hour.hs)} (${fr(hour.hs, 1)} m)`,
      ];
      if (keys.has('steep') || keys.has('short')) {
        parts.push('courte et creuse');
      }
      if (keys.has('cross')) parts.push('croisée');
      return parts.join(', ');
    }
    case 'courants':
      return keys.has('tide') &&
        hour.currentKn != null &&
        hour.windFrom != null &&
        hour.currentToward != null &&
        Math.abs(turn(hour.windFrom, hour.currentToward)) <= 45
        ? `vent contre courant (${fr(hour.currentKn, 1)} nd)`
        : `courant fort (${fr(hour.currentKn ?? 0, 1)} nd)`;
    case 'visibilite':
      return 'brume ou brouillard possible';
    case 'pluie':
      return 'pluie forte';
    // Written whole by coldDropAvis, from the analysis (B4).
    case 'gouttefroide':
      return 'goutte froide';
    default:
      return '';
  }
}

/** What a storm brings, by water (the side-by-side table of the profiles). */
const STORM_WORDS: Readonly<Record<ZoneKind, string>> = {
  manche: 'orages possibles, rafales sous grains',
  med: 'orages possibles, grains violents',
  lac: 'orages possibles, front de rafales soudain',
};

/**
 * What a storm brings: on the Léman in summer, the wind of the storms of
 * the place, as Corban described them (7/12/2026): the joran when the
 * storms of the Jura are pushed towards the lake (O1, 17/12/2026; O2: the
 * lightning forecast over the Jura says so), else the môlan on the
 * Petit-Lac, the bornan on the Grand-Lac down to the Haut-Lac.
 * @param input - What the bulletin is made from.
 * @param row - The hour of the storm.
 * @returns The words.
 */
function stormWords(input: BulletinInput, row: Row): string {
  const month = monthOf(row);
  if (input.kind === 'lac' && onLeman(input) && month >= 6 && month <= 8) {
    const air = lemanAirAt(input, row);
    if (joranStorm(air, month)) {
      return `joran d’orage possible${(air.lpi ?? 0) > 0 ? ', foudre prévue sur le Jura' : ''}`;
    }
    return onPetitLac(input)
      ? 'môlan possible, parfois tempétueux'
      : `bornan possible, ${gustWords(input, 40, 'jusqu’à ')}`;
  }
  return STORM_WORDS[input.kind];
}

const THEME_WORD: Readonly<Record<Theme, string>> = {
  vent: 'Vent',
  orages: 'Orages',
  mer: 'Mer',
  courants: 'Courant',
  visibilite: 'Visibilité',
  pluie: 'Pluie',
  gouttefroide: 'Goutte froide',
};

/** A cold drop is a warning when it triggers something this soon (B4). */
const COLD_DROP_HOURS = 72;
/** The hours of a cold drop: this close to its map at noon UTC. */
const COLD_DROP_SPAN = 12 * HOUR;
/** Farther than this, a cold drop is not of the zone (`gf_auto.py`). */
const COLD_DROP_KM = 1500;

/**
 * What a cold drop triggers in the forecast of its hours, in the order of
 * B3: a strong wind (past the boat's prudence), storms, heavy rain.
 * @param input - What the bulletin is made from.
 * @param hours - The hours of the cold drop.
 * @returns The words, the first and the end of it, or null when nothing.
 */
function coldTrigger(
  input: BulletinInput,
  hours: readonly Row[],
): { what: string; start: number; end: number } | null {
  const strong = hours.filter((row) =>
    hourHits(row.hour, input.hours, input.limits, input.course).some(
      (hit) => hit.key === 'wind' || hit.key === 'gust',
    ),
  );
  const storms = hours.filter(
    (row) => stormy(row.hour) && (row.hour.rain ?? 0) >= 0.2,
  );
  const rains = hours.filter(
    (row, index) =>
      (row.hour.rain ?? 0) >= 0.2 &&
      hours
        .slice(index, index + 3)
        .reduce((sum, one) => sum + (one.hour.rain ?? 0), 0) >= 4,
  );
  for (const [what, found] of [
    ['vent fort', strong],
    ['orages possibles', storms],
    ['fortes pluies', rains],
  ] as const) {
    const first = found[0];
    const last = found.at(-1);
    if (first && last) return { what, start: first.t, end: last.t + HOUR };
  }
  return null;
}

/**
 * The warning of a cold drop (B4): only one whose cold core is confirmed by
 * the analysis (less than 24 h old), less than 1 500 km away, and that
 * triggers a strong wind, storms or heavy rain here within 72 h; otherwise
 * it stays a line of the Situation. Attention, or prudence at Corban's
 * level 3 (core under 500 km to the west or south-west, slow).
 * @param input - What the bulletin is made from.
 * @param rows - All the hours of the forecast.
 * @returns The warning, or null.
 */
function coldDropAvis(input: BulletinInput, rows: readonly Row[]): Avis | null {
  const near = input.analysis;
  if (!near || input.now - near.at > ANALYSIS_STALE_MS) return null;
  const point = { lat: input.lat, lon: input.lon };
  let best: Avis | null = null;
  for (const drop of near.version.situation?.gouttes ?? []) {
    const valid = Date.parse(
      /(?:Z|[+-]\d\d:?\d\d)$/u.test(drop.valid) ? drop.valid : `${drop.valid}Z`,
    );
    const km = distNM(point, drop) * 1.852;
    if (!Number.isFinite(valid) || km >= COLD_DROP_KM) continue;
    const hours = rows.filter(
      (row) =>
        row.t >= input.now &&
        row.t < input.now + COLD_DROP_HOURS * HOUR &&
        Math.abs(row.t - valid) <= COLD_DROP_SPAN,
    );
    const trigger = coldTrigger(input, hours);
    if (!trigger) continue;
    const gravity: Gravity = drop.niveau >= 3 ? 'prudence' : 'attention';
    const start = Math.max(trigger.start, input.now);
    if (best && (RANK[best.gravity] > RANK[gravity] || best.t <= start)) {
      continue;
    }
    const delay = delayWords(input, start);
    const where = `${fr(Math.round(km / 50) * 50)} km ${compassPoint(bearing(point, drop))}`;
    best = {
      gravity,
      theme: 'gouttefroide',
      t: start,
      text: `Goutte froide, ${delay} : cœur ${where}, ${trigger.what}${spanWords(input, delay, start, trigger.end)}.`,
      wind: null,
    };
  }
  return best;
}

function avisOf(
  input: BulletinInput,
  rows: readonly Row[],
): { avis: Avis[]; more: number } {
  const scanned = rows.slice(0, AVIS_HOURS);
  const hits = scanned.map((row) =>
    hourHits(row.hour, input.hours, input.limits, input.course),
  );
  const found = new Map<Theme, Found>();
  for (const [index, row] of scanned.entries()) {
    const here = hits[index] ?? [];
    const before = hits[index - 1] ?? [];
    const after = hits[index + 1] ?? [];
    for (const hit of here) {
      const theme = THEME_OF_KEY[hit.key];
      if (!theme) continue;
      // Like the go / no-go: a criterion counts when it lasts two hours;
      // one hour alone is said, as an attention.
      const lasting =
        hit.key === 'ce' ||
        before.some((other) => other.key === hit.key) ||
        after.some((other) => other.key === hit.key);
      keep(found, theme, lasting ? hit.level : 'attention', row, hit.key);
    }
    if (stormy(row.hour) && (row.hour.rain ?? 0) >= 0.2) {
      keep(found, 'orages', 'attention', row, 'cape');
    }
    if (foggy(row)) keep(found, 'visibilite', 'attention', row, 'fog');
    // 4 mm or more in 3 h, said from the first hour of rain.
    if ((row.hour.rain ?? 0) >= 0.2) {
      let rain3 = 0;
      for (const one of scanned.slice(index, index + 3)) {
        rain3 += one.hour.rain ?? 0;
      }
      if (rain3 >= 4) keep(found, 'pluie', 'attention', row, 'rain');
    }
  }
  const profile = PROFILES[input.kind];
  const all = [...found.entries()].map(([theme, one]): Avis => {
    const start = Math.max(one.row.t, input.now);
    const delay = delayWords(input, start);
    const end = endOf(theme, scanned, hits, scanned.indexOf(one.row));
    const at = spanWords(input, delay, start, end);
    const word = theme === 'mer' ? profile.seaWord : THEME_WORD[theme];
    let detail = avisDetail(input, theme, one);
    if (theme === 'pluie') {
      const rain = scanned
        .filter((row) => row.t >= one.row.t && row.t < one.row.t + 3 * HOUR)
        .reduce((sum, row) => sum + (row.hour.rain ?? 0), 0);
      detail = `${fr(rain)} mm en 3 h`;
    }
    return {
      gravity: one.gravity,
      theme,
      t: start,
      text: `${word}, ${delay} : ${detail}${at}.`,
      wind: theme === 'vent' ? windOf(input, one.row) : null,
    };
  });
  const cold = coldDropAvis(input, rows);
  if (cold) all.push(cold);
  all.sort(
    (a, b) =>
      RANK[b.gravity] - RANK[a.gravity] ||
      a.t - b.t ||
      THEMES.indexOf(a.theme) - THEMES.indexOf(b.theme),
  );
  return {
    avis: all.slice(0, AVIS_MOST),
    more: Math.max(0, all.length - AVIS_MOST),
  };
}

function officialOf(input: BulletinInput): OfficialAvis[] | null {
  if (input.kind !== 'lac') return [];
  if (input.lakeAlerts == null) return null;
  return input.lakeAlerts
    .filter((alert) => alert.expires > input.now && alert.level >= 2)
    .map((alert) => {
      const storm = alert.level >= 3;
      const from =
        alert.onset <= input.now
          ? 'en vigueur'
          : `dès ${when(input, alert.onset)}`;
      // The lights on the shores: 40 flashes a minute, 90 for a storm.
      const light = storm
        ? 'tempête (90 éclats/min)'
        : 'vent fort (40 éclats/min)';
      return {
        gravity: storm ? 'nogo' : 'prudence',
        text: `Feux d’avis MétéoSuisse, ${alert.name} : ${light}, ${from}, jusqu’à ${when(input, alert.expires)}.`,
      };
    });
}

// ── Prévision ───────────────────────────────────────────────────────────

/** The wind of a period: « SO 4 à 5 (12 à 18 nd), rafales 22 nd, … ». */
function windPhrase(input: BulletinInput, rows: readonly Row[]): string {
  const known = rows.filter((row) => row.hour.windKn != null);
  const top = strongest(known);
  if (top?.hour.windKn == null) return 'non disponible';
  const winds = known.map((row) => row.hour.windKn ?? 0);
  const forces = winds.map((wind) => bft(wind));
  const lowKn = Math.min(...winds);
  const highKn = Math.max(...winds);
  const lowF = Math.min(...forces);
  const highF = Math.max(...forces);
  const forceWords = range(String(lowF), String(highF));
  const knWords = `${range(fr(lowKn), fr(highKn))} nd`;
  if (highKn < 4) return `variable ${forceWords} (${knWords})`;
  const name = windName(input, top);
  const from =
    top.hour.windFrom == null ? '' : `${compassPoint(top.hour.windFrom)} `;
  const parts = [
    `${name ? `${name[0]?.toUpperCase()}${name.slice(1)}, ` : ''}${from}${forceWords} (${knWords})`,
  ];
  // On a lake the gusts have their own rubric (lot 2).
  const gust = PROFILES[input.kind].rubrics.includes('rafales')
    ? null
    : maxOf(known.map((row) => row.hour.gustKn));
  if (gust != null && gust >= highKn + 5) parts.push(gustWords(input, gust));
  const third = Math.max(1, Math.ceil(forces.length / 3));
  const mean = (list: readonly number[]) =>
    list.reduce((sum, one) => sum + one, 0) / Math.max(1, list.length);
  const early = mean(forces.slice(0, third));
  const lateForces = forces.slice(-third);
  const late = mean(lateForces);
  if (late - early >= 1) {
    parts.push(`fraîchissant ${Math.max(...lateForces)} en fin de période`);
  } else if (early - late >= 1) {
    parts.push(`mollissant ${Math.min(...lateForces)} en fin de période`);
  }
  const first = known[0]?.hour;
  const last = known.at(-1)?.hour;
  if (
    first?.windFrom != null &&
    last?.windFrom != null &&
    (first.windKn ?? 0) >= 6 &&
    (last.windKn ?? 0) >= 6 &&
    Math.abs(turn(first.windFrom, last.windFrom)) >= 45
  ) {
    parts.push(`s’orientant ${compassPoint(last.windFrom)}`);
  }
  if (known.some((row) => stormy(row.hour))) parts.push('rafales sous grains');
  return parts.join(', ');
}

/** The sea of a period: « peu agitée à agitée (0,9 à 1,6 m) ; houle O 1,2 m, 10 s ». */
function seaPhrase(rows: readonly Row[]): string | null {
  const low = minOf(rows.map((row) => row.hour.hs));
  const high = maxOf(rows.map((row) => row.hour.hs));
  if (low == null || high == null) return null;
  // Steep wind sea, or a short sea (period under 6 s) from 1 m: the sea
  // that rises fast in the Mediterranean.
  const short = rows.some(
    (row) =>
      ((row.hour.windSeaSteep ?? 0) >= 2 && (row.hour.windSeaHs ?? 0) >= 0.8) ||
      (row.hour.period != null &&
        row.hour.period < 6 &&
        (row.hour.hs ?? 0) >= 1),
  );
  const parts = [
    `${range(douglas(low), douglas(high))} (${range(fr(low, 1), fr(high, 1))} m)${short ? ', courte et creuse' : ''}`,
  ];
  const swell = topBy(rows, (row) => row.hour.swellHs);
  if (swell?.hour.swellHs != null && swell.hour.swellHs >= 0.3) {
    const from =
      swell.hour.swellDir == null
        ? ''
        : `${compassPoint(swell.hour.swellDir)} `;
    const period =
      swell.swellPeriod == null
        ? ''
        : `, ${fr(swell.swellPeriod)} s (${crestWords(swell.swellPeriod)})`;
    parts.push(`houle ${from}${fr(swell.hour.swellHs, 1)} m${period}`);
  }
  return parts.join(' ; ');
}

/** The current of a period, from the sea model. */
function currentPhrase(
  input: BulletinInput,
  rows: readonly Row[],
): string | null {
  const top = topBy(rows, (row) => row.hour.currentKn);
  if (top?.hour.currentKn == null) return null;
  const toward =
    top.hour.currentToward == null
      ? ''
      : ` vers ${compassPoint(top.hour.currentToward)}`;
  const parts = [`jusqu’à ${fr(top.hour.currentKn, 1)} nd${toward}`];
  const against = rows.find(
    (row) =>
      row.hour.currentKn != null &&
      row.hour.currentKn >= 1 &&
      (row.hour.windKn ?? 0) >= 15 &&
      row.hour.windFrom != null &&
      row.hour.currentToward != null &&
      Math.abs(turn(row.hour.windFrom, row.hour.currentToward)) <= 45,
  );
  if (against) parts.push(`vent contre courant vers ${when(input, against.t)}`);
  return parts.join(' ; ');
}

/**
 * The gusts of a lake in a period, in knots and km/h, with the hour they pass
 * the strong wind warning of MeteoSwiss (25 knots) or the storm (33 knots).
 */
function gustPhrase(input: BulletinInput, rows: readonly Row[]): string | null {
  const low = minOf(rows.map((row) => row.hour.gustKn));
  const high = maxOf(rows.map((row) => row.hour.gustKn));
  if (low == null || high == null) return null;
  const parts = [
    `${range(fr(low), fr(high))} nd (${range(fr(kmh(low)), fr(kmh(high)))} km/h)`,
  ];
  const [strong, storm] = LAKE_GUSTS;
  const level = high >= storm ? storm : strong;
  const first = rows.find((row) => (row.hour.gustKn ?? 0) >= level);
  if (first) {
    parts.push(
      `${level === storm ? 'seuil de tempête' : 'seuil de vent fort'} (${level} nd) vers ${when(input, first.t)}`,
    );
  }
  if (rows.some((row) => stormy(row.hour))) parts.push('brutales sous orage');
  return parts.join(', ');
}

/** The chop of a lake in a period, from the wind and the fetch. */
function chopPhrase(rows: readonly Row[]): string | null {
  const top = topBy(rows, (row) => row.chop?.cm);
  if (!top?.chop) return null;
  if (top.chop.cm < 5) return 'plat à ridé';
  return `clapot jusqu’à ${fr(top.chop.cm)} cm, ${fr(top.chop.s, 1)} s (${crestWords(top.chop.s)})`;
}

/** The weather of a period, with the visibility when the air is saturated. */
function weatherPhrase(input: BulletinInput, rows: readonly Row[]): string {
  const rain = rows.reduce((sum, row) => sum + (row.hour.rain ?? 0), 0);
  const wet = rain >= 0.2;
  let words: string;
  if (!wet) {
    words = 'sec';
  } else if (rows.some((row) => stormy(row.hour))) {
    words = `averses orageuses possibles (${fr(rain, 1)} mm)`;
  } else if (rain < 2) {
    words = `pluie faible (${fr(rain, 1)} mm)`;
  } else if (rain < 10) {
    words = `pluie (${fr(rain, 1)} mm)`;
  } else {
    words = `fortes pluies (${fr(rain)} mm)`;
  }
  const fog = rows.find(foggy);
  if (fog) {
    words += ` ; visibilité réduite, brume ou brouillard possible vers ${when(input, fog.t)}`;
  }
  // The air and the felt temperature of the period (Corban, 17/12/2026).
  const temps = tempsOf(rows);
  return temps ? `${words} ; ${temps}` : words;
}

function periodLines(input: BulletinInput, rows: readonly Row[]): string[] {
  const profile = PROFILES[input.kind];
  const lines: string[] = [];
  for (const rubric of profile.rubrics) {
    if (rubric === 'vent') lines.push(`Vent : ${windPhrase(input, rows)}.`);
    if (rubric === 'rafales') {
      const gusts = gustPhrase(input, rows);
      if (gusts) lines.push(`Rafales : ${gusts}.`);
    }
    if (rubric === 'mer') {
      const sea = seaPhrase(rows);
      if (sea) lines.push(`Mer : ${sea}.`);
    }
    if (rubric === 'courant') {
      const current = currentPhrase(input, rows);
      if (current) lines.push(`Courant : ${current}.`);
    }
    if (rubric === 'plan') {
      const chop = chopPhrase(rows);
      if (chop) lines.push(`Plan d’eau : ${chop}.`);
    }
    if (rubric === 'temps') {
      lines.push(`Temps : ${weatherPhrase(input, rows)}.`);
    }
  }
  return lines;
}

/** One step of 2 h: « 14:00 · SO 5 (17 nd), raf. 23 · mer 1,2 m · … ». */
function stepLine(input: BulletinInput, rows: readonly Row[]): string {
  const first = rows[0];
  if (!first) return '';
  const top = strongest(rows) ?? first;
  const { hour } = top;
  const parts = [when(input, first.t)];
  if (hour.windKn != null) {
    const from = hour.windFrom == null ? '' : `${compassPoint(hour.windFrom)} `;
    const gust = maxOf(rows.map((row) => row.hour.gustKn));
    parts.push(
      `${from}${bft(hour.windKn)} (${fr(hour.windKn)} nd)${gust == null ? '' : `, raf. ${fr(gust)}`}`,
    );
  }
  const profile = PROFILES[input.kind];
  const hs = maxOf(rows.map((row) => row.hour.hs));
  if (profile.rubrics.includes('mer') && hs != null) {
    parts.push(`mer ${fr(hs, 1)} m`);
  }
  const current = rows.find((row) => row.hour.currentKn != null)?.hour;
  if (profile.rubrics.includes('courant') && current?.currentKn != null) {
    const toward =
      current.currentToward == null
        ? ''
        : ` vers ${compassPoint(current.currentToward)}`;
    parts.push(`courant ${fr(current.currentKn, 1)} nd${toward}`);
  }
  const chop = maxOf(rows.map((row) => row.chop?.cm));
  if (profile.rubrics.includes('plan') && chop != null) {
    parts.push(`clapot ${fr(chop)} cm`);
  }
  const rain = rows.reduce((sum, row) => sum + (row.hour.rain ?? 0), 0);
  if (rain >= 0.2) parts.push(`pluie ${fr(rain, 1)} mm`);
  const temps = tempsOf(rows);
  if (temps) parts.push(temps);
  return parts.join(' · ');
}

const SPANS = [
  { span: '0–6 h', from: 0, to: 6 },
  { span: '6–12 h', from: 6, to: 12 },
  { span: '12–24 h', from: 12, to: 24 },
] as const;

function periodsOf(input: BulletinInput, rows: readonly Row[]): Period[] {
  const periods: Period[] = [];
  for (const { span, from, to } of SPANS) {
    const part = rows.slice(from, to);
    const first = part[0];
    const last = part.at(-1);
    if (!first || !last) continue;
    // Hour by hour (Corban, 13/12/2026; every 2 h before).
    const steps = part.map((row) => stepLine(input, [row]));
    periods.push({
      span,
      label: `${when(input, first.t)} → ${when(input, last.t + HOUR)}`,
      lines: periodLines(input, part),
      steps,
      wind: windOf(input, strongest(part)),
    });
  }
  return periods;
}

function friseOf(input: BulletinInput, rows: readonly Row[]): FriseColumn[] {
  const shown = rows.slice(0, 24);
  return shown.map((row, index) => {
    const { hour, chop, t, date, temp } = row;
    const previous = shown[index - 1];
    const cells: Record<FriseRow, string> = {
      vent: hour.windKn == null ? '–' : fr(hour.windKn),
      bft: hour.windKn == null ? '–' : String(bft(hour.windKn)),
      rafales: hour.gustKn == null ? '–' : fr(hour.gustKn),
      mer: hour.hs == null ? '–' : fr(hour.hs, 1),
      houle: hour.swellHs == null ? '–' : fr(hour.swellHs, 1),
      courant: hour.currentKn == null ? '–' : fr(hour.currentKn, 1),
      clapot: chop ? fr(chop.cm) : '–',
      pluie: (hour.rain ?? 0) >= 0.1 ? fr(hour.rain ?? 0, 1) : '',
      air: temp == null ? '–' : degrees(temp),
      ressenti: feltCell(row),
    };
    return {
      t,
      // The head of the frieze says « Heure UTC » (rule F23).
      head: fmtHourAt(t, input.data.offset, true),
      day:
        previous && previous.date !== date
          ? fmtWeekday(t, input.data.offset)
          : '',
      light: hourLight(hour, input.hours, input.limits, input.course).light,
      windFrom: hour.windFrom,
      currentToward: hour.currentToward ?? null,
      cells,
    };
  });
}

/** The felt temperature of an hour of the frieze, in whole degrees. */
function feltCell(row: Row): string {
  const one = felt(row.temp, row.hour.windKn, row.dew);
  return one ? degrees(one.c) : '–';
}

function windowOf(rows: readonly Row[], date: string): Row[] {
  return rows.filter(
    (row) =>
      row.date === date &&
      row.localHour >= WINDOW.from &&
      row.localHour <= WINDOW.to,
  );
}

function todayOf(input: BulletinInput, rows: readonly Row[]): DayLight | null {
  const dates = [...new Set(rows.map((row) => row.date))];
  for (const [rank, date] of dates.slice(0, 2).entries()) {
    const part = windowOf(rows, date);
    if (part.every((row) => row.hour.windKn == null)) {
      continue;
    }
    const verdict = dayVerdict(
      part.map((row) => row.hour),
      input.hours,
      input.limits,
      input.course,
    );
    return {
      label: rank === 0 ? 'aujourd’hui' : 'dem.',
      light: verdict.light,
      reasons: verdict.reasons,
    };
  }
  return null;
}

function daysOf(input: BulletinInput, rows: readonly Row[]): DayLine[] {
  const profile = PROFILES[input.kind];
  const today = new Date(input.now + input.data.offset * 1000)
    .toISOString()
    .slice(0, 10);
  const dates = [...new Set(rows.map((row) => row.date))].filter(
    (date) => date > today,
  );
  const lines: DayLine[] = [];
  for (const date of dates.slice(0, DAYS_AFTER)) {
    const part = windowOf(rows, date);
    const top = strongest(part);
    if (top?.hour.windKn == null) continue;
    const verdict = dayVerdict(
      part.map((row) => row.hour),
      input.hours,
      input.limits,
      input.course,
    );
    const forces = part
      .map((row) => row.hour.windKn)
      .filter((wind): wind is number => wind != null)
      .map((wind) => bft(wind));
    const from =
      top.hour.windFrom == null ? '' : `${compassPoint(top.hour.windFrom)} `;
    const gust = maxOf(part.map((row) => row.hour.gustKn));
    const parts = [
      `${from}${range(String(Math.min(...forces)), String(Math.max(...forces)))}${gust == null ? '' : `, ${gustWords(input, gust)}`}`,
    ];
    if (profile.rubrics.includes('mer')) {
      const low = minOf(part.map((row) => row.hour.hs));
      const high = maxOf(part.map((row) => row.hour.hs));
      if (low != null && high != null) {
        parts.push(`mer ${range(fr(low, 1), fr(high, 1))} m`);
      }
    }
    if (profile.rubrics.includes('plan')) {
      const chop = maxOf(part.map((row) => row.chop?.cm));
      if (chop != null) parts.push(`clapot jusqu’à ${fr(chop)} cm`);
    }
    const rain = part.reduce((sum, row) => sum + (row.hour.rain ?? 0), 0);
    parts.push(rain >= 0.2 ? `pluie ${fr(rain, 1)} mm` : 'sec');
    const temps = tempsOf(part);
    if (temps) parts.push(temps);
    const noon = Date.parse(`${date}T12:00:00Z`) - input.data.offset * 1000;
    lines.push({
      date,
      label: `${fmtWeekday(noon, input.data.offset)} ${Number(date.slice(8))}`,
      light: verdict.light,
      text: parts.join(' ; '),
      uncertain: uncertainOf(input, date, top.hour.windKn),
      wind: windOf(input, top),
    });
  }
  return lines;
}

/**
 * The recommendations of sailing (D5): today, while its window is not
 * over, then the days of the tendency; none on a no-go day, which the
 * GoNoGo already says (Concision).
 * @param input - What the bulletin is made from.
 * @param rows - The hours.
 * @returns One line per day, on a basin whose table Corban validated.
 */
function navigationOf(input: BulletinInput, rows: readonly Row[]): NavLine[] {
  const today = new Date(input.now + input.data.offset * 1000)
    .toISOString()
    .slice(0, 10);
  const dates = [...new Set(rows.map((row) => row.date))].filter(
    (date) => date >= today,
  );
  const lines: NavLine[] = [];
  for (const date of dates.slice(0, DAYS_AFTER + 1)) {
    const part = windowOf(rows, date).filter((row) => row.t + HOUR > input.now);
    const top = strongest(part);
    if (top?.hour.windKn == null) continue;
    const verdict = dayVerdict(
      part.map((row) => row.hour),
      input.hours,
      input.limits,
      input.course,
    );
    if (verdict.light === 'nogo') continue;
    const hours = part.map((row) => ({
      windFrom: row.hour.windFrom,
      windKn: row.hour.windKn,
      currentKn: row.hour.currentKn ?? null,
      currentToward: row.hour.currentToward ?? null,
    }));
    const text = navWords(
      input,
      {
        windFrom: top.hour.windFrom,
        windKn: top.hour.windKn,
        currentKn: top.hour.currentKn ?? null,
        currentToward: top.hour.currentToward ?? null,
      },
      lemanName(input, top),
      hours,
    );
    if (!text) continue;
    const noon = Date.parse(`${date}T12:00:00Z`) - input.data.offset * 1000;
    lines.push({
      date,
      label:
        date === today
          ? 'aujourd’hui'
          : `${fmtWeekday(noon, input.data.offset)} ${Number(date.slice(8))}`,
      text,
    });
  }
  return lines;
}

/**
 * The analysis of the large scales, when it is near enough to compare its
 * wind with the bulletin and recent enough to be read.
 * @param input - What the bulletin is made from.
 * @returns It, or null.
 */
function comparable(input: BulletinInput): NearAnalysis | null {
  const near = input.analysis;
  return near &&
    near.km <= COMPARE_KM &&
    input.now - near.at <= ANALYSIS_STALE_MS
    ? near
    : null;
}

/**
 * A day where the forecast of the bulletin and ICON-EU of the analysis
 * differ by more than 8 knots on the strongest mean wind (E4).
 * @param input - What the bulletin is made from.
 * @param date - The day, `YYYY-MM-DD`.
 * @param windKn - The strongest mean wind of the bulletin that day.
 * @returns « incertain, 12 à 22 nd selon les modèles », or null.
 */
function uncertainOf(
  input: BulletinInput,
  date: string,
  windKn: number,
): string | null {
  const near = comparable(input);
  const other = near
    ? analysisDays(near.version).find((day) => day.date === date)
    : undefined;
  if (!other || Math.abs(other.windKn - windKn) <= DISAGREE_KN) return null;
  const low = Math.min(other.windKn, windKn);
  const high = Math.max(other.windKn, windKn);
  return `incertain, ${fr(low)} à ${fr(high)} nd selon les modèles`;
}

/**
 * The foot, fiabilité (E4): the strongest mean wind of each day of the
 * analysis (DWD ICON-EU at its point at sea) against the bulletin.
 * @param input - What the bulletin is made from.
 * @param rows - The hours.
 * @returns The line, or null when no analysis is near enough.
 */
function agreementOf(
  input: BulletinInput,
  rows: readonly Row[],
): string | null {
  const near = comparable(input);
  if (!near) return null;
  const pairs = analysisDays(near.version).flatMap((day) => {
    const top = strongest(windowOf(rows, day.date))?.hour.windKn;
    return top == null ? [] : [{ day, top }];
  });
  if (pairs.length === 0) return null;
  const label = (date: string) =>
    fmtWeekday(
      Date.parse(`${date}T12:00:00Z`) - input.data.offset * 1000,
      input.data.offset,
    );
  const apart = pairs.filter(
    ({ day, top }) => Math.abs(day.windKn - top) > DISAGREE_KN,
  );
  const gap = Math.max(
    ...pairs.map(({ day, top }) => Math.abs(day.windKn - top)),
  );
  const head = `Fiabilité : vent moyen maximal de ${WINDOW.from} h à ${WINDOW.to} h, ${input.data.src} contre DWD ICON-EU (analyse de ${near.place})`;
  if (apart.length === 0) {
    return `${head} : d’accord ${pairs.length > 1 ? `les ${pairs.length} jours comparés` : 'le jour comparé'}, écart de ${fr(gap)} nd au plus.`;
  }
  return `${head} : incertain ${apart
    .map(
      ({ day, top }) =>
        `${label(day.date)} (${fr(top)} contre ${fr(day.windKn)} nd)`,
    )
    .join(', ')}, écart de plus de ${DISAGREE_KN} nd.`;
}

/**
 * The Situation block (A4): the hemisphere and Europe from the analysis
 * (each structure placed by a known place, rules 13 to 15), then the region
 * and the zone from the gradients and the barometer.
 * @param input - What the bulletin is made from.
 * @param local - The lines of the region and the zone.
 * @returns The lines, and the note on the analysis.
 */
function situationOf(
  input: BulletinInput,
  local: readonly SituationLine[],
): { lines: SituationLine[]; note: string | null; missing: string[] } {
  const near = input.analysis;
  const large = near?.version.situation;
  if (!near || !large) {
    return {
      lines: [...local],
      note: null,
      missing: [
        near
          ? `Hémisphère et Europe : la dernière analyse de ${near.place} n’a pas encore ces lignes ; « Analyse complète » pour la voir.`
          : 'Hémisphère et Europe : aucune analyse lue à moins de 250 km ; « Analyse complète » pour en demander une.',
      ],
    };
  }
  const age = input.now - near.at;
  const when = fmtWhen(near.at, input.now, input.data.offset);
  if (age > ANALYSIS_STALE_MS) {
    return {
      lines: [...local],
      note: null,
      missing: [
        `Hémisphère et Europe : la dernière analyse de ${near.place} date de ${when}, trop ancienne ; « Analyse complète » pour la refaire.`,
      ],
    };
  }
  const run = large.run
    ? ` (ECMWF IFS ${large.run.slice(6, 8)}/${large.run.slice(4, 6)} ${large.run.slice(8)} UTC)`
    : '';
  const far = near.km >= 5 ? `, à ${fr(near.km)} km` : '';
  return {
    lines: [
      ...large.hemisphere.map((text) => ({
        scale: 'hemisphere' as const,
        text,
      })),
      ...large.europe.map((text) => ({ scale: 'europe' as const, text })),
      ...local,
    ],
    note: `Hémisphère et Europe : analyse de ${near.place}${far}, faite à ${when}${run}${age > ANALYSIS_OLD_MS ? ' ; ancienne, plus de 6 h' : ''}.`,
    missing: [],
  };
}

function missingOf(input: BulletinInput, rows: readonly Row[]): string[] {
  const missing: string[] = [];
  if (input.kind === 'lac') {
    if (input.lakeAlerts == null) {
      missing.push(
        'Avis de MétéoSuisse pour les lacs non lus : ouvrez la carte des dangers.',
      );
    }
    if (!input.fetchKm) {
      missing.push('Carte des rives non chargée : clapot non calculé.');
    }
    if (onLeman(input) && !input.leman) {
      missing.push(
        'Lac, air de la pente et Jura non lus : morget et joran non nommés.',
      );
    }
    const near = input.lemanAnalysis?.leman;
    if (onLeman(input) && !near) {
      missing.push(
        'Aucune analyse du Léman de moins de 6 h : lac d’ICON-CH2, joran sur un seul scénario, sans les fronts du DWD.',
      );
    } else if (onLeman(input) && near) {
      if (!near.lake) missing.push('Lac d’Alplakes non lu : lac d’ICON-CH2.');
      if (!near.joran) {
        missing.push(
          'Scénarios du joran non lus par l’analyse : joran sur un seul scénario.',
        );
      }
    }
  } else {
    missing.push(
      'Texte du BMS en cours non lisible par NavIn : ouvrez le BMS côte de la zone.',
    );
    if (rows.every((row) => row.hour.hs == null)) {
      missing.push('Modèle de vagues sans réponse pour ce point.');
    }
  }
  if (input.kind === 'manche') {
    missing.push(
      'Marées (coefficient, heures et hauteurs) non lues par NavIn : voir le SHOM.',
    );
    if (rows.every((row) => row.hour.currentKn == null)) {
      missing.push('Courants du modèle non lus pour ce point.');
    }
  }
  missing.push(
    'Visibilité : non fournie par le modèle, seulement la brume déduite de l’humidité.',
  );
  return missing;
}

/**
 * The bulletin of the zone.
 * @param input - What it is made from.
 * @returns The bulletin.
 */
export function buildBulletin(input: BulletinInput): Bulletin {
  const rows = rowsOf(input);
  const { avis, more } = avisOf(input, rows);
  const local = situationLines({
    kind: input.kind,
    data: input.data,
    now: input.now,
    gradient: input.gradient,
  });
  const situation = situationOf(input, local.lines);
  return {
    kind: input.kind,
    profile: PROFILES[input.kind],
    avis,
    moreAvis: more,
    official: officialOf(input),
    today: todayOf(input, rows),
    periods: periodsOf(input, rows),
    frise: friseOf(input, rows),
    days: daysOf(input, rows),
    navigation: navigationOf(input, rows),
    situation: situation.lines,
    analysisNote: situation.note,
    agreement: agreementOf(input, rows),
    lemanSource: lemanSourceOf(input),
    missing: [
      ...local.missing,
      ...situation.missing,
      ...missingOf(input, rows),
    ],
    old: input.now - input.data.at > OLD_MS,
  };
}
