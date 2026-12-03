/*
 * The home ports, gathered in a list like the boats (Corban, 29/11): one is
 * chosen in « Port d’attache » of a cruise or outing, which takes its name,
 * VHF, phones, site and coast station. Kept in `ldb.homePorts`, in the
 * backups and the synchronisation; an erased port is remembered so that
 * another device does not bring it back.
 */
import { signal } from '@preact/signals-react';

import { uid } from '../../lib/format.ts';
import { patchVoyage } from '../../state/index.ts';
import { store } from '../../storage/store.ts';
import { throwAway } from '../trash/trash.ts';

/** One home port of the list. */
export interface HomePort {
  id: string;
  /** Its name (« Saint-Quay-Portrieux, port d’Armor »). */
  name: string;
  /** A lake port (garde-port) or a sea port (VHF, coast station). */
  lake: boolean;
  /** Its fields, by the keys of « Port d’attache ». */
  fields: Record<string, string>;
  /** ISO time of its last change: the newer one wins. */
  mod: string;
}

/** The list and the ports erased. */
interface PortStore {
  list: HomePort[];
  gone: string[];
}

/** The fields of « Port d’attache » that belong to the port itself. */
export const PORT_KEYS: readonly string[] = [
  'vhfMarina',
  'telMarina',
  'gardeNom',
  'gardeTel',
  'webMarina',
  'coastStation',
];

const KEY = 'ldb.homePorts';

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

function cleanPort(raw: unknown): HomePort | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = text(item.id);
  const name = text(item.name);
  if (!id || !name) return null;
  const fields: Record<string, string> = {};
  const given = (item.fields ?? {}) as Record<string, unknown>;
  for (const key of PORT_KEYS) {
    const value = text(given[key]);
    if (value) fields[key] = value;
  }
  return { id, name, lake: item.lake === true, fields, mod: text(item.mod) };
}

function load(): PortStore {
  const raw = store.get<Partial<PortStore> | null>(KEY, null);
  const list = Array.isArray(raw?.list)
    ? raw.list.map(cleanPort).filter((port) => port !== null)
    : [];
  const gone = Array.isArray(raw?.gone)
    ? raw.gone.filter((id): id is string => typeof id === 'string')
    : [];
  return { list, gone };
}

/** The home ports, alphabetical. */
export const homePorts = signal<PortStore>(load());

function save(next: PortStore): void {
  const list = next.list.toSorted((one, two) =>
    one.name.localeCompare(two.name, 'fr'),
  );
  homePorts.value = { list, gone: next.gone };
  store.set(KEY, homePorts.value);
}

/**
 * Add a port to the list.
 * @param name - Its name.
 * @param lake - A lake port.
 * @param fields - Its fields.
 * @returns The port added.
 */
export function addHomePort(
  name: string,
  lake: boolean,
  fields: Readonly<Record<string, string>> = {},
): HomePort {
  const port = cleanPort({
    id: uid(),
    name: name.trim() || 'Nouveau port',
    lake,
    fields,
    mod: new Date().toISOString(),
  }) as HomePort;
  const now = homePorts.peek();
  save({ ...now, list: [...now.list, port] });
  return port;
}

/**
 * Change a port of the list.
 * @param id - The port.
 * @param patch - Its new name or fields.
 * @param patch.name - Its name.
 * @param patch.fields - Some of its fields.
 */
export function patchHomePort(
  id: string,
  patch: { name?: string; fields?: Readonly<Record<string, string>> },
): void {
  const now = homePorts.peek();
  save({
    ...now,
    list: now.list.map((port) =>
      port.id === id
        ? {
            ...port,
            name: patch.name ?? port.name,
            fields: { ...port.fields, ...patch.fields },
            mod: new Date().toISOString(),
          }
        : port,
    ),
  });
}

/**
 * Erase a port of the list; the cruises keep what they took from it.
 * @param id - The port.
 */
export function removeHomePort(id: string): void {
  const now = homePorts.peek();
  const port = now.list.find((item) => item.id === id);
  if (port) throwAway('ports', id, port.name, port);
  save({
    list: now.list.filter((port) => port.id !== id),
    gone: [...new Set([...now.gone, id])],
  });
}

/**
 * A port back from the Poubelle (rule D1).
 * @param port - The port.
 * @returns Always true.
 */
export function restoreHomePort(port: HomePort): true {
  const now = homePorts.peek();
  save({
    list: now.list.some((item) => item.id === port.id)
      ? now.list
      : [...now.list, port],
    gone: now.gone.filter((item) => item !== port.id),
  });
  return true;
}

/**
 * Choose a port for a cruise or outing: its name and fields fill
 * « Port d’attache ».
 * @param voyageId - The cruise or outing.
 * @param port - The port.
 */
export function chooseHomePort(voyageId: string, port: HomePort): void {
  patchVoyage(voyageId, (draft) => {
    draft.homePort = port.id;
    draft.info.ports = port.name;
    for (const key of PORT_KEYS) draft.info[key] = port.fields[key] ?? '';
  });
}

/**
 * The fields of a cruise that belong to its port, to save it in the list.
 * @param info - The fields of « Port d’attache ».
 * @returns Those of the port, filled.
 */
export function portFieldsOf(
  info: Readonly<Record<string, string>>,
): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const key of PORT_KEYS) {
    const value = info[key]?.trim();
    if (value) fields[key] = value;
  }
  return fields;
}

/**
 * The list, for a backup: only when there is something.
 * @returns The list and the ports erased, or null.
 */
export function homePortsBackup(): PortStore | null {
  const now = homePorts.peek();
  return now.list.length > 0 || now.gone.length > 0 ? now : null;
}

/**
 * The ports of a backup or of another device put with those here: unknown
 * ones added, newer versions taken, erased ones taken away.
 * @param received - The list received.
 */
export function mergeHomePorts(received: unknown): void {
  if (!received || typeof received !== 'object') return;
  const raw = received as Partial<PortStore>;
  const now = homePorts.peek();
  const gone = [
    ...new Set([
      ...now.gone,
      ...(Array.isArray(raw.gone)
        ? raw.gone.filter((id): id is string => typeof id === 'string')
        : []),
    ]),
  ];
  const list = now.list.filter((port) => !gone.includes(port.id));
  for (const port of Array.isArray(raw.list) ? raw.list.map(cleanPort) : []) {
    if (!port || gone.includes(port.id)) continue;
    const index = list.findIndex((item) => item.id === port.id);
    if (index === -1) list.push(port);
    else if (port.mod > (list[index]?.mod ?? '')) list[index] = port;
  }
  save({ list, gone });
}
