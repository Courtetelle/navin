import { distKm } from '../../lib/geo.ts';
import { state } from '../../state/index.ts';
import { store } from '../../storage/store.ts';

import type { WindPoint } from './stationHistory.ts';
import type { WindReading } from './windTypes.ts';

/** The address of the relay, empty without one. */
export function relayAddress(): string {
  const saved = state.preferences.settings.peek().windAlert?.relayUrl;
  return typeof saved === 'string' ? saved.replace(/\/$/u, '') : '';
}

/** A name of this device for the relay, made once. */
function deviceId(): string {
  let id = store.get<string>('ldb.deviceId', '');
  if (!id) {
    id = Math.random().toString(36).slice(2, 10);
    store.set('ldb.deviceId', id);
  }
  return id;
}

/** One reading as the relay keeps it: `net:id`, time, mean, gusts, direction. */
interface RelayReading {
  k: string;
  t: number;
  a: number;
  g: number | null;
  d: number | null;
}

/**
 * What was read waits here and leaves this often: one write on the relay
 * each time, whose free plan allows 1 000 a day (Corban, 1/12/2026).
 */
export const RELAY_SEND_MS = 30 * 60_000;
/** The points unchanged are sent again this often (a week forgets them). */
const POINTS_AGAIN_MS = 12 * 3_600_000;
/** A point moved less than this has not moved (the relay merges 10 km). */
const POINTS_SAME_KM = 5;
/** The relay keeps one reading per station every 9 minutes. */
const STEP_MS = 9 * 60_000;
/** The relay takes 2 000 readings a request. */
const READINGS_MOST = 2000;
/** The points last sent, and when. */
const POINTS_KEY = 'ldb.relayPointsSent';

/** When what was read last left (kept across launches). */
const SENT_KEY = 'ldb.relayReadingsAt';
/** The relay keeps 24 hours: older readings no longer wait. */
const KEEP_MS = 24 * 3_600_000;

/** Readings not yet sent, by `net:id`, oldest first. */
const waiting = new Map<string, RelayReading[]>();

/**
 * Keep a reading for the relay, as the relay would: one per station every
 * 9 minutes (the same one read twice counts once).
 * @param reading - The reading.
 */
function keep(reading: RelayReading): void {
  if (!Number.isFinite(reading.t) || !Number.isFinite(reading.a)) return;
  const list = waiting.get(reading.k) ?? [];
  if (list.some((one) => Math.abs(one.t - reading.t) < STEP_MS)) return;
  waiting.set(
    reading.k,
    [...list, reading].toSorted((a, b) => a.t - b.t),
  );
}

/**
 * Whether the points are where they were sent (each within 5 km, the same
 * radius).
 * @param before - The points sent.
 * @param after - The points now.
 * @returns Whether they are the same.
 */
export function samePoints(
  before: ReadonlyArray<{ lat: number; lon: number; km: number }> | undefined,
  after: ReadonlyArray<{ lat: number; lon: number; km: number }>,
): boolean {
  return (
    Array.isArray(before) &&
    before.length === after.length &&
    after.every((point, at) => {
      const old = before[at];
      return (
        old?.km === point.km &&
        distKm(old.lat, old.lon, point.lat, point.lon) < POINTS_SAME_KM
      );
    })
  );
}

/** The points last sent: to which relay, when, and where. */
interface PointsSent {
  relay?: string;
  at?: number;
  points?: Array<{ lat: number; lon: number; km: number }>;
}

/**
 * Send the relay the points recorded around and what this device read, so
 * that it records them NavIn closed and every device shares one past.
 * What was read leaves every half hour, together (one write there instead
 * of one every 10 minutes); the points only when they moved, or twice a
 * day. Not taken (no network, the relay full for the day): kept for the
 * next time. Without a relay, nothing happens.
 * @param points - The GPS and the three zones, with their radius in km.
 * @param readings - What was read.
 * @param now - Now (tests pass their own).
 * @returns How many requests went to the relay.
 */
