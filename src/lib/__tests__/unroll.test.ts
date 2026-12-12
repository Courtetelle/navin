import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { UNROLL_FADE_MS, UNROLL_SOLID_MS, makeUnroll } from '../unroll.ts';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

test('unrolled buttons: 3 s shown, 3 s fading, then rolled back (rule G7)', () => {
  expect(UNROLL_SOLID_MS).toBe(3000);
  expect(UNROLL_FADE_MS).toBe(3000);
  const unroll = makeUnroll();
  unroll.show();
  vi.advanceTimersByTime(2900);
  expect([unroll.shown.value, unroll.fading.value]).toEqual([true, false]);
  vi.advanceTimersByTime(200);
  expect([unroll.shown.value, unroll.fading.value]).toEqual([true, true]);
  vi.advanceTimersByTime(2800);
  expect(unroll.shown.value).toBe(true);
  vi.advanceTimersByTime(200);
  expect([unroll.shown.value, unroll.fading.value]).toEqual([false, false]);
});

test('a new touch starts again, a hide rolls back at once', () => {
  const unroll = makeUnroll();
  unroll.show();
  vi.advanceTimersByTime(4000);
  expect(unroll.fading.value).toBe(true);
  unroll.show();
  expect(unroll.fading.value).toBe(false);
  vi.advanceTimersByTime(5900);
  expect(unroll.shown.value).toBe(true);
  unroll.hide();
  expect(unroll.shown.value).toBe(false);
  vi.advanceTimersByTime(6000);
  expect(unroll.shown.value).toBe(false);
});
