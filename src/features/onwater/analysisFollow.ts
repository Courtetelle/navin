import type { AnalysisPoint } from '../../model/analysis.ts';
import {
  FOLLOW_EVERY_MS,
  dispatchAnalysis,
  pointInputs,
  readIndex,
  shouldFollowBoat,
} from '../../model/analysis.ts';

import { githubKey } from './githubKey.ts';

const ASKED_KEY = 'navin-analyse-asked';
/** The key, in the same list, of the last ask for the boat. */
const BOAT_KEY = 'boat';

/**
 * A value of the browser's storage, or nothing in a private window.
 * @param key - Its key.
 * @returns The value, or ''.
 */
export function readKey(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

/**
 * Keep a value in the browser's storage; nothing kept in a private window.
 * @param key - Its key.
 * @param value - The value; '' removes it.
 */
export function writeKey(key: string, value: string): void {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Private window: the choice is not kept, NavIn still works.
  }
}

function askedList(): Record<string, number> {
  try {
    return JSON.parse(readKey(ASKED_KEY) || '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

const placeKey = (point: { lat: number; lon: number }): string =>
  `${point.lat.toFixed(2)},${point.lon.toFixed(2)}`;

/**
 * When NavIn last asked for an analysis of a point, to 0,01°.
 * @param point - The point.
 * @returns The time (ms), or 0.
 */
export function askedAt(point: { lat: number; lon: number }): number {
  return askedList()[placeKey(point)] ?? 0;
}

/**
 * NavIn asked for an analysis of a point (and of the boat, when it is the
 * GPS position).
 * @param point - The point.
 * @param at - When (ms).
 */
export function markAsked(point: AnalysisPoint, at: number): void {
  const all = askedList();
  all[placeKey(point)] = at;
  if (point.kind === 'gps') all[BOAT_KEY] = at;
  writeKey(ASKED_KEY, JSON.stringify(all));
}

/** The look under way, if any: one at a time. */
let looking: Promise<void> | null = null;

/**
 * Ask by itself, the page closed, for an analysis around the boat when the
 * forecasts follow the GPS and none is recent within reach.
 * @param base - Base URL of the app.
 * @returns When done.
 */
export function checkBoatAnalysis(base: string): Promise<void> {
  looking ??= lookForBoat(base).finally(() => {
    looking = null;
  });
  return looking;
}

async function lookForBoat(base: string): Promise<void> {
  if (!navigator.onLine) return;
  const key = githubKey();
  if (!key) return;
  // Loaded when needed: the boot of NavIn stays light.
  const { scalePoint } = await import('./pointSea.ts');
  const point = scalePoint(null);
  if (point.kind !== 'gps') return;
  const index = await readIndex(base);
  if (!index) return;
  const now = Date.now();
  const ask = shouldFollowBoat({
    point,
    index,
    askedHere: askedAt(point),
    askedBoat: askedList()[BOAT_KEY] ?? 0,
    now,
  });
  if (!ask) return;
  const error = await dispatchAnalysis(key, pointInputs(point));
  if (!error) markAsked(point, now);
}

/**
 * Follow the boat: every quarter of an hour, and at each return to NavIn,
 * see whether the analysis of its position should be asked (Corban
 * 2/12/2026). The workflow then makes it again at each new run, for the
 * last position only.
 */
export function followBoatAnalysis(): void {
  const base = import.meta.env.BASE_URL;
  const check = () => {
    void checkBoatAnalysis(base).catch(() => undefined);
  };
  setTimeout(check, 60_000);
  setInterval(check, FOLLOW_EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
}
