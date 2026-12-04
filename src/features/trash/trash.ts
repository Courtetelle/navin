/*
 * The Poubelle (Paramétrages › 🗑 Poubelle, Corban 27/11/2026): every record
 * deleted, here or on another device of the skipper, is kept 30 days and can
 * be taken back one by one, to the list it came from. Its content waits in the
 * photo database (a navigation can be large), its line in `ldb.trash`.
 */

import { effect, signal } from '@preact/signals-react';

import { fmtShortDate } from '../../lib/format.ts';
import type { AlertRecord } from '../../model/alertLog.ts';
import type { ChecklistBase } from '../../model/logTypes.ts';
import type { NavRoute } from '../../model/routes.ts';
import type {
  Boat,
  CrewSet,
  CruiseMeta,
  Mark,
  Member,
  SosLog,
} from '../../model/types.ts';
import type { Voyage } from '../../model/voyages.ts';
import {
  ALERT_MOST,
  alertLog,
  deleteIntended,
  hooks,
  mergeAlerts,
  mergeBoats,
  mergeMarks,
  mergeMembers,
  mergeRoutes,
  state,
  toast,
  toastActions,
  updateCkLib,
  updateCrewSets,
  updateSosLogs,
  updateVoyageStore,
} from '../../state/index.ts';
import {
  TRASH_PREFIX,
  binnedPhotos,
  dropPhoto,
  emptyPhotoBin,
  getPhoto,
  keepPhotos,
  putPhoto,
} from '../../storage/photos.ts';
import { store } from '../../storage/store.ts';
import type { SavedRouting } from '../map/routingState.ts';
import { mergeRoutings, savedRoutings } from '../map/routingState.ts';

/** What can go to the Poubelle (the kinds the synchronisation follows). */
export type TrashKind =
  | 'cruises'
  | 'voyages'
  | 'boats'
  | 'members'
  | 'crewSets'
  | 'marks'
  | 'routes'
  | 'routings'
  | 'sosLogs'
  | 'alerts'
  | 'ports'
  | 'ckBases'
  | 'phones'
  | 'entries'
  | 'plans'
  | 'questions'
  | 'docs'
  | 'files'
  | 'photos';

/** One record of the Poubelle. */
export interface TrashLine {
  /** `kind:id`. */
  key: string;
  kind: TrashKind;
  id: string;
  /** Its name, as the list showed it. */
  label: string;
  /** When it was deleted (ms). */
  at: number;
}

/** A record is kept this long. */
export const TRASH_MS = 30 * 24 * 3600 * 1000;
const KEY = 'ldb.trash';

/** Where each kind goes back to, for the Poubelle. */
export const TRASH_PLACES: Readonly<Record<TrashKind, string>> = {
  cruises: 'Navigations',
  voyages: 'Données › Croisières',
  boats: 'Données › Bateaux',
  members: 'Données › Équipages, fiches',
  crewSets: 'Données › Équipages',
  marks: 'Marques',
  routes: 'Routes',
  routings: 'Routages',
  sosLogs: 'Journal SOS',
  alerts: 'Journal des alertes',
  ports: 'Données › Ports d’attache',
  ckBases: 'Données › Mes check-lists',
  phones: 'Téléphone › Répertoire',
  entries: 'Journal de bord',
  plans: 'Croisière › Projets d’itinéraire',
  questions: 'Croisière › Questions',
  docs: 'Documents',
  files: 'Documents obligatoires à bord',
  photos: 'Photos',
};

/** What each line is, first word of its line in the Poubelle (rule D5). */
export const TRASH_KIND_NAMES: Readonly<Record<TrashKind, string>> = {
  cruises: 'Navigation',
  voyages: 'Croisière',
  boats: 'Bateau',
  members: 'Fiche',
  crewSets: 'Équipage',
  marks: 'Marque',
  routes: 'Route',
  routings: 'Routage',
  sosLogs: 'Journal SOS',
  alerts: 'Alerte',
  ports: 'Port',
  ckBases: 'Check-list',
  phones: 'Contact',
  entries: 'Entrée du journal',
  plans: 'Projet',
  questions: 'Question',
  docs: 'Document',
  files: 'Document',
  photos: 'Photo',
};

/**
 * How a kind kept by its own feature comes back: `true`, or why it cannot
 * (« Ouvrir la navigation … »); and what to free when it is deleted for good.
 */
