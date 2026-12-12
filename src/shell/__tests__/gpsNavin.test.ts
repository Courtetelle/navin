import { beforeEach, expect, test, vi } from 'vitest';

import { hasBodyClass } from '../bodyClass.ts';
import { TWICE_MS, railFace, setRailFace, touchFace } from '../gpsNavin.ts';

const screen = vi.hoisted(() => ({ x: true }));
vi.mock('../../lib/useWide.ts', () => ({ tabletSideways: () => screen.x }));

beforeEach(() => {
  screen.x = true;
  setRailFace('gps');
});

test('on X, two touches within 2 s turn the boat into NavIn, and back (rule G13)', () => {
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

test('the boat and NavIn keep their own buttons away from X', () => {
  screen.x = false;
  expect(touchFace('gps', 0)).toBe('gps');
  expect(touchFace('gps', 100)).toBe('gps');
  expect(railFace.value).toBe('gps');
});
