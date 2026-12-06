import type { ReactNode } from 'react';

import { useTr } from '../../i18n/useTr.ts';

/** Props of {@link WithUnit}. */
interface WithUnitProps {
  /** The unit, in French: « nd », « m », « % » ; empty: none. */
  unit: string;
  /** The field. */
  children: ReactNode;
}

/**
 * A field with its unit on its right (docs/STYLE.md, rule F8); without a
 * unit, the field alone.
 * @param props - The unit and the field.
 * @returns The field and its unit.
 */
export function WithUnit({ unit, children }: WithUnitProps) {
  const tr = useTr();
  if (!unit) return children;
  return (
    <span className="with-unit">
      {children}
      <span className="unit">{tr(unit)}</span>
    </span>
  );
}

/** Props of {@link NumberField}. */
interface NumberFieldProps {
  /** `id` of the field, for its label. */
  id: string;
  /** The label, in French, without its unit. */
  label: string;
  /**
   * The unit, shown on the right of the field.
   * @default undefined
   */
  unit?: string;
  /** The field: an `input.text` with `inputMode="decimal"`. */
  children: ReactNode;
}

/**
 * The one shape of a field (rule F8): its label above, the field at full
 * height, its unit on the right; the decimal comma comes from the keyboard
 * (`installDecimalComma`).
 * @param props - Label, unit and field.
 * @returns The block.
 */
export function NumberField({ id, label, unit, children }: NumberFieldProps) {
  const tr = useTr();
  return (
    <div className="num-field">
      <label htmlFor={id}>{tr(label)}</label>
      <WithUnit unit={unit ?? ''}>{children}</WithUnit>
    </div>
  );
}
