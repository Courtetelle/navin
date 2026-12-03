/*
 * A deletion asked by a finger (the long press of rule C1, or the 🗑 of a
 * swiped band): what leaves a list right after it is announced with
 * « Annuler »; what another device deleted is not.
 */

/** A list changed this soon after the long press was a deletion of the skipper. */
const FRESH_MS = 1500;

let askedAt = 0;

/** A long press has just confirmed a deletion. */
export function noteDeleteIntent(): void {
  askedAt = Date.now();
}

/**
 * Whether a deletion was just confirmed by a finger.
 * @returns True within 1.5 s of the long press.
 */
export function deleteIntended(): boolean {
  return Date.now() - askedAt < FRESH_MS;
}
