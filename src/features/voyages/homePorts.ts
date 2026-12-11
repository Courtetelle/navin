/*
 * The home ports, gathered in a list like the boats (Corban, 29/11): one is
 * chosen in « Port d’attache » of a cruise or outing, which takes its name,
 * VHF, phones, site and coast station. Kept in `ldb.homePorts`, in the
 * backups and the synchronisation; an erased port is remembered so that
 * another device does not bring it back.
 */
import { signal } from '@preact/signals-react';

import { uid } from '../../lib/format.ts';
import type { ParsedSheet } from '../../model/portSheet.ts';
import {
  NOTES_KEY,
  SHEET_KEYS,
  parsePortSheet,
  withoutCites,
} from '../../model/portSheet.ts';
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
  /** Its fields, by the keys of « Port d’attache » and of its sheet. */
  fields: Record<string, string>;
  /** ISO time of its last change: the newer one wins. */
  mod: string;
  /**
   * Day its sheet was filled by an AI (`2026-12-11`): « À vérifier » until
   * `checked` (rule F18).
   * @default undefined
   */
  ai?: string;
  /**
   * The sailor has checked the sheet of the AI.
   * @default undefined
   */
  checked?: boolean;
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

/** The keys a port keeps: those of « Port d’attache », then its sheet. */
const KEPT_KEYS: readonly string[] = [
  ...PORT_KEYS,
  ...SHEET_KEYS.filter((key) => !PORT_KEYS.includes(key)),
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
  for (const key of KEPT_KEYS) {
    const value = text(given[key]);
    if (value) fields[key] = value;
  }
  const port: HomePort = {
    id,
    name,
    lake: item.lake === true,
    fields,
    mod: text(item.mod),
  };
  const ai = text(item.ai);
  if (ai) port.ai = ai;
  if (ai && item.checked === true) port.checked = true;
  return port;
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

/** The name of a port just added. */
export const NEW_PORT = 'Nouveau port';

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
    name: name.trim() || NEW_PORT,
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
  patch: {
    name?: string;
    fields?: Readonly<Record<string, string>>;
    checked?: boolean;
  },
): void {
  const now = homePorts.peek();
  save({
    ...now,
    list: now.list.map((port) =>
      port.id === id
        ? withoutEmpty({
            ...port,
            name: patch.name ?? port.name,
            fields: { ...port.fields, ...patch.fields },
            ...(patch.checked === undefined ? {} : { checked: patch.checked }),
            mod: new Date().toISOString(),
          })
        : port,
    ),
  });
}

/** A port without its empty fields nor a check of no sheet. */
function withoutEmpty(port: HomePort): HomePort {
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(port.fields)) {
    if (value.trim()) fields[key] = value;
  }
  const clean: HomePort = { ...port, fields };
  if (!clean.ai || !clean.checked) delete clean.checked;
  return clean;
}

/**
 * The sheet an AI answered fills the port (rule F18): each part it gives
 * replaces the same part, the others stay as they were (what the sailor
 * typed, his notes), the name too unless it is still « Nouveau port »; the
 * sheet is « À vérifier » again.
 * @param id - The port.
 * @param sheet - The sheet read from the answer.
 * @param day - The day, `2026-12-11`.
 */
