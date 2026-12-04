import { effect, signal } from '@preact/signals-react';

import { store } from '../storage/store.ts';

/** Kept on this device only: each screen has its own eyes (rule A6). */
const KEY = 'ldb.textScale';

/** The sizes offered, from A− to A+: 85 %, 100 %, 115 %, 130 %. */
export const TEXT_STEPS: readonly number[] = [0.85, 1, 1.15, 1.3];

function kept(): number {
  const value = store.get<number>(KEY, 1);
  return TEXT_STEPS.includes(value) ? value : 1;
}

/** The size of the texts of NavIn on this device, 1 being the usual one. */
export const textScale = signal<number>(kept());

/**
 * One step smaller or larger, kept on this device.
 * @param step - −1 for A−, +1 for A+.
 * @returns The new size.
 */
export function stepTextScale(step: -1 | 1): number {
  const index = TEXT_STEPS.indexOf(textScale.peek());
  const next =
    TEXT_STEPS[Math.min(TEXT_STEPS.length - 1, Math.max(0, index + step))] ?? 1;
  textScale.value = next;
  store.set(KEY, next);
  return next;
}

/**
 * The texts of the screens follow the size chosen: the six sizes of rule A1
 * are multiplied by it (docs/STYLE.md, rule A6); the drawings keep theirs.
 * @returns Stop following it.
 */
export function followTextScale(): () => void {
  return effect(() => {
    document.documentElement.style.setProperty(
      '--fs-scale',
      String(textScale.value),
    );
  });
}
