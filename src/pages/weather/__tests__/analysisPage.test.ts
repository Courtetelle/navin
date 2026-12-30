import { afterEach, expect, test, vi } from 'vitest';

import { analysisPageToShow } from '../analysisPage.ts';

/*
 * Rule F21 of docs/STYLE.md (Corban, 30/12/2026): NavIn opened again on a
 * version of the analysis the site no longer kept, and the 404 page of
 * GitHub Pages covered the whole app, with no way back.
 */

const OLD = 'rolle/202612200354/index.html';
const NEWEST = 'rolle/202612300354/index.html';

const index = (path: string) => ({
  zones: {
    rolle: {
      nom: 'Rolle, Léman',
      court: 'Rolle',
      lat: 46.46,
      lon: 6.34,
      versions: [
        {
          id: '202612300354',
          label: 'mer. 30/12',
          at: '2026-12-30T04:54',
          path,
        },
      ],
    },
  },
});

/** The site answers these files, a 404 for the others. */
function site(files: Record<string, unknown>) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', (url: string) => {
    const name = url.replace('./analyse/v/', '');
    asked.push(name);
    return Promise.resolve(
      name in files
        ? Response.json(files[name])
        : new Response('File not found', { status: 404 }),
    );
  });
  return asked;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test('a version still kept is the one shown, with nothing else read', async () => {
  const asked = site({ [OLD]: '', 'index.json': index(NEWEST) });
  expect(await analysisPageToShow('./', OLD)).toBe(OLD);
  expect(asked).toEqual([OLD]);
});

test('a version the site no longer keeps gives way to the newest of the place', async () => {
  site({ [NEWEST]: '', 'index.json': index(NEWEST) });
  expect(await analysisPageToShow('./', OLD)).toBe(NEWEST);
});

test('no page is shown when the place has none left, or the newest does not answer', async () => {
  site({ 'index.json': index(NEWEST) });
  expect(await analysisPageToShow('./', OLD)).toBeNull();
  expect(
    await analysisPageToShow('./', 'gps-46p5_6p5/202612200354/index.html'),
  ).toBeNull();
});

test('only a page of the analysis is ever shown', async () => {
  site({ 'index.json': index('../index.html'), '../index.html': '' });
  expect(await analysisPageToShow('./', OLD)).toBeNull();
});

test('off the network with nothing kept on the phone, no page is shown', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Load failed')));
  expect(await analysisPageToShow('./', OLD)).toBeNull();
});
