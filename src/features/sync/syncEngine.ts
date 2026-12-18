/**
 * The automatic synchronisation between the devices of the skipper, through
 * their own relay: each device leaves there all its data, encrypted here,
 * and reads what the others left. What one deletes is deleted on the others.
 * The weather keys travel inside the encrypted pack (newest change wins);
 * the other settings stay on each device, the key of the synchronisation
 * travels by QR only. The menus, without any personal data, are left in
 * clear on the relay for the development of NavIn.
 */

import { signal } from '@preact/signals-react';

import { fmtTime } from '../../lib/format.ts';
import {
  ALERT_MOST,
  alertLog,
  allVoyageDocIds,
  eraseAlerts,
  removeBoat,
  removeCruise,
  removeMark,
  removeRoute,
  removeVoyage,
  state,
  takeTracesGone,
  tracesGone,
  updateCrewSets,
  updateMembers,
  updateSosLogs,
  withoutGonePoints,
} from '../../state/index.ts';
import { getPhoto, putPhoto } from '../../storage/photos.ts';
import { store } from '../../storage/store.ts';
import { backupAll } from '../data/backup.ts';
import { menusChanges } from '../data/menusChanges.ts';
import { menusFile } from '../data/menusExport.ts';
import type { BackupFile } from '../data/restoreBackup.ts';
import { mergeSynced } from '../data/restoreBackup.ts';
import { removeRouting, savedRoutings } from '../map/routingState.ts';
import { relayAddress } from '../onwater/relayRecord.ts';

import { aesKey, hashName, isSyncKey, seal, unseal } from './syncCrypto.ts';
import type { KeysPack } from './syncKeys.ts';
import { keysOfDevice, stampKeys, takeKeys } from './syncKeys.ts';

/** What the synchronisation is doing, for its screen. */
export interface SyncStatus {
  /** `off` without a key or a relay; `error` says why in `said`. */
  kind: 'off' | 'idle' | 'busy' | 'error';
  /** Words for the screen. */
  said: string;
  /** Last time all went through. */
  at?: number;
}

/** The status, shown in Paramétrages. */
export const syncStatus = signal<SyncStatus>({ kind: 'off', said: '' });

/** The kinds of records whose deletions follow. */
const KINDS = [
  'cruises',
  'members',
  'boats',
  'marks',
  'routes',
  'routings',
  'crewSets',
  'sosLogs',
  'voyages',
  'alerts',
] as const;
type Kind = (typeof KINDS)[number];

/** What was deleted: per kind, the id and when. */
type Gone = Partial<Record<Kind, Record<string, number>>>;

/** A deletion is remembered this long, then forgotten. */
const GONE_MS = 180 * 24 * 3600 * 1000;
/*
 * The relay keeps everything in a Cloudflare KV whose free plan allows
 * 1 000 writes a day for the whole account (Corban, 1/12/2026: half of it
 * used before noon). A pack sent is one write (two with an older relay), a
 * photo one: what changed leaves together, never more often than below,
 * except when NavIn leaves the screen (see sendGap).
 */
/** Sent at most this often by the rounds NavIn runs by itself. */
const SEND_EVERY_MS = 15 * 60 * 1000;
/**
 * A list swiped hard: sent at once if this long passed (not while a track is
 * recorded, which changes all the time).
 */
const SOON_MS = 5 * 60 * 1000;
/** Photos sent in one round, and in one day (UTC) by this device. */
const PHOTOS_PER_ROUND = 30;
const PHOTOS_PER_DAY = 200;
/** A photo the relay did not have is asked again only after this. */
const PHOTO_MISSING_MS = 3600 * 1000;
/** Until when the relay is full for the day (its KV refused a write). */
const FULL_KEY = 'ldb.syncFullUntil';
/** Waited for the relay, then given up until the next round. */
const WAIT_MS = 60_000;

/**
 * Why a round runs: `auto` by itself (start, every 5 minutes on screen),
 * `soon` a list is swiped hard, `leave` NavIn leaves the screen, `now`
 * touched by the user or a recording ended. `true` is `now`, `false` is
 * `auto`.
 */
