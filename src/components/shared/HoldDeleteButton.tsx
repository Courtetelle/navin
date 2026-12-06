import type { MouseEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';

import { useTr } from '../../i18n/useTr.ts';
import { buzz, buzzDeleted } from '../../lib/dom.ts';
import { holdScrollAnchoring } from '../../shell/scrollAnchor.ts';
import { noteDeleteIntent, toast } from '../../state/index.ts';

import type { ButtonProps } from './Button.tsx';
import { Button } from './Button.tsx';
import { HOLD_ASK } from './holdAsk.ts';

/** Props of {@link HoldDeleteButton}. */
interface HoldDeleteButtonProps extends Omit<ButtonProps, 'onClick'> {
  /** Runs 300 ms after a confirmed long press. */
  onDelete: () => void;
  /**
   * First line shown once armed.
   * @default '🗑 Appui long pour supprimer'
   */
  armedLabel?: ReactNode;
  /**
   * Shown once the long press is confirmed: « ✓ Supprimé », or the word of a
   * reset (« ✓ Fait »).
   * @default '✓ Supprimé'
   */
  doneLabel?: ReactNode;
  /**
   * A small button in a row (🗑 alone): armed, it only turns orange, and the
   * message says the rest.
   * @default false
   */
  compact?: boolean;
  /**
   * Runs on every tap, before the hold logic (legacy handlers often `buzz()` and
   * `stopPropagation()` first).
   * @default undefined
   */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
}

type Phase = 'idle' | 'asking' | 'done';

/**
 * The one way to delete, or to undo what was entered (rule C1 of
 * docs/STYLE.md): the first tap turns the button orange (`hold-ask`) with
 * « appui long pour confirmer · sinon rien dans 5 s »; a 650 ms press shows
 * `✓ Supprimé` (`lp-ok`) and acts 300 ms later; 5 s without a press
 * restores it.
 * @param props - Button props, the action, the armed and done labels.
 * @returns The button.
 */
export function HoldDeleteButton({
  onDelete,
  armedLabel = '🗑 Appui long pour supprimer',
  doneLabel = '✓ Supprimé',
  compact = false,
  onClick,
  className = 'btn',
  children,
  ...rest
}: HoldDeleteButtonProps) {
  const tr = useTr();
  const [phase, setPhase] = useState<Phase>('idle');
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const action = useRef(onDelete);
  useEffect(() => {
    action.current = onDelete;
  });
  useEffect(() => {
    if (phase !== 'asking') return undefined;
    const timer = setTimeout(() => setPhase('idle'), 5000);
    return () => clearTimeout(timer);
  }, [phase]);
  useEffect(() => () => clearTimeout(press.current), []);

  const release = () => clearTimeout(press.current);
  const classes = [className];
  if (phase === 'asking') classes.push('hold-ask');
  if (phase === 'done') classes.push('lp-ok');
  let content: ReactNode = children;
  if (phase === 'asking') {
    content = compact ? (
      children
    ) : (
      <>
        {typeof armedLabel === 'string' ? tr(armedLabel) : armedLabel}
        <small>{tr('appui long pour confirmer · sinon rien dans 5 s')}</small>
      </>
    );
  } else if (phase === 'done') {
    content = compact
      ? '✓'
      : typeof doneLabel === 'string'
        ? tr(doneLabel)
        : doneLabel;
  }
  return (
    <Button
      {...rest}
      className={classes.join(' ')}
      onClick={(event) => {
        onClick?.(event);
        if (phase === 'done') return;
        if (phase === 'asking') {
          buzz();
          toast(HOLD_ASK);
          return;
        }
        if (compact) toast(`${HOLD_ASK} · sinon rien dans 5 s`);
        setPhase('asking');
      }}
      onPointerDown={() => {
        if (phase !== 'asking') return;
        clearTimeout(press.current);
        press.current = setTimeout(() => {
          buzzDeleted();
          setPhase('done');
          setTimeout(() => {
            holdScrollAnchoring();
            noteDeleteIntent();
            action.current();
          }, 300);
        }, 650);
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(event) => {
        if (phase !== 'idle') event.preventDefault();
      }}
    >
      {content}
    </Button>
  );
}
