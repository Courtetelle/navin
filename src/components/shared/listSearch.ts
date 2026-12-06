/** A list gets its magnifier from this many lines on (docs/STYLE.md, F10). */
export const LONG_LIST = 10;

/**
 * Text compared without case or accents: « Équipe » finds « equipe ».
 * @param text - Any text.
 * @returns The text to compare.
 */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/**
 * Whether a line answers what is typed in the magnifier of its list: every
 * word typed is found in one of its texts.
 * @param query - What is typed, empty for every line.
 * @param texts - The texts of the line (name, note, number…).
 * @returns `true` to show the line.
 */
export function matchesSearch(
  query: string,
  ...texts: ReadonlyArray<string | null | undefined>
): boolean {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const said = plain(texts.filter(Boolean).join(' '));
  return words.every((word) => said.includes(word));
}