interface TrashHandler {
  putBack: (content: unknown) => true | string | Promise<true | string>;
  purge?: (id: string) => Promise<void>;
}

const handlers = new Map<TrashKind, TrashHandler>();

/**
 * Tell the Poubelle how a kind comes back (the features that delete it).
 * @param kind - The kind.
 * @param handler - Its way back.
 */
export function registerTrashKind(
  kind: TrashKind,
  handler: TrashHandler,
): void {
  handlers.set(kind, handler);
}

/** Opens the Poubelle (Paramétrages › 🗑 Poubelle), given by the shell. */
let openPoubelle: (() => void) | null = null;

/**
 * Who opens the Poubelle, from the message of a deletion or from Données.
 * @param open - Opens it.
 */
export function whenOpenTrash(open: () => void): void {
  openPoubelle = open;
}

/** Open the Poubelle (rule D7). */
export function openTrash(): void {
  openPoubelle?.();
}

/** The records of the Poubelle, newest first. */
export const trashLines = signal<readonly TrashLine[]>(
  store.get<TrashLine[]>(KEY, []),
);

/** Told when a record comes back (the synchronisation brings it back everywhere). */
let onRestored: ((kind: TrashKind, id: string) => void) | null = null;

/**
 * Who is told when a record comes back.
 * @param listener - The listener.
 */
export function whenRestored(
  listener: (kind: TrashKind, id: string) => void,
): void {
  onRestored = listener;
}

function save(next: readonly TrashLine[]): void {
  trashLines.value = next;
  store.set(KEY, next);
}

/**
 * Put a deleted record in the Poubelle.
 * @param kind - Its kind.
 * @param id - Its id.
 * @param label - Its name.
 * @param content - What brings it back.
 */
export function throwAway(
  kind: TrashKind,
  id: string,
  label: string,
  content: unknown,
): void {
  const key = `${kind}:${id}`;
  const line: TrashLine = {
    key,
    kind,
    id,
    label: label || 'Sans nom',
    at: Date.now(),
  };
  save([line, ...trashLines.peek().filter((item) => item.key !== key)]);
  void putPhoto(`${TRASH_PREFIX}${key}`, JSON.stringify(content)).catch(
    () => undefined,
  );
  if (deleteIntended()) announce(line);
}

let announced: TrashLine[] = [];

/**
 * What a finger just deleted: « « Nom » est dans la Poubelle », with Annuler
 * for 8 s and the way to the Poubelle (rules C5 and D7); several at once
 * make one message.
 * @param line - The record thrown away.
 */
function announce(line: TrashLine): void {
  announced.push(line);
  if (announced.length > 1) return;
  // After the deleting code, so it covers its own « Supprimé » bubble.
  queueMicrotask(() => {
    const lines = announced;
    announced = [];
    const [first] = lines;
    if (!first) return;
    toastActions(
      lines.length === 1
        ? `« ${first.label} » est dans la Poubelle`
        : `${lines.length} éléments sont dans la Poubelle`,
      [
        {
          label: 'Annuler',
          run: () => {
            void restoreLines(lines);
          },
        },
        { label: '🗑 Poubelle', run: openTrash },
      ],
    );
  });
}

async function restoreLines(lines: readonly TrashLine[]): Promise<void> {
  let back = 0;
  let why = '';
  /* eslint-disable no-await-in-loop -- one after the other, as one by one */
  for (const line of lines) {
    const answer = await restoreTrash(line.key);
    if (answer === null) back += 1;
    else why = answer;
  }
  /* eslint-enable no-await-in-loop */
  if (lines.length === 1 && back === 1) {
    toast(`« ${lines[0]?.label ?? ''} » est de retour`);
  } else if (back === lines.length) {
    toast(`${back} éléments sont de retour`);
  } else {
    toast(why || `${back} sur ${lines.length} de retour`);
  }
}

/** Said when a record cannot come back on this device. */
const NOT_HERE = 'Impossible de le récupérer sur cet appareil';

/**
 * Take a record back from the Poubelle, to its list.
 * @param key - `kind:id`.
 * @returns `null` when it came back, else why not.
 */
