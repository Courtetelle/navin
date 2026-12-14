import { expect, test } from 'vitest';

import type { RecordIn, RoutingIn, VoyageIn } from '../numberPlan.ts';
import { heldTops, numberPlan } from '../numberPlan.ts';

const cruise: VoyageIn = {
  id: 'v1',
  name: '13 Nouvelle croisière 2026',
  created: '2026-11-24T10:00:00Z',
};
const outing: VoyageIn = {
  id: 'v2',
  name: '26·03_Sortie Rolle',
  created: '2026-11-30T10:00:00Z',
  lake: true,
};
const routes: RecordIn[] = [
  { id: 'r1', name: 'Route 1', at: '2026-11-25T10:00:00Z', voyage: 'v1' },
  {
    id: 'r2',
    name: 'Portrieux → Bréhat',
    at: '2026-11-26T10:00:00Z',
    voyage: 'v1',
  },
  { id: 'r3', name: 'Route 3', at: '2026-11-27T10:00:00Z' },
];
const routings: RoutingIn[] = [
  {
    id: 'g1',
    name: 'Routage 26/11 14:00',
    at: '2026-11-26T12:00:00Z',
    voyage: 'v1',
    routeId: 'r2',
    route: 'Route 2 · Portrieux → Bréhat',
  },
];
const marks: RecordIn[] = [
  { id: 'm1', name: 'M007', at: '2026-11-25T11:00:00Z', voyage: 'v2' },
  { id: 'm2', name: 'Bouée devant Morges', at: '2026-11-25T12:00:00Z' },
];

const plan = () =>
  numberPlan({
    voyages: [cruise, outing],
    routes,
    routings,
    marks,
    traces: [
      { key: 'n1@200', time: 200, voyage: 'v1' },
      { key: 'n1@100', time: 100, voyage: 'v1' },
    ],
    traceCodes: undefined,
  });

test('every record gets its code, its free name after it (F16)', () => {
  const out = plan();
  expect(out.voyages.get('v1')).toEqual({
    code: 'C26-01',
    name: 'C26-01 · Nouvelle croisière 2026',
  });
  // The outing keeps its rank of before.
  expect(out.voyages.get('v2')).toEqual({
    code: 'S26-03',
    name: 'S26-03 · Sortie Rolle',
  });
  expect(out.routes.get('r1')?.name).toBe('C26-01 R1');
  expect(out.routes.get('r2')?.name).toBe('C26-01 R2 · Portrieux → Bréhat');
  // Out of any cruise: the year it was made.
  expect(out.routes.get('r3')?.name).toBe('H26 R1');
  expect(out.routings.get('g1')).toEqual({
    code: 'C26-01 R2.1',
    name: 'C26-01 R2.1 · 26/11 14:00',
    route: 'Portrieux → Bréhat',
  });
  expect(out.marks.get('m1')?.name).toBe('S26-03 M01');
  expect(out.marks.get('m2')?.name).toBe('H26 M01 · Bouée devant Morges');
  expect(out.traceCodes).toEqual({
    'n1@100': 'C26-01 T1',
    'n1@200': 'C26-01 T2',
  });
});

test('once numbered, nothing changes', () => {
  const out = plan();
  const again = numberPlan({
    voyages: [cruise, outing].map((voyage) => ({
      ...voyage,
      ...out.voyages.get(voyage.id),
    })),
    routes: routes.map((route) => ({ ...route, ...out.routes.get(route.id) })),
    routings: routings.map((routing) => ({
      ...routing,
      ...out.routings.get(routing.id),
    })),
    marks: marks.map((mark) => ({ ...mark, ...out.marks.get(mark.id) })),
    traces: [
      { key: 'n1@200', time: 200, voyage: 'v1' },
      { key: 'n1@100', time: 100, voyage: 'v1' },
    ],
    traceCodes: out.traceCodes ?? undefined,
  });
  expect(again.voyages.size).toBe(0);
  expect(again.routes.size).toBe(0);
  expect(again.routings.size).toBe(0);
  expect(again.marks.size).toBe(0);
  expect(again.traceCodes).toBeNull();
});

