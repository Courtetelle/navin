import { signal } from '@preact/signals-react';
import { useLayoutEffect } from 'react';

/**
 * A step a screen adds to the way under the title line (rule E8): a layer
 * of the screen itself, which the history of the screens does not know
 * (the layers of Prévisions are parts of Météo: « Prévisions › Bise »).
 */
export interface TrailStep {
  /** What the step says, the title of that layer. */
  name: string;
  /** Unique among the steps, for the tests (`data-path`). */
  key: string;
  /** Opens that layer. */
  open: () => void;
}

/** The steps the screen shown adds after the screens of the history. */
export const pathTrail = signal<readonly TrailStep[]>([]);

/**
 * Add the layers above the one shown to the way under the title line, while
 * the screen is shown.
 * @param steps - The layers, from the top.
 */
export function usePathTrail(steps: readonly TrailStep[]): void {
  const keys = steps.map((step) => `${step.key}=${step.name}`).join('|');
  useLayoutEffect(() => {
    pathTrail.value = steps;
    return () => {
      pathTrail.value = [];
    };
    // The steps are new objects at each render: their keys and names say when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);
}
