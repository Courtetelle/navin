import { beforeAll, expect, test, vi } from 'vitest';

import relay from '../../../../proxy/navin-relay.js';
import { updateMembers, updateSettings } from '../../../state/index.ts';
import { createMemoryStorage } from '../../../storage/memoryStorage.ts';
import { setStorageBackend, store } from '../../../storage/store.ts';
import { aesKey, hashName, newSyncKey, seal, unseal } from '../syncCrypto.ts';
import {
  nextUtcDay,
  sendGap,
  syncDevice,
  syncRound,
  syncStatus,
} from '../syncEngine.ts';

/** The photos of this device, in memory (no IndexedDB here). */
const pictures = vi.hoisted(() => new Map<string, string>());
vi.mock('../../../storage/photos.ts', () => ({
  getPhoto: async (id: string) => pictures.get(id),
  putPhoto: async (id: string, value: string) => {
    pictures.set(id, value);
    return id;
  },
}));

const RELAY = 'https://relay.test';
const ORIGIN = 'http://localhost:11106';
const kv = new Map<string, string>();
const meta = new Map<string, unknown>();
/** The writes on the KV: its free plan allows 1 000 a day. */
const writes: string[] = [];
/** The requests to the relay, `METHOD kind/name`. */
const asked: string[] = [];
let full = false;
const key = newSyncKey();
const env = {
  NAVIN: {
    get: async (name: string) => kv.get(name) ?? null,
    getWithMetadata: async (name: string) => ({
      value: kv.has(name) ? new ReadableStream() : null,
      metadata: meta.get(name) ?? null,
    }),
    put: async (
      name: string,
      value: string,
      options?: { metadata?: unknown },
    ) => {
      if (full) throw new Error('KV put() limit exceeded for the day.');
      writes.push(name.split(':').slice(2).join(':') || name);
      kv.set(name, value);
      if (options?.metadata) meta.set(name, options.metadata);
      else meta.delete(name);
    },
  },
};

let space = '';
let aes: CryptoKey;

beforeAll(async () => {
  setStorageBackend(createMemoryStorage());
  globalThis.fetch = async (url, init) => {
    const path = new URL(url instanceof Request ? url.url : url.toString())
      .pathname;
    asked.push(
      `${init?.method ?? 'GET'} ${path.split('/').slice(3).join('/') || path}`,
    );
    return relay.fetch(
      new Request(url instanceof Request ? url.url : url.toString(), {
        method: init?.method,
        body: init?.body,
        headers: { Origin: ORIGIN },
      }),
      env,
    );
  };
  updateSettings((settings) => {
    settings.windAlert = { relayUrl: RELAY, syncKey: key };
  });
  space = await hashName(key, 'space');
  aes = await aesKey(key);
});

/** Another device leaves its pack on the relay, through the relay. */
async function fromOther(device: string, pack: object): Promise<void> {
  await relay.fetch(
    new Request(`${RELAY}/sync/${space}/dev/${device}`, {
      method: 'PUT',
      body: await seal(
        aes,
        JSON.stringify({ all: true, cruises: [], ...pack }),
      ),
      headers: { Origin: ORIGIN },
    }),
    env,
  );
}

function clear(): void {
  writes.length = 0;
  asked.length = 0;
}

async function myPack(): Promise<{ photoNames: Record<string, string> }> {
  return JSON.parse(
    await unseal(aes, kv.get(`sync:${space}:dev:${syncDevice()}`) ?? ''),
  ) as { photoNames: Record<string, string> };
}

test('a pack sent is one write; unchanged, nothing is written', async () => {
  updateMembers((members) => {
    members.push({ id: 'm1', prenom: 'Léa', nom: 'Rochat' });
  });
  await syncRound(true);

  // A new device: its pack, the index that lists it, the menus.
  expect(writes.toSorted()).toStrictEqual(
    [`dev:${syncDevice()}`, 'index', 'menus'].toSorted(),
  );

  clear();
  await syncRound(true);

  expect(writes).toStrictEqual([]);

  updateMembers((members) => {
    members.push({ id: 'm2', prenom: 'Marc', nom: 'Muller' });
  });
  const before = Date.now();
  clear();
  await syncRound(true);

  // Its time goes with the pack: the index stays as it was.
  expect(writes).toStrictEqual([`dev:${syncDevice()}`]);
  const answer = await fetch(`${RELAY}/sync/${space}/index`);
  const index = (await answer.json()) as Record<string, { at: number }>;

  expect(index[syncDevice()]?.at).toBeGreaterThanOrEqual(before);
});

