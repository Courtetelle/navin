import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/*
 * Rule F23 of docs/STYLE.md (Corban, 12/12/2026): a local time is written
 * alone, never followed by its zone; a UTC time says « UTC », the hour and
 * « UTC » in red, on the screens of NavIn and in the full analysis.
 */

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const ZONE_WORDS =
  /heure de Paris|heures? suisses?|heures? locales?|Heures de Paris/iu;

function files(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (name === '__tests__') return [];
    if (statSync(join(root, path)).isDirectory()) return files(path);
    return /\.tsx?$/u.test(name) ? [path] : [];
  });
}

describe('local times without their zone (F23)', () => {
  it('on the screens of NavIn', () => {
    const named = ['src/pages', 'src/components', 'src/shell']
      .flatMap(files)
      .filter((path) => ZONE_WORDS.test(read(path)));
    expect(named).toStrictEqual([]);
  });

  it('in the page and the maps of the analysis', () => {
    const scripts = [
      'analyse/texte.py',
      'analyse/bin/local.py',
      'analyse/bin/vents.py',
      'analyse/bin/dwd_overlay.py',
      'analyse/bin/nh_analyse.py',
    ];
    for (const path of scripts) {
      // Only what is written on the page or the maps: f-strings and labels.
      const shown = read(path)
        .split('\n')
        .filter((line) => !/^\s*(?:#|"""|def |[A-Z_]+ ?=)/u.test(line))
        .filter((line) => /f"|f'|label=|<h3>/u.test(line));
      expect(shown.filter((line) => ZONE_WORDS.test(line))).toStrictEqual([]);
    }
  });
});

describe('UTC times in red in the analysis (F23)', () => {
  it('the page wraps them and paints them like NavIn', () => {
    const texte = read('analyse/texte.py');
    expect(texte).toContain('heures.html(doc)');
    expect(read('analyse/bin/heures.py')).toContain(`ROUGE = '#d70015'`);
    expect(read('analyse/style.css')).toMatch(/\.utc\s*\{\s*color:\s*#d70015/u);
    expect(read('src/styles/style.css')).toMatch(
      /::highlight\(utc-time\)\s*\{\s*color:\s*#d70015/u,
    );
  });

  it('the version is written in words', () => {
    expect(read('analyse/texte.py')).toContain(
      "Version du {J[GEN.weekday()]} {'1er' if GEN.day == 1 else GEN.day} {MO[GEN.month - 1]} {GEN.year} · {hh(GEN)}",
    );
  });

  it('the maps draw their titles through the helper', () => {
    for (const path of [
      'analyse/bin/nh_analyse.py',
      'analyse/bin/jet_nh.py',
      'analyse/bin/gf_pair.py',
    ]) {
      const script = read(path);
      expect(script).not.toMatch(/set_title\(f|suptitle\(f/u);
      expect(script).toContain('heures.');
    }
  });
});
