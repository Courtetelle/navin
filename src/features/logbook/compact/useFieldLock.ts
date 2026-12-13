import type { MouseEvent, PointerEvent, RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';

import { buzz, openLink } from '../../../lib/dom.ts';
import type { FieldDefinition } from '../../../model/field.ts';
import { toast } from '../../../state/index.ts';

/** State and handlers of a protected input. */
interface FieldLock {
  readOnly: boolean;
  /** Classes of the input. */
  classes: string[];
  handlers: {
    onPointerDown: (event: PointerEvent) => void;
    onPointerUp: () => void;
    onPointerLeave: () => void;
    onPointerCancel: () => void;
    onClick: (event: MouseEvent<HTMLInputElement>) => void;
    onContextMenu: (event: MouseEvent) => void;
  };
  /** The input lost the focus. */
  onBlur: () => void;
}

/**
 * Protected input (critical navigation value, phone or mail): once filled it is
 * read-only. A tap explains (or calls / writes), a 650 ms press opens it until
 * the focus leaves. On a card read (`reading`), the long press is the copy
 * menu of the phone (rule F15, Corban 6/12): only the tap that calls or
 * writes stays; the pencil changes the card.
 * @param field - Field (`lock` or `contact`).
 * @param text - Current text.
 * @param focused - The input has the focus.
 * @param input - The input.
 * @param reading - The card is read, not changed.
 * @returns Lock state and handlers.
 */
export function useFieldLock(
  field: FieldDefinition,
  text: string,
  focused: boolean,
  input: RefObject<HTMLInputElement | null>,
  reading = false,
): FieldLock {
  const protectedField = Boolean(field.lock || field.contact);
  const filled = protectedField && text.trim() !== '';
  const [closed, setClosed] = useState(filled);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const justOpened = useRef(false);
  useEffect(() => {
    if (!asking) return undefined;
    const timer = setTimeout(() => setAsking(false), 2500);
    return () => clearTimeout(timer);
  }, [asking]);
  useEffect(() => () => clearTimeout(press.current), []);
  if (!focused && !open && closed !== filled) setClosed(filled);

  const release = () => clearTimeout(press.current);
  const label = field.label || 'Cette donnée';
  const locked = closed && !open;
  const classes: string[] = [];
  if (locked) classes.push(field.contact ? 'contact-on' : 'locked');
  if (locked && asking) classes.push('lock-ask');
  if (open) classes.push('unlocked');
  // The long press opens the input and gives it the keyboard. Android ends a
  // long press with its own menu (contextmenu) and may cancel the pointer
  // before 650 ms: the menu opens it too (Corban, 13/12, passport on X).
  const unlock = () => {
    clearTimeout(press.current);
    if (open) return;
    setOpen(true);
    setAsking(false);
    justOpened.current = true;
    buzz();
    toast(`${label} : modification autorisée · saisissez`);
    // Writable before the focus, so that the keyboard comes at once.
    input.current?.removeAttribute('readonly');
    input.current?.focus();
  };
  return {
    readOnly: locked,
    classes,
    onBlur: () => setOpen(false),
    handlers: {
      onPointerDown: () => {
        if (!locked || reading) return;
        clearTimeout(press.current);
        press.current = setTimeout(unlock, 650);
      },
      onPointerUp: () => {
        release();
        if (justOpened.current) input.current?.focus();
      },
      onPointerLeave: release,
      onPointerCancel: release,
      onContextMenu: (event) => {
        if (!protectedField || reading) return;
        event.preventDefault();
        if (locked) unlock();
      },
      onClick: (event) => {
        if (!protectedField) return;
        if (reading) {
          if (locked && field.contact) {
            event.preventDefault();
            callOrWrite(field, text, input.current, true);
          }
          return;
        }
        if (locked && field.contact) {
          event.preventDefault();
          callOrWrite(field, text, input.current, false);
        } else if (locked) {
          event.preventDefault();
          input.current?.blur();
          buzz();
          setAsking(true);
          toast(
            `${label} : donnée de navigation protégée · appui long sur la case pour la modifier · sinon la valeur reste`,
          );
        } else if (justOpened.current) {
          justOpened.current = false;
          input.current?.focus();
        }
      },
    },
  };
}

/**
 * A tap on a phone or a mail filled: call it or write to it.
 * @param field - The field (`contact`).
 * @param text - Its text.
 * @param input - The input, left.
 * @param reading - The card is read: no « appui long pour modifier ».
 */
function callOrWrite(
  field: FieldDefinition,
  text: string,
  input: HTMLInputElement | null,
  reading: boolean,
): void {
  input?.blur();
  buzz();
  const value = text.trim();
  const tel = field.contact === 'tel';
  toast(
    `${tel ? 'Appel' : 'Courriel'} : ${value}${reading ? '' : ' · appui long pour modifier'}`,
  );
  openLink(tel ? `tel:${value.replaceAll(/[^\d+]/g, '')}` : `mailto:${value}`);
}
