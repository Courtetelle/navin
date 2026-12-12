/**
 * Times of day as NavIn writes them: `14:30`, `14:30:05`, `14h30`, each
 * maybe followed by « UTC », and the hours in words followed by « UTC »,
 * `14 h UTC`, `14 h 30 UTC` (without « UTC » they read like durations,
 * `1 h 05`, and are left alone).
 */
const TIME =
  /(?<![\p{L}\p{N}:.,/'])(?:[01]?\d|2[0-3])(?::[0-5]\d(?::[0-5]\d)?|h[0-5]\d)(?: ?UTC\b|(?![\p{L}\p{N}:]))|(?<![\p{L}\p{N}:.,/'])(?:[01]?\d|2[0-3]) h(?: [0-5]\d)? UTC\b/gu;

/** A text that may hold a time (a quick test before the full search). */
const MAYBE = /\d[:h ]\d|\d h /u;

/**
 * Where the times of day are in a text.
 * @param text - Any text shown.
 * @returns Start and end offsets of each time.
 */
export function timeSpans(text: string): Array<[start: number, end: number]> {
  if (!MAYBE.test(text)) return [];
  const spans: Array<[number, number]> = [];
  for (const match of text.matchAll(TIME)) {
    spans.push([match.index, match.index + match[0].length]);
  }
  return spans;
}

/**
 * A time written in UTC: the hour with « UTC » after it, `00 UTC` (a run),
 * `12:00 UTC`, `14h30 UTC`, `14 h UTC`, `14 h 30 UTC`. Rule F23 of
 * docs/STYLE.md (Corban, 12/12/2026): the hour and « UTC » are always red,
 * whatever the clock shows.
 */
const UTC_TIME =
  /(?<![\p{L}\p{N}:.,/'])(?:[01]?\d|2[0-3])(?::[0-5]\d(?::[0-5]\d)?|h[0-5]\d| h(?: [0-5]\d)?)? ?UTC\b/gu;

/**
 * Where the times written in UTC are in a text.
 * @param text - Any text shown.
 * @returns Start and end offsets of each time, « UTC » included.
 */
export function utcSpans(text: string): Array<[start: number, end: number]> {
  if (!text.includes('UTC')) return [];
  const spans: Array<[number, number]> = [];
  for (const match of text.matchAll(UTC_TIME)) {
    spans.push([match.index, match.index + match[0].length]);
  }
  return spans;
}

/**
 * The times to paint red: those written in UTC, and every time of day
 * while the clock shows UTC.
 * @param text - Any text shown.
 * @param allTimes - The clock shows UTC.
 * @returns Start and end offsets, in order, without overlap.
 */
export function redSpans(
  text: string,
  allTimes: boolean,
): Array<[start: number, end: number]> {
  const spans = allTimes
    ? [...timeSpans(text), ...utcSpans(text)]
    : utcSpans(text);
  spans.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [from, to] of spans) {
    const last = merged.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return merged;
}