export type SyncWhy = 'auto' | 'soon' | 'leave' | 'now';

/** The pack a device leaves on the relay, before encryption. */
interface SyncPack extends BackupFile {
  /** The device that sent it. */
  from: string;
  /** What it deleted. */
  gone: Gone;
  /** Its photos: id → name on the relay. */
  photoNames: Record<string, string>;
  /** Its weather keys, each with when it changed. */
  keys?: KeysPack;
  /** The traces it deleted (`cruise|first time|last time` → when). */
  tracesGone?: Record<string, number>;
  /** Records taken back from the Poubelle: their deletion no longer holds. */
  revived?: Gone;
  /** Its `photoNames` are all on the relay (older devices listed them all). */
  photosOnRelay?: boolean;
}

/**
 * The key of the synchronisation, empty without one.
 * @returns The key.
 */
export function syncKey(): string {
  const key = state.preferences.settings.peek().windAlert?.syncKey;
  return isSyncKey(key) ? key : '';
}

/**
 * The synchronisation can run: a key and a relay, and not switched off.
 * @returns Whether it can.
 */
export function syncReady(): boolean {
  return (
    Boolean(syncKey() && relayAddress()) &&
    state.preferences.settings.peek().syncAuto !== false
  );
}

/** A name of this device, made once (shared with the recording). */
export function syncDevice(): string {
  let id = store.get<string>('ldb.deviceId', '');
  if (!id) {
    id = Math.random().toString(36).slice(2, 10);
    store.set('ldb.deviceId', id);
  }
  return id;
}

let running: Promise<void> | null = null;
/** Packs whose track waits for the end of the recording here. */
const waiting = new Map<string, SyncPack>();

/**
 * One round: what was deleted here is noted, what the others sent is merged,
 * then what changed here is sent, if it is time (see SyncWhy).
 * @param why - Why it runs; `true` (touched by the user) sends at once.
 * @returns When done (never rejects).
 */
export function syncRound(why: SyncWhy | boolean = 'auto'): Promise<void> {
  const reason: SyncWhy = why === true ? 'now' : why === false ? 'auto' : why;
  running ??= round(reason).finally(() => {
    running = null;
  });
  return running;
}

/**
 * How long after the last pack sent a round may send again.
 * @param why - Why the round runs.
 * @param tracking - A track is being recorded here.
 * @returns Milliseconds.
 */
export function sendGap(why: SyncWhy, tracking: boolean): number {
  if (why === 'now') return 0;
  if (tracking) return SEND_EVERY_MS;
  // Leaving NavIn: what changed here leaves before the device sleeps, or it
  // would wait there until NavIn is shown again (Corban, 18/12/2026: a
  // passport changed on X, NavIn closed at once). A pack only leaves when
  // something changed: one write per change, not per glance.
  if (why === 'leave') return 0;
  return why === 'soon' ? SOON_MS : SEND_EVERY_MS;
}

/**
 * The next midnight UTC, when Cloudflare starts a new day.
 * @param now - Now.
 * @returns Epoch milliseconds.
 */
export function nextUtcDay(now: number): number {
  const day = new Date(now);
  return Date.UTC(
    day.getUTCFullYear(),
    day.getUTCMonth(),
    day.getUTCDate() + 1,
  );
}

async function round(why: SyncWhy): Promise<void> {
  if (!syncReady()) {
    syncStatus.value = { kind: 'off', said: offWhy() };
    return;
  }
  const relay = relayAddress();
  const key = syncKey();
  const before = syncStatus.peek().at;
  try {
    syncStatus.value = {
      kind: 'busy',
      said: 'Synchronisation en cours…',
      at: before,
    };
    const aes = await aesKey(key);
    const space = `${relay}/sync/${await hashName(key, 'space')}`;
    noteDeletions();
    await stampKeys();
    const unread = await receive(space, aes);
    noteKnown();
    // The relay full for the day: what changed waits here, the user may
    // still try.
    const full = Date.now() < store.get(FULL_KEY, 0) && why !== 'now';
    const photosLeft = await send(space, aes, key, full ? 'never' : why);
    // A relay not yet updated has no place for them: the sync goes on.
    if (!full) await sendMenus(relay).catch(() => undefined);
    if (full) {
      syncStatus.value = { kind: 'error', said: fullText(), at: before };
      return;
    }
    // A device whose pack could not be read: said, read again next round.
    if (unread) throw unread;
    syncStatus.value = {
      kind: 'idle',
      said:
        photosLeft > 0
          ? `Synchronisé · encore ${photosLeft} photos à envoyer`
          : 'Synchronisé',
      at: Date.now(),
    };
  } catch (error) {
    syncStatus.value = {
      kind: 'error',
      said: errorText(error),
      at: before,
    };
  }
}

