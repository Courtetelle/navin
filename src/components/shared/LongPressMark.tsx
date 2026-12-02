import type { ReactNode } from 'react';

/** Corner of a main button where its long-press sign sits. */
export type MarkCorner = 'top-right' | 'top-left' | 'bottom-left';

/**
 * The small sign of what a long press on a main button does, in one of its
 * corners (docs/STYLE.md, rule G1, Corban 2/12/2026): a button with a long
 * press always shows one, a button without has none.
 * @param props - The sign and its corner.
 * @param props.children - The sign, a small drawing.
 * @param props.corner - Its corner.
 * @returns The sign.
 */
export function LongPressMark({
  children,
  corner = 'top-right',
}: {
  children: ReactNode;
  corner?: MarkCorner;
}) {
  return (
    <span className={`lp-mark lp-mark-${corner}`} aria-hidden="true">
      {children}
    </span>
  );
}

/**
 * The red needle of the north: the long press of the boat button turns the
 * map north up or course up (Corban 2/12/2026).
 * @returns The needle.
 */
export function NorthNeedle() {
  return (
    <svg className="lp-north" viewBox="0 0 12 18">
      <path d="M6 .5 10 9H2z" fill="currentColor" />
      <path className="lp-north-tail" d="M2 9h8l-4 8.5z" />
    </svg>
  );
}
