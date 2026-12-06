import type { ReactNode } from 'react';

import { useTr } from '../../i18n/useTr.ts';

import { Button } from './Button.tsx';

/** Props of {@link PickLine}. */
interface PickLineProps {
  /** Id of the line, as `data-pick`. */
  id: string | null | undefined;
  /** Its name, read aloud with its box. */
  name: string;
  /** Checked. */
  on: boolean;
  /** Check or uncheck it. */
  onToggle: () => void;
  /** The line as shown, which answers nothing while it is picked. */
  children: ReactNode;
}

/**
 * A line of a list picking its lines (docs/STYLE.md, rule F11): its box on
 * the left; a touch anywhere on the line reaches the box.
 * @param props - The line, its box and its content.
 * @returns The line.
 */
export function PickLine({ id, name, on, onToggle, children }: PickLineProps) {
  const tr = useTr();
  return (
    <label
      className={on ? 'swipe-row pick-row on' : 'swipe-row pick-row'}
      data-pick={id || undefined}
    >
      <Button
        className={on ? 'btn check pick-box on' : 'btn check pick-box'}
        aria-pressed={on}
        aria-label={`${tr('Choisir')} « ${name.slice(0, 60)} »`}
        onClick={onToggle}
      >
        <span className="box">{on ? '✔' : ''}</span>
      </Button>
      <div className="pick-body" inert>
        {children}
      </div>
    </label>
  );
}
