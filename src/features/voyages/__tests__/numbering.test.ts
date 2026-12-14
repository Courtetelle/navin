import { beforeEach, expect, test } from 'vitest';

import {
  addMark,
  createVoyage,
  initState,
  renameMark,
  saveRoute,
  setMarkVoyage,
  state,
} from '../../../state/index.ts';
import { createMemoryStorage } from '../../../storage/memoryStorage.ts';
import type { SavedRouting } from '../../map/routingState.ts';
import { saveRouting, savedRoutings } from '../../map/routingState.ts';
import { numberRecords } from '../numbering.ts';

beforeEach(() => {
  initState(createMemoryStorage({}));
});

const POINTS = [
  { lat: 48.65, lon: -2.83 },
  { lat: 48.85, lon: -3 },
];

const kept = () => savedRoutings.value.find((item) => item.id === 'g1');

const markById = (id: string) =>
  state.data.marks.value.find((mark) => mark.id === id);

test('routes and marks of the active cruise take its code (F16)', () => {
  const free = addMark(46.4, 6.3);
  const cruise = createVoyage(['boat'], true);
  const route = saveRoute({ points: POINTS, name: 'Portrieux → Bréhat' });
  const mark = addMark(48.7, -2.9);
  numberRecords();
  const code = cruise.code ?? '';
  expect(code).toMatch(/^C\d\d-01$/u);
  expect(
    state.data.routes.value.find((item) => item.id === route.id)?.name,
  ).toBe(`${code} R1 · Portrieux → Bréhat`);
  expect(markById(mark.id)?.name).toBe(`${code} M01`);
  // Out of any cruise (the example marks come first): « H26 M12 ».
  expect(markById(free.id)?.name).toMatch(/^H\d\d M\d\d$/u);
  // Nothing more to write once numbered.
  const before = state.data.voyageStore.value;
  numberRecords();
  expect(state.data.voyageStore.value).toBe(before);
});

test('a mark renamed keeps its code; moved, it takes a rank in the other cruise', () => {
  const first = createVoyage(['boat'], true);
  const mark = addMark(48.7, -2.9);
  numberRecords();
  renameMark(mark.id, 'Roches de Bréhat');
  expect(markById(mark.id)?.name).toBe(`${first.code} M01 · Roches de Bréhat`);
  const second = createVoyage(['boat'], false);
  addMark(48.71, -2.91);
  setMarkVoyage(mark.id, second.id);
  numberRecords();
  expect(markById(mark.id)?.name).toBe(`${second.code} M01 · Roches de Bréhat`);
  // A new mark of the first cruise: after the highest rank it still holds
  // (Corban, 13/12).
  const held = state.data.marks.value
    .map((item) => item.name)
    .filter((name) => name.startsWith(`${first.code} M`));
  const next = addMark(48.72, -2.92);
  numberRecords();
  expect(markById(next.id)?.name).toBe(
    `${first.code} M${String(held.length + 1).padStart(2, '0')}`,
  );
});

test('a routing takes the code of its route, and keeps it at another hour', () => {
  const cruise = createVoyage(['boat'], true);
  const route = saveRoute({ points: POINTS, name: 'Portrieux → Bréhat' });
  const routing = (name: string): SavedRouting => ({
    id: 'g1',
    at: '2026-12-06T12:00:00Z',
    departMs: 0,
    arriveMs: 3_600_000,
    nm: 14,
    summary: '',
    model: 'ecmwf',
    route: 'Route 1 · Portrieux → Bréhat',
    shown: {
      name,
      track: [],
      turns: [],
      marks: [],
      plan: {
        routeId: route.id,
        boatId: 'b',
        motorBelow: 3,
        motorKn: 6,
        model: 'ecmwf',
        base: { departMs: 0, arriveMs: 3_600_000, stats: {} as never },
      },
    },
  });
  saveRouting(routing('Routage 06/12 14:00'));
  numberRecords();
  expect(kept()?.shown.name).toBe(`${cruise.code} R1.1 · 06/12 14:00`);
  // Under it, the free name of its route: its code already says R1.
  expect(kept()?.route).toBe('Portrieux → Bréhat');
  // Routed again an hour later: same code, the new hour.
  saveRouting(routing('Routage 06/12 15:00'));
  expect(kept()?.shown.name).toBe(`${cruise.code} R1.1 · 06/12 15:00`);
});
