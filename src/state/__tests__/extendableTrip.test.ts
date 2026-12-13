import { beforeEach, expect, test } from 'vitest';

import { createMemoryStorage } from '../../storage/memoryStorage.ts';
import { store } from '../../storage/store.ts';
import { extendableTrip, initState, lastTripKey, trackKey } from '../index.ts';

beforeEach(() => {
  initState(createMemoryStorage({}));
});

const T0 = Date.UTC(2026, 11, 13, 14);

test('« Prolonger » is offered while the last trace is there', () => {
  store.set(trackKey('n1'), [
    [T0 + 1000, 46.5, 6.5],
    [T0 + 60_000, 46.51, 6.5],
  ]);
  store.set(lastTripKey('n1'), { start: T0, end: T0 + 61_000, det: {} });
  expect(extendableTrip('n1')?.start).toBe(T0);
});

test('a trace deleted takes its « Prolonger » with it (Corban, 13/12)', () => {
  store.set(trackKey('n1'), [[T0 - 7_200_000, 46.5, 6.5]]);
  store.set(lastTripKey('n1'), { start: T0, end: T0 + 61_000, det: {} });
  expect(extendableTrip('n1')).toBeNull();
  expect(store.get(lastTripKey('n1'), null)).toBeNull();
});
