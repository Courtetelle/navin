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
import { distKm, distNM, rhumbBearing } from '../lib/geo.ts';
import { bft, compassPoint, kmh } from '../lib/wind.ts';

import type { AnalysisTrack, NearAnalysis, NearLeman } from './analysis.ts';
import { COMPARE_KM, analysisDays } from './analysis.ts';
import { degreeOfHeight } from './beaufortDouglas.ts';
import {
  directionSpan,
  directionWords,
  halfOf,
  meanDirection,
  milesWords,
  partOf,
  partWords,
  swellLength,
  turnOf,
  turnWord,
  visibilityWords,
} from './bmsWords.ts';
import { navWords } from './bulletinNav.ts';
import type { BulletinProfile, FriseRow, Rubric } from './bulletinProfiles.ts';
import { PROFILES } from './bulletinProfiles.ts';
import type { WhyWind } from './bulletinWhy.ts';
import { degrees, felt, tempRange } from './feelsLike.ts';
import { fetchSea } from './fetchWaves.ts';
import type { Hour, Light, Thresholds } from './goNoGo.ts';
import { LAKE_GUSTS, dayVerdict, hourHits, hourLight } from './goNoGo.ts';
import { kmRounded, positionOnce } from './positionWords.ts';
import { crestWords } from './waveLength.ts';
import type {
  BulletinData,
  Gradient,
  LakeAlert,
  LemanAir,
  LemanHour,
  Scale,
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

/** One period of the forecast: a half-day of the BMS (K1). */
export interface Period {
  /** « Journée de dim. 20 », « Nuit de dim. 20 à lun. 21 ». */
  span: string;
  /** From when to when. */
  label: string;
  /** The rubrics of the water, at most 4 lines. */
  lines: string[];
  /** The same, hour by hour. */
  steps: string[];
  /** The strongest wind of the period, for its « pourquoi » (H1). */
  wind: WhyWind | null;
  /** A day's period: its local date, `YYYY-MM-DD`; a night's: null. */
  date: string | null;
  /** A day's period: the light of its day (08:00 to 18:00), unless the Avis gives it. */
  light: Light | null;
  /** A day's period: the models disagree on its strongest wind (E4), or null. */
  uncertain: string | null;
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
  /** Its local date, `YYYY-MM-DD`. */
  date: string;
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
  /** Visibility of the model, metres, or null (most models do not give it). */
  visibility: number | null;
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
      visibility: value(data, 'visibility', index),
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
    const where = `${fr(kmRounded(km))} km ${compassPoint(rhumbBearing(point, drop))}`;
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

// ── Prévision, façon BMS (rule K, Corban 20/12/2026) ─────────────────────

/** The hours of a period cut into the parts the BMS names (bmsWords.ts). */
function partsOfRows(rows: readonly Row[]): Row[][] {
  const parts: Row[][] = [];
  let last = -1;
  for (const row of rows) {
    const part = partOf(row.localHour);
    if (part !== last || parts.length === 0) parts.push([]);
    parts.at(-1)?.push(row);
    last = part;
  }
  return parts;
}

/** The time words of a run of hours: those of its first hour's part. */
const timeOf = (rows: readonly Row[]): string =>
  rows[0] ? partWords(rows[0].localHour) : '';

/** Evolutions joined as the BMS does: « …, … puis … ». */
function chain(first: string, evolutions: readonly string[]): string {
  if (evolutions.length === 0) return first;
  const head = evolutions.slice(0, -1);
  const tail = evolutions.at(-1) ?? '';
  return `${[first, ...head].join(', ')}${head.length > 0 ? ' puis' : ','} ${tail}`;
}

/** A run of hours of the same wind. */
interface WindRun {
  rows: Row[];
  /** Mean wind of its first two hours, knots: a slow change still splits. */
  kn: number;
  /** Mean direction of its first two hours, by the wind, null for a calm. */
  dir: number | null;
}

function windRun(rows: Row[]): WindRun {
  const known = rows.filter((row) => row.hour.windKn != null);
  const kn =
    known.reduce((sum, row) => sum + (row.hour.windKn ?? 0), 0) /
    Math.max(1, known.length);
  const dir = meanDirection(
    known
      .filter((row) => row.hour.windFrom != null && (row.hour.windKn ?? 0) >= 4)
      .map((row) => ({
        deg: row.hour.windFrom ?? 0,
        weight: row.hour.windKn ?? 0,
      })),
  );
  return { rows, kn, dir };
}

/** A change of wind is said from this many knots, and one force. */
const WIND_STEP_KN = 5;

/**
 * Two runs that say the same wind: less than one force and 5 knots apart
 * (so that a wind on the edge of two forces does not change at each hour),
 * and less than 45° (K3).
 */
function sameWind(one: WindRun, other: WindRun, forces: number): boolean {
  const turned =
    one.dir != null &&
    other.dir != null &&
    Math.abs(turnOf(one.dir, other.dir)) >= 45;
  const changed =
    Math.abs(bft(one.kn) - bft(other.kn)) >= forces &&
    Math.abs(one.kn - other.kn) >= WIND_STEP_KN * forces;
  return !turned && !changed;
}

/**
 * The runs of a period, hour by hour: a run is said by its first two hours;
 * a change starts at the first hour that, with the next one, says another
 * wind (one odd hour does not split), and the BMS names the part of the day
 * of that hour.
 */
function windRuns(rows: readonly Row[], forceStep: number): WindRun[] {
  const runs: WindRun[] = [];
  let current: WindRun | null = null;
  for (const [index, row] of rows.entries()) {
    const next = rows[index + 1];
    const changes =
      current != null &&
      !sameWind(current, windRun([row]), forceStep) &&
      (next == null || !sameWind(current, windRun([next]), forceStep));
    if (current == null || changes) {
      current = { ...windRun(rows.slice(index, index + 2)), rows: [row] };
      runs.push(current);
    } else {
      current.rows.push(row);
    }
  }
  return runs;
}

/** « 6 à 7 » of some hours: the forces of {@link forceWords}, without the knots. */
const beaufort = (rows: readonly Row[]): string =>
  forceWords(rows).split(' (', 1)[0] ?? '';

/** « 6 à 7 (24 à 30 nd) » for some hours. */
function forceWords(rows: readonly Row[]): string {
  const winds = rows
    .map((row) => row.hour.windKn)
    .filter((wind): wind is number => wind != null);
  if (winds.length === 0) return '';
  const forces = winds.map((wind) => bft(wind));
  return `${range(String(Math.min(...forces)), String(Math.max(...forces)))} (${range(fr(Math.min(...winds)), fr(Math.max(...winds)))} nd)`;
}

/**
 * The directions of some hours in full words, the calms left out: one name,
 * or the two ends within 45° (« Nord à Nord-Ouest »); a wind turning more
 * than that is said by its start, its turn coming after.
 */
function dirWords(rows: readonly Row[]): string | null {
  const list = rows
    .filter((row) => row.hour.windFrom != null && (row.hour.windKn ?? 0) >= 4)
    .map((row) => row.hour.windFrom ?? 0);
  const [first] = list;
  if (first == null) return null;
  const turns = list.map((deg) => turnOf(first, deg));
  if (Math.max(...turns) - Math.min(...turns) <= 45) return directionSpan(list);
  const start = meanDirection(
    list.slice(0, 2).map((deg) => ({ deg, weight: 1 })),
  );
  return directionWords(start ?? first);
}

/**
 * The wind of a period as the BMS writes it (K3): the wind of its start,
 * then each change at the part of the day it comes, « Nord-Ouest 7 à 8 (31 à
 * 35 nd), mollissant 5 à 6 (22 à 27 nd) en deuxième partie de nuit puis 4 à 5
 * (16 à 20 nd) en fin de nuit ; rafales 47 nd ».
 */
function windPhrase(input: BulletinInput, rows: readonly Row[]): string {
  const known = rows.filter((row) => row.hour.windKn != null);
  const top = strongest(known);
  if (top?.hour.windKn == null) return 'non disponible';
  const highKn = Math.max(...known.map((row) => row.hour.windKn ?? 0));
  if (highKn < 4) return `variable ${forceWords(known)}`;
  // At most three changes (C2): beyond, only the changes of 2 forces.
  let runs = windRuns(known, 1);
  if (runs.length > 4) runs = windRuns(known, 2);
  const [first, ...next] = runs;
  if (!first) return 'non disponible';
  const name = windName(input, top);
  const head = `${name ? `${name[0]?.toUpperCase()}${name.slice(1)}, ` : ''}${dirWords(first.rows) ?? 'Variable'} ${forceWords(first.rows)}`;
  const evolutions: string[] = [];
  let before = first;
  let lastVerb = '';
  for (let index = 0; index < next.length; index++) {
    const run = next[index];
    if (!run) continue;
    const after = next[index + 1];
    const turn =
      before.dir != null && run.dir != null ? turnOf(before.dir, run.dir) : 0;
    // A peak of 3 hours at most between two runs of the same wind.
    if (
      after &&
      Math.abs(turn) < 45 &&
      run.rows.length <= 3 &&
      sameWind(before, after, 1) &&
      run.kn > before.kn
    ) {
      evolutions.push(
        `passagèrement ${forceWords(run.rows)} ${timeOf(run.rows)}`,
      );
      index++;
      continue;
    }
    const turned = Math.abs(turn) >= 45;
    const verb = turned
      ? `${turnWord(turn)} ${dirWords(run.rows) ?? ''}`
      : run.kn > before.kn
        ? 'fraîchissant'
        : 'mollissant';
    // « mollissant 6 … puis 4 à 5 … »: a verb is not said twice in a row.
    const said = verb === lastVerb ? '' : `${verb} `;
    // A wind that only turns keeps its force unsaid, as the BMS.
    const force =
      turned && beaufort(run.rows) === beaufort(before.rows)
        ? ''
        : `${forceWords(run.rows)} `;
    evolutions.push(`${said}${force}${timeOf(run.rows)}`);
    lastVerb = verb;
    before = run;
  }
  const tail: string[] = [];
  // On a lake the gusts have their own rubric (lot 2).
  const gust = PROFILES[input.kind].rubrics.includes('rafales')
    ? null
    : maxOf(known.map((row) => row.hour.gustKn));
  if (gust != null && gust >= highKn + 5) tail.push(gustWords(input, gust));
  if (known.some((row) => stormy(row.hour))) tail.push('rafales sous grains');
  const said = chain(head, evolutions).replaceAll(/\s+/gu, ' ').trim();
  return tail.length > 0 ? `${said} ; ${tail.join(', ')}` : said;
}

/** A run of hours of the same height of water. */
interface HeightRun {
  rows: Row[];
  /** Mean height of its first part, m. */
  mean: number;
}

/**
 * The runs of a height in a period: its parts, merged while the height
 * stays within the step.
 */
function heightRuns(
  rows: readonly Row[],
  pick: (row: Row) => number | null | undefined,
  apart: (one: number, other: number) => boolean,
): HeightRun[] {
  const runs: HeightRun[] = [];
  const meanOf = (list: readonly Row[]): number => {
    const values = list
      .map(pick)
      .filter((one): one is number => one != null && Number.isFinite(one));
    return (
      values.reduce((sum, one) => sum + one, 0) / Math.max(1, values.length)
    );
  };
  for (const part of partsOfRows(rows)) {
    if (part.every((row) => pick(row) == null)) continue;
    const mean = meanOf(part);
    const last = runs.at(-1);
    // Compared with the first part of the run: a slow change still splits.
    if (last && !apart(last.mean, mean)) last.rows.push(...part);
    else runs.push({ rows: part, mean });
  }
  return runs;
}

/** Two heights that differ: by half a metre, or a quarter of the higher. */
const heightsApart = (one: number, other: number): boolean =>
  Math.abs(one - other) >= Math.max(0.5, 0.25 * Math.max(one, other));

/** « 1,2 à 1,6 m » of some hours. */
function metresWords(
  rows: readonly Row[],
  pick: (row: Row) => number | null | undefined,
): string {
  const low = minOf(rows.map(pick));
  const high = maxOf(rows.map(pick));
  return low == null || high == null
    ? ''
    : `${range(fr(low, 1), fr(high, 1))} m`;
}

/** The Douglas words of some hours: « agitée à forte ». */
function douglasWords(
  rows: readonly Row[],
  pick: (row: Row) => number | null | undefined,
): string {
  const low = minOf(rows.map(pick));
  const high = maxOf(rows.map(pick));
  return low == null || high == null ? '' : range(douglas(low), douglas(high));
}

/**
 * The sea of a period, as the BMS writes it (K4): the sea of the wind by
 * the Douglas scale, « agitée (1,3 à 2,2 m), devenant forte (2,9 à 3,7 m)
 * l'après-midi » ; without the sea of the wind, the whole sea.
 */
function seaPhrase(rows: readonly Row[]): string | null {
  const windSea = rows.some((row) => row.hour.windSeaHs != null);
  const pick = (row: Row) => (windSea ? row.hour.windSeaHs : row.hour.hs);
  const runs = heightRuns(rows, pick, heightsApart).slice(0, 3);
  const [first, ...next] = runs;
  if (!first) return null;
  const said = (run: HeightRun) =>
    `${douglasWords(run.rows, pick)} (${metresWords(run.rows, pick)})`;
  // « devenant agitée … puis forte … »: the verb is said once.
  const evolutions = next.map(
    (run, index) =>
      `${index === 0 ? 'devenant ' : ''}${said(run)} ${timeOf(run.rows)}`,
  );
  // Steep wind sea, or a short sea (period under 6 s) from 1 m: the sea
  // that rises fast in the Mediterranean.
  const short = rows.some(
    (row) =>
      ((row.hour.windSeaSteep ?? 0) >= 2 && (row.hour.windSeaHs ?? 0) >= 0.8) ||
      (row.hour.period != null &&
        row.hour.period < 6 &&
        (row.hour.hs ?? 0) >= 1),
  );
  return `${chain(said(first), evolutions)}${short ? ', courte et creuse' : ''}`;
}

/** « d'Ouest », « de Nord-Ouest ». */
const fromWords = (deg: number): string => {
  const words = directionWords(deg);
  return /^[EO]/u.test(words) ? `d’${words}` : `de ${words}`;
};

/**
 * The swell of a period, as the BMS writes it (K5), with its length between
 * the crests (A10): « moyenne de Nord 1,4 à 1,6 m, 11 s (189 m entre les
 * crêtes, calculé), s'amortissant 0,8 à 1 m en soirée ».
 */
function swellPhrase(rows: readonly Row[]): string | null {
  // Under 0.3 m, no swell said: when it runs with the sea of the wind, the
  // wave model counts it in the sea of the wind for some hours.
  const pick = (row: Row) =>
    (row.hour.swellHs ?? 0) >= 0.3 ? row.hour.swellHs : null;
  const top = topBy(rows, pick);
  if (top?.hour.swellHs == null || top.hour.swellHs < 0.3) return null;
  const runs = heightRuns(
    rows,
    pick,
    (one, other) =>
      Math.abs(one - other) >= Math.max(0.5, 0.25 * Math.max(one, other)),
  ).slice(0, 3);
  const [first, ...next] = runs;
  if (!first) return null;
  const head = topBy(first.rows, pick) ?? top;
  const length =
    head.swellPeriod == null ? '' : `${swellLength(head.swellPeriod)} `;
  const from =
    head.hour.swellDir == null ? '' : `${fromWords(head.hour.swellDir)} `;
  const period =
    head.swellPeriod == null
      ? ''
      : `, ${fr(head.swellPeriod)} s (${crestWords(head.swellPeriod)})`;
  const evolutions: string[] = [];
  let before = first;
  let lastVerb = '';
  for (const run of next) {
    const verb = run.mean > before.mean ? 's’amplifiant' : 's’amortissant';
    evolutions.push(
      `${verb === lastVerb ? '' : `${verb} `}${metresWords(run.rows, pick)} ${timeOf(run.rows)}`,
    );
    lastVerb = verb;
    before = run;
  }
  return chain(
    `${length}${from}${metresWords(first.rows, pick)}${period}`,
    evolutions,
  );
}

/** The kind of weather of some hours. */
type Sky = 'sec' | 'averses' | 'pluie' | 'orages';

/** CAPE from which rain is said to fall in showers, J/kg. */
const SHOWER_CAPE = 100;

/**
 * The weather of some hours: showers when the rain comes and goes, or when
 * the air is unstable (CAPE of 100 J/kg or more: convective rain); rain
 * when it lasts in a stable air.
 */
function skyOf(rows: readonly Row[]): Sky {
  const rain = rows.reduce((sum, row) => sum + (row.hour.rain ?? 0), 0);
  if (rain < 0.2) return 'sec';
  if (rows.some((row) => stormy(row.hour))) return 'orages';
  const wet = rows.flatMap((row, index) =>
    (row.hour.rain ?? 0) >= 0.1 ? [index] : [],
  );
  const unstable = wet.some(
    (index) => (rows[index]?.hour.cape ?? 0) >= SHOWER_CAPE,
  );
  // Dry hours between wet ones: showers; dry hours before a rain that
  // starts, or after it stops, do not make it showers.
  const first = wet[0] ?? 0;
  const last = wet.at(-1) ?? 0;
  const broken = wet.length < last - first + 1;
  return unstable || broken ? 'averses' : 'pluie';
}

const SKY_WORDS: Readonly<Record<Sky, string>> = {
  sec: 'sec',
  averses: 'averses',
  pluie: 'pluie',
  orages: 'averses orageuses possibles',
};

/** The sky of dry hours: « ciel peu nuageux » (words of Météo-France). */
function cloudWords(rows: readonly Row[]): string | null {
  const clouds = rows
    .map((row) => row.cloud)
    .filter((one): one is number => one != null);
  if (clouds.length === 0) return null;
  const mean = clouds.reduce((sum, one) => sum + one, 0) / clouds.length;
  if (mean < 15) return 'ciel clair';
  if (mean < 40) return 'ciel peu nuageux';
  if (mean < 70) return 'ciel nuageux';
  if (mean < 90) return 'ciel très nuageux';
  return 'ciel couvert';
}

/**
 * The weather of a period, as the BMS writes it (K6): « averses en soirée,
 * pluie en fin de nuit (3,2 mm) » ; dry, the sky.
 */
function weatherPhrase(rows: readonly Row[]): string {
  const runs: Array<{ sky: Sky; rows: Row[] }> = [];
  for (const part of partsOfRows(rows)) {
    const sky = skyOf(part);
    const last = runs.at(-1);
    if (last?.sky === sky) last.rows.push(...part);
    else runs.push({ sky, rows: [...part] });
  }
  const rain = rows.reduce((sum, row) => sum + (row.hour.rain ?? 0), 0);
  const wet = runs.filter((run) => run.sky !== 'sec');
  if (wet.length === 0) {
    const sky = cloudWords(rows);
    return sky ? `sec, ${sky}` : 'sec';
  }
  const amount = rain < 10 ? fr(rain, 1) : fr(rain);
  const heavy = rain >= 10 ? 'fortes ' : '';
  if (wet.length === 1 && runs.length === 1) {
    return `${heavy}${SKY_WORDS[wet[0]?.sky ?? 'pluie']} (${amount} mm)`;
  }
  // Each wet run says when it comes; the first one, at the start of the
  // period and followed by another, needs none (« averses puis pluie à la
  // mi-journée »).
  const [first, ...next] = wet;
  if (!first) return 'sec';
  const evolutions = next.map(
    (run) => `${SKY_WORDS[run.sky]} ${timeOf(run.rows)}`,
  );
  const startsNow = first.rows[0] === rows[0];
  const head = `${heavy}${SKY_WORDS[first.sky]}${startsNow && evolutions.length > 0 ? '' : ` ${timeOf(first.rows)}`}`;
  const said =
    startsNow && evolutions.length > 0
      ? `${head} puis ${evolutions.join(' puis ')}`
      : chain(head, evolutions);
  return `${said} (${amount} mm)`;
}

/**
 * The visibility of a period (K7): from the model when it gives it, in the
 * words of the BMS ; else deduced from the rain and the air near saturation,
 * and said so.
 */
function visibilityPhrase(input: BulletinInput, rows: readonly Row[]): string {
  const seen = rows
    .map((row) => row.visibility)
    .filter((one): one is number => one != null);
  if (seen.length >= rows.length / 2) {
    const low = Math.min(...seen);
    const high = Math.max(...seen);
    const worst = rows.find((row) => row.visibility === low);
    const words = range(visibilityWords(high), visibilityWords(low));
    return worst && visibilityWords(low) !== visibilityWords(high)
      ? `${visibilityWords(high)}, ${visibilityWords(low)} ${timeOf([worst])} (${milesWords(low)})`
      : words;
  }
  const parts: string[] = [];
  const fog = rows.find(foggy);
  const skies = new Set(partsOfRows(rows).map(skyOf));
  if (skies.has('averses') || skies.has('orages')) {
    parts.push('mauvaise sous averses');
  } else if (skies.has('pluie')) {
    parts.push('moyenne à mauvaise sous la pluie');
  }
  if (fog) {
    parts.push(`brume ou brouillard possible vers ${when(input, fog.t)}`);
  }
  if (parts.length === 0) parts.push('bonne');
  return `${parts.join(', ')} (déduite)`;
}

/** The rubric names, in capitals as the BMS writes them (K2). */
const RUBRIC_NAMES: Readonly<Record<Rubric, string>> = {
  vent: 'VENT',
  rafales: 'RAFALES',
  mer: 'MER',
  houle: 'HOULE',
  courant: 'COURANT',
  plan: 'PLAN D’EAU',
  temps: 'TEMPS',
  visibilite: 'VISIBILITÉ',
  temperature: 'TEMPÉRATURE',
};

function periodLines(input: BulletinInput, rows: readonly Row[]): string[] {
  const profile = PROFILES[input.kind];
  const lines: string[] = [];
  const add = (rubric: Rubric, text: string | null) => {
    if (text) lines.push(`${RUBRIC_NAMES[rubric]} : ${text}.`);
  };
  for (const rubric of profile.rubrics) {
    if (rubric === 'vent') add(rubric, windPhrase(input, rows));
    if (rubric === 'rafales') add(rubric, gustPhrase(input, rows));
    if (rubric === 'mer') add(rubric, seaPhrase(rows));
    if (rubric === 'houle') add(rubric, swellPhrase(rows));
    if (rubric === 'courant') add(rubric, currentPhrase(input, rows));
    if (rubric === 'plan') add(rubric, chopPhrase(rows));
    if (rubric === 'temps') add(rubric, weatherPhrase(rows));
    if (rubric === 'visibilite') add(rubric, visibilityPhrase(input, rows));
    // The air and the felt temperature (C9, Corban 17/12/2026).
    if (rubric === 'temperature') add(rubric, tempsOf(rows));
  }
  return lines;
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

/** The date after a local date, `YYYY-MM-DD`. */
const nextDate = (date: string): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000)
    .toISOString()
    .slice(0, 10);

/** The date before a local date, `YYYY-MM-DD`. */
const dateBefore = (date: string): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);

/** « dim. 20 » for a local date. */
function dayLabel(input: BulletinInput, date: string): string {
  const noon = Date.parse(`${date}T12:00:00Z`) - input.data.offset * 1000;
  return `${fmtWeekday(noon, input.data.offset)} ${Number(date.slice(8))}`;
}

/** A half-day of the BMS: the day from 06:00 to 18:00, or the night. */
interface Half {
  kind: 'jour' | 'nuit';
  /** The local date of the day, or of the evening of the night. */
  date: string;
}

function halfKey(row: Row): Half {
  const kind = halfOf(row.localHour);
  return {
    kind,
    date:
      kind === 'nuit' && row.localHour < 6 ? dateBefore(row.date) : row.date,
  };
}

function halfTitle(input: BulletinInput, half: Half): string {
  return half.kind === 'jour'
    ? `journée de ${dayLabel(input, half.date)}`
    : `nuit de ${dayLabel(input, half.date)} à ${dayLabel(input, nextDate(half.date))}`;
}

/** Periods of the forecast: the half-day under way, then the next two (K1). */
const PERIODS = 3;
/** A half-day under way with fewer hours left joins the next one. */
const SHORT_HOURS = 3;

/**
 * The periods of the forecast, as the BMS cuts them (K1, Corban 20/12/2026;
 * 0–6 h, 6–12 h and 12–24 h before): « Journée de dim. 20 », « Nuit de dim.
 * 20 à lun. 21 », each with the rubrics of its water and unrolled hour by
 * hour; a day's period carries the light of the day, unless the Avis says it.
 * @param input - What the bulletin is made from.
 * @param rows - The hours.
 * @param lit - The date whose light the Avis already gives, or null.
 * @returns The periods.
 */
function periodsOf(
  input: BulletinInput,
  rows: readonly Row[],
  lit: string | null,
): Period[] {
  const halves: Array<{ half: Half; rows: Row[]; lead: Half | null }> = [];
  for (const row of rows.slice(0, 48)) {
    const half = halfKey(row);
    const last = halves.at(-1);
    if (last?.half.kind === half.kind && last.half.date === half.date) {
      last.rows.push(row);
    } else {
      halves.push({ half, rows: [row], lead: null });
    }
  }
  const [under, next] = halves;
  if (under && next && under.rows.length < SHORT_HOURS) {
    halves.splice(0, 2, {
      half: next.half,
      rows: [...under.rows, ...next.rows],
      lead: under.half,
    });
  }
  const periods: Period[] = [];
  for (const { half, rows: part, lead } of halves.slice(0, PERIODS)) {
    const first = part[0];
    const last = part.at(-1);
    if (!first || !last) continue;
    const title = halfTitle(input, half);
    const span = lead
      ? `Fin de ${lead.kind === 'jour' ? 'journée' : 'nuit'} et ${title}`
      : `${title[0]?.toUpperCase()}${title.slice(1)}`;
    const day = half.kind === 'jour' && half.date !== lit;
    const window = day ? windowOf(rows, half.date) : [];
    const top = strongest(window);
    periods.push({
      span,
      label: `${when(input, first.t)} → ${when(input, last.t + HOUR)}`,
      lines: periodLines(input, part),
      // Hour by hour (Corban, 13/12/2026; every 2 h before).
      steps: part.map((row) => stepLine(input, [row])),
      wind: windOf(input, strongest(part)),
      date: half.kind === 'jour' ? half.date : null,
      light: window.some((row) => row.hour.windKn != null)
        ? dayVerdict(
            window.map((row) => row.hour),
            input.hours,
            input.limits,
            input.course,
          ).light
        : null,
      uncertain:
        half.kind === 'jour' && top?.hour.windKn != null
          ? uncertainOf(input, half.date, top.hour.windKn)
          : null,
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
      date,
      light: verdict.light,
      reasons: verdict.reasons,
    };
  }
  return null;
}

function daysOf(
  input: BulletinInput,
  rows: readonly Row[],
  covered: ReadonlySet<string>,
): DayLine[] {
  const profile = PROFILES[input.kind];
  const today = new Date(input.now + input.data.offset * 1000)
    .toISOString()
    .slice(0, 10);
  // The days a period already tells are not told again (Concision, K1).
  const dates = [...new Set(rows.map((row) => row.date))].filter(
    (date) => date > today && !covered.has(date),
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
    // Directions in full words, as the BMS (K3).
    const from =
      top.hour.windFrom == null ? '' : `${directionWords(top.hour.windFrom)} `;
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
 * The lines of the Situation, façon BMS (K8, K10): at the ground first (the
 * centres and their evolution, the Europe maps), the region, the zone, then
 * the altitude (trough or ridge, cold drop, jet: the hemisphere maps).
 */
export const SITUATION_ORDER: readonly Scale[] = [
  'europe',
  'region',
  'zone',
  'hemisphere',
];

/** The name of each line of the Situation, in bold before it. */
export const SITUATION_NAMES: Readonly<Record<Scale, string>> = {
  europe: 'Au sol',
  region: 'Région',
  zone: 'Zone',
  hemisphere: 'En altitude',
};

/** A line of the centres at the ground, in an analysis of before 20/12 (K8). */
const AT_GROUND = /^(?:Dépression|Anticyclone|Au sol)/u;

/** Beyond this distance a centre is said without its forecast positions (K8). */
const TRACK_NEAR_KM = 1500;

/**
 * The centres of action as the BMS says them (K8): the low and the high at
 * the hour of the analysis nearest to now, placed from the place of
 * observation then triangulated (A9), how they move, and for a centre
 * within 1 500 km its positions to come, each by one known place: « À
 * 10:00, dépression 986 hPa à 300 km à l’est-nord-est de Saint-Quay (…),
 * triangulée à …, se décalant vers le sud-est en se comblant : prévue 993 hPa
 * à 16:00 au-dessus de Paris, puis 999 hPa à 22:00 à 150 km à l’est de
 * Paris, puis disparaissant. »
 * @param input - What the bulletin is made from.
 * @param tracks - The centres followed by the analysis.
 * @returns The lines, the hour on the first one.
 */
function evolutionLines(
  input: BulletinInput,
  tracks: readonly AnalysisTrack[],
): string[] {
  return tracks.flatMap((track, place) => {
    const { points, index } = headOf(track, input.now);
    const head = points[index];
    if (!head) return [];
    const low = track.type === 'D';
    const word = low ? 'dépression' : 'anticyclone';
    const at =
      place === 0 ? `À ${when(input, head.t)}, ${word}` : capital(word);
    const said = `${at} ${fr(head.hpa)} hPa ${head.ou}`;
    const after = points.slice(index + 1);
    const near =
      distKm(input.lat, input.lon, head.lat, head.lon) <= TRACK_NEAR_KM;
    const moving = track.mouvement && !track.mouvement.startsWith('quasi');
    if (!near || !moving || after.length === 0) {
      return [`${said}${track.mouvement ? `, ${track.mouvement}` : ''}.`];
    }
    // At most three positions: the next two and the last.
    const shown =
      after.length <= 3 ? after : [after[0], after[1], after.at(-1)];
    const next = shown
      .filter((point) => point != null)
      .map(
        (point) =>
          `${fr(point.hpa)} hPa à ${when(input, point.t)} ${point.lieu}`,
      )
      .join(', puis ');
    return [
      `${said}, ${track.mouvement} : ${low ? 'prévue' : 'prévu'} ${next}${track.fin ? ', puis disparaissant' : ''}.`,
    ];
  });
}

/**
 * The positions of a centre followed, and the one of the hour nearest to
 * now (the analysis is up to 12 h old).
 * @param track - The centre.
 * @param now - Epoch ms.
 * @returns Its positions with their time, and the index of now's.
 */
function headOf(
  track: AnalysisTrack,
  now: number,
): {
  points: Array<AnalysisTrack['suivi'][number] & { t: number }>;
  index: number;
} {
  const points = track.suivi.map((point) => ({
    ...point,
    t: Date.parse(`${point.valid}Z`),
  }));
  let index = 0;
  for (const [at, point] of points.entries()) {
    if (Math.abs(point.t - now) < Math.abs((points[index]?.t ?? 0) - now)) {
      index = at;
    }
  }
  return { points, index };
}

/** A centre followed is said for now within this time of its position. */
const LOW_NOW_MS = 6 * HOUR;

/**
 * The nearest low of a fresh analysis now, from the point, for the line of
 * the region (Corban, 20/12/2026): a weak gradient is said with it.
 * @param input - What the bulletin is made from.
 * @returns Its distance and rhumb bearing, or null.
 */
function lowNow(input: BulletinInput): { km: number; dir: number } | null {
  const near = input.analysis;
  const tracks = near?.version.situation?.evolution;
  if (!near || !tracks || input.now - near.at > ANALYSIS_STALE_MS) return null;
  const here = { lat: input.lat, lon: input.lon };
  let best: { km: number; dir: number } | null = null;
  for (const track of tracks) {
    if (track.type !== 'D') continue;
    const { points, index } = headOf(track, input.now);
    const head = points[index];
    if (!head || Math.abs(head.t - input.now) > LOW_NOW_MS) continue;
    const km = distKm(input.lat, input.lon, head.lat, head.lon);
    if (!best || km < best.km) {
      best = { km, dir: rhumbBearing(here, head) };
    }
  }
  return best;
}

/** « Anticyclone ». */
const capital = (word: string): string =>
  `${word[0]?.toUpperCase() ?? ''}${word.slice(1)}`;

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
  // Façon BMS (K8, K10): at the ground the centres and their evolution,
  // then the region and the zone, then the altitude; an older analysis
  // keeps its lines by scale.
  const lines: SituationLine[] = large.evolution
    ? [
        ...evolutionLines(input, large.evolution).map((text) => ({
          scale: 'europe' as const,
          text,
        })),
        ...local,
        ...[...large.altitude, ...large.hemisphere].map((text) => ({
          scale: 'hemisphere' as const,
          text,
        })),
      ]
    : [
        ...large.hemisphere.map((text) => ({
          scale: 'hemisphere' as const,
          text,
        })),
        // At the ground only the centres; the talweg and the cold drop of
        // 500 hPa go to the altitude (Corban, 20/12/2026).
        ...large.europe.map((text) => ({
          scale: AT_GROUND.test(text)
            ? ('europe' as const)
            : ('hemisphere' as const),
          text,
        })),
        ...local,
      ];
  // Read in the order of the scales; the position said once (F25).
  const ordered = SITUATION_ORDER.flatMap((scale) =>
    lines.filter((line) => line.scale === scale),
  );
  const said = positionOnce(ordered.map((line) => line.text));
  return {
    lines: ordered.map((line, at) => ({
      ...line,
      text: said[at] ?? line.text,
    })),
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
    low: lowNow(input),
  });
  const situation = situationOf(input, local.lines);
  const today = todayOf(input, rows);
  const periods = periodsOf(input, rows, today?.date ?? null);
  const covered = new Set(
    periods.flatMap((period) => (period.date ? [period.date] : [])),
  );
  return {
    kind: input.kind,
    profile: PROFILES[input.kind],
    avis,
    moreAvis: more,
    official: officialOf(input),
    today,
    periods,
    frise: friseOf(input, rows),
    days: daysOf(input, rows, covered),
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
