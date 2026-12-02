import type { ReactNode } from 'react';

/** Corner of a main button where its long-press sign sits. */
export type MarkCorner =
  'top-right' | 'top-left' | 'bottom-left' | 'bottom-right';

/**
 * The small sign of what a long press on a main button does, bottom right
 * (docs/STYLE.md, rules G1 and G12, Corban 2/12/2026), or of the mode of a
 * second touch, top left: a button with a long press always shows one, a
 * button without has none. The sign of a mode
 * that a second touch turns on blinks while that mode is on (rule G11).
 * @param props - The sign and its corner.
 * @param props.children - The sign, a small drawing.
 * @param props.corner - Its corner.
 * @param props.blink - Its mode is on: the sign blinks.
 * @returns The sign.
 */
export function LongPressMark({
  children,
  corner = 'bottom-right',
  blink = false,
}: {
  children: ReactNode;
  corner?: MarkCorner;
  blink?: boolean;
}) {
  const classes = `lp-mark lp-mark-${corner}${blink ? ' lp-blink' : ''}`;
  return (
    <span className={classes} aria-hidden="true">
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

/**
 * The blue arrow of the boat, leaning right as north up: the long press of
 * the boat button, course up, brings it back (Corban 2/12/2026).
 * @returns The arrow.
 */
export function BoatArrowSign() {
  return (
    <svg className="lp-boat" viewBox="0 0 24 24">
      <path d="M21 3 3 10.5l7.5 3 3 7.5z" fill="currentColor" />
    </svg>
  );
}

/**
 * A broken line, its points marked: the second touch of the compass measures
 * several segments, as the long press of its label (Corban 2/12/2026).
 * @returns The sign.
 */
export function SegmentsSign() {
  return (
    <svg className="lp-segments" viewBox="0 0 18 18" fill="currentColor">
      <path
        d="M2 15 L6.5 7 L11 12 L16 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="2" cy="15" r="1.7" />
      <circle cx="6.5" cy="7" r="1.7" />
      <circle cx="11" cy="12" r="1.7" />
      <circle cx="16" cy="3" r="1.7" />
    </svg>
  );
}

/**
 * Two arrows turning round each other: the long press of the compass turns
 * the measure about (Corban 2/12/2026).
 * @returns The sign.
 */
export function TurnSign() {
  return (
    <svg
      className="lp-turn"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.2 7.5A6 6 0 0 1 14 5.2" />
      <path d="M14.6 1.8 14.4 5.6 10.7 5.2" />
      <path d="M14.8 10.5A6 6 0 0 1 4 12.8" />
      <path d="M3.4 16.2 3.6 12.4 7.3 12.8" />
    </svg>
  );
}
