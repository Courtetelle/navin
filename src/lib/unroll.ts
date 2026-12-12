import type { Signal } from '@preact/signals-react';
import { signal } from '@preact/signals-react';

/**
 * Buttons that a touch unrolls beside another (＋ and − of the boat, the two
 * of Routes, Prolonger and Nouvelle trace, the row of NavIn) stay fully
 * shown this long… (rule G7: 3 s, one more than before, Corban 12/12/2026)
 */
export const UNROLL_SOLID_MS = 3000;
/** …then fade out over this long before they roll back. */
export const UNROLL_FADE_MS = 3000;

/** Buttons unrolled for a moment, then rolled back on their own. */
export interface Unroll {
  /** They are shown. */
  shown: Signal<boolean>;
  /** They are fading out (class `fading`). */
  fading: Signal<boolean>;
  /** Show them: 3 s fully, then 3 s fading out; again from the start. */
  show: () => void;
  /** Roll them back at once. */
  hide: () => void;
}

/**
 * Buttons unrolled with the same steps and times everywhere (rule G7): shown
 * fully, then fading out, then rolled back; a new touch starts again.
 * @returns Their state and what shows or hides them.
 */
export function makeUnroll(): Unroll {
  const shown = signal(false);
  const fading = signal(false);
  let fadeTimer: ReturnType<typeof setTimeout> | undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  const hide = () => {
    clearTimeout(fadeTimer);
    clearTimeout(hideTimer);
    shown.value = false;
    fading.value = false;
  };
  const show = () => {
    shown.value = true;
    fading.value = false;
    clearTimeout(fadeTimer);
    clearTimeout(hideTimer);
    fadeTimer = setTimeout(() => {
      fading.value = true;
    }, UNROLL_SOLID_MS);
    hideTimer = setTimeout(hide, UNROLL_SOLID_MS + UNROLL_FADE_MS);
  };
  return { shown, fading, show, hide };
}
