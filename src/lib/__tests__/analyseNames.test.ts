import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/*
 * The analysis (analyse/, Python) runs its scripts as plain modules: a
 * variable set at module level, even inside an `if` or a `for`, replaces a
 * function of the same name imported at the top. On 20/12/2026 the DWD
 * caption `cap = "…"` of texte.py hid `geo.cap`, and the evolution of the
 * pressure centres (rule K8 of docs/METEO.md) stopped every zone with
 * « 'str' object is not callable ». A name imported with `from … import`
 * is never set again outside a function.
 */

const root = fileURLToPath(new URL('../../../', import.meta.url));

function pythonFiles(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (name === '__pycache__') return [];
    if (statSync(join(root, path)).isDirectory()) return pythonFiles(path);
    return name.endsWith('.py') ? [path] : [];
  });
}

/** Names brought in by `from module import a, b as c` (one line). */
function imported(lines: readonly string[]): Set<string> {
  const names = new Set<string>();
  for (const line of lines) {
    const list = /^from\s+\S+\s+import\s+(?<list>[^#(]+)/u.exec(line)?.groups
      ?.list;
    if (list == null) continue;
    for (const part of list.split(',')) {
      const name = part
        .trim()
        .split(/\s+as\s+/u)
        .at(-1)
        ?.trim();
      if (name != null && /^\w+$/u.test(name)) names.add(name);
    }
  }
  return names;
}

const indentOf = (line: string) => /^\s*/u.exec(line)?.[0].length ?? 0;

/** Lines that set an imported name at module level: « file:line name ». */
function shadows(
  path: string,
  text = readFileSync(join(root, path), 'utf8'),
): string[] {
  const lines = text.split('\n');
  const names = imported(lines);
  const found: string[] = [];
  let defIndent: number | null = null;
  let quote: string | null = null;
  for (const [index, line] of lines.entries()) {
    if (quote != null) {
      if (line.includes(quote)) quote = null;
      continue;
    }
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    const indent = indentOf(line);
    if (defIndent != null && indent <= defIndent) defIndent = null;
    if (defIndent == null && /^\s*(?:async\s+)?(?:def|class)\s/u.test(line)) {
      defIndent = indent;
      continue;
    }
    const opens = /(?<quote>"""|''')/u.exec(line)?.groups?.quote;
    if (opens != null && line.split(opens).length === 2) {
      quote = opens;
    }
    if (defIndent != null) continue;
    const set =
      /^\s*(?<set>[\w\s,]+?)\s*(?:[+\-*/|&]?=)(?!=)/u.exec(line)?.groups?.set ??
      /^\s*for\s+(?<set>[\w\s,]+?)\s+in\s/u.exec(line)?.groups?.set;
    if (set == null) continue;
    for (const name of set.split(',').map((part) => part.trim())) {
      if (names.has(name)) found.push(`${path}:${index + 1} ${name}`);
    }
  }
  return found;
}

describe('analyse: module-level names', () => {
  const FILES = pythonFiles('analyse');

  it('finds the Python scripts of the analysis', () => {
    expect(FILES).toContain('analyse/texte.py');
    expect(FILES.length).toBeGreaterThan(10);
  });

  it('never sets an imported name again outside a function', () => {
    expect(FILES.flatMap((path) => shadows(path))).toEqual([]);
  });

  it('catches the caption that hid geo.cap, not a name set inside a function', () => {
    const text = [
      'from geo import dist, cap as cape, situer',
      'if DWD:',
      '    for d in DWD:',
      '        cape = "DWD ICON"',
      'def mouvement(a, b):',
      '    dist = 3',
      '    return cape(a, b)',
      'for situer in []:',
      '    pass',
    ].join('\n');
    expect(shadows('texte.py', text)).toEqual([
      'texte.py:4 cape',
      'texte.py:8 situer',
    ]);
  });
});