function offWhy(): string {
  if (state.preferences.settings.peek().syncAuto === false) {
    return 'Synchronisation automatique coupée';
  }
  if (!relayAddress()) {
    return 'Il faut d’abord le relais (Clés météos et compte relais)';
  }
  return 'Pas encore de clé de synchronisation sur cet appareil';
}

/** The relay full for the day: when it starts again, the data waits here. */
function fullText(): string {
  return `Limite gratuite du jour atteinte chez Cloudflare : les envois reprennent à ${fmtTime(new Date(store.get(FULL_KEY, 0)))}, les données restent sur cet appareil`;
}

function errorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (text.includes('relais 429')) {
    store.set(FULL_KEY, nextUtcDay(Date.now()));
    return fullText();
  }
  if (text.includes('relais 400') || text.includes('relais 403')) {
    return 'Le relais doit être mis à jour : Clés météos et compte relais › « 📋 Copier le code du relais », puis Déployer sur Cloudflare';
  }
  if (text.includes('501')) {
    return 'Le relais n’a pas de stockage « NAVIN » : voir le guide du relais';
  }
  if (text.includes('decrypt') || text.includes('OperationError')) {
    return 'Les données du relais ont une autre clé : partager la clé de cet appareil par QR code';
  }
  return !navigator.onLine
    ? 'Hors connexion : la synchronisation reprendra avec du réseau'
    : `Synchronisation impossible pour l’instant (${text.slice(0, 80)})`;
}

async function ask(url: string, init?: RequestInit): Promise<Response> {
  const answer = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(WAIT_MS),
  });
  if (!answer.ok && answer.status !== 404) {
    throw new Error(`relais ${answer.status}`);
  }
  return answer;
}

/* ---------- What was deleted here ---------- */

function idsOf(kind: Kind): string[] {
  const { data } = state;
  if (kind === 'cruises') return data.index.peek().map((line) => line.id);
  if (kind === 'routings') return savedRoutings.peek().map((item) => item.id);
  if (kind === 'voyages') {
    return data.voyageStore.peek().list.map((voyage) => voyage.id);
  }
  if (kind === 'alerts') {
    // Beyond the limit of the journal the oldest leave: not a deletion.
    return alertLog.peek().map((alert) => alert.id);
  }
  const list = data[kind].peek() as ReadonlyArray<{ id?: string }>;
  return list.map((item) => item.id ?? '').filter(Boolean);
}

function gone(): Gone {
  const kept = store.get<Gone>('ldb.syncGone', {});
  const limit = Date.now() - GONE_MS;
  for (const kind of KINDS) {
    const ids = kept[kind] ?? {};
    for (const [id, at] of Object.entries(ids)) {
      if (at < limit) Reflect.deleteProperty(ids, id);
    }
  }
  return kept;
}

/** What was here at the last round and is no longer: deleted here. */
function noteDeletions(): void {
  const known = store.get<Partial<Record<Kind, string[]>>>('ldb.syncKnown', {});
  const kept = gone();
  const now = Date.now();
  for (const kind of KINDS) {
    // A full journal drops its oldest alerts: not deletions.
    if (kind === 'alerts' && alertLog.peek().length >= ALERT_MOST) continue;
    const here = new Set(idsOf(kind));
    for (const id of known[kind] ?? []) {
      if (!here.has(id)) kept[kind] = { ...kept[kind], [id]: now };
    }
  }
  store.set('ldb.syncGone', kept);
}

