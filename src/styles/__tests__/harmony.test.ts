import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/*
 * Guard rails of the harmonisation (docs/STYLE.md, rule F1, Corban 2/12/2026):
 * each count below may only go down. When a change lowers one, lower its
 * ceiling here too, so that it cannot grow back.
 */

/** Ceilings counted on main after #89 (2/12/2026). */
const HEX = 265;
/** Colours written in the stylesheet, all uses (lot 4b, 4/12/2026). */
const HEX_USES = 854;
const BACK_LABELS = 35;
const EFFACER = 0;
/** Double taps left, all for actions that destroy nothing (rule C7). */
const ARMED = 8;
/** Swiped menus with 👁 (rule C2: only when nothing else shows the line). */
const SWIPE_EYES = 0;

const SRC = fileURLToPath(new URL('../..', import.meta.url));
const css = readFileSync(join(SRC, 'styles/style.css'), 'utf8');

/**
 * Distinct values written in the stylesheet, the theme variables left out:
 * what remains is in print and in drawings (Corban, 4/12/2026).
 * @param pattern - Catches the value in its group `v`.
 * @returns How many.
 */
function distinctCss(pattern: RegExp): number {
  const values = new Set<string>();
  for (const match of css.matchAll(pattern)) {
    const value = (match.groups?.v ?? '').trim().toLowerCase();
    if (!value.includes('var(')) values.add(value);
  }
  return values.size;
}

function sourceFiles(directory: string, found: string[] = []): string[] {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) {
      if (name !== '__tests__' && name !== 'data') sourceFiles(path, found);
    } else if (/\.tsx?$/.test(name)) {
      found.push(path);
    }
  }
  return found;
}

const sources = sourceFiles(SRC).map((path) => readFileSync(path, 'utf8'));

function countInSources(pattern: RegExp): number {
  let count = 0;
  for (const text of sources) count += [...text.matchAll(pattern)].length;
  return count;
}

/**
 * Swiped bands whose first button is the default 👁 Visualiser: an `onView`
 * without its own `viewAs`.
 * @returns How many.
 */
function swipeEyes(): number {
  let count = 0;
  for (const text of sources) {
    for (const part of text.split('<SwipeRow').slice(1)) {
      const end = part.search(/\n\s*>\n/);
      const props = end === -1 ? part : part.slice(0, end);
      if (props.includes('onView=') && !props.includes('viewAs=')) count += 1;
    }
  }
  return count;
}

describe('harmonisation: what may only go down', () => {
  it('keeps the colours written in the stylesheet (rule B3)', () => {
    expect(distinctCss(/(?<v>#[\da-f]{3,8})\b/gi)).toBeLessThanOrEqual(HEX);
  });

  it('writes the colours through the theme (rule B3)', () => {
    expect(css.match(/#[\da-f]{3,8}\b/gi)?.length ?? 0).toBeLessThanOrEqual(
      HEX_USES,
    );
  });

  it('keeps the text sizes (rule A1)', () => {
    expect(distinctCss(/font-size:\s*(?<v>[^;}]+)/g)).toBeLessThanOrEqual(65);
  });

  it('keeps the font weights (rule A4)', () => {
    expect(distinctCss(/font-weight:\s*(?<v>[^;}]+)/g)).toBeLessThanOrEqual(7);
  });

  it('keeps the corner radii (rule B3)', () => {
    expect(distinctCss(/border-radius:\s*(?<v>[^;}]+)/g)).toBeLessThanOrEqual(
      16,
    );
  });

  it('keeps the texts of the back buttons (rule E2)', () => {
    const labels = new Set<string>();
    for (const text of sources) {
      for (const match of text.matchAll(/['"`](?<v>◀ [^'"`]+)['"`]/g)) {
        labels.add(match.groups?.v ?? '');
      }
    }
    expect(labels.size).toBeLessThanOrEqual(BACK_LABELS);
  });

  it('has no « Effacer » in the screens (rule C4)', () => {
    expect(countInSources(/['"`>][^'"`<\n]*\bEffacer\b/g)).toBeLessThanOrEqual(
      EFFACER,
    );
  });

  it('has no home-made double tap that deletes (rule C1)', () => {
    expect(countInSources(/🗑 Confirmer/g)).toBe(0);
  });

  it('keeps the double tap for what destroys nothing (rule C7)', () => {
    expect(countInSources(/<ArmedButton\b/g)).toBeLessThanOrEqual(ARMED);
  });

  it('has 👁 in a swiped menu only where nothing else shows the line (rule C2)', () => {
    expect(swipeEyes()).toBeLessThanOrEqual(SWIPE_EYES);
  });

  it('creates with « ＋ Nouveau », never with « Créer » (rule B6)', () => {
    expect(countInSources(/(?:tr\(\s*['"`]|>\s*)(?:\S+ )?Créer\b/g)).toBe(0);
  });

  it('modifies with one pencil, ✎ (rule B5)', () => {
    expect(countInSources(/✏️ Modifier/g)).toBe(0);
  });

  it('brings back what is hidden with « Réafficher » only (rule D9)', () => {
    expect(countInSources(/\bRétablir\b/g)).toBe(0);
  });

  it('blinks every sign of a second touch while its mode is on (rule G11)', () => {
    const signs = countInSources(/<LongPressMark\s+corner="top-left"/g);
    const blinking = countInSources(
      /<LongPressMark\s+corner="top-left"\s+blink=\{/g,
    );
    expect(signs).toBe(blinking);
  });

  it('keeps the top right corner for the arrow of G7 (rule G12)', () => {
    const marks = sources.flatMap((text) => [
      ...text.matchAll(
        /<LongPressMark\s+corner="top-right"[^>]*>\s*<(?<sign>\w+)/g,
      ),
    ]);
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) expect(mark.groups?.sign).toBe('UnrollSign');
  });
});
