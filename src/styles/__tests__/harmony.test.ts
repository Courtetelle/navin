import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/*
 * Guard rails of the harmonisation (docs/STYLE.md, rule F1, Corban 2/12/2026):
 * each count below may only go down. When a change lowers one, lower its
 * ceiling here too, so that it cannot grow back.
 */

/** Ceilings counted on main after #89 (2/12/2026), lowered by the bulletin (7/12). */
const HEX = 263;
/** Colours written in the stylesheet, all uses (bulletin, 7/12/2026). */
const HEX_USES = 852;
const BACK_LABELS = 35;
const EFFACER = 0;
/** Double taps left, all for actions that destroy nothing (rule C7). */
const ARMED = 8;
/** Swiped menus with 👁 (rule C2: only when nothing else shows the line). */
const SWIPE_EYES = 0;
/**
 * Dates written by the browser rather than by `src/lib/format.ts` (rule F3):
 * only an hour computed for a station, never shown (4/12/2026).
 */
const LOCALE_DATES = 1;
/**
 * Footers « NavIn · date » written by hand rather than by `frameOnce`, which
 * leaves out what the header already says (rule F25, Corban 18/12/2026).
 */
const HAND_FOOTERS = 0;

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

/**
 * Texts that name the gestures out of the order of rule F12 (touch, long
 * press, swipe). « (appui long) » after a 🗑 is the confirmation of C1, not a
 * gesture of the line.
 * @returns The texts, cut to 80 characters.
 */