function noteKnown(): void {
  store.set(
    'ldb.syncKnown',
    Object.fromEntries(KINDS.map((kind) => [kind, idsOf(kind)])),
  );
}

/* ---------- What the others sent ---------- */

/**
 * Read and merge what the other devices sent since the last time.
 * @param space - The space on the relay.
 * @param aes - The key.
 * @returns The first error of a device whose pack could not be read or
 * merged: the others are still read, and this device still sends.
 */
async function receive(
  space: string,
  aes: CryptoKey,
): Promise<Error | undefined> {
  const listed = await ask(`${space}/index`);
  const index = (await listed.json()) as Record<string, { at?: number }>;
  const seen = store.get<Record<string, number>>('ldb.syncSeen', {});
  const me = syncDevice();
  let unread: Error | undefined;
  for (const [device, { at = 0 }] of Object.entries(index)) {
    if (device === me || at <= (seen[device] ?? 0)) continue;
    try {
      // eslint-disable-next-line no-await-in-loop -- one device at a time, in memory once
      await readDevice(space, aes, device);
      seen[device] = at;
      store.set('ldb.syncSeen', seen);
    } catch (error) {
      unread ??= error instanceof Error ? error : new Error(String(error));
    }
  }
  // The track of a cruise recorded here is merged once the recording ends.
  if (!state.view.tracking.peek()) {
    for (const [device, pack] of waiting) {
      waiting.delete(device);
      mergeSynced(pack);
    }
  }
  return unread;
}

async function readDevice(
  space: string,
  aes: CryptoKey,
  device: string,
): Promise<void> {
  const answer = await ask(`${space}/dev/${device}`);
  if (answer.status === 404) return;
  const pack = JSON.parse(await unseal(aes, await answer.text())) as SyncPack;
  await take(space, aes, pack);
}

async function take(
  space: string,
  aes: CryptoKey,
  pack: SyncPack,
): Promise<void> {
  const back = takeRevived(pack.revived);
  const kept = gone();
  // Deleted there: deleted here. Deleted here: not brought back. Taken back
  // from a Poubelle after its deletion: kept.
  for (const kind of KINDS) {
    for (const [id, at] of Object.entries(pack.gone?.[kind] ?? {})) {
      if ((back[kind]?.[id] ?? 0) >= at) continue;
      kept[kind] = { ...kept[kind], [id]: Math.max(at, kept[kind]?.[id] ?? 0) };
    }
  }
  store.set('ldb.syncGone', kept);
  const tracked = state.view.tracking.peek()
    ? state.data.cruise.peek()?.id
    : undefined;
  deleteHere(kept, tracked);
  // A trace deleted there goes here; deleted here, it does not come back.
  takeTracesGone(pack.tracesGone, tracked);
  const kept2 = withoutGone(pack, kept);
  mergeSynced(kept2, tracked);
  if (tracked) waiting.set(pack.from, kept2);
  await takeKeys(pack.keys);
  const names = pack.photoNames ?? {};
  // Already on the relay: never sent again from here.
  if (pack.photosOnRelay) markUp(Object.values(names));
  await fetchPhotos(space, aes, names);
}

