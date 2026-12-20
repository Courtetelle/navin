import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/*
 * Rule C10 of docs/METEO.md (Corban, 20/12/2026): « talweg » is written
 * without an h, everywhere, and is masculine; « dorsale » is feminine. The
 * analysis wrote « une talweg » because one article served both words.
 *
 * Rule A9, same day: a talweg or a ridge is long, along the meridians, so it
 * is not triangulated: only its distance and direction (sixteen of them)
 * from the place of observation.
 */

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function files(dir: string, kinds: RegExp): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (name === 'node_modules' || name === 'talweg.test.ts') return [];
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

/** A feminine word just before the noun: « une talweg », « la talweg ». */
const FEMININE_BEFORE =
  /(?<![\p{L}'’])(?:une|la|cette|aucune|d['’]une|l['’]une|nouvelle|petite|grande|profonde|première|dernière|seconde)\s+(?:<b>)?t?h?alwegs?(?!\p{L})/iu;
/** A feminine agreement just after it: « talweg située », « talweg est marquée ». */
const FEMININE_AFTER =
  /t?h?alwegs?(?:<\/b>)?\s+(?:(?:est|sont|reste|restent)\s+)?(?:\p{L}+ées?|profondes?|actives?)(?!\p{L})/iu;
/** One article for a noun given as a variable: « une <b>{nom}</b> », « un ${word} ». */
const SHARED_ARTICLE =
  /(?<![\p{L}'’])(?:un|une|d['’]un|d['’]une)\s+(?:<b>)?\$?\{/iu;

/** The spelling with an h, which NavIn no longer writes. */
const WITH_H = /th+alweg/iu;

describe('un talweg, une dorsale (C10)', () => {
  it('« talweg » only, never with an h', () => {
    const spelled = TEXTS.flatMap((path) =>
      read(path)
        .split('\n')
        .map((line, i) => `${path}:${i + 1}: ${line.trim()}`)
        .filter((line) => WITH_H.test(line)),
    );
    expect(spelled).toStrictEqual([]);
  });

  it('the guard sees the mistakes it is for', () => {
    expect(WITH_H.test(['un t', 'halweg'].join(''))).toBe(true);
    expect(FEMININE_BEFORE.test('une <b>talweg</b> passe')).toBe(true);
    expect(FEMININE_BEFORE.test("l'axe d'une talweg")).toBe(true);
    expect(FEMININE_AFTER.test('le talweg située à 300 km')).toBe(true);
    expect(SHARED_ARTICLE.test('f"une <b>{nom}</b> passe"')).toBe(true);
    expect(FEMININE_BEFORE.test('un <b>talweg</b> passe')).toBe(false);
    expect(FEMININE_AFTER.test('Talweg ou front froid probable')).toBe(false);
    expect(FEMININE_AFTER.test('talwegs et dorsales')).toBe(false);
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

  it('the analysis says « un talweg » and « une dorsale »', () => {
    const texte = read('analyse/texte.py');
    expect(texte).toContain("('un', 'talweg', 'talwegs')");
    expect(texte).toContain("('une', 'dorsale', 'dorsales')");
    expect(texte).toContain('{art} <b>{nom}</b> passe');
    expect(texte).toContain("l'axe d'{art} <b>{nom}</b>");
  });
});

describe('a talweg or a ridge placed without triangulation (A9)', () => {
  const texte = read('analyse/texte.py');
  const geo = read('analyse/bin/geo.py');
  const axePos = /def axe_pos\(.*?\n(?=def )/su.exec(geo)?.[0] ?? '';

  it('the axes go through axe_pos, the centres through reperer', () => {
    const axes = texte.slice(
      texte.indexOf("for art, nom, key in (('une', 'dorsale'"),
      texte.indexOf("D = sorted([c for c in NH['depressions']"),
    );
    expect(axes).toContain('axe_pos(la, lo, *ZP, POS)');
    expect(axes).not.toMatch(/reperer\(|situer\(|repere\(/u);
  });

  it('axe_pos says a distance and one of sixteen directions, nothing else', () => {
    expect(axePos).toContain(
      'DIRS16[int(((cap(plat,plon,lat,lon)+11.25)%360)//22.5)]',
    );
    expect(axePos).toContain('de_pos(pos)');
    expect(axePos).not.toMatch(/situer\(|repere\(|reperer\(|triangul\p{L}*'/u);
  });

  it('the rule is written with its example', () => {
    expect(read('docs/METEO.md')).toContain(
      "« un talweg passe à 250 km à l'ouest-sud-ouest de ta position (Morges, 46°30,6' N 006°29,9' E) »",
    );
  });
});
