/*
 * The words of the official marine bulletins of Météo-France (BMS côte),
 * that the Prévision of NavIn follows since Corban asked, on 20/12/2026, to
 * write « au plus près des BMS » (rule K of docs/METEO.md). Each word comes
 * from the « Guide marine » of Météo-France (October 2022): directions in
 * full words, « fraîchissant », « mollissant », « virant » (veering, clockwise),
 * « revenant » (backing), the swell « courte » under 8 s, « moyenne » from 8 to
 * 12 s, « longue » over 12 s (p. 29), the visibility « bonne » from 5 nautical
 * miles, « moyenne » from 2 to 5, « mauvaise » from 0.5 to 2, « très
 * mauvaise » under 0.5 (p. 30). The parts of a day and of a night are those
 * the BMS writes (« le matin », « en fin de matinée », « en soirée », « en
 * deuxième partie de nuit »…).
 */

/** The sixteen directions, in full words, from the north clockwise. */
const DIRECTIONS = [
  'Nord',
  'Nord-Nord-Est',
  'Nord-Est',
  'Est-Nord-Est',
  'Est',
  'Est-Sud-Est',
  'Sud-Est',
  'Sud-Sud-Est',
  'Sud',
  'Sud-Sud-Ouest',
  'Sud-Ouest',
  'Ouest-Sud-Ouest',
  'Ouest',
  'Ouest-Nord-Ouest',
  'Nord-Ouest',
  'Nord-Nord-Ouest',
] as const;

/**
 * A direction in full words, as the BMS writes it: `Nord-Nord-Ouest`.
 * @param degrees - Where the wind or the swell comes from, degrees.
 * @returns The words.
 */
export function directionWords(degrees: number): string {
  const index = Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16;
  return DIRECTIONS[index] ?? 'Nord';
}

/**
 * The signed turn from one direction to another, -180 to 180 (positive:
 * clockwise).
 * @param from - The first direction, degrees.
 * @param to - The second, degrees.
 * @returns The turn, degrees.
 */
export function turnOf(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

/**
 * The mean of some directions, weighted by their strength.
 * @param list - The directions and their weights.
 * @returns The mean direction, degrees, or null without any.
 */
export function meanDirection(
  list: ReadonlyArray<{ deg: number; weight: number }>,
): number | null {
  let x = 0;
  let y = 0;
  for (const { deg, weight } of list) {
    x += Math.sin((deg * Math.PI) / 180) * weight;
    y += Math.cos((deg * Math.PI) / 180) * weight;
  }
  if (Math.hypot(x, y) < 1e-9) return null;
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

/** The parts of a direction's name: 1 for « Nord », 3 for « Nord-Nord-Ouest ». */
const parts = (name: string): number => name.split('-').length;

/**
 * The directions of a time, as the BMS says them: one name when they stay
 * within one sector, else the two ends, the simpler name first as in the
 * BMS (« Nord à Nord-Ouest », « Sud à Sud-Ouest », « Ouest à Nord-Ouest »),
 * clockwise between names alike (« Sud-Ouest à Ouest-Sud-Ouest »).
 * @param list - The directions, degrees, in time order.
 * @returns The words, or null without any.
 */
export function directionSpan(list: readonly number[]): string | null {
  const [first] = list;
  if (first == null) return null;
  // The turns from the first one, both ways.
  let low = 0;
  let high = 0;
  for (const deg of list) {
    const turn = turnOf(first, deg);
    low = Math.min(low, turn);
    high = Math.max(high, turn);
  }
  const from = directionWords(first + low);
  const to = directionWords(first + high);
  if (from === to) return from;
  return parts(to) < parts(from) ? `${to} à ${from}` : `${from} à ${to}`;
}

/**
 * The word of a change of direction (Guide marine, p. 13 and 14).
 * @param turn - The signed turn, degrees (positive: clockwise).
 * @returns « virant » (clockwise) or « revenant » (anticlockwise).
 */
export function turnWord(turn: number): 'virant' | 'revenant' {
  return turn > 0 ? 'virant' : 'revenant';
}

/** A part of a day or of a night: from its first local hour to the next. */
export interface DayPart {
  /** First local hour, 0–23. */
  from: number;
  /** The words of the BMS: « en fin de matinée ». */
  words: string;
}

/**
 * The parts of a half-day, as the BMS names them, by their first local hour:
 * the day from 06:00 to 18:00, the night from 18:00 to 06:00.
 */
export const DAY_PARTS: readonly DayPart[] = [
  { from: 6, words: 'le matin' },
  { from: 10, words: 'en fin de matinée' },
  { from: 12, words: 'à la mi-journée' },
  { from: 14, words: 'l’après-midi' },
  { from: 17, words: 'en fin d’après-midi' },
  { from: 18, words: 'en soirée' },
  { from: 21, words: 'en première partie de nuit' },
  { from: 0, words: 'en deuxième partie de nuit' },
  { from: 4, words: 'en fin de nuit' },
];

/**
 * The part of a half-day of a local hour.
 * @param localHour - The local hour, 0–23.
 * @returns Its index in {@link DAY_PARTS}.
 */
export function partOf(localHour: number): number {
  // In the order of the clock, the night after midnight first.
  const order = [7, 8, 0, 1, 2, 3, 4, 5, 6] as const;
  let found = 0;
  for (const index of order) {
    const part = DAY_PARTS[index];
    if (part && localHour >= part.from) found = index;
  }
  return found;
}

/**
 * The words of the part of a half-day of a local hour: « en soirée ».
 * @param localHour - The local hour, 0–23.
 * @returns The words.
 */
export function partWords(localHour: number): string {
  return DAY_PARTS[partOf(localHour)]?.words ?? '';
}

/**
 * The half-day of a local hour (the BMS speaks of « la journée » and of « la
 * nuit »).
 * @param localHour - The local hour, 0–23.
 * @returns `jour` from 06:00 to 18:00, else `nuit`.
 */
export function halfOf(localHour: number): 'jour' | 'nuit' {
  return localHour >= 6 && localHour < 18 ? 'jour' : 'nuit';
}

/**
 * The swell by its period (Guide marine, p. 29).
 * @param period - The period, seconds.
 * @returns « courte » under 8 s, « moyenne » from 8 to 12 s, « longue » over.
 */
export function swellLength(period: number): 'courte' | 'moyenne' | 'longue' {
  if (period < 8) return 'courte';
  return period <= 12 ? 'moyenne' : 'longue';
}

/** A nautical mile, metres. */
const MILE_M = 1852;

/**
 * The visibility in the words of the BMS (Guide marine, p. 30).
 * @param metres - The visibility, metres.
 * @returns « bonne » from 5 miles, « moyenne » from 2, « mauvaise » from 0.5,
 * else « très mauvaise ».
 */
export function visibilityWords(metres: number): string {
  const miles = metres / MILE_M;
  if (miles >= 5) return 'bonne';
  if (miles >= 2) return 'moyenne';
  if (miles >= 0.5) return 'mauvaise';
  return 'très mauvaise';
}

/**
 * The visibility in nautical miles, as the observations of the BMS say it:
 * `7 milles`, `0,5 mille`.
 * @param metres - The visibility, metres.
 * @returns The words.
 */
export function milesWords(metres: number): string {
  const miles = metres / MILE_M;
  const shown = miles >= 2 ? Math.round(miles) : Math.round(miles * 10) / 10;
  return `${String(shown).replace('.', ',')} ${shown >= 2 ? 'milles' : 'mille'}`;
}