function deleteHere(kept: Gone, tracked: string | undefined): void {
  const ids = (kind: Kind) => new Set(Object.keys(kept[kind] ?? {}));
  for (const id of ids('cruises')) {
    // The cruise being recorded stays until the recording ends.
    if (id !== tracked && idsOf('cruises').includes(id)) removeCruise(id);
  }
  for (const id of ids('boats')) {
    if (idsOf('boats').includes(id)) removeBoat(id);
  }
  for (const id of ids('marks')) {
    if (idsOf('marks').includes(id)) removeMark(id);
  }
  for (const id of ids('routes')) {
    if (idsOf('routes').includes(id)) removeRoute(id);
  }
  for (const id of ids('routings')) {
    if (idsOf('routings').includes(id)) removeRouting(id);
  }
  const members = ids('members');
  if (idsOf('members').some((id) => members.has(id))) {
    updateMembers((list) => {
      for (let at = list.length - 1; at >= 0; at--) {
        if (members.has(list[at]?.id ?? '')) list.splice(at, 1);
      }
    });
  }
  const sets = ids('crewSets');
  if (idsOf('crewSets').some((id) => sets.has(id))) {
    updateCrewSets((list) => {
      for (let at = list.length - 1; at >= 0; at--) {
        if (sets.has(list[at]?.id ?? '')) list.splice(at, 1);
      }
    });
  }
  for (const id of ids('voyages')) {
    if (idsOf('voyages').includes(id)) removeVoyage(id);
  }
  const alerts = [...ids('alerts')].filter((id) =>
    idsOf('alerts').includes(id),
  );
  if (alerts.length > 0) eraseAlerts(alerts);
  const logs = ids('sosLogs');
  if (idsOf('sosLogs').some((id) => logs.has(id))) {
    updateSosLogs((list) => {
      for (let at = list.length - 1; at >= 0; at--) {
        if (logs.has(list[at]?.id ?? '')) list.splice(at, 1);
      }
    });
  }
}

function withoutGone(pack: SyncPack, kept: Gone): SyncPack {
  const out = (kind: Kind, list: unknown) =>
    Array.isArray(list)
      ? (list as Array<{ id?: string }>).filter(
          (item) => !kept[kind]?.[item?.id ?? ''],
        )
      : list;
  return {
    ...pack,
    cruises: Array.isArray(pack.cruises)
      ? (pack.cruises as Array<{ cruise?: { id?: string }; track?: unknown }>)
          .filter((item) => !kept.cruises?.[item?.cruise?.id ?? ''])
          .map((item) =>
            Array.isArray(item.track)
              ? {
                  ...item,
                  track: withoutGonePoints(item.cruise?.id ?? '', item.track),
                }
              : item,
          )
      : pack.cruises,
    members: out('members', pack.members),
    boats: out('boats', pack.boats),
    marks: out('marks', pack.marks),
    routes: out('routes', pack.routes),
    routings: out('routings', pack.routings),
    crewSets: out('crewSets', pack.crewSets),
    sosLogs: out('sosLogs', pack.sosLogs),
    alerts: out('alerts', pack.alerts),
    voyages: withoutGoneVoyages(pack.voyages, kept),
  };
}

function withoutGoneVoyages(voyages: unknown, kept: Gone): unknown {
  if (!voyages || typeof voyages !== 'object') return voyages;
  const { list } = voyages as { list?: unknown };
  if (!Array.isArray(list)) return voyages;
  return {
    ...voyages,
    list: (list as Array<{ id?: string }>).filter(
      (item) => !kept.voyages?.[item?.id ?? ''],
    ),
  };
}

/* ---------- Taken back from the Poubelle ---------- */

const REVIVED_KEY = 'ldb.syncRevived';

function revived(): Gone {
  const kept = store.get<Gone>(REVIVED_KEY, {});
  const limit = Date.now() - GONE_MS;
  for (const kind of KINDS) {
    for (const [id, at] of Object.entries(kept[kind] ?? {})) {
      if (at < limit) Reflect.deleteProperty(kept[kind] ?? {}, id);
    }
  }
  return kept;
}

/**
 * A record taken back from the Poubelle here: no longer deleted, here and,
 * at the next round, on the other devices.
 * @param kind - Its kind.
 * @param id - Its id.
 */
export function noteRevived(kind: string, id: string): void {
  if (!(KINDS as readonly string[]).includes(kind)) return;
  const key = kind as Kind;
  const back = revived();
  back[key] = { ...back[key], [id]: Date.now() };
  store.set(REVIVED_KEY, back);
  const kept = gone();
  if (kept[key]?.[id]) {
    Reflect.deleteProperty(kept[key], id);
    store.set('ldb.syncGone', kept);
  }
}