test('NavIn sends by itself every 15 minutes at most, a list swiped hard after 5, leaving at once', async () => {
  expect(sendGap('auto', false)).toBe(15 * 60_000);
  expect(sendGap('soon', false)).toBe(5 * 60_000);
  expect(sendGap('leave', false)).toBe(0);
  // A track recorded changes all the time: going away waits as the rounds.
  expect(sendGap('soon', true)).toBe(15 * 60_000);
  expect(sendGap('leave', true)).toBe(15 * 60_000);
  expect(sendGap('now', true)).toBe(0);

  updateMembers((members) => {
    members.push({ id: 'm3', prenom: 'Zoé', nom: 'Aubert' });
  });
  clear();
  await syncRound('auto');
  await syncRound('soon');

  expect(writes).toStrictEqual([]);

  const sent = store.get<{ sum: string; at: number }>('ldb.syncSent', {
    sum: '',
    at: 0,
  });
  store.set('ldb.syncSent', { ...sent, at: Date.now() - 6 * 60_000 });
  await syncRound('auto');

  expect(writes).toStrictEqual([]);

  await syncRound('soon');

  expect(writes).toStrictEqual([`dev:${syncDevice()}`]);
});

test('leaving NavIn right after a change sends it; nothing changed, nothing is written', async () => {
  await syncRound(true);
  clear();
  await syncRound('leave');

  expect(writes).toStrictEqual([]);

  // A passport changed on X, NavIn closed at once (Corban, 18/12/2026).
  updateMembers((members) => {
    const card = members.find((member) => member.id === 'm1');
    if (card) card.piece = 'X1234567';
  });
  await syncRound('leave');

  expect(writes).toStrictEqual([`dev:${syncDevice()}`]);
});

test('a photo read on the relay is never sent back; one without picture is not listed', async () => {
  const theirs = await hashName(key, 'photo:q1', 40);
  kv.set(`sync:${space}:ph:${theirs}`, await seal(aes, 'data:image/png;q1'));
  await fromOther('B', {
    from: 'B',
    members: [{ id: 'm9', prenom: 'Ana', nom: 'B', photos: [{ id: 'q1' }] }],
    photoNames: { q1: theirs },
    photosOnRelay: true,
  });
  pictures.set('p1', 'data:image/png;p1');
  updateMembers((members) => {
    members.push({
      id: 'm4',
      prenom: 'Tom',
      nom: 'C',
      photos: [{ id: 'p1' }, { id: 'p2' }],
    });
  });
  clear();
  await syncRound(true);

  expect(pictures.get('q1')).toBe('data:image/png;q1');
  const mine = await hashName(key, 'photo:p1', 40);

  // Only the photo of this device went up, once.
  expect(writes.toSorted()).toStrictEqual(
    [`dev:${syncDevice()}`, `ph:${mine}`].toSorted(),
  );
  const { photoNames } = await myPack();

  expect(Object.keys(photoNames).toSorted()).toStrictEqual(['p1', 'q1']);

  clear();
  updateMembers((members) => {
    members.push({ id: 'm5', prenom: 'Eva', nom: 'D' });
  });
  await syncRound(true);

  expect(writes).toStrictEqual([`dev:${syncDevice()}`]);
});

test('a photo the relay does not have is asked again only an hour later', async () => {
  const gone = await hashName(key, 'photo:q2', 40);
  await fromOther('B', {
    from: 'B',
    members: [{ id: 'm8', prenom: 'Ivo', nom: 'E', photos: [{ id: 'q2' }] }],
    photoNames: { q2: gone },
  });
  clear();
  await syncRound(true);

  expect(asked).toContain(`GET ph/${gone}`);

  await new Promise((done) => {
    setTimeout(done, 5);
  });
  await fromOther('B', {
    from: 'B',
    members: [{ id: 'm8', prenom: 'Ivo', nom: 'F', photos: [{ id: 'q2' }] }],
    photoNames: { q2: gone },
  });
  clear();
  await syncRound(true);

  expect(asked).toContain('GET dev/B');
  expect(asked).not.toContain(`GET ph/${gone}`);
});

test('the relay full for the day: said, nothing sent until midnight UTC', async () => {
  expect(nextUtcDay(Date.UTC(2026, 11, 1, 10, 19))).toBe(Date.UTC(2026, 11, 2));

  full = true;
  updateMembers((members) => {
    members.push({ id: 'm6', prenom: 'Noé', nom: 'G' });
  });
  await syncRound(true);

  expect(syncStatus.peek().said).toContain('Limite gratuite du jour');
  expect(store.get('ldb.syncFullUntil', 0)).toBe(nextUtcDay(Date.now()));

  // The rounds of NavIn no longer try: the data stays here.
  store.set('ldb.syncSent', { at: 0 });
  clear();
  await syncRound('auto');
  await syncRound('soon');

  expect(asked.filter((one) => one.startsWith('PUT'))).toStrictEqual([]);
  expect(syncStatus.peek().said).toContain('reprennent à');

  // Touched by the user once it is taken again: sent, and the rounds go on.
  full = false;
  clear();
  await syncRound(true);

  expect(writes).toStrictEqual([`dev:${syncDevice()}`]);
  expect(store.get('ldb.syncFullUntil', 0)).toBe(0);
});
