import { expect, test, vi } from 'vitest';

import { TABLET_SIDEWAYS_QUERY } from '../../../lib/useWide.ts';
import {
  PHONE_SIDEWAYS_QUERY,
  PORTRAIT_QUERY,
  railKeys,
  railWindow,
} from '../railPages.ts';

test('the window of the buttons: shown, before it, after it', () => {
  const { start, places } = railWindow(10, 5, 2);
  expect(start).toBe(2);
  expect(places[0]).toEqual({ index: 3, away: -1 });
  expect(places[2]).toEqual({ index: 0, away: 0 });
  expect(places[6]).toEqual({ index: 4, away: 0 });
  expect(places[7]).toEqual({ index: 0, away: 1 });
});

test('the window stays inside the buttons', () => {
  expect(railWindow(10, 5, 9).start).toBe(5);
  expect(railWindow(10, 5, -3).start).toBe(0);
  expect(railWindow(4, 6, 2).start).toBe(0);
});

/**
 * The screen, as `matchMedia` answers it.
 * @param query - What the screen is: one of the queries of the rails.
 */
function screenIs(query: string): void {
  vi.stubGlobal('matchMedia', (asked: string) => ({
    matches: asked === query,
  }));
}

test('X, T and P have the same buttons: NavIn on the boat, the phone after Météo (Corban, 17/12/2026)', () => {
  screenIs(PORTRAIT_QUERY);
  expect(railKeys()).toEqual([
    'clock',
    'boat',
    'start',
    'pin',
    'ruler',
    'search',
    'photo',
    'weather',
    'phone',
    'sos',
    'routes',
    'data',
    'gear',
  ]);
  const column = [
    'clock',
    'boat',
    'start',
    'routes',
    'pin',
    'ruler',
    'search',
    'photo',
    'weather',
    'phone',
    'data',
    'gear',
  ];
  screenIs(PHONE_SIDEWAYS_QUERY);
  expect(railKeys()).toEqual(column);
  screenIs(TABLET_SIDEWAYS_QUERY);
  expect(railKeys()).toEqual(column);
  vi.unstubAllGlobals();
});
