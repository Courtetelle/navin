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
  className,
  ...rest
}: MenuEntryProps) {
  const tr = useTr();
  // Translated whole, as the dictionaries hold it, then cut.
  const [sign, words] = splitIcon(tr(title));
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
        {sub ? <small>{tr(sub)}</small> : null}
        {extra}
      </span>
      <span className="menu-entry-go" aria-hidden="true">
        ›
      </span>
    </Button>
  );
}
