import type { ReactNode } from 'react';

import { useTr } from '../../i18n/useTr.ts';

import type { ButtonProps } from './Button.tsx';
import { Button } from './Button.tsx';
import { splitIcon } from './menuIcon.ts';

/** Props of {@link MenuEntry}. */
interface MenuEntryProps extends Omit<ButtonProps, 'title'> {
  /** French title; a leading sign becomes the icon. */
  title: string;
  /**
   * The grey line under the title (French).
   * @default undefined
   */
  sub?: string;
  /**
   * The icon, when it is not a sign at the head of the title.
   * @default undefined
   */
  icon?: ReactNode;
  /**
   * Shown before the icon (the box of a tile being frozen).
   * @default undefined
   */
  lead?: ReactNode;
  /**
   * Shown after the grey line (a date).
   * @default undefined
   */
  extra?: ReactNode;
  /**
   * Title and grey line are data written by someone (a document), not
   * translated.
   * @default false
   */
  plain?: boolean;
}

/**
 * One entry of a menu, the same in every menu (rule B1 of docs/STYLE.md):
 * the icon, the title, the grey line, › on the right.
 * @param props - The entry.
 * @returns The button.
 */
export function MenuEntry({
  title,
  sub,
  icon,
  lead,
  extra,
  plain = false,
  className,
  ...rest
}: MenuEntryProps) {
  const tr = useTr();
  const say = (text: string) => (plain ? text : tr(text));
  // Translated whole, as the dictionaries hold it, then cut.
  const [sign, words] = splitIcon(say(title));
  const shown = icon ?? sign;
  return (
    <Button
      className={`btn big menu-entry${className ? ` ${className}` : ''}`}
      {...rest}
    >
      {lead}
      {shown ? <span className="menu-entry-ico">{shown}</span> : null}
      <span className="menu-entry-text">
        <b>{words}</b>
        {sub ? <small>{say(sub)}</small> : null}
        {extra}
      </span>
      <span className="menu-entry-go" aria-hidden="true">
        ›
      </span>
    </Button>
  );
}
