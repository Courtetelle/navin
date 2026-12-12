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
 * The red arrow of the boat, straight up: the long press of the boat button,
 * north up, turns the map to the course (Corban 12/12/2026: the blue arrow
 * of course up, same shape and size, upright and red, in place of the north
 * needle).
 * @returns The arrow.
 */
export function BoatUpSign() {
  return (
    <svg className="lp-boat-up" viewBox="0 0 24 24">
      <path d="M12 3 19.4 21 12 17.8 4.6 21z" fill="currentColor" />
    </svg>
  );
}

/**
 * The mast and the small yellow sail of NavIn, the I of its logo: on X the
 * boat button turns into NavIn by two touches within 2 s (rule G13, Corban
 * 12/12/2026), its sign at the top left.
 * @returns The sign.
 */
export function NavinSign() {
  return (
    <svg className="lp-navin" viewBox="50.5 4 20 25">
      <rect x="52" y="5" width="3.6" height="23" rx="1" fill="currentColor" />
      <path className="lp-navin-sail" d="M57.5 7l12 20h-12z" fill="#f39c12" />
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

/**
 * A small arrow toward where the buttons that a touch unrolls appear (rule
 * G7, Corban 2/12/2026), top right: drawn toward the right, as in a column;
 * in a row (upright) the style turns it down.
 * @returns The sign.
 */
export function UnrollSign() {
  return (
    <svg className="lp-unroll" viewBox="0 0 16 16">
      <path d="M4.5 2.2 12 8l-7.5 5.8z" fill="currentColor" />
    </svg>
  );
}

/**
 * The moon: by day, the long press of the magnifier turns the screen to
 * night (rule H6, Corban 2/12/2026).
 * @returns The sign.
 */
export function MoonSign() {
  return (
    <svg className="lp-moon" viewBox="0 0 12 12">
      <path
        d="M8.6 9.4A4.6 4.6 0 0 1 5.2 1.2a4.6 4.6 0 1 0 5.6 6.4 4.6 4.6 0 0 1-2.2 1.8z"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * The sun: at night, the long press of the magnifier brings the day back
 * (rule H6).
 * @returns The sign.
 */
export function SunSign() {
  return (
    <svg
      className="lp-sun"
      viewBox="0 0 12 12"
      fill="currentColor"
      stroke="currentColor"
    >
      <circle cx="6" cy="6" r="2.6" />
      <path
        d="M6 .8v1.6M6 9.6v1.6M.8 6h1.6M9.6 6h1.6M2.3 2.3l1.1 1.1M8.6 8.6l1.1 1.1M2.3 9.7l1.1-1.1M8.6 3.4l1.1-1.1"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}