function gesturesOutOfOrder(): string[] {
  const wrong: string[] = [];
  const kinds: Array<[string, RegExp]> = [
    ['touch', /\btouch(?:er|ez)?\b/],
    ['long', /appui long/],
    ['swipe', /\bgliss/],
  ];
  for (const text of sources) {
    for (const match of text.matchAll(
      /(?<q>['"`])(?<v>(?:(?!\k<q>).){20,}?)\k<q>/g,
    )) {
      const said = (match.groups?.v ?? '')
        .toLowerCase()
        .replaceAll('(appui long)', '');
      const found = kinds
        .map(([name, pattern]) => [name, said.search(pattern)] as const)
        .filter(([, at]) => at !== -1);
      const order = found.toSorted((a, b) => a[1] - b[1]).map(([name]) => name);
      if (order.join(',') !== found.map(([name]) => name).join(',')) {
        wrong.push((match.groups?.v ?? '').slice(0, 80));
      }
    }
  }
  return wrong;
}

/**
 * Buttons that show only a sign (🗑, ✕, ▲, ▼, 🗺…) without a name read aloud
 * (rule F13): no word in their text, no variable, no `aria-label`.
 * @returns Their opening tags, cut to 60 characters.
 */
function unnamedIconButtons(): string[] {
  const unnamed: string[] = [];
  const tags =
    /<(?<tag>Button|button|HoldDeleteButton|LongPressButton|ArmedButton)\b(?<props>(?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*)>(?<kids>[^]*?)<\/\k<tag>>/g;
  for (const text of sources) {
    for (const match of text.matchAll(tags)) {
      const props = match.groups?.props ?? '';
      // HTML written in a template is filled by its code (`class=`).
      if (/aria-label=|\btitle=|\bclass=/.test(props)) continue;
      const kids = match.groups?.kids ?? '';
      const quoted = [...kids.matchAll(/'(?<q>[^']*)'/g)]
        .map((found) => found.groups?.q ?? '')
        .join(' ');
      // A name or a number computed in braces: read aloud as it is.
      const variable = [...kids.matchAll(/\{(?<code>[^}]*)\}/g)].some((found) =>
        /[A-Za-z]{2,}/.test(
          (found.groups?.code ?? '')
            .replaceAll(/'[^']*'/g, '')
            .replaceAll(/\btr\(/g, ''),
        ),
      );
      const raw = kids.replaceAll(/\{[^}]*\}/g, '').replaceAll(/<[^>]*>/g, '');
      const words = /[A-Za-zÀ-ÿ]{2,}/.test(`${raw} ${quoted}`);
      if (!words && !variable) unnamed.push(match[0].slice(0, 60));
    }
  }
  return unnamed;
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

  it('writes the footer of a produced document through frameOnce (rule F25)', () => {
    expect(
      countInSources(/NavIn · (?:\$?\{\s*(?:fmtShortDate|date)\b)/g),
    ).toBeLessThanOrEqual(HAND_FOOTERS);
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

  it('writes the dates and hours through the common functions (rule F3)', () => {
    expect(
      countInSources(/\.toLocale(?:Date|Time)?String\(/g),
    ).toBeLessThanOrEqual(LOCALE_DATES);
  });

  it('names the settings of NavIn « Paramétrages » (rule F6)', () => {
    // « Paramètres » stays only where it quotes another app (Cloudflare).
    expect(countInSources(/(?<!« )\bParamètres\b/g)).toBe(0);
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

  it('leaves the long press on a value read to the copy menu of the phone (rule F15)', () => {
    const rule =
      /\.fiche-reading \.cf :is\(input, textarea\),\s*\.voy-lines dd \{(?<body>[^}]*)\}/u.exec(
        css,
      )?.groups?.body;
    expect(rule).toContain('user-select: text');
    expect(rule).toContain('-webkit-touch-callout: default');
    expect(rule).toContain('pointer-events: auto');
  });

  it('names the gestures in one order: touch, long press, swipe (rule F12)', () => {
    expect(gesturesOutOfOrder()).toEqual([]);
  });

  it('says an empty list in one sentence, through EmptyList (rule F9)', () => {
    // No empty list written by hand in a help paragraph any more.
    expect(
      countInSources(
        /(?:<HelpText[^>]*>|<p className="help">|"empty-state">)\s*(?:\{\s*)?(?:tr\(\s*)?['"`]?\s*(?:Aucune? [^<'"`]*pour l’instant|Pas encore de (?:point|base|sortie)|La Poubelle est vide|Rien dans)/g,
      ),
    ).toBe(0);
    // Each sentence of EmptyList starts with « Aucun » or « Aucune ».
    const sentences = sources.flatMap((text) => [
      ...text.matchAll(/<EmptyList>\s*(?<v>[^<]+?)\s*<\/EmptyList>/g),
    ]);
    expect(sentences.length).toBeGreaterThan(20);
    for (const sentence of sentences) {
      expect(sentence.groups?.v).toMatch(/^(?:\{[^']*)?['`]?Aucune? /);
    }
  });

  it('names aloud each button that shows only a sign (rule F13)', () => {
    expect(unnamedIconButtons()).toEqual([]);
  });

  it('writes each short message as the name, then what happened (rule F5)', () => {
    // No sign before the name (✓, ✔, ■, 📌, 🛰, ⚠…).
    expect(
      countInSources(/toast(?:ThenRedraw)?\(\s*['`](?![A-Za-zÀ-ÿ«\d$])/g),
    ).toBe(0);
  });

  it('translates the confirmations, the long press and Partager (rule F7)', () => {
    for (const file of [
      'components/shared/ArmedButton.tsx',
      'components/shared/HoldDeleteButton.tsx',
      'components/shared/ShareButton.tsx',
      'features/prep/swipe/SwipeRow.tsx',
    ]) {
      expect(readFileSync(join(SRC, file), 'utf8')).toContain('useTr()');
    }
    for (const language of ['En', 'It', 'Es']) {
      const words = JSON.parse(
        readFileSync(join(SRC, `i18n/data/fiche${language}.json`), 'utf8'),
      ) as Record<string, string>;
      for (const said of [
        '🗑 Appui long pour supprimer',
        'appui long pour confirmer · sinon rien dans 5 s',
        '✓ Supprimé',
        'appui long',
        'Supprimé',
        '📤 Partager',
        '📝 Texte',
      ]) {
        expect(words[said], `${said} (${language})`).toBeTruthy();
      }
    }
  });

  it('writes no text size in pixels on the screens (rule A1)', () => {
    // The print sheets keep their points.
    expect(countInSources(/fontSize: '\d+px'/g)).toBe(0);
  });

  it('puts the label above and the unit on the right of a field (rule F8)', () => {
    // No number field the browser would refuse a decimal comma in.
    expect(countInSources(/type="number"/g)).toBe(0);
    // No unit written in a field label: « Vent (nd) », « Milles (NM) ».
    expect(
      countInSources(/label="[^"]*\((?:nd|m|NM|°|%|s|kn|nœuds|knots)\)"/g),
    ).toBe(0);
  });

  it('gives the long lists their magnifier (rule F10)', () => {
    for (const file of [
      'features/crew/FicheListScreen.tsx',
      'pages/marks/MarksPage.tsx',
      'pages/ports/PortsPage.tsx',
      'pages/vhf/PhoneBook.tsx',
      'pages/traces/TraceList.tsx',
      'pages/routes/RoutesPage.tsx',
      'pages/voyages/VoyagesPage.tsx',
    ]) {
      expect(readFileSync(join(SRC, file), 'utf8')).toContain('<ListSearch');
    }
    // One way to search a list: no search field written by hand.
    expect(countInSources(/type="search"/g)).toBeLessThanOrEqual(4);
  });

  it('picks several lines of the lists of data at once (rule F11)', () => {
    // The list: « ☑ Sélectionner » and its master box; each band: its box.
    for (const [list, band] of [
      [
        'features/crew/FicheListScreen.tsx',
        'features/crew/FicheListScreen.tsx',
      ],
      ['pages/marks/MarksPage.tsx', 'pages/marks/MarkItem.tsx'],
      ['pages/traces/TracesPage.tsx', 'pages/traces/TraceList.tsx'],
      ['pages/routes/RoutesPage.tsx', 'pages/routes/RoutesPage.tsx'],
    ] as const) {
      expect(readFileSync(join(SRC, list), 'utf8')).toMatch(
        /<ListPublishRow[^>]*\spick=\{\{/,
      );
      expect(readFileSync(join(SRC, band), 'utf8')).toContain('pick={pickOf(');
    }
    // One way to pick: no list of boxes written by hand beside the bands.
    expect(countInSources(/<PickAll\b/g)).toBe(4);
    expect(
      readFileSync(join(SRC, 'pages/voyages/VoyageRecordListPage.tsx'), 'utf8'),
    ).toContain('<PickLine');
  });
});
