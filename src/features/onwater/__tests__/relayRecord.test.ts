import { beforeAll, beforeEach, expect, test } from 'vitest';

import relay from '../../../../proxy/navin-relay.js';
import { updateSettings } from '../../../state/index.ts';
import { createMemoryStorage } from '../../../storage/memoryStorage.ts';
import { setStorageBackend } from '../../../storage/store.ts';
import {
  RELAY_SEND_MS,
  resetRelayWaiting,
  samePoints,
  sendToRelay,
} from '../relayRecord.ts';
import type { WindReading } from '../windTypes.ts';

const RELAY = 'https://relay.test';
const kv = new Map<string, string>();
/** The writes on the KV: its free plan allows 1 000 a day. */
const writes: string[] = [];
let full = false;
const env = {
  NAVIN: {
    get: async (name: string) => kv.get(name) ?? null,
    put: async (name: string, value: string) => {
      if (full) throw new Error('KV put() limit exceeded for the day.');
      writes.push(name);
      kv.set(name, value);
    },
  },
};
/** The requests sent to the relay. */
const sent: Array<{ points?: unknown; readings: unknown[] }> = [];

beforeAll(() => {
  setStorageBackend(createMemoryStorage());
  globalThis.fetch = async (url, init) => {
    if (init?.method === 'POST') {
      sent.push(
        JSON.parse(init.body as string) as {
          points?: unknown;
          readings: unknown[];
        },
      );
    }
    return relay.fetch(
      new Request(url instanceof Request ? url.url : url.toString(), {
        method: init?.method,
        body: init?.body,
        headers: { Origin: 'http://localhost:11106' },
      }),
      env,
    );
  };
  updateSettings((settings) => {
    settings.windAlert = { relayUrl: RELAY };
  });
});

beforeEach(() => {
  kv.clear();
  writes.length = 0;
  sent.length = 0;
  full = false;
  resetRelayWaiting();
  setStorageBackend(createMemoryStorage());
  updateSettings((settings) => {
    settings.windAlert = { relayUrl: RELAY };
  });
});

const T0 = Date.now();
const MIN = 60_000;
interface Zone {
  lat: number;
  lon: number;
  km: number;
}
const LAKE: Zone = { lat: 46.45, lon: 6.55, km: 222 };
const SEA: Zone = { lat: 43, lon: 6.2, km: 222 };
const zones = [LAKE, SEA];

function read(t: number, avg = 12): WindReading[] {
  return [
    { name: 'Pully', net: 'MeteoSwiss', id: 'PUY', t, avg, gust: 18, dir: 40 },
    {
      name: 'Rolle',
      net: 'OpenWindMap',
      id: '42',
      t,
      avg: 9,
      gust: null,
      dir: 50,
    },
  ];
}

test('what is read leaves every half hour, together: one write instead of three', async () => {
  // The first recording: the points and what was read.
  expect(await sendToRelay(zones, read(T0), T0)).toBe(1);
  expect(writes).toStrictEqual(['points', 'past']);

  // 10 and 20 minutes later: kept here.
  expect(await sendToRelay(zones, read(T0 + 10 * MIN), T0 + 10 * MIN)).toBe(0);
  expect(await sendToRelay(zones, read(T0 + 20 * MIN), T0 + 20 * MIN)).toBe(0);

  // Half an hour later: everything together, the points unchanged stay.
  writes.length = 0;
  expect(await sendToRelay(zones, read(T0 + 30 * MIN), T0 + 30 * MIN)).toBe(1);
  expect(writes).toStrictEqual(['past']);
  expect(sent.at(-1)?.points).toBeUndefined();
  expect(sent.at(-1)?.readings).toHaveLength(6);

  // Nothing lost: the relay has the four readings of each station.
  const answer = await fetch(
    `${RELAY}/history?k=MeteoSwiss:PUY,OpenWindMap:42`,
  );
  const history = (await answer.json()) as Record<string, unknown[]>;

  expect(history['MeteoSwiss:PUY']).toHaveLength(4);
  expect(history['OpenWindMap:42']).toHaveLength(4);
  expect(RELAY_SEND_MS).toBe(30 * MIN);
});

test('the points leave only when they moved, or twice a day', async () => {
  await sendToRelay(zones, [], T0);
  writes.length = 0;
  sent.length = 0;
  // The boat moved 1 km: the same points.
  const near = [{ ...LAKE, lat: 46.459 }, SEA];

  expect(await sendToRelay(near, [], T0 + 10 * MIN)).toBe(0);

  // 30 km: sent, without waiting for the half hour.
  const far = [{ ...LAKE, lat: 46.72 }, SEA];

  expect(await sendToRelay(far, [], T0 + 20 * MIN)).toBe(1);
  expect(writes).toStrictEqual(['points']);
  // Unchanged for 12 hours: sent again, so that the relay keeps them.
  expect(await sendToRelay(far, [], T0 + 13 * 60 * MIN)).toBe(1);
  expect(samePoints(zones, near)).toBe(true);
  expect(samePoints(zones, far)).toBe(false);
  expect(samePoints(zones, zones.slice(0, 1))).toBe(false);
});

/** What an older NavIn sends the relay every 10 minutes. */
function post(body: object): Promise<Response> {
  return relay.fetch(
    new Request(`${RELAY}/record`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { Origin: 'http://localhost:11106' },
    }),
    env,
  );
}

test('the relay writes nothing unchanged, whatever an older NavIn sends', async () => {
  const readings = [{ k: 'MeteoSwiss:PUY', t: T0, a: 10, g: 15, d: 40 }];
  await post({ device: 'old', points: zones, readings });

  expect(writes).toStrictEqual(['points', 'past']);

  // Every 10 minutes the same points and the same readings: nothing written.
  writes.length = 0;
  await post({ device: 'old', points: zones, readings });
  await post({ device: 'other', readings });

  expect(writes).toStrictEqual([]);
});

test('the relay full for the day: what was read waits on the device', async () => {
  full = true;
  await sendToRelay(zones, read(T0), T0);

  expect(writes).toStrictEqual([]);

  // The next day: everything goes, the points too.
  full = false;
  sent.length = 0;
  await sendToRelay(zones, read(T0 + 10 * MIN), T0 + 10 * MIN);

  expect(sent[0]?.points).toBeDefined();
  expect(sent[0]?.readings).toHaveLength(4);
  expect(writes).toStrictEqual(['points', 'past']);
});
