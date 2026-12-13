import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { initState, state } from '../../../state/index.ts';
import { createMemoryStorage } from '../../../storage/memoryStorage.ts';
import { setStorageBackend, store } from '../../../storage/store.ts';
import {
  hideStartChoice,
  startChoice,
  startChoiceFading,
  trackerOverlay,
  trkChooseStart,
} from '../trackerButtons.ts';

vi.mock('../../../lib/useWide.ts', () => ({ railsScreen: () => true }));

beforeEach(() => {
  vi.useFakeTimers();
  const storage = createMemoryStorage({});
  setStorageBackend(storage);
  initState(storage);
  hideStartChoice();
});

afterEach(() => {
  vi.useRealTimers();
});

test('around the map, Prolonger and Nouvelle trace stand beside START 3 s, then fade 3 s', () => {
  state.data.cruise.value = { id: 'c1' } as never;
  store.set('ldb.lastTrip.c1', { end: Date.now(), det: { dist: 1 } });
  store.set('ldb.track.c1', [[Date.now() - 1000, 46.5, 6.5]]);
  state.view.currentView.value = 'tracker';
  trkChooseStart();
  expect(startChoice.value).toBe(true);
  expect(trackerOverlay.value.kind).toBe('idle');
  vi.advanceTimersByTime(2900);
  expect(startChoice.value).toBe(true);
  expect(startChoiceFading.value).toBe(false);
  vi.advanceTimersByTime(200);
  expect(startChoiceFading.value).toBe(true);
  vi.advanceTimersByTime(2800);
  expect(startChoice.value).toBe(true);
  vi.advanceTimersByTime(200);
  expect(startChoice.value).toBe(false);
});

test('no previous track, no choice', () => {
  state.data.cruise.value = { id: 'c1' } as never;
  state.view.currentView.value = 'tracker';
  trkChooseStart();
  expect(startChoice.value).toBe(false);
});
