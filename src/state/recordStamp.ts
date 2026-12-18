/**
 * The time of the last change of each record of a list that travels between
 * the devices (fiches, bateaux): `mod`. Each record then goes alone from one
 * device to the others, the one changed last winning, instead of the whole
 * list (Corban, 18/12/2026: a passport changed on X never reached T nor P).
 */

/** A record of such a list. */
interface Stamped {
  id: string;
  mod?: unknown;
  [key: string]: unknown;
}

/**
 * A value with nothing in it: missing, empty text, empty list.
 * @param value - The value.
 * @returns Whether it is empty.
 */
function empty(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  );
}

/**
 * Two values hold the same thing, whatever the order of their keys; an empty
 * value is the same as a missing one (a card saved again from its form
 * leaves its empty fields out).
 * @param first - A value.
 * @param second - Another.
 * @param top - The records themselves: their time `mod` is not compared.
 * @returns Whether they are the same.
 */
export function sameContent(
  first: unknown,
  second: unknown,
  top = true,
): boolean {
  if (first === second || (empty(first) && empty(second))) return true;
  if (
    typeof first !== 'object' ||
    typeof second !== 'object' ||
    first === null ||
    second === null ||
    Array.isArray(first) !== Array.isArray(second)
  ) {
    return false;
  }
  if (Array.isArray(first) && Array.isArray(second)) {
    return (
      first.length === second.length &&
      first.every((item, at) => sameContent(item, second[at], false))
    );
  }
  const one = first as Record<string, unknown>;
  const other = second as Record<string, unknown>;
  for (const key of new Set([...Object.keys(one), ...Object.keys(other)])) {
    if (top && key === 'mod') continue;
    if (!sameContent(one[key], other[key], false)) return false;
  }
  return true;
}

/**
 * After a change here: a record changed takes the time of the change; the
 * others keep the time they had, even when the change rebuilt them as they
 * were. A record that comes with another time of its own (a newer copy)
 * keeps it.
 * @param before - The list before the change.
 * @param after - The list after it.
 * @param now - The time of the change.
 * @returns The list, stamped.
 */
export function stampChanged<T extends Stamped>(
  before: readonly T[],
  after: readonly T[],
  now = new Date().toISOString(),
): T[] {
  const old = new Map(before.map((record) => [record.id, record]));
  return after.map((record) => {
    const was = old.get(record.id);
    // A new record is only here: it takes a time at its first change.
    if (!was || was === record) return record;
    if (record.mod !== undefined && record.mod !== was.mod) return record;
    if (!sameContent(was, record)) return { ...record, mod: now };
    return record.mod === was.mod ? record : { ...record, mod: was.mod };
  });
}

/**
 * The time of a record, empty when it was never changed since NavIn keeps it.
 * @param record - The record.
 * @returns Its time.
 */
function timeOf(record: Stamped): string {
  return typeof record.mod === 'string' ? record.mod : '';
}

/**
 * A record received from another device replaces the one here: the one
 * changed last wins; one changed since NavIn keeps the time beats one never
 * changed since; between two records without time, the newer list, as
 * before.
 * @param received - The record received.
 * @param here - The record here, same id.
 * @param receivedAt - The time of the list received.
 * @param hereAt - The time of the list here.
 * @returns Whether the received one replaces it.
 */
export function receivedWins(
  received: Stamped,
  here: Stamped,
  receivedAt: string,
  hereAt: string,
): boolean {
  const theirs = timeOf(received);
  const mine = timeOf(here);
  if (theirs || mine) return theirs > mine;
  return receivedAt > hereAt;
}