test('a name changed without its code keeps the code', () => {
  const out = numberPlan({
    voyages: [{ ...cruise, code: 'C26-01', name: 'C26-01 · Bretagne' }],
    routes: [
      {
        id: 'r1',
        name: 'Vers Bréhat',
        code: 'C26-01 R4',
        at: '2026-11-25T10:00:00Z',
        voyage: 'v1',
      },
    ],
    routings: [],
    marks: [],
    traces: [],
    traceCodes: undefined,
  });
  expect(out.routes.get('r1')).toEqual({
    code: 'C26-01 R4',
    name: 'C26-01 R4 · Vers Bréhat',
  });
});

test('a cruise takes the year it leaves; its records keep their rank', () => {
  const out = numberPlan({
    voyages: [
      {
        id: 'v1',
        name: 'C26-01 · Îles Anglo-Normandes',
        code: 'C26-01',
        created: '2026-12-06T10:00:00Z',
        info: { du: '2027-06-05' },
      },
    ],
    routes: [
      {
        id: 'r1',
        name: 'C26-01 R2 · Portrieux → Bréhat',
        code: 'C26-01 R2',
        at: '2026-12-07T10:00:00Z',
        voyage: 'v1',
      },
    ],
    routings: [
      {
        id: 'g1',
        name: 'C26-01 R2.1 · 05/06 08:00',
        code: 'C26-01 R2.1',
        at: '2026-12-07T11:00:00Z',
        voyage: 'v1',
        routeId: 'r1',
        route: 'Portrieux → Bréhat',
      },
    ],
    marks: [],
    traces: [{ key: 'n1@100', time: 100, voyage: 'v1' }],
    traceCodes: { 'n1@100': 'C26-01 T1' },
  });
  expect(out.voyages.get('v1')).toEqual({
    code: 'C27-01',
    name: 'C27-01 · Îles Anglo-Normandes',
  });
  expect(out.routes.get('r1')?.name).toBe('C27-01 R2 · Portrieux → Bréhat');
  expect(out.routings.get('g1')?.name).toBe('C27-01 R2.1 · 05/06 08:00');
  expect(out.traceCodes?.['n1@100']).toBe('C27-01 T1');
});

const newRoute = (id: string, at: string): RecordIn => ({
  id,
  name: '',
  at,
  voyage: 'v1',
});
const coded = { ...cruise, code: 'C26-01', name: 'C26-01 · Bretagne' };

test('a new route comes after the highest rank still held, in the list or the Poubelle (Corban, 13/12)', () => {
  const held = numberPlan({
    voyages: [coded],
    routes: [
      { ...newRoute('r2', '2026-11-26T10:00:00Z'), code: 'C26-01 R2' },
      newRoute('r9', '2026-12-13T10:00:00Z'),
    ],
    routings: [],
    marks: [],
    traces: [],
    binned: ['C26-01 R3', 'H26 R7'],
    traceCodes: undefined,
  });
  // R3 waits in the Poubelle: the next is R4, whatever was given before.
  expect(held.routes.get('r9')?.code).toBe('C26-01 R4');
});

test('no route held anywhere: the rank starts again at 1 (Corban, 13/12)', () => {
  const alone = numberPlan({
    voyages: [coded],
    routes: [newRoute('r9', '2026-12-13T10:00:00Z')],
    routings: [],
    marks: [],
    traces: [],
    binned: [],
    traceCodes: undefined,
  });
  expect(alone.routes.get('r9')?.code).toBe('C26-01 R1');
});

test('the ranks held by codes of the Poubelle', () => {
  expect(heldTops(['C27-01 R4', 'C27-01 R4.2', 'C27-01', 'S26-04 T3'])).toEqual(
    { 'C27-01 R': 4, 'C27-01 R4.': 2, 'C27-': 1, 'S26-04 T': 3 },
  );
});