/** What another device took back: its deletion no longer holds here. */
function takeRevived(received: Gone | undefined): Gone {
  const back = revived();
  const kept = gone();
  for (const kind of KINDS) {
    for (const [id, at] of Object.entries(received?.[kind] ?? {})) {
      back[kind] = { ...back[kind], [id]: Math.max(at, back[kind]?.[id] ?? 0) };
    }
    for (const [id, at] of Object.entries(back[kind] ?? {})) {
      if ((kept[kind]?.[id] ?? Infinity) <= at) {
        Reflect.deleteProperty(kept[kind] ?? {}, id);
      }
    }
  }
  store.set(REVIVED_KEY, back);
  store.set('ldb.syncGone', kept);
  return back;
}

/** The photos known on the relay: sent from here or read there. */
function photosUp(): Set<string> {
  return new Set(store.get<string[]>('ldb.syncPhotosUp', []));
}

function markUp(names: readonly string[]): void {
  const up = photosUp();
  const size = up.size;
  for (const name of names) up.add(name);
  if (up.size > size) store.set('ldb.syncPhotosUp', [...up]);
}

async function fetchPhotos(
  space: string,
  aes: CryptoKey,
  names: Record<string, string>,
): Promise<void> {
  const missing = store.get<Record<string, number>>(
    'ldb.syncPhotosMissing',
    {},
  );
  const now = Date.now();
  for (const [name, at] of Object.entries(missing)) {
    if (!(now - at < PHOTO_MISSING_MS)) Reflect.deleteProperty(missing, name);
  }
  /* eslint-disable no-await-in-loop -- one photo in memory at a time on a phone */
  for (const [id, name] of Object.entries(names)) {
    if (missing[name] || (await getPhoto(id))) continue;
    const answer = await ask(`${space}/ph/${name}`);
    if (answer.status === 404) {
      // Not there (yet): asked again in an hour, not at every pack.
      missing[name] = now;
      continue;
    }
    await putPhoto(id, await unseal(aes, await answer.text()));
    // Read there: it is there, never sent again from here.
    markUp([name]);
  }
  /* eslint-enable no-await-in-loop */
  store.set('ldb.syncPhotosMissing', missing);
}

/* ---------- What is sent from here ---------- */

/** Ids of every photo of this device: cruises, boats, cards, crews, data › Croisières. */
function photoIds(pack: SyncPack): string[] {
  const ids: string[] = [];
  for (const { cruise } of (pack.cruises ?? []) as Array<{
    cruise: { photos?: Array<{ id: string }> };
  }>) {
    for (const photo of cruise.photos ?? []) ids.push(photo.id);
  }
  for (const boat of state.data.boats.peek()) {
    for (const key of ['docs', 'photos'] as const) {
      const list = boat[key] as Array<{ id?: string }> | undefined;
      for (const item of list ?? []) if (item?.id) ids.push(item.id);
    }
  }
  for (const member of state.data.members.peek()) {
    const photos = (member.photos ?? []) as Array<{ id: string }>;
    for (const photo of photos) ids.push(photo.id);
  }
  for (const crew of state.data.crewSets.peek()) {
    if (typeof crew.photo === 'string') ids.push(crew.photo);
  }
  ids.push(...allVoyageDocIds());
  return [...new Set(ids)];
}

/**
 * The data of this device as it leaves: its weather keys, but no other
 * setting, no relay, no key of the synchronisation, no password.
 * @returns The pack, before its photo names.
 */
export function packOfDevice(): SyncPack {
  const data = { ...backupAll().data } as Record<string, unknown>;
  for (const kept of ['settings', 'keyBook', 'errLog', 'sosPwd', 'saved']) {
    Reflect.deleteProperty(data, kept);
  }
  return {
    ...(data as BackupFile),
    from: syncDevice(),
    gone: gone(),
    photoNames: {},
    keys: keysOfDevice(),
    tracesGone: tracesGone(),
    revived: revived(),
    photosOnRelay: true,
  };
}

