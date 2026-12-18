import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';

import { PageFailed } from '../PageHost.tsx';
import {
  PAGE_RELOAD_KEY,
  isModuleLoadError,
  reloadOnce,
} from '../pageReload.ts';

function session(start: Record<string, string> = {}) {
  const values = new Map(Object.entries(start));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

test('a screen file that could not be fetched is recognised, in every browser', () => {
  for (const message of [
    'Importing a module script failed.',
    'Failed to fetch dynamically imported module: https://x/assets/ExportPage-a1.js',
    'error loading dynamically imported module: https://x/assets/ExportPage-a1.js',
    'Unable to preload CSS for /assets/ExportPage-a1.css',
  ]) {
    expect(isModuleLoadError(new TypeError(message))).toBe(true);
  }
  expect(isModuleLoadError(new TypeError('x.map is not a function'))).toBe(
    false,
  );
  expect(isModuleLoadError('Importing a module script failed.')).toBe(false);
});

test('NavIn reloads once, never in a loop when the file stays missing', () => {
  const store = session();
  const reload = vi.fn();
  expect(reloadOnce(1_000_000, store, reload)).toBe(true);
  expect(store.getItem(PAGE_RELOAD_KEY)).toBe('1000000');
  expect(reloadOnce(1_030_000, store, reload)).toBe(false);
  expect(reloadOnce(1_061_000, store, reload)).toBe(true);
  expect(reload).toHaveBeenCalledTimes(2);
});

test('a page that failed says so and why, instead of an empty page', () => {
  const html = renderToStaticMarkup(
    <PageFailed view="export" error={new TypeError('x is undefined')} />,
  );
  expect(html).toContain('Cet écran n’a pas pu s’ouvrir');
  expect(html).toContain('export : x is undefined');
  expect(html).toContain('role="alert"');
});
