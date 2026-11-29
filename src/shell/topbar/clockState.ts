import { batch, signal } from '@preact/signals-react';

import type { Place } from '../../features/map/shownMap.ts';
import {
  defaultMapCenter,
  shownMapCenter,
} from '../../features/map/shownMap.ts';
import { utcClock } from '../../lib/clockMode.ts';
import { pad } from '../../lib/format.ts';
import { placeTimeText } from '../../lib/placeZone.ts';
import { sunTimes } from '../../lib/sun.ts';
import { lastKnownPos, navZone, state, toast } from '../../state/index.ts';
import { store } from '../../storage/store.ts';
import { setBodyClass } from '../bodyClass.ts';

/** What the top bar clock shows since the last tick. */
interface ClockFace {
  /** Shows the zone (local) time, else UTC. */
  local: boolean;
  /** `HH:MM`. */
  time: string;
  /** Increases at every tick (re-fits the small label). */
  tick: number;
  /**
   * Shows the sunrise or the sunset instead of the current time.
   * @default undefined
   */
  sun?: 'rise' | 'set';
}

/** The clock content, computed at each tick like legacy `tickClock`. */
export const clockFace = signal<ClockFace>({
  local: false,
  time: '--:--',
  tick: 0,
});

/** Where the last choice of the clock is kept (`true` legal time). */
const CHOSEN_KEY = 'ldb.clockLocal';

/** The time chosen by a tap (`true` legal time), kept from one opening to the next. */
function chosenTime(): boolean | null {
  const kept = store.get<unknown>(CHOSEN_KEY, null);
  return typeof kept === 'boolean' ? kept : null;
}
let sunTimer: ReturnType<typeof setInterval> | undefined;

/** Sunrise and sunset shown four times each, in turn. */
const SUN_STEPS = 8;
/** How long each sun time stays on the clock. */
const SUN_STEP_MS = 2000;
/** A GPS position younger than this means the GPS is on. */
const GPS_FRESH_MS = 120_000;

/**
 * A tap switches UTC / legal time, and the choice is kept, from one opening
 * of the app to the next and whatever the water; before any choice, the
 * lakes show the legal time and the sea UTC. Every time
 * of day in the app follows it ({@link utcClock}, body class `utc-times`).
 * Also sets the body classes `zone-lac` and `zone-auto`.
 * @param now - Current time (ms).
 */
export function tickClock(now = Date.now()): void {
  if (sunTimer !== undefined) return;
  let inland = false;
  try {
    inland = navZone() === 'lac';
  } catch {
    inland = false;
  }
  // The last choice (Corban 26/11), whatever the water; before any, the
  // lakes in legal time and the sea in UTC.
  const local = chosenTime() ?? inland;
  const date = new Date(now);
  const time = clockText(date, local, sunPlace(now));
  batch(() => {
    clockFace.value = { local, time, tick: clockFace.value.tick + 1 };
    // Every time of day in the app follows the clock (UTC in red).
    utcClock.value = !local;
    setBodyClass('utc-times', !local);
    setBodyClass('zone-lac', inland);
    setBodyClass('zone-auto', !state.view.zoneSimV.value);
  });
}

/**
 * A tap on the clock switches UTC / zone time, and the clock keeps it.
 */
export function toggleClock(): void {
  // A tap during the sunrise and sunset brings the time back, nothing else.
  if (stopSun()) {
    tickClock();
    return;
  }
  store.set(CHOSEN_KEY, !clockFace.value.local);
  tickClock();
}

/**
 * `HH:MM` of the clock: the legal time of the place (Zone Time), else UTC.
 * @param date - Moment.
 * @param local - Zone Time.
 * @param place - Place of the Zone Time.
 * @returns The text.
 */
function clockText(date: Date, local: boolean, place: Place): string {
  return local
    ? placeTimeText(date, place.lat, place.lon)
    : `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

/**
 * Where the clock's Zone Time and the sun times are computed: the GPS position when it is on, else the
 * centre of the map last shown, else the last known position, else where the
 * map opens.
 * @param now - Current time (ms).
 * @returns The place.
 */
export function sunPlace(now = Date.now()): Place {
  const live = state.view.myPos.value;
  if (live && now - live.t < GPS_FRESH_MS) return live;
  const fix = state.view.lastFix.value;
  if (fix?.at && now - Date.parse(fix.at) < GPS_FRESH_MS) return fix;
  return (
    shownMapCenter() ?? lastKnownPos() ?? defaultMapCenter(navZone() === 'lac')
  );
}

/**
 * A long press on the clock shows today's sunrise and sunset in turn, four
 * times each, 2 s at a time (16 s), always in the legal time of the place,
 * then the time again.
 * @param now - Current time (ms).
 */
export function showSunTimes(now = Date.now()): void {
  stopSun();
  const place = sunPlace(now);
  const times = sunTimes(now, place.lat, place.lon);
  if (!times) {
    toast("Pas de lever ni de coucher du soleil aujourd'hui");
    return;
  }
  // Sunrise and sunset in the legal time of the place, even when the clock
  // shows UTC.
  const local = true;
  const text = (at: number) => clockText(new Date(at), local, place);
  let step = 0;
  const show = () => {
    if (step >= SUN_STEPS) {
      stopSun();
      tickClock();
      return;
    }
    const sun = step % 2 === 0 ? 'rise' : 'set';
    step += 1;
    clockFace.value = {
      local,
      time: text(times[sun]),
      tick: clockFace.value.tick + 1,
      sun,
    };
  };
  show();
  sunTimer = setInterval(show, SUN_STEP_MS);
}

/**
 * Back to the time when another screen opens.
 */
export function endSunTimes(): void {
  if (stopSun()) tickClock();
}

/**
 * Stop showing the sun times.
 * @returns They were shown.
 */
function stopSun(): boolean {
  if (sunTimer === undefined) return false;
  clearInterval(sunTimer);
  sunTimer = undefined;
  return true;
}