export async function restoreTrash(key: string): Promise<string | null> {
  const line = trashLines.peek().find((item) => item.key === key);
  if (!line) return NOT_HERE;
  const raw = await getPhoto(`${TRASH_PREFIX}${key}`);
  if (typeof raw !== 'string') return NOT_HERE;
  const content = JSON.parse(raw) as unknown;
  const before = trashLines.peek();
  // Its own line goes first, so the watch does not think it new.
  save(before.filter((item) => item.key !== key));
  const handler = handlers.get(line.kind);
  const answer = handler
    ? await handler.putBack(content)
    : putBack(line.kind, content);
  if (answer !== true) {
    save([line, ...trashLines.peek().filter((item) => item.key !== key)]);
    return answer;
  }
  keepPhotos(binnedPhotos().filter((id) => raw.includes(id)));
  await dropPhoto(`${TRASH_PREFIX}${key}`);
  onRestored?.(line.kind, line.id);
  return null;
}

function putBack(kind: TrashKind, content: unknown): true | string {
  switch (kind) {
    case 'cruises': {
      const { meta, keys } = content as {
        meta: CruiseMeta;
        keys: Record<string, unknown>;
      };
      for (const [key, value] of Object.entries(keys)) store.set(key, value);
      const { data } = state;
      if (!data.index.peek().some((line) => line.id === meta.id)) {
        data.index.value = [...data.index.peek(), meta];
        store.set('ldb.index', data.index.value);
      }
      return true;
    }
    case 'voyages': {
      const voyage = content as Voyage;
      updateVoyageStore((draft) => {
        if (!draft.list.some((item) => item.id === voyage.id)) {
          draft.list.push(voyage);
        }
      });
      return true;
    }
    case 'boats': {
      mergeBoats([content as Boat]);
      return true;
    }
    case 'members': {
      mergeMembers([content as Member]);
      return true;
    }
    case 'crewSets': {
      const set = content as CrewSet;
      updateCrewSets((sets) => {
        if (!sets.some((item) => item.id === set.id)) sets.push(set);
      });
      return true;
    }
    case 'marks': {
      mergeMarks([content as Mark]);
      return true;
    }
    case 'routes': {
      mergeRoutes([content as NavRoute]);
      return true;
    }
    case 'routings': {
      mergeRoutings([content as SavedRouting]);
      return true;
    }
    case 'sosLogs': {
      const log = content as SosLog;
      updateSosLogs((logs) => {
        if (!logs.some((item) => item.id === log.id)) logs.push(log);
      });
      return true;
    }
    case 'alerts': {
      mergeAlerts([content as AlertRecord]);
      return true;
    }
    case 'ckBases': {
      const base = content as ChecklistBase;
      updateCkLib((bases) => {
        if (!bases.some((item) => item.id === base.id)) bases.push(base);
      });
      return true;
    }
    // Kept by their own features (registerTrashKind).
    case 'ports':
    case 'phones':
    case 'entries':
    case 'plans':
    case 'questions':
    case 'docs':
    case 'files':
    case 'photos': {
      return NOT_HERE;
    }
    default:
      return NOT_HERE;
  }
}

/**
 * Delete records of the Poubelle for good, at once.
 * @param keys - Their `kind:id`.
 * @returns When done.
 */
export async function purgeTrash(keys: readonly string[]): Promise<void> {
  const gone = new Set(keys);
  const lines = trashLines.peek().filter((line) => gone.has(line.key));
  save(trashLines.peek().filter((line) => !gone.has(line.key)));
  /* eslint-disable no-await-in-loop -- one IndexedDB delete at a time */
  for (const key of keys) await dropPhoto(`${TRASH_PREFIX}${key}`);
  for (const line of lines) await handlers.get(line.kind)?.purge?.(line.id);
  /* eslint-enable no-await-in-loop */
}

/**
 * Forget the records kept more than 30 days, and free the photos of the bin.
 * @param now - Current time.
 * @returns When done.
 */
export async function emptyOldTrash(now = Date.now()): Promise<void> {
  const old = trashLines.peek().filter((line) => now - line.at > TRASH_MS);
  if (old.length > 0) {
    save(trashLines.peek().filter((line) => now - line.at <= TRASH_MS));
    /* eslint-disable no-await-in-loop -- one IndexedDB delete at a time */
    for (const line of old) {
      await dropPhoto(`${TRASH_PREFIX}${line.key}`);
      await handlers.get(line.kind)?.purge?.(line.id);
    }
    /* eslint-enable no-await-in-loop */
  }
  await emptyPhotoBin(now);
}

/* ---------- The watch of the lists ---------- */

