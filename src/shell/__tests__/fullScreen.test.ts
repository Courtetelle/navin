import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from 'vitest';

import { installed } from '../chromeLinks.ts';

const PUBLIC = join(import.meta.dirname, '../../../public');

function manifests(): string[] {
  const icons = readdirSync(join(PUBLIC, 'icons'))
    .filter((name) => name.endsWith('.webmanifest'))
    .map((name) => join(PUBLIC, 'icons', name));
  return [join(PUBLIC, 'manifest.webmanifest'), ...icons];
}

test('NavIn installed on X opens full screen, without the system bars', () => {
  // Every manifest, the one of the page and those of the icons, which the
  // page takes at the start (appIcon.ts): iOS reads `fullscreen` as
  // `standalone`, so T and P keep their status bar.
  const files = manifests();
  expect(files.length).toBeGreaterThan(1);
  for (const file of files) {
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as {
      display?: string;
    };
    expect({ file, display: manifest.display }).toEqual({
      file,
      display: 'fullscreen',
    });
  }
});

function windowIn(modes: string[], standalone?: boolean) {
  return {
    matchMedia: (query: string) => ({
      matches: query
        .split(',')
        .some((part) =>
          modes.includes(part.trim().replaceAll(/^\(|\)$/gu, '')),
        ),
    }),
    navigator: { standalone },
  } as unknown as Window & typeof globalThis;
}

test('links still open in Chrome beside NavIn when it runs full screen', () => {
  expect(installed(windowIn(['display-mode: fullscreen']))).toBe(true);
  expect(installed(windowIn(['display-mode: standalone']))).toBe(true);
  // The iPhone and the iPad from the home screen.
  expect(installed(windowIn([], true))).toBe(true);
  // A browser tab.
  expect(installed(windowIn(['display-mode: browser'], false))).toBe(false);
});
