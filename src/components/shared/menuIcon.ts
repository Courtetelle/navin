/** A leading sign (emoji or symbol) and the space after it. */
const LEADING_SIGN =
  /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:️|‍(?:\p{Extended_Pictographic}))*)\s+/u;

/**
 * The sign at the head of a French menu title, apart from its words (rule B1:
 * the icon on the left, the title, the grey line, › on the right).
 * @param title - « 🛰 Toutes les traces ».
 * @returns `['🛰', 'Toutes les traces']`, or `['', title]` without a sign.
 */
export function splitIcon(title: string): [string, string] {
  const match = LEADING_SIGN.exec(title);
  return match?.[1] ? [match[1], title.slice(match[0].length)] : ['', title];
}
