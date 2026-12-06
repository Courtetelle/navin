import { signal } from '@preact/signals-react';

import { state } from '../../state/index.ts';
import type { LinePick } from '../prep/index.ts';

import type { ListKind } from './types.ts';

/**
 * The list whose lines are being picked (docs/STYLE.md, rule F11), to delete
 * or share several at once; `null`: none.
 */
export const pickKind = signal<ListKind | null>(null);

/** The ids of the lines checked. */
export const picked = signal<readonly string[]>([]);

// Leaving the screen ends the picking.
state.view.currentView.subscribe(() => {
  stopPick();
});

/**
 * Start picking the lines of a list, none checked.
 * @param kind - The list.
 */
export function startPick(kind: ListKind): void {
  pickKind.value = kind;
  picked.value = [];
}

/** Stop picking. */
export function stopPick(): void {
  pickKind.value = null;
  picked.value = [];
}

/**
 * Check or uncheck a line.
 * @param id - Its id.
 */
export function togglePicked(id: string): void {
  picked.value = picked.value.includes(id)
    ? picked.value.filter((one) => one !== id)
    : [...picked.value, id];
}

/**
 * The master box: check every line shown, or uncheck them all when all were.
 * @param ids - The lines shown.
 */
export function togglePickAll(ids: readonly string[]): void {
  const all = ids.every((id) => picked.value.includes(id));
  picked.value = all ? [] : [...ids];
}

/**
 * The box of a line while its list is picking; read during a render, it
 * follows the picking.
 * @param kind - The list.
 * @param id - The line.
 * @returns The box, or `undefined` when the list is not picking.
 */
export function pickOf(kind: ListKind, id: string): LinePick | undefined {
  if (pickKind.value !== kind) return undefined;
  return {
    on: picked.value.includes(id),
    onToggle: () => togglePicked(id),
  };
}
