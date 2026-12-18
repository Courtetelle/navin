import { afterAll, beforeAll, expect, test } from 'vitest';

import relay from '../../../../proxy/navin-relay.js';
import { state, updateMembers, updateSettings } from '../../../state/index.ts';
import { createMemoryStorage } from '../../../storage/memoryStorage.ts';
import { setStorageBackend } from '../../../storage/store.ts';
import { aesKey, hashName, newSyncKey, seal, unseal } from '../syncCrypto.ts';
import { syncDevice, syncRound, syncStatus } from '../syncEngine.ts';

const RELAY = 'https://relay.test';
const kv = new Map<string, string>();
const meta = new Map<string, unknown>();
/** The writes on the KV (the free plan allows 1 000 a day). */
const writes: string[] = [];
const key = newSyncKey();
/** A KV as Cloudflare's, its values and their metadata in memory. */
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
      writes.push(name);
      kv.set(name, value);
      if (options?.metadata) meta.set(name, options.metadata);
      else meta.delete(name);
    },
  },
};

beforeAll(() => {
  setStorageBackend(createMemoryStorage());
  globalThis.fetch = async (url, init) =>
    relay.fetch(
      new Request(url instanceof Request ? url.url : url.toString(), {
        method: init?.method,
        body: init?.body,
        headers: { Origin: 'http://localhost:11106' },
      }),
      env,
    );
  updateSettings((settings) => {
    settings.windAlert = {
      relayUrl: RELAY,
      syncKey: key,
      mfKey: 'SECRET-MF-KEY',
    };
  });
  updateMembers((members) => {
    members.push(
      { id: 'm1', prenom: 'Léa', nom: 'Rochat' },
      { id: 'm2', prenom: 'Marc', nom: 'Muller' },
    );
  });
});

afterAll(() => {
  setStorageBackend(undefined);
});

const ids = () => state.data.members.peek().map((member) => member.id);

/** The pack this device left on the relay. */
async function packOf(): Promise<Record<string, unknown>> {
  const space = await hashName(key, 'space');
  const sealed = kv.get(`sync:${space}:dev:${syncDevice()}`) ?? '';
  return JSON.parse(await unseal(await aesKey(key), sealed)) as Record<
    string,
    unknown
  >;
}

test('a device leaves its data encrypted, its keys only inside', async () => {
  await syncRound(true);

  expect(syncStatus.peek().kind).toBe('idle');
  const stored = [...kv.values()].join(' ');

  expect(stored).not.toContain('Rochat');
  expect(stored).not.toContain('SECRET-MF-KEY');
  const pack = await packOf();

  expect(pack.settings).toBeUndefined();
  expect((pack.keys as { mfKey: { v: string } }).mfKey.v).toBe('SECRET-MF-KEY');
  expect(JSON.stringify(pack)).not.toContain(key);
  expect((pack.members as Array<{ id: string }>).map((m) => m.id)).toEqual([
    'm1',
    'm2',
  ]);
});

test('what another device sent comes in, what it deleted goes away', async () => {
  const space = await hashName(key, 'space');
  const fromB = {
    all: true,
    from: 'B',
    cruises: [],
    members: [{ id: 'm3', prenom: 'Zoé', nom: 'Aubert' }],
    gone: { members: { m1: Date.now() } },
    photoNames: {},
  };
  await relay.fetch(
    new Request(`${RELAY}/sync/${space}/dev/B`, {
      method: 'PUT',
      body: await seal(await aesKey(key), JSON.stringify(fromB)),
      headers: { Origin: 'http://localhost:11106' },
    }),
    env,
  );
  await syncRound(true);

  expect(ids()).toEqual(['m2', 'm3']);
});

test('what is deleted here is told to the others', async () => {
  updateMembers((members) => {
    members.splice(
      members.findIndex((member) => member.id === 'm2'),
      1,
    );
  });
  await syncRound(true);
  const pack = await packOf();

  expect(Object.keys((pack.gone as { members: object }).members)).toEqual(
    expect.arrayContaining(['m1', 'm2']),
  );
  expect((pack.members as Array<{ id: string }>).map((m) => m.id)).toEqual([
    'm3',
  ]);
});

