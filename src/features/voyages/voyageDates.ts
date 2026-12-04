import { showsUtc } from '../../lib/clockMode.ts';
import { fmtDateTime, fmtShortDate } from '../../lib/format.ts';

/**
 * A date of a cruise, « 12.06.27 », and its hour if any, « 12.06.27 · 09:00 »
 * (rule F3). The hour is typed in the phone's time; when the top bar clock
 * shows UTC, the date and the hour are given in UTC, « 12.06.27 · 07:00 UTC ».
 * @param value - `AAAA-MM-JJ`.
 * @param hour - `HH:MM`, or empty.
 * @returns The text.
 */
export function dayText(value: string, hour: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  const moment = hour ? new Date(`${value}T${hour}`) : null;
  if (moment && !Number.isNaN(moment.getTime())) {
    return `${fmtDateTime(moment)}${showsUtc() ? ' UTC' : ''}`;
  }
  return fmtShortDate(date);
}

/**
 * The dates of a cruise for its label, « Croisière du 12.06.27 au 19.06.27 »,
 * without the hours; empty while one of them is missing.
 * @param info - The cruise fields (`du`, `au`).
 * @param lake - A lake outing: « Sortie du … ».
 * @returns The text, or `''`.
 */
export function cruiseSpan(
  info: Readonly<Record<string, string>>,
  lake = false,
): string {
  const from = info.du?.trim() ?? '';
  const to = info.au?.trim() ?? '';
  if (!from || !to) return '';
  return `${lake ? 'Sortie' : 'Croisière'} du ${dayText(from, '')} au ${dayText(to, '')}`;
}
