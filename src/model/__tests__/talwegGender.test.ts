import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/*
 * Rule C10 of docs/METEO.md (Corban, 20/12/2026): « talweg » (or
 * « thalweg ») is masculine, « dorsale » feminine. The analysis wrote « une
 * thalweg » because one article served both words.
 */

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function files(dir: string, kinds: RegExp): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (name === 'node_modules' || name === 'talwegGender.test.ts') return [];
    if (statSync(join(root, path)).isDirectory()) return files(path, kinds);
    return kinds.test(name) ? [path] : [];
  });
}

const TEXTS = [
  ...files('src', /\.tsx?$/u),
  ...files('analyse', /\.(?:py|js)$/u),
  ...files('scripts', /\.tsx?$/u),
  ...files('docs', /\.md$/u),
];

/** A feminine word just before the noun: « une talweg », « la thalweg ». */
const FEMININE_BEFORE =
  /(?<![\p{L}'’])(?:une|la|cette|aucune|d['’]une|l['’]une|nouvelle|petite|grande|profonde|première|dernière|seconde)\s+(?:<b>)?t?h?alwegs?(?!\p{L})/iu;
/** A feminine agreement just after it: « thalweg située », « talweg est marquée ». */
const FEMININE_AFTER =
  /t?h?alwegs?(?:<\/b>)?\s+(?:(?:est|sont|reste|restent)\s+)?(?:\p{L}+ées?|profondes?|actives?)(?!\p{L})/iu;
/** One article for a noun given as a variable: « une <b>{nom}</b> », « un ${word} ». */
const SHARED_ARTICLE =
  /(?<![\p{L}'’])(?:un|une|d['’]un|d['’]une)\s+(?:<b>)?\$?\{/iu;

describe('un talweg, une dorsale (C10)', () => {
  it('the guard sees the mistakes it is for', () => {
    expect(FEMININE_BEFORE.test('une <b>thalweg</b> passe')).toBe(true);
    expect(FEMININE_BEFORE.test("l'axe d'une talweg")).toBe(true);
    expect(FEMININE_AFTER.test('le thalweg située à 300 km')).toBe(true);
    expect(SHARED_ARTICLE.test('f"une <b>{nom}</b> passe"')).toBe(true);
    expect(FEMININE_BEFORE.test('un <b>thalweg</b> passe')).toBe(false);
    expect(FEMININE_AFTER.test('Talweg ou front froid probable')).toBe(false);
    expect(FEMININE_AFTER.test('thalwegs et dorsales')).toBe(false);
  });

  it('no feminine talweg in NavIn, the analysis or the docs', () => {
    const wrong = TEXTS.flatMap((path) =>
      read(path)
        .split('\n')
        .map((line, i) => `${path}:${i + 1}: ${line.trim()}`)
        .filter(
          (line) => FEMININE_BEFORE.test(line) || FEMININE_AFTER.test(line),
        ),
    );
    expect(wrong).toStrictEqual([]);
  });

  it('each noun of the weather carries its own article', () => {
    const shared = TEXTS.filter((path) => !path.endsWith('.md')).flatMap(
      (path) =>
        read(path)
          .split('\n')
          .map((line, i) => `${path}:${i + 1}: ${line.trim()}`)
          .filter((line) => SHARED_ARTICLE.test(line)),
    );
    expect(shared).toStrictEqual([]);
  });

  it('the analysis says « un thalweg » and « une dorsale »', () => {
    const texte = read('analyse/texte.py');
    expect(texte).toContain("('un', 'thalweg', 'thalwegs', False)");
    expect(texte).toContain("('une', 'dorsale', 'dorsales', True)");
    expect(texte).toContain('{art} <b>{nom}</b> passe');
    expect(texte).toContain("l'axe d'{art} <b>{nom}</b>");
  });
});
