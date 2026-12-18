import { produce } from 'immer';

import type { Boat } from '../model/types.ts';
import { store } from '../storage/store.ts';

import { readBoats } from './boatsLoad.ts';
import { data } from './data.ts';
import { receivedWins, stampChanged } from './recordStamp.ts';

/** Load the boats, run their one-shot migrations and save them (legacy boot, lake.js 301-415). */
export function loadBoats(): void {
  data.boats.value = readBoats();
  saveBoats(true);
}

/**
 * Persist the boats (legacy `saveBoats`).
 * @param keepStamp - `true` keeps `ldb.boats.at` (merge of received data).
 * @returns `true` when written.
 */
export function saveBoats(keepStamp?: boolean): boolean {
  const boats = data.boats.value;
  if (keepStamp !== true) store.set('ldb.boats.at', new Date().toISOString());
  return store.set('ldb.boats', boats);
}

/**
 * Change the boats with an immer recipe, then save them; each boat changed
 * takes the time of its change, to travel alone to the other devices.
 * @param recipe - Mutates the draft list.
 * @param keepStamp - As in {@link saveBoats}, and no boat time either.
 * @returns `true` when written.
 */
export function updateBoats(
  recipe: (boats: Boat[]) => void,
  keepStamp?: boolean,
): boolean {
  const before = data.boats.value;
  const after = produce(before, recipe);
  data.boats.value = keepStamp === true ? after : stampChanged(before, after);
  return saveBoats(keepStamp);
}

/**
 * Change one boat with an immer recipe, then save the boats.
 * @param id - Boat id.
 * @param recipe - Mutates the draft boat.
 * @returns `false` when the boat is unknown or not written.
 */
export function updateBoat(id: string, recipe: (boat: Boat) => void): boolean {
  if (!boatById(id)) return false;
  return updateBoats((boats) => {
    const boat = boats.find((item) => item.id === id);
    if (boat) recipe(boat);
  });
}

/**
 * Delete a boat.
 * @param id - Boat id.
 * @returns `true` when written.
 */
export function removeBoat(id: string): boolean {
  data.boats.value = data.boats.value.filter((boat) => boat.id !== id);
  return saveBoats();
}

/**
 * Boat by id (legacy `boatById`).
 * @param id - Boat id.
 * @returns The boat, if any.
 */
export function boatById(id: string | null | undefined): Boat | undefined {
  return data.boats.value.find((boat) => boat.id === id);
}

/**
 * Restored or synchronised boats: unknown ones are added, and each boat
 * changed later than the one here replaces it; between boats never changed
 * since they carry their time, the newer list wins (legacy `mergeBoats`).
 * @param list - Boats from a backup or another device.
 * @param at - Stamp of the received list.
 */
export function mergeBoats(list: readonly Boat[], at = ''): void {
  const hereAt = store.get('ldb.boats.at', '');
  data.boats.value = produce(data.boats.value, (boats) => {
    for (const boat of list) {
      if (!boat?.id) continue;
      const position = boats.findIndex((item) => item.id === boat.id);
      const here = boats[position];
      if (!here) boats.push(boat);
      else if (receivedWins(boat, here, at, hereAt)) boats[position] = boat;
    }
  });
  if (at > hereAt) store.set('ldb.boats.at', at);
  saveBoats(true);
}