test('the menus are left in clear, without personal data', async () => {
  const menus = JSON.parse(kv.get('menus') ?? '{}') as { kind?: string };

  expect(menus.kind).toBe('navin-menus');
  expect(kv.get('menus')).not.toContain('Rochat');
  const read = await relay.fetch(new Request(`${RELAY}/menus`), {
    NAVIN: {
      get: async (name: string) => kv.get(name) ?? null,
      put: async () => undefined,
    },
  });

  expect(read.status).toBe(200);
});

test('a key changed on another device later comes here', async () => {
  const space = await hashName(key, 'space');
  const fromC = {
    all: true,
    from: 'C',
    cruises: [],
    photoNames: {},
    keys: {
      aemetKey: { v: 'NEW-AEMET', at: Date.now() + 1000 },
      mfKey: { v: 'OLD-MF', at: 1 },
    },
  };
  kv.set(
    `sync:${space}:dev:C`,
    await seal(await aesKey(key), JSON.stringify(fromC)),
  );
  kv.set(
    `sync:${space}:index`,
    JSON.stringify({
      ...(JSON.parse(kv.get(`sync:${space}:index`) ?? '{}') as object),
      C: { at: Date.now() + 5000 },
    }),
  );
  await syncRound(true);
  const keys = state.preferences.settings.peek().windAlert;

  expect(keys?.aemetKey).toBe('NEW-AEMET');
  expect(keys?.mfKey).toBe('SECRET-MF-KEY');
});

test('a trace deleted on another device goes here and does not come back', async () => {
  const { store } = await import('../../../storage/store.ts');
  const { saveCruiseRecord } = await import('../../../state/index.ts');
  saveCruiseRecord(
    { id: 'c1', entries: [], info: {}, crew: [], days: {} } as never,
    true,
  );
  const points = [
    [1000, 46.5, 6.5],
    [2000, 46.51, 6.51],
    [3000, 46.52, 6.52],
    [4000, 46.53, 6.53],
  ];
  store.set('ldb.track.c1', points);
  store.set('ldb.trkSegs.c1', [2]);
  const space = await hashName(key, 'space');
  const fromD = {
    all: true,
    from: 'D',
    cruises: [
      {
        cruise: { id: 'c1', entries: [], info: {}, crew: [], days: {} },
        track: points,
      },
    ],
    photoNames: {},
    tracesGone: { 'c1|1000|2000': Date.now() },
  };
  kv.set(
    `sync:${space}:dev:D`,
    await seal(await aesKey(key), JSON.stringify(fromD)),
  );
  kv.set(
    `sync:${space}:index`,
    JSON.stringify({
      ...(JSON.parse(kv.get(`sync:${space}:index`) ?? '{}') as object),
      D: { at: Date.now() + 9000 },
    }),
  );
  await syncRound(true);

  expect(
    store.get<number[][]>('ldb.track.c1', []).map((point) => point[0]),
  ).toEqual([3000, 4000]);
  expect(store.get('ldb.trkSegs.c1', [])).toEqual([]);
  const pack = await packOf();

  expect(pack.tracesGone).toHaveProperty(['c1|1000|2000']);
});

test('the routings of « Routages » travel too, and their deletion', async () => {
  const { savedRoutings } = await import('../../map/routingState.ts');
  const routing = {
    id: 'r9',
    at: '2026-11-25T06:00:00.000Z',
    departMs: 1,
    arriveMs: 2,
    nm: 4,
    summary: '',
    model: 'best_match',
    shown: { name: 'Portrieux → Bréhat', track: [], turns: [], marks: [] },
  };
  const space = await hashName(key, 'space');
  const send = async (pack: object, at: number) => {
    kv.set(
      `sync:${space}:dev:E`,
      await seal(await aesKey(key), JSON.stringify(pack)),
    );
    kv.set(
      `sync:${space}:index`,
      JSON.stringify({
        ...(JSON.parse(kv.get(`sync:${space}:index`) ?? '{}') as object),
        E: { at },
      }),
    );
  };
  await send(
    { all: true, from: 'E', cruises: [], photoNames: {}, routings: [routing] },
    Date.now() + 10_000,
  );
  await syncRound(true);

  expect(savedRoutings.peek().map((item) => item.id)).toContain('r9');
  const pack = await packOf();
  const sent = pack.routings as Array<{ id: string }>;

  expect(sent.map((item) => item.id)).toContain('r9');

  await send(
    {
      all: true,
      from: 'E',
      cruises: [],
      photoNames: {},
      gone: { routings: { r9: Date.now() } },
    },
    Date.now() + 20_000,
  );
  await syncRound(true);

  expect(savedRoutings.peek().map((item) => item.id)).not.toContain('r9');
});

