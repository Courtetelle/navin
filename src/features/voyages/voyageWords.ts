import { state } from '../../state/index.ts';

/**
 * The words of the open cruise (sea) or outing (lake).
 * @returns Whether it is a lake outing.
 */
export function openIsLake(): boolean {
  return Boolean(state.data.voyages.value.lake);
}

/**
 * The name of the open one.
 * @returns « croisière » or « sortie ».
 */
export function voyageWord(): string {
  return openIsLake() ? 'sortie' : 'croisière';
}

/**
 * The name of the open one, with its capital.
 * @returns « Croisière » or « Sortie ».
 */
export function voyageWordCap(): string {
  return openIsLake() ? 'Sortie' : 'Croisière';
}

/**
 * The back button of a chapter, to its cruise or outing.
 * @returns « ◀ Croisière » or « ◀ Sortie ».
 */
export function voyageBack(): string {
  return openIsLake() ? '◀ Sortie' : '◀ Croisière';
}