export function fillHomePort(
  id: string,
  sheet: ParsedSheet,
  day = new Date().toISOString().slice(0, 10),
): void {
  const now = homePorts.peek();
  save({
    ...now,
    list: now.list.map((port) => {
      if (port.id !== id) return port;
      const fields: Record<string, string> = { ...port.fields };
      for (const [key, value] of Object.entries(sheet.fields)) {
        if (key !== NOTES_KEY) fields[key] = value;
      }
      const unnamed = !port.name.trim() || port.name === NEW_PORT;
      const filled: HomePort = {
        ...port,
        name: unnamed && sheet.name ? sheet.name : port.name,
        fields,
        ai: day,
        mod: new Date().toISOString(),
      };
      delete filled.checked;
      return filled;
    }),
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
    // Without the [n] of a sheet of an AI: the phone is called, the channel
    // said in the radio messages.
    for (const key of PORT_KEYS) {
      draft.info[key] = withoutCites(port.fields[key] ?? '');
    }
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

/** A port NavIn adds once to the list, with the sheet of its AI request. */
export interface PortSeed {
  /** Fixed, so that two devices add the same port. */
  id: string;
  /** The answer of the request, « FICHE NAVIN 1 … ». */
  text: string;
  /** The day of the sheet, `2026-12-11`. */
  day: string;
  /** Words of a port already in the list that is this one. */
  match: readonly string[];
  /**
   * The version of the sheets that corrected this one: it replaces the
   * copy of a device that the sailor has not changed nor checked.
   * @default undefined
   */
  fixed?: number;
}

const SEEDED = 'ldb.homePorts.seeded';

/** The version of the sheets of src/features/voyages/portSeeds.ts. */
export const PORT_SEEDS_VERSION = 5;

/**
 * Add the sheets of the cruising areas when this device has not yet: their
 * file is loaded only then.
 */
export function loadPortSeeds(): void {
  if (store.get<number>(SEEDED, 0) >= PORT_SEEDS_VERSION) return;
  void import('./portSeeds.ts').then(({ PORT_SEEDS }) =>
    seedHomePorts(PORT_SEEDS, PORT_SEEDS_VERSION),
  );
}

const folded = (text: string): string =>
  text
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036F]/gu, '')
    .toLowerCase();

/** The time NavIn gives a sheet it adds: still the same if never changed. */
const seededAt = (day: string): string => `${day}T00:00:00.000Z`;

/**
 * Add the sheets made for the cruising areas (Corban, 11/12/2026, Q1),
 * once per version: a port already in the list takes only the parts it
 * lacks, its name and fields unchanged; a port erased is not brought back;
 * a sheet corrected since replaces the copy nobody changed nor checked.
 * @param seeds - The ports and their sheets.
 * @param version - Their version: a newer one adds the new ports only.
 * @returns How many ports were added, completed or corrected.
 */
export function seedHomePorts(
  seeds: readonly PortSeed[],
  version: number,
): number {
  const before = store.get<number>(SEEDED, 0);
  if (before >= version) return 0;
  const now = homePorts.peek();
  const list = [...now.list];
  let count = 0;
  for (const seed of seeds) {
    if (now.gone.includes(seed.id)) continue;
    const sheet = parsePortSheet(seed.text);
    if (!sheet) continue;
    const at = list.findIndex((port) => port.id === seed.id);
    const added = list[at];
    if (added) {
      if (
        (seed.fixed ?? 0) > before &&
        !added.checked &&
        added.ai !== undefined &&
        added.mod === seededAt(added.ai)
      ) {
        list[at] = {
          ...added,
          fields: sheet.fields,
          ai: seed.day,
          mod: seededAt(seed.day),
        };
        count += 1;
      }
      continue;
    }
    const index = list.findIndex(
      (port) =>
        !port.lake &&
        seed.match.some((word) => folded(port.name).includes(folded(word))),
    );
    const known = list[index];
    if (known) {
      if (known.ai) continue;
      const fields = { ...known.fields };
      for (const [key, value] of Object.entries(sheet.fields)) {
        if (!fields[key]?.trim()) fields[key] = value;
      }
      list[index] = {
        ...known,
        fields,
        ai: seed.day,
        mod: new Date().toISOString(),
      };
    } else {
      list.push({
        id: seed.id,
        name: sheet.name,
        lake: false,
        fields: sheet.fields,
        mod: seededAt(seed.day),
        ai: seed.day,
      });
    }
    count += 1;
  }
  save({ list, gone: now.gone });
  store.set(SEEDED, version);
  return count;
}
