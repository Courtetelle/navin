/*
 * Rule F25 of docs/STYLE.md (Corban, 18/12/2026): what NavIn produces (image,
 * PDF) says each piece of information once. The frame of a document is read
 * top to bottom, the small line above the title, the title, the line under it,
 * then the footer; a piece, between two « · », already written higher up is
 * left out. NavIn and the date are said in the header, so the footer only
 * keeps what the header does not say, often nothing.
 */

import { fmtShortDate } from '../../lib/format.ts';

import type { LxTheme } from './types.ts';

/** Separator of the pieces of a line. */
const SEPARATOR = ' · ';
/** The signature of every document. */
const BRAND = 'NavIn';

/** Header and footer of a produced document, each piece said once. */
export interface DocumentFrame {
  /** Small line above the title, as shown; empty when the layout hides it. */
  top: string;
  /** Title. */
  title: string;
  /** Line under the title, empty when it only repeated the lines above. */
  sub: string;
  /** Footer, empty when the header already says NavIn and the date. */
  foot: string;
}

/**
 * What makes two pieces the same: case, spaces and a leading sign (⛵, 👤) do
 * not count.
 * @param piece - A piece of a line.
 * @returns Its key.
 */
function keyOf(piece: string): string {
  return piece
    .normalize('NFC')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .trim()
    .toLocaleLowerCase('fr');
}

/**
 * A line without the pieces already written in the lines above it.
 * @param line - The line.
 * @param above - Lines written before it.
 * @returns The line, its repeated pieces left out; empty when all were.
 */
export function onceAfter(line: string, above: readonly string[]): string {
  const said = new Set(
    above.flatMap((written) => written.split(SEPARATOR).map(keyOf)),
  );
  return line
    .split(SEPARATOR)
    .filter((piece) => keyOf(piece) !== '' && !said.has(keyOf(piece)))
    .join(SEPARATOR);
}

/**
 * The header and the footer of a document, each piece said once.
 * @param texts - The lines as the document would write them.
 * @param texts.top - Small line above the title, as shown ('' when hidden).
 * @param texts.title - Title; kept whole when every piece is already said.
 * @param texts.sub - Line under the title.
 * @param date - Date of the document, `fmtShortDate`.
 * @returns The frame to write.
 */
export function frameOnce(
  texts: { top: string; title: string; sub?: string },
  date: string,
): DocumentFrame {
  const { top } = texts;
  const title = onceAfter(texts.title, [top]) || texts.title;
  const sub = onceAfter(texts.sub ?? '', [top, title]);
  const foot = onceAfter(`${BRAND}${SEPARATOR}${date}`, [top, title, sub]);
  return { top, title, sub, foot };
}

/**
 * A section title without what the header already says: « Alerte fixe »
 * under « NavIn · Alerte fixe » is left out.
 * @param title - Section title.
 * @param frame - Header of the document.
 * @returns The title, empty when the header says it all.
 */
export function sectionOnce(title: string, frame: DocumentFrame): string {
  return onceAfter(title, [frame.top, frame.title, frame.sub]);
}

/**
 * The frame of a printed page (PDF): « ⛵ NavIn · kicker » above the title,
 * hidden in `carnet`, then the title, the line under it and the footer, each
 * piece said once.
 * @param theme - Layout.
 * @param sheet - Title, kicker and line under the title.
 * @param sheet.title - Title.
 * @param sheet.kicker - What the document is.
 * @param sheet.sub - Line under the title.
 * @returns The frame to print.
 */
export function printFrame(
  theme: LxTheme,
  sheet: { title: string; kicker?: string; sub?: string },
): DocumentFrame {
  const kicker = sheet.kicker ? `${SEPARATOR}${sheet.kicker}` : '';
  return frameOnce(
    {
      top: theme === 'carnet' ? '' : `⛵ ${BRAND}${kicker}`,
      title: sheet.title,
      sub: sheet.sub,
    },
    fmtShortDate(new Date()),
  );
}
