import { beforeEach, expect, test, vi } from 'vitest';

import { createMemoryStorage } from '../../storage/memoryStorage.ts';
import { hasBodyClass } from '../bodyClass.ts';
import { TWICE_MS, railFace, setRailFace, touchFace } from '../gpsNavin.ts';

const screen = vi.hoisted(() => ({ rails: true }));
vi.mock('../../lib/useWide.ts', () => ({ railsScreen: () => screen.rails }));

beforeEach(() => {
  screen.rails = true;
  setRailFace('gps');
});

test('around the map (X, T, P), two touches within 2 s turn the boat into NavIn, and back (rule G13)', () => {
  expect(touchFace('gps', 1000)).toBe('gps');
  expect(railFace.value).toBe('gps');
  expect(touchFace('gps', 1000 + TWICE_MS)).toBe('navin');
  expect(railFace.value).toBe('navin');
  expect(hasBodyClass('rail-navin')).toBe(true);
  // The touch that turned it does not count: the next one is a first touch.
  expect(touchFace('navin', 4000)).toBe('navin');
  expect(touchFace('navin', 5500)).toBe('gps');
  expect(railFace.value).toBe('gps');
  expect(hasBodyClass('rail-navin')).toBe(false);
});

test('two touches more than 2 s apart stay on the same face', () => {
  expect(touchFace('gps', 0)).toBe('gps');
  expect(touchFace('gps', TWICE_MS + 1)).toBe('gps');
  expect(touchFace('gps', 2 * TWICE_MS + 2)).toBe('gps');
  expect(railFace.value).toBe('gps');
});

test('where the buttons stand in the top bar, a touch keeps its face', () => {
  screen.rails = false;
  expect(touchFace('gps', 0)).toBe('gps');
  expect(touchFace('gps', 100)).toBe('gps');
  expect(railFace.value).toBe('gps');
});

test('the face chosen survives a new launch (Corban, 13/12)', async () => {
  const memory = createMemoryStorage({});
  vi.stubGlobal('localStorage', memory);
  touchFace('gps', 0);
  touchFace('gps', 100);
  expect(localStorage.getItem('ldb.railFace')).toBe('navin');
  vi.resetModules();
  const again = await import('../gpsNavin.ts');
  expect(again.railFace.value).toBe('navin');
  again.setRailFace('gps');
  vi.resetModules();
  const third = await import('../gpsNavin.ts');
  expect(third.railFace.value).toBe('gps');
  vi.unstubAllGlobals();
});