/** Another device leaves its pack, as the relay would keep it. */
async function leave(device: string, pack: object, at: number): Promise<void> {
  const space = await hashName(key, 'space');
  kv.set(
    `sync:${space}:dev:${device}`,
    await seal(await aesKey(key), JSON.stringify(pack)),
  );
  kv.set(
    `sync:${space}:index`,
    JSON.stringify({
      ...(JSON.parse(kv.get(`sync:${space}:index`) ?? '{}') as object),
      [device]: { at },
    }),
  );
}

test('a passport changed on X reaches this device, and its line on board follows', async () => {
  const { crewFromMember, openCruise, saveCruiseRecord } =
    await import('../../../state/index.ts');
  const hour = 3600 * 1000;
  const before = new Date(Date.now() - 3 * hour).toISOString();
  const onX = new Date(Date.now() - hour).toISOString();
  updateMembers((members) => {
    members.push({
      id: 'm7',
      prenom: 'Ana',
      nom: 'Vidal',
      piece: 'P111',
      mod: before,
    });
  });
  const card = state.data.members.peek().find((member) => member.id === 'm7');
  if (!card) throw new Error('no card m7');
  saveCruiseRecord(
    {
      id: 'c7',
      entries: [],
      info: {},
      crew: [crewFromMember(card, 'Skipper')],
      days: {},
    } as never,
    true,
  );
  openCruise('c7');
  // After the change on X, another card changed here: this list is newer.
  updateMembers((members) => {
    const other = members.find((member) => member.id === 'm3');
    if (other) other.nom = 'Aubert-Roy';
  });
  await leave(
    'X',
    {
      all: true,
      from: 'X',
      cruises: [],
      photoNames: {},
      members: [
        { ...card, piece: 'P222', mod: onX },
        { id: 'm3', prenom: 'Zoé', nom: 'Aubert' },
      ],
      membersAt: onX,
    },
    Date.now() + 30_000,
  );
  await syncRound(true);
  const here = (id: string) =>
    state.data.members.peek().find((member) => member.id === id);

  expect(here('m7')?.piece).toBe('P222');
  expect(here('m3')?.nom).toBe('Aubert-Roy');
  expect(state.data.cruise.peek()?.crew[0]).toMatchObject({
    memberId: 'm7',
    fonction: 'Skipper',
    piece: 'P222',
  });
  const pack = await packOf();
  const sent = pack.members as Array<{ id: string; piece?: string }>;

  expect(sent.find((member) => member.id === 'm7')?.piece).toBe('P222');
});

test('a pack that cannot be read does not stop the others', async () => {
  const space = await hashName(key, 'space');
  kv.set(`sync:${space}:dev:Z`, 'not a pack');
  kv.set(
    `sync:${space}:index`,
    JSON.stringify({
      Z: { at: Date.now() + 40_000 },
      ...(JSON.parse(kv.get(`sync:${space}:index`) ?? '{}') as object),
    }),
  );
  await leave(
    'F',
    {
      all: true,
      from: 'F',
      cruises: [],
      photoNames: {},
      members: [{ id: 'm11', prenom: 'Noa', nom: 'Favre' }],
    },
    Date.now() + 40_000,
  );
  await syncRound(true);

  expect(ids()).toContain('m11');
  expect(syncStatus.peek().kind).toBe('error');
  const pack = await packOf();

  expect((pack.members as Array<{ id: string }>).map((m) => m.id)).toContain(
    'm11',
  );
});
