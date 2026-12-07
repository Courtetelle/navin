import { produce } from 'immer';

import { coded } from '../model/numbering.ts';
import type { Mark } from '../model/types.ts';
import { store } from '../storage/store.ts';

import { data } from './data.ts';
import { examplesWanted } from './examplesWanted.ts';

/** Example marks: `[note, lat, lon]` (7 on Lake Geneva, 4 near Toulon). */
const EXAMPLE_MARKS: ReadonlyArray<readonly [string, number, number]> = [
  ['Bouée devant Morges', 46.5, 6.5],
  ['Large de Saint-Sulpice', 46.5, 6.56],
  ['Milieu du Grand-Lac', 46.45, 6.55],
  ['Large de Rolle', 46.445, 6.34],
  ['Large d’Ouchy', 46.495, 6.63],
  ['Large d’Évian', 46.42, 6.59],
  ['Large de Nyon', 46.37, 6.26],
  ['Sud de Porquerolles', 42.98, 6.2],
  ['Rade de Toulon', 43.085, 5.94],
  ['Large de Cassis', 43.19, 5.53],
  ['Large du cap Sicié', 43.03, 5.85],
];

/** The example marks by id, with their note, to recognise them. */
export const EXAMPLE_MARK_NOTES: Readonly<Record<string, string>> =
  Object.fromEntries(
    EXAMPLE_MARKS.map(([note], position) => [`exm${position + 1}`, note]),
  );

/**
 * Name of a mark from its number (legacy `markName`).
 * @param number - Sequence number.
 * @returns e.g. `M007`.
 */
export function markName(number: number): string {
  return `M${String(number).padStart(3, '0')}`;
}

/** Load the marks and add the example marks once (marks.js 9-29). */
export function loadMarks(): void {
  const marks = store.arr<Mark>('ldb.marks');
  data.marks.value = marks;
  if (!examplesWanted() || store.get('ldb.exMarks', false)) return;
  let sequence = store.get('ldb.markSeq', 0);
  const now = new Date().toISOString();
  for (const [position, [note, lat, lon]] of EXAMPLE_MARKS.entries()) {
    const id = `exm${position + 1}`;
    if (marks.some((mark) => mark.id === id)) continue;
    sequence += 1;
    marks.push({
      id,
      n: sequence,
      name: markName(sequence),
      at: now,
      lat,
      lon,
      depth: '',
      note,
    });
  }
  store.set('ldb.markSeq', sequence);
  saveMarks();
  store.set('ldb.exMarks', true);
}

/** Persist the marks with their stamp (legacy `saveMarks`). */
export function saveMarks(): void {
  store.set('ldb.marks', data.marks.value);
  store.set('ldb.marks.at', new Date().toISOString());
}

/**
 * Change the marks with an immer recipe, then save them.
 * @param recipe - Mutates the draft list.
 */
export function updateMarks(recipe: (marks: Mark[]) => void): void {
  data.marks.value = produce(data.marks.value, recipe);
  saveMarks();
}

/**
 * Restored marks: unknown ids are added, sorted by number, sequence kept ahead (legacy `mergeMarks`).
 * @param list - Marks from a backup.
 */
export function mergeMarks(list: unknown): void {
  if (!Array.isArray(list)) return;
  const received = list as Mark[];
  data.marks.value = produce(data.marks.value, (marks) => {
    for (const mark of received) {
      const at = marks.findIndex((item) => item.id === mark.id);
      if (at === -1) marks.push(mark);
      // A mark moved to another cruise on another device is newer there.
      else if ((mark.mod ?? '') > (marks[at]?.mod ?? '')) marks[at] = mark;
    }
    marks.sort((a, b) => a.n - b.n);
  });
  let highest = store.get('ldb.markSeq', 0);
  for (const mark of data.marks.value) highest = Math.max(highest, mark.n || 0);
  store.set('ldb.markSeq', highest);
  saveMarks();
  // Marks made on another device carry the same numbers: they take new ones.
  renumberDuplicateMarks();
}

/**
 * Two marks with the same number (`M009` made on two devices, then a
 * backup merged): the first saved keeps it, the others take the next free
 * numbers. A mark renamed with a text of its own is left as it is.
 * @returns How many marks took a new number.
 */
export function renumberDuplicateMarks(): number {
  const seen = new Set<string>();
  const again: string[] = [];
  const byTime = data.marks.value.toSorted((a, b) =>
    (a.at || '').localeCompare(b.at || ''),
  );
  for (const mark of byTime) {
    if (!/^M\d+$/u.test(mark.name.trim())) continue;
    if (seen.has(mark.name.trim())) again.push(mark.id);
    else seen.add(mark.name.trim());
  }
  if (again.length === 0) return 0;
  updateMarks((marks) => {
    for (const id of again) {
      const mark = marks.find((one) => one.id === id);
      if (!mark) continue;
      const number = nextMarkNumber(marks);
      mark.n = number;
      mark.name = markName(number);
    }
  });
  store.set('ldb.markSeq', nextMarkNumber(data.marks.value) - 1);
  return again.length;
}

/**
 * The number of a new mark: one after the highest `M###` name kept; a mark
 * renamed with a text of its own no longer counts. 1 when there is none.
 * @param marks - The marks kept.
 * @returns The number.
 */
export function nextMarkNumber(marks: readonly Mark[]): number {
  let highest = 0;
  for (const mark of marks) {
    const numbered = /^M(?<number>\d+)$/.exec(mark.name.trim())?.groups;
    if (numbered) highest = Math.max(highest, Number(numbered.number));
  }
  return highest + 1;
}

/**
 * Rename a mark with a text of one's own; an empty text gives back its
 * number (`M007`).
 * @param id - Mark id.
 * @param text - The new text.
 */
export function renameMark(id: string, text: string): void {
  updateMarks((marks) => {
    const found = marks.find((mark) => mark.id === id);
    if (!found) return;
    // A numbered mark keeps its code at the head of its name (F16).
    found.name =
      typeof found.code === 'string'
        ? coded(found.code, text)
        : text.trim() || markName(found.n);
    found.note = '';
  });
}

/**
 * Record a mark at a position (data part of legacy `addMark`; the map redraws itself).
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @param depth - Depth text.
 * @returns The new mark.
 */
export function addMark(lat: number, lon: number, depth?: string): Mark {
  const number = nextMarkNumber(data.marks.value);
  store.set('ldb.markSeq', number);
  const mark: Mark = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    n: number,
    name: markName(number),
    at: new Date().toISOString(),
    lat: Math.round(lat * 1e6) / 1e6,
    lon: Math.round(lon * 1e6) / 1e6,
    depth: depth || '',
    note: '',
  };
  // The active cruise or outing gathers the new marks.
  const voyage = data.voyageStore.peek().active;
  if (voyage) mark.voyage = voyage;
  updateMarks((marks) => {
    marks.push(mark);
  });
  return mark;
}

/**
 * Put a mark into a cruise or outing, or take it out.
 * @param id - Mark id.
 * @param voyage - Its id, or undefined.
 */
export function setMarkVoyage(id: string, voyage: string | undefined): void {
  updateMarks((marks) => {
    const mark = marks.find((item) => item.id === id);
    if (!mark) return;
    if (voyage) mark.voyage = voyage;
    else Reflect.deleteProperty(mark, 'voyage');
    mark.mod = new Date().toISOString();
  });
}

/**
 * Delete a mark.
 * @param id - Mark id.
 */
export function removeMark(id: string): void {
  data.marks.value = data.marks.value.filter((mark) => mark.id !== id);
  saveMarks();
}
