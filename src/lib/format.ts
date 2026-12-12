import { shownParts, utcClock } from './clockMode.ts';

/**
 * Left-pad with zeros (legacy `pad`).
 * @param value - Value to pad.
 * @param length - Target length.
 * @returns The padded string.
 */
export function pad(value: unknown, length = 2): string {
  return String(value).padStart(length, '0');
}

/**
 * Parse a number written with a comma or a dot (legacy `num`).
 * @param value - Number or text.
 * @returns The number, or `null` when empty or not finite.
 */
export function num(value: unknown): number | null {
  if (value == null || value === '') return null;
  const parsed = Number(stringOf(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Format a number with a decimal comma (legacy `fr`).
 * @param value - Number to format.
 * @param decimals - Number of decimals.
 * @returns The French formatted number, or `–` when absent.
 */
export function fr(value: number | null | undefined, decimals = 1): string {
  return value == null ? '–' : value.toFixed(decimals).replace('.', ',');
}

/**
 * Replace the decimal dot by a comma (legacy `frN`).
 * @param value - Any value.
 * @returns The text with a comma.
 */
export function frN(value: unknown): string {
  return String(value).replace('.', ',');
}

/**
 * Time `HH:MM` on screen (legacy `fmtTime`): the phone's time, or UTC when
 * the top bar clock shows UTC (then red on screen).
 * @param date - Date to format.
 * @param bare - Without « UTC » (a range, a column whose head says it).
 * @returns The time.
 */
export function fmtTime(date: Date, bare = false): string {
  const shown = shownParts(date);
  return utcAfter(`${pad(shown.hours)}:${pad(shown.minutes)}`, bare);
}

/**
 * « UTC » after a time when the clock shows UTC: every hour shown in UTC says
 * so, the hour and « UTC » in red (rule F23 of docs/STYLE.md, Corban
 * 12/12/2026). `bare` leaves it out where one « UTC » already says it: the
 * end of a range « 14:00–17:00 UTC », the head of a column of hours.
 * @param time - The time as shown.
 * @param bare - Without « UTC ».
 * @returns The time.
 */
function utcAfter(time: string, bare: boolean): string {
  return utcClock.value && !bare ? `${time} UTC` : time;
}

/**
 * The phone's time `HH:MM`, whatever the clock shows (files whose columns say
 * which time they hold).
 * @param date - Date to format.
 * @returns The local time.
 */
export function fmtLocalTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Time `HH:MM` for a text read away from the screen (shared, printed): with
 * « UTC » when the clock shows UTC, since the red is lost there.
 * @param date - Date to format.
 * @returns The time.
 */
export function fmtTimeShared(date: Date): string {
  return fmtTime(date);
}

/**
 * UTC time `HH:MM UTC` (legacy `fmtUtc`).
 * @param date - Date to format.
 * @returns The UTC time with its suffix.
 */
export function fmtUtc(date: Date): string {
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

/**
 * Local and UTC time `HH:MM (HH:MM UTC)` (legacy `fmtTime2`); UTC alone when
 * the clock shows UTC.
 * @param date - Date to format.
 * @returns Both times.
 */
export function fmtTime2(date: Date): string {
  if (utcClock.value) return fmtUtc(date);
  return `${fmtTime(date)} (${fmtUtc(date)})`;
}

/**
 * Duration `H h MM` (legacy `fmtDur`).
 * @param milliseconds - Duration (negative counts as zero).
 * @returns The duration in hours and minutes.
 */
export function fmtDur(milliseconds: number): string {
  const minutes = Math.max(0, Math.round(milliseconds / 60000));
  return `${Math.floor(minutes / 60)} h ${pad(minutes % 60)}`;
}

/**
 * Date `jj.mm.aa`, e.g. `15.07.26`: the one form of a date in NavIn
 * (docs/STYLE.md, rule F3).
 * @param date - Date to format.
 * @returns The date.
 */
export function fmtShortDate(date: Date): string {
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${pad(date.getFullYear() % 100)}`;
}

/**
 * Date and time `jj.mm.aa · hh:mm`, e.g. `15.07.26 · 10:05`, both in UTC when
 * the clock shows UTC (the day may differ from the phone's near midnight)
 * (rule F3).
 * @param date - Date.
 * @param bare - Without « UTC » (a range, a column whose head says it).
 * @returns The date and time.
 */
export function fmtDateTime(date: Date, bare = false): string {
  const shown = shownParts(date);
  return utcAfter(
    `${pad(shown.day)}.${pad(shown.month)}.${pad(shown.year % 100)} · ${pad(shown.hours)}:${pad(shown.minutes)}`,
    bare,
  );
}

const WEEKDAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

/**
 * A moment as shown at a place: the place's local time (its offset), or the
 * phone's time without an offset; UTC when the clock shows UTC.
 * @param t - Epoch ms.
 * @param offset - Offset of the place's local time (s); none: the phone's.
 * @returns Its parts.
 */
function placeParts(t: number, offset?: number) {
  if (offset === undefined) return shownParts(new Date(t));
  const local = new Date(t + (utcClock.value ? 0 : offset) * 1000);
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth() + 1,
    day: local.getUTCDate(),
    hours: local.getUTCHours(),
    minutes: local.getUTCMinutes(),
    seconds: local.getUTCSeconds(),
  };
}

/**
 * The hour of a forecast, `hh:mm`, e.g. `14:00` (rule F3).
 * @param t - Epoch ms.
 * @param offset - Offset of the place's local time (s); none: the phone's.
 * @param bare - Without « UTC » (a range, a column whose head says it).
 * @returns The hour.
 */
export function fmtHourAt(t: number, offset?: number, bare = false): string {
  const shown = placeParts(t, offset);
  return utcAfter(`${pad(shown.hours)}:${pad(shown.minutes)}`, bare);
}

/**
 * The day of a forecast in words, e.g. `sam.` (rule F3).
 * @param t - Epoch ms.
 * @param offset - Offset of the place's local time (s); none: the phone's.
 * @returns The day.
 */
export function fmtWeekday(t: number, offset?: number): string {
  const shown = placeParts(t, offset);
  const weekday = new Date(
    Date.UTC(shown.year, shown.month - 1, shown.day),
  ).getUTCDay();
  return WEEKDAYS[weekday] ?? '';
}

/**
 * A time of a forecast or of a weather warning (rule F3, Corban 4/12/2026):
 * `14:00` today, `dem. 14:00`, `hier 14:00`, `sam. 14:00` within the week,
 * else `12.12.26 · 14:00`; at the place's local time, or in UTC when the clock
 * shows UTC.
 * @param t - Epoch ms.
 * @param now - Epoch ms.
 * @param offset - Offset of the place's local time (s); none: the phone's.
 * @param bare - Without « UTC » (a range, a column whose head says it).
 * @returns The words.
 */
export function fmtWhen(
  t: number,
  now: number,
  offset?: number,
  bare = false,
): string {
  return utcAfter(whenWords(t, now, offset), bare);
}

/**
 * {@link fmtWhen} without « UTC ».
 * @param t - Epoch ms.
 * @param now - Epoch ms.
 * @param offset - Offset of the place's local time (s).
 * @returns The words.
 */
function whenWords(t: number, now: number, offset?: number): string {
  const at = placeParts(t, offset);
  const today = placeParts(now, offset);
  const dayIndex = (parts: typeof at) =>
    Date.UTC(parts.year, parts.month - 1, parts.day) / 86_400_000;
  const shift = dayIndex(at) - dayIndex(today);
  const hour = `${pad(at.hours)}:${pad(at.minutes)}`;
  if (shift === 0) return hour;
  if (shift === 1) return `dem. ${hour}`;
  if (shift === -1) return `hier ${hour}`;
  if (shift > 1 && shift < 7) return `${fmtWeekday(t, offset)} ${hour}`;
  return `${pad(at.day)}.${pad(at.month)}.${pad(at.year % 100)} · ${hour}`;
}

/**
 * Local day key `YYYY-MM-DD` (legacy `dayKey`).
 * @param date - Date.
 * @returns The day key.
 */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Noon of a day key (legacy `keyToDate`).
 * @param key - `YYYY-MM-DD`.
 * @returns The local date at 12:00.
 */
export function keyToDate(key: string): Date {
  const [year = 0, month = 1, day = 1] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

/**
 * Value of a `datetime-local` input (legacy `toLocalInput`), in UTC when the
 * clock shows UTC; read it back with {@link fromLocalInput}.
 * @param date - Date.
 * @returns `YYYY-MM-DDTHH:MM`.
 */
export function toLocalInput(date: Date): string {
  const shown = shownParts(date);
  return `${shown.year}-${pad(shown.month)}-${pad(shown.day)}T${pad(shown.hours)}:${pad(shown.minutes)}`;
}

/**
 * Value of a `datetime-local` input in the phone's time, whatever the clock
 * shows (a value kept as typed in the phone's time).
 * @param date - Date.
 * @returns `YYYY-MM-DDTHH:MM`.
 */
export function toPhoneInput(date: Date): string {
  return `${dayKey(date)}T${fmtLocalTime(date)}`;
}

/**
 * The moment of a `datetime-local` value written by {@link toLocalInput}:
 * UTC when the clock shows UTC, else the phone's time.
 * @param value - `YYYY-MM-DDTHH:MM`.
 * @returns Milliseconds, `NaN` when empty or invalid.
 */
export function fromLocalInput(value: string): number {
  if (!value) return Number.NaN;
  return utcClock.value
    ? Date.parse(`${value.length === 16 ? `${value}:00` : value}Z`)
    : new Date(value).getTime();
}

/**
 * `HH:MM:SS` on screen (legacy `hms`): the phone's time, or UTC when the
 * clock shows UTC.
 * @param date - Date.
 * @param bare - Without « UTC » (a range, a column whose head says it).
 * @returns The time with seconds.
 */
export function hms(date: Date, bare = false): string {
  const shown = shownParts(date);
  return utcAfter(
    `${pad(shown.hours)}:${pad(shown.minutes)}:${pad(shown.seconds)}`,
    bare,
  );
}

/**
 * `HH:MM:SS UTC` (legacy `hmsUtc`).
 * @param date - Date.
 * @returns The UTC time with seconds.
 */
export function hmsUtc(date: Date): string {
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`;
}

/**
 * Local and UTC times with seconds `HH:MM:SS · HH:MM:SS UTC` (legacy
 * `bothTimes`); UTC alone when the clock shows UTC.
 * @param iso - ISO time.
 * @returns Both times.
 */
export function bothTimes(iso: string): string {
  const date = new Date(iso);
  if (utcClock.value) return hmsUtc(date);
  return `${hms(date)} · ${hmsUtc(date)}`;
}

/**
 * Time of an event of a log (SOS, man overboard), with seconds: local on a
 * lake, local and UTC at sea, UTC alone (« UTC » written) when the clock
 * shows UTC.
 * @param iso - ISO time.
 * @param lake - The log was kept on a lake.
 * @returns The time(s).
 */
export function logTimes(iso: string, lake: boolean): string {
  if (utcClock.value) return hmsUtc(new Date(iso));
  return lake ? hms(new Date(iso)) : bothTimes(iso);
}

/**
 * A unique id: base-36 time + 5 random characters (legacy `uid`).
 * @returns The id.
 */
export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/**
 * Text of a loose stored value, `''` when falsy (legacy `String(value || '')`).
 * Stored sheet values are strings; other values are converted as legacy did.
 * @param value - Stored value.
 * @returns The text.
 */
export function textOf(value: unknown): string {
  return value ? stringOf(value) : '';
}

/**
 * `String(value)` for JSON data: strings as-is, arrays joined by commas (empty
 * for null items), objects as `[object Object]`, other values converted.
 * @param value - Stored value.
 * @returns The text.
 */
export function stringOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    let out = '';
    for (let position = 0; position < value.length; position++) {
      const item: unknown = value[position];
      if (position) out += ',';
      if (item != null) out += stringOf(item);
    }
    return out;
  }
  if (typeof value === 'object' && value !== null) return '[object Object]';
  if (typeof value === 'function') return '[function]';
  return String(value);
}