async function send(
  space: string,
  aes: CryptoKey,
  key: string,
  why: SyncWhy | 'never',
): Promise<number> {
  const pack = packOfDevice();
  const names: Record<string, string> = {};
  for (const id of photoIds(pack)) {
    // eslint-disable-next-line no-await-in-loop -- small hashes, in order
    names[id] = await hashName(key, `photo:${id}`, 40);
  }
  const sent = store.get<{ sum?: string; at?: number }>('ldb.syncSent', {});
  const due =
    why !== 'never' &&
    Date.now() - (sent.at ?? 0) >= sendGap(why, state.view.tracking.peek());
  const photosLeft = await sendPhotos(space, aes, names, due);
  // Only the photos on the relay: the others would be asked for nothing.
  const up = photosUp();
  for (const [id, name] of Object.entries(names)) {
    if (up.has(name)) pack.photoNames[id] = name;
  }
  const text = JSON.stringify(pack);
  const sum = await hashName(text, 'sum');
  if (sum === sent.sum || !due) return photosLeft;
  await ask(`${space}/dev/${syncDevice()}`, {
    method: 'PUT',
    body: await seal(aes, text),
  });
  store.set('ldb.syncSent', { sum, at: Date.now() });
  // Taken again: the relay is no longer full.
  store.del(FULL_KEY);
  return photosLeft;
}

/**
 * The menus, in clear (no personal data), on the relay: read from the Mac
 * for the development of NavIn. Sent only when they changed.
 * @param relay - The relay address.
 * @returns When done.
 */
async function sendMenus(relay: string): Promise<void> {
  const file = menusFile();
  const { at: _at, ...kept } = file;
  // With what changed since the last time they were taken into NavIn.
  const menus = { ...kept, changes: menusChanges(file) };
  const text = JSON.stringify(menus);
  const sum = await hashName(text, 'menus', 16);
  if (store.get('ldb.syncMenus', '') === sum) return;
  await ask(`${relay}/menus`, {
    method: 'PUT',
    body: JSON.stringify({ ...menus, at: new Date().toISOString() }),
  });
  store.set('ldb.syncMenus', sum);
}

/** Photos without their picture on this device, not looked for again. */
const noPicture = new Set<string>();

/**
 * Send the photos the relay does not have, a few at a time.
 * @param space - The space on the relay.
 * @param aes - The key.
 * @param names - Id → name on the relay.
 * @param due - The round may send: otherwise only counted.
 * @returns How many are left to send.
 */
async function sendPhotos(
  space: string,
  aes: CryptoKey,
  names: Record<string, string>,
  due: boolean,
): Promise<number> {
  const up = photosUp();
  const todo = Object.entries(names).filter(
    ([, name]) => !up.has(name) && !noPicture.has(name),
  );
  const today = new Date().toISOString().slice(0, 10);
  const day = store.get<{ day?: string; n?: number }>('ldb.syncPhotosDay', {});
  const sentToday = day.day === today ? (day.n ?? 0) : 0;
  const most = due
    ? Math.max(0, Math.min(PHOTOS_PER_ROUND, PHOTOS_PER_DAY - sentToday))
    : 0;
  let sent = 0;
  /* eslint-disable no-await-in-loop -- one photo in memory at a time on a phone */
  for (const [id, name] of todo) {
    if (sent >= most) break;
    const photo = await getPhoto(id);
    const text = typeof photo === 'string' ? photo : await asDataUrl(photo);
    if (!text) {
      // Nothing to send: not listed, not counted, until NavIn starts again.
      noPicture.add(name);
      continue;
    }
    await ask(`${space}/ph/${name}`, {
      method: 'PUT',
      body: await seal(aes, text),
    });
    sent += 1;
    store.set('ldb.syncPhotosDay', { day: today, n: sentToday + sent });
    markUp([name]);
  }
  /* eslint-enable no-await-in-loop */
  return todo.filter(
    ([, name]) => !photosUp().has(name) && !noPicture.has(name),
  ).length;
}

async function asDataUrl(photo: unknown): Promise<string> {
  if (!(photo instanceof Blob)) return '';
  return new Promise((done) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      done(typeof reader.result === 'string' ? reader.result : '');
    });
    reader.addEventListener('error', () => {
      done('');
    });
    reader.readAsDataURL(photo);
  });
}