export async function sendToRelay(
  points: ReadonlyArray<{ lat: number; lon: number; km: number }>,
  readings: readonly WindReading[],
  now = Date.now(),
): Promise<number> {
  const relay = relayAddress();
  if (!relay) return 0;
  for (const one of readings) {
    if (!one.net || !one.id) continue;
    keep({
      k: `${one.net}:${one.id}`,
      t: one.t,
      a: one.avg,
      g: one.gust,
      d: one.dir,
    });
  }
  for (const [key, list] of waiting) {
    const kept = list.filter((one) => now - one.t < KEEP_MS);
    if (kept.length > 0) waiting.set(key, kept);
    else waiting.delete(key);
  }
  const sent = store.get<PointsSent>(POINTS_KEY, {});
  const pointsDue =
    sent.relay !== relay ||
    !samePoints(sent.points, points) ||
    !(now - (sent.at ?? 0) < POINTS_AGAIN_MS);
  const readingsDue =
    waiting.size > 0 && !(now - store.get(SENT_KEY, 0) < RELAY_SEND_MS);
  if (!pointsDue && !readingsDue) return 0;
  const all = readingsDue
    ? [...waiting.values()].flat().toSorted((a, b) => a.t - b.t)
    : [];
  // More than the relay takes at once: in several requests, oldest first.
  const parts: RelayReading[][] = [];
  for (let at = 0; at < all.length; at += READINGS_MOST) {
    parts.push(all.slice(at, at + READINGS_MOST));
  }
  if (parts.length === 0) parts.push([]);
  if (readingsDue) waiting.clear();
  let asked = 0;
  for (const [index, part] of parts.entries()) {
    const withPoints = index === 0 && pointsDue;
    // eslint-disable-next-line no-await-in-loop -- one write after the other on the relay
    const answer = await fetch(`${relay}/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        device: deviceId(),
        ...(withPoints ? { points } : {}),
        readings: part,
      }),
      signal: AbortSignal.timeout(20_000),
    }).catch(() => null);
    asked += 1;
    if (!answer?.ok) {
      // Kept for the next time, with what is read meanwhile.
      for (const one of parts.slice(index).flat()) keep(one);
      return asked;
    }
    if (withPoints) store.set(POINTS_KEY, { relay, at: now, points });
  }
  if (readingsDue) store.set(SENT_KEY, now);
  return asked;
}

/** Forget what waits for the relay (tests). */
export function resetRelayWaiting(): void {
  waiting.clear();
}

/**
 * The past of a station the relay recorded.
 * @param key - `net:id`.
 * @returns Its points, empty without a relay.
 */
export async function relayPoints(key: string): Promise<WindPoint[]> {
  const relay = relayAddress();
  if (!relay) return [];
  try {
    const response = await fetch(
      `${relay}/history?k=${encodeURIComponent(key)}`,
      { signal: AbortSignal.timeout(10_000) },
    );
    if (!response.ok) return [];
    const body = (await response.json()) as Record<
      string,
      Array<[number, number, number | null, number | null]>
    >;
    return (body[key] ?? []).map(([t, avg, gust, dir]) => ({
      t,
      avg,
      gust,
      dir,
    }));
  } catch {
    return [];
  }
}

/** What the relay says of its recording. */
export interface RelayRecording {
  /** Its KV and its cron are set. */
  recording: boolean;
  /** The keyed networks it reads itself, NavIn closed (`Météo-France`…). */
  reads: string[];
}

/**
 * Whether the relay records (its KV and its cron set), and the networks it
 * reads itself with the keys kept as its secrets.
 * @returns The answer, null without a relay or an answer.
 */
export async function relayRecords(): Promise<RelayRecording | null> {
  const relay = relayAddress();
  if (!relay) return null;
  try {
    const response = await fetch(`${relay}/record`, {
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await response.json()) as {
      recording?: boolean;
      reads?: unknown;
    };
    return {
      recording: body.recording === true,
      reads: Array.isArray(body.reads)
        ? body.reads.filter((one): one is string => typeof one === 'string')
        : [],
    };
  } catch {
    return null;
  }
}

/** The networks the relay reads only with a key kept as its secret. */
const KEYED_SECRETS: ReadonlyArray<readonly [string, string]> = [
  ['Météo-France', 'MF_KEY'],
  ['AEMET', 'AEMET_KEY'],
  ['Met Office', 'METOFFICE_KEY'],
  ['MET Norway (Norvège)', 'FROST_KEY'],
];

/**
 * The keyed networks the relay does not read yet, and the secret to add.
 * @param reads - What the relay reads.
 * @returns A sentence, empty when all are read.
 */
export function keyedMissing(reads: readonly string[]): string {
  const missing = KEYED_SECRETS.filter(([net]) => !reads.includes(net));
  if (missing.length === 0 || reads.length === 0) return '';
  return ` Sans clé chez Cloudflare : ${missing
    .map(([net, secret]) => `${net} (${secret})`)
    .join(', ')} · étape 12 du guide.`;
}