interface Watched<Item> {
  kind: TrashKind;
  items: () => readonly Item[];
  idOf: (item: Item) => string;
  labelOf: (item: Item) => string;
}

function memberName(member: Member): string {
  return [member.prenom, member.nom]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');
}

function watched(): Array<Watched<never>> {
  const { data } = state;
  const lists: Array<Watched<never>> = [
    {
      kind: 'voyages',
      items: () => data.voyageStore.value.list,
      idOf: (voyage: Voyage) => voyage.id,
      labelOf: (voyage: Voyage) => voyage.name,
    },
    {
      kind: 'boats',
      items: () => data.boats.value,
      idOf: (boat: Boat) => boat.id,
      labelOf: (boat: Boat) => boat.info.boat ?? '',
    },
    {
      kind: 'members',
      items: () => data.members.value,
      idOf: (member: Member) => member.id,
      labelOf: memberName,
    },
    {
      kind: 'crewSets',
      items: () => data.crewSets.value,
      idOf: (set: CrewSet) => set.id,
      labelOf: (set: CrewSet) => set.name || set.ident || '',
    },
    {
      kind: 'marks',
      items: () => data.marks.value,
      idOf: (mark: Mark) => mark.id,
      labelOf: (mark: Mark) => mark.name ?? '',
    },
    {
      kind: 'routes',
      items: () => data.routes.value,
      idOf: (route: NavRoute) => route.id,
      labelOf: (route: NavRoute) => route.name ?? '',
    },
    {
      kind: 'routings',
      items: () => savedRoutings.value,
      idOf: (item: SavedRouting) => item.id,
      labelOf: (item: SavedRouting) => item.shown.name ?? '',
    },
    {
      kind: 'sosLogs',
      items: () => data.sosLogs.value,
      idOf: (log: SosLog) => log.id,
      labelOf: (log: SosLog) =>
        `SOS ${log.start ? fmtShortDate(new Date(log.start)) : ''}`.trim(),
    },
    {
      kind: 'ckBases',
      items: () => data.ckLib.value,
      idOf: (base: ChecklistBase) => base.id,
      labelOf: (base: ChecklistBase) => base.name,
    },
    {
      kind: 'alerts',
      items: () => alertLog.value,
      idOf: (alert: AlertRecord) => alert.id,
      labelOf: (alert: AlertRecord) =>
        `${alert.title} · ${fmtShortDate(new Date(alert.t))}`,
    },
  ] as unknown as Array<Watched<never>>;
  return lists;
}

/**
 * Watch the lists: what leaves one goes to the Poubelle, what comes back
 * (from another device) leaves it. Started once the data is loaded.
 */
export function watchTrash(): void {
  hooks.cruiseGone = (id, keys) => {
    const meta = state.data.index.peek().find((line) => line.id === id);
    if (!meta) return;
    throwAway('cruises', id, meta.name, { meta, keys });
  };
  for (const list of watched()) watchList(list);
  // A navigation brought back by another device leaves the Poubelle.
  effect(() => {
    const ids = new Set(state.data.index.value.map((line) => line.id));
    const back = trashLines
      .peek()
      .filter((line) => line.kind === 'cruises' && ids.has(line.id));
    if (back.length > 0) forget(back);
  });
  void emptyOldTrash();
}

function watchList<Item>({ kind, items, idOf, labelOf }: Watched<Item>): void {
  let before = new Map<string, Item>();
  let first = true;
  effect(() => {
    const now = items();
    const next = new Map(now.map((item) => [idOf(item), item] as const));
    if (!first) {
      // The oldest alerts beyond the limit of the journal are not deleted.
      const capped = kind === 'alerts' && now.length >= ALERT_MOST;
      for (const [id, item] of before) {
        if (next.has(id) || capped) continue;
        throwAway(kind, id, labelOf(item), item);
      }
      const back = trashLines
        .peek()
        .filter(
          (line) =>
            line.kind === kind && next.has(line.id) && !before.has(line.id),
        );
      if (back.length > 0) forget(back);
    }
    first = false;
    before = next;
  });
}

function forget(lines: readonly TrashLine[]): void {
  const keys = new Set(lines.map((line) => line.key));
  save(trashLines.peek().filter((line) => !keys.has(line.key)));
  for (const key of keys) void dropPhoto(`${TRASH_PREFIX}${key}`);
}
