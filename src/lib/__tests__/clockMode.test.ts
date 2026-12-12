import { afterEach, expect, test } from 'vitest';

import { dayText } from '../../features/voyages/voyageDates.ts';
import { whenLocal } from '../../model/zoneBulletin.ts';
import { shownOffset, utcClock, utcMark } from '../clockMode.ts';
import {
  bothTimes,
  fmtDateTime,
  fmtLocalTime,
  fmtTime2,
  fmtTime,
  fmtTimeShared,
  fromLocalInput,
  hms,
  logTimes,
  toLocalInput,
  toPhoneInput,
} from '../format.ts';
import { redSpans, timeSpans, utcSpans } from '../timeMatches.ts';

// Zurich in summer is UTC+2 (vitest runs in Europe/Zurich).
const SUMMER = new Date('2026-07-15T08:05:09Z');
// 00:30 in Zurich is still the day before in UTC.
const AFTER_MIDNIGHT = new Date('2026-07-15T22:30:00Z');

afterEach(() => {
  utcClock.value = false;
});

test('the phone time while the clock shows the zone time', () => {
  expect([
    fmtTime(SUMMER),
    fmtTime2(SUMMER),
    hms(SUMMER),
    bothTimes(SUMMER.toISOString()),
    fmtDateTime(AFTER_MIDNIGHT),
    fmtTimeShared(SUMMER),
    toLocalInput(SUMMER),
    utcMark(),
    shownOffset(7200),
  ]).toStrictEqual([
    '10:05',
    '10:05 (08:05 UTC)',
    '10:05:09',
    '10:05:09 · 08:05:09 UTC',
    '16.07.26 · 00:30',
    '10:05',
    '2026-07-15T10:05',
    '',
    7200,
  ]);
  expect(fromLocalInput('2026-07-15T10:05')).toBe(
    Date.parse('2026-07-15T08:05:00Z'),
  );
});

test('every time in UTC while the clock shows UTC', () => {
  utcClock.value = true;
  expect([
    fmtTime(SUMMER),
    fmtTime2(SUMMER),
    hms(SUMMER),
    bothTimes(SUMMER.toISOString()),
    fmtDateTime(AFTER_MIDNIGHT),
    fmtTimeShared(SUMMER),
    toLocalInput(SUMMER),
    utcMark(),
    shownOffset(7200),
  ]).toStrictEqual([
    // Every hour shown in UTC says so (rule F23, Corban 12/12/2026).
    '08:05 UTC',
    '08:05 UTC',
    '08:05:09 UTC',
    '08:05:09 UTC',
    '15.07.26 · 22:30 UTC',
    '08:05 UTC',
    '2026-07-15T08:05',
    ' UTC',
    0,
  ]);
  // Typed in UTC, read back in UTC; files keep the phone's time.
  expect(fromLocalInput('2026-07-15T08:05')).toBe(
    Date.parse('2026-07-15T08:05:00Z'),
  );
  expect(fromLocalInput('')).toBeNaN();
  expect(fmtLocalTime(SUMMER)).toBe('10:05');
  expect(toPhoneInput(SUMMER)).toBe('2026-07-15T10:05');
});

test('the logs of SOS and man overboard say UTC when the clock does', () => {
  const iso = SUMMER.toISOString();
  expect([logTimes(iso, true), logTimes(iso, false)]).toStrictEqual([
    '10:05:09',
    '10:05:09 · 08:05:09 UTC',
  ]);
  utcClock.value = true;
  expect([logTimes(iso, true), logTimes(iso, false)]).toStrictEqual([
    '08:05:09 UTC',
    '08:05:09 UTC',
  ]);
});

test('the hours of a cruise and of a bulletin follow the clock', () => {
  expect(dayText('2027-06-12', '09:00')).toBe('12.06.27 · 09:00');
  expect(dayText('2027-06-12', '')).toBe('12.06.27');
  const now = Date.parse('2027-06-12T06:00:00Z');
  const at = Date.parse('2027-06-12T12:00:00Z');
  expect(whenLocal(at, now, 7200)).toBe('14:00');
  expect(whenLocal(at + 86_400_000, now, 7200)).toBe('dem. 14:00');
  expect(whenLocal(at + 2 * 86_400_000, now, 7200)).toBe('lun. 14:00');
  expect(whenLocal(at - 86_400_000, now, 7200)).toBe('hier 14:00');
  expect(whenLocal(at + 9 * 86_400_000, now, 7200)).toBe('21.06.27 · 14:00');
  utcClock.value = true;
  expect(dayText('2027-06-12', '09:00')).toBe('12.06.27 · 07:00 UTC');
  // A departure at 00:30 is still the day before in UTC.
  expect(dayText('2027-06-12', '00:30')).toBe('11.06.27 · 22:30 UTC');
  // Without an hour, the day as typed.
  expect(dayText('2027-06-12', '')).toBe('12.06.27');
  expect(whenLocal(at, now, 7200)).toBe('12:00 UTC');
  expect(whenLocal(at, now, 7200, false)).toBe('12:00');
  // 23:30 in UTC is still today, though 01:30 tomorrow at the place.
  expect(whenLocal(Date.parse('2027-06-12T23:30:00Z'), now, 7200)).toBe(
    '23:30 UTC',
  );
});

function found(text: string): string[] {
  return timeSpans(text).map(([from, to]) => text.slice(from, to));
}

test('the times of day found in a text, never the durations', () => {
  expect(found('Départ 14:30 → 16:05:09, arrivée 9h05')).toStrictEqual([
    '14:30',
    '16:05:09',
    '9h05',
  ]);
  expect(found('vers 14 h UTC, puis sam. 23, 9 h 30 UTC')).toStrictEqual([
    '14 h UTC',
    '9 h 30 UTC',
  ]);
  expect(found('08:05 UTC et 08:05UTC')).toStrictEqual([
    '08:05 UTC',
    '08:05UTC',
  ]);
  expect(
    found(
      'durée 1 h 05, sur 6 h, échelle 1:25000, 46°27,609, 3:5, 24:00, v12:30, 12:3',
    ),
  ).toStrictEqual([]);
});

function utc(text: string): string[] {
  return utcSpans(text).map(([from, to]) => text.slice(from, to));
}

test('the times written in UTC, red whatever the clock shows (F23)', () => {
  expect(utc('IFS 12/12 00 UTC, ICON 06 UTC')).toStrictEqual([
    '00 UTC',
    '06 UTC',
  ]);
  expect(utc('METAR 14:20 UTC · vers 9 h 30 UTC, 14h30 UTC')).toStrictEqual([
    '14:20 UTC',
    '9 h 30 UTC',
    '14h30 UTC',
  ]);
  expect(utc('Heure légale UTC+1, run de 2026, 14:30 sans zone')).toStrictEqual(
    [],
  );
});

test('the clock in UTC paints every time, the UTC ones once', () => {
  const text = 'Départ 14:30, run 12/12 00 UTC, METAR 09:20 UTC';
  const red = (all: boolean) =>
    redSpans(text, all).map(([from, to]) => text.slice(from, to));
  expect(red(false)).toStrictEqual(['00 UTC', '09:20 UTC']);
  expect(red(true)).toStrictEqual(['14:30', '00 UTC', '09:20 UTC']);
});
