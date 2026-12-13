import type { Signal } from '@preact/signals-react';
import { signal } from '@preact/signals-react';

/**
 * Two touches closer than this turn a button with two faces into the other
 * one (rules G13 and G14, Corban 12/12/2026).
 */
export const TWICE_MS = 2000;

/** A button with two faces, turned by two touches within 2 s. */
export interface TwoFaces<F extends string> {
  /** The face shown. */
  face: Signal<F>;
  /**
   * Show a face; the next touch counts as a first touch.
   * @param face - The face.
   */
  set: (face: F) => void;
  /**
   * A touch on a face: the second within 2 s on the same face turns the
   * button into the other one, and acts as a touch on it.
   * @param face - The face touched.
   * @param now - Time of the touch (ms).
   * @returns The face the touch acts as.
   */
  touch: (face: F, now?: number) => F;
  /** Forget the last touch: the next one is a first touch. */
  forget: () => void;
}

/**
 * A button with two faces, the same rule everywhere (rules G13 and G14):
 * two touches within 2 s turn it into the other face, and the second
 * touch already acts as a touch on it; the touch that turned it does not
 * count, the next one is a first touch again.
 * @param first - The face it starts on, at every launch.
 * @param second - The other face.
 * @param options - When it has two faces, and what to do on each change.
 * @param options.active - Whether the button has two faces now (else a
 *   touch keeps its face).
 * @param options.onSet - Told of each face shown.
 * @returns The faces.
 */
export function makeTwoFaces<F extends string>(
  first: F,
  second: F,
  options: { active?: () => boolean; onSet?: (face: F) => void } = {},
): TwoFaces<F> {
  const face = signal<F>(first);
  let last: { face: F; at: number } | null = null;
  const set = (next: F) => {
    last = null;
    face.value = next;
    options.onSet?.(next);
  };
  const touch = (touched: F, now = Date.now()): F => {
    if (options.active && !options.active()) return touched;
    if (last?.face === touched && now - last.at <= TWICE_MS) {
      const other = touched === first ? second : first;
      set(other);
      return other;
    }
    last = { face: touched, at: now };
    return touched;
  };
  const forget = () => {
    last = null;
  };
  return { face, set, touch, forget };
}
