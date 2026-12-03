import type { ToastAction } from './view.ts';
import { view } from './view.ts';

let toastCounter = 0;

/**
 * Show a bubble (legacy `toast`). The shell renders `state.view.toast`, applies
 * the translation, the "one idea per line" split and the reading-time timer.
 * @param message - Text of the bubble.
 * @param force - Legacy second argument (kept for callers; bubbles always show).
 */
export function toast(message: string, force = false): void {
  toastCounter += 1;
  view.toast.value = { message, force, id: toastCounter };
}

/**
 * Show a bubble with buttons under its text, for a fixed time (« « Nom » est
 * dans la Poubelle » with Annuler for 8 s, rule C5).
 * @param message - Text of the bubble.
 * @param actions - Its buttons.
 * @param duration - How long it shows (ms).
 */
export function toastActions(
  message: string,
  actions: readonly ToastAction[],
  duration = 8000,
): void {
  toastCounter += 1;
  view.toast.value = {
    message,
    force: true,
    id: toastCounter,
    actions,
    duration,
  };
}

/** Hide the current bubble. */
export function clearToast(): void {
  view.toast.value = null;
}
