import { expect, test } from 'vitest';

import {
  codeOf,
  coded,
  freeOf,
  mergedCodes,
  mergedTops,
  numbered,
  withoutOldNumber,
} from '../numbering.ts';

test('the code heads the name, the free name follows (F16)', () => {
  expect(coded('C27-01 R2', 'Portrieux → Bréhat')).toBe(
    'C27-01 R2 · Portrieux → Bréhat',
  );
  expect(coded('C27-01 M05', '')).toBe('C27-01 M05');
  // A name that already has a code takes the new one.
  expect(coded('C27-02 R1', 'H26 R4 · Bréhat')).toBe('C27-02 R1 · Bréhat');
  expect(codeOf('C27-01 R2.1 · 14:00')).toBe('C27-01 R2.1');
  expect(codeOf('S26-14')).toBe('S26-14');
  expect(codeOf('H26 T3 · Rolle')).toBe('H26 T3');
  expect(codeOf('Cap Fréhel')).toBeUndefined();
  expect(freeOf('C27-01 T3 · 20270612_Monarque')).toBe('20270612_Monarque');
});

test('the automatic names made before the codes lose their number', () => {
  expect(withoutOldNumber('13 Nouvelle croisière 2026', 'cruise')).toBe(
    'Nouvelle croisière 2026',
  );
  expect(withoutOldNumber('26·03_Sortie', 'outing')).toBe('Sortie');
  expect(withoutOldNumber('Route 3', 'route')).toBe('');
  expect(withoutOldNumber('Route 3 · Bréhat', 'route')).toBe('Bréhat');
  expect(withoutOldNumber('M007', 'mark')).toBe('');
  expect(withoutOldNumber('Bouée devant Morges', 'mark')).toBe(
    'Bouée devant Morges',
  );
});

test('records are numbered in the order made, a rank never given twice', () => {
  const first = numbered(
    [
      { key: 'b', time: 2, prefix: 'C27-01 R' },
      { key: 'a', time: 1, prefix: 'C27-01 R' },
      { key: 'c', time: 3, prefix: 'C27-01 R', current: 'C27-01 R7' },
    ],
    {},
  );
  expect(first.codes.get('c')).toBe('C27-01 R7');
  // After the highest kept: 8 and 9, the older first.
  expect(first.codes.get('a')).toBe('C27-01 R8');
  expect(first.codes.get('b')).toBe('C27-01 R9');
  expect(first.tops['C27-01 R']).toBe(9);
  // Route 9 deleted: the next one is 10, not 9.
  const after = numbered(
    [
      { key: 'a', time: 1, prefix: 'C27-01 R', current: 'C27-01 R8' },
      { key: 'd', time: 4, prefix: 'C27-01 R' },
    ],
    first.tops,
  );
  expect(after.codes.get('d')).toBe('C27-01 R10');
});

test('a record moved to another cruise takes a rank there', () => {
  const { codes } = numbered(
    [
      { key: 'x', time: 1, prefix: 'C27-02 M', current: 'C27-01 M03' },
      { key: 'y', time: 2, prefix: 'C27-02 M', current: 'C27-02 M01' },
    ],
    { 'C27-02 M': 1 },
    2,
  );
  expect(codes.get('x')).toBe('C27-02 M02');
  expect(codes.get('y')).toBe('C27-02 M01');
});

test('two records with the same code: the older keeps it', () => {
  const { codes } = numbered(
    [
      { key: 'late', time: 5, prefix: 'C27-01 T', current: 'C27-01 T2' },
      { key: 'early', time: 1, prefix: 'C27-01 T', current: 'C27-01 T2' },
    ],
    {},
  );
  expect(codes.get('early')).toBe('C27-01 T2');
  expect(codes.get('late')).toBe('C27-01 T3');
});

test('an outing named before the codes keeps its rank in the year', () => {
  const { codes } = numbered(
    [
      { key: 'o3', time: 3, prefix: 'S26-', wish: 3 },
      { key: 'o1', time: 1, prefix: 'S26-', wish: 1 },
      { key: 'new', time: 4, prefix: 'S26-' },
    ],
    {},
    2,
  );
  expect(codes.get('o1')).toBe('S26-01');
  expect(codes.get('o3')).toBe('S26-03');
  expect(codes.get('new')).toBe('S26-04');
});

test('two devices: the highest ranks, a trace keeps the lower code', () => {
  expect(mergedTops({ 'C27-': 2, 'C27-01 R': 4 }, { 'C27-': 3 })).toEqual({
    'C27-': 3,
    'C27-01 R': 4,
  });
  expect(
    mergedCodes({ a: 'C27-01 T10', b: 'C27-01 T1' }, { a: 'C27-01 T9' }),
  ).toEqual({ a: 'C27-01 T9', b: 'C27-01 T1' });
});

test('a trace waiting « H26 » never wins over the code of its outing (Corban, 13/12)', () => {
  expect(
    mergedCodes({ 'n@1': 'S26-04 T1' }, { 'n@1': 'H26 T3', 'n@2': 'H26 T4' }),
  ).toEqual({ 'n@1': 'S26-04 T1', 'n@2': 'H26 T4' });
  expect(mergedCodes({ 'n@1': 'H26 T3' }, { 'n@1': 'S26-04 T1' })).toEqual({
    'n@1': 'S26-04 T1',
  });
  // Two codes of the same kind: the lower, the same on both devices.
  expect(mergedCodes({ 'n@1': 'C27-01 T3' }, { 'n@1': 'C27-01 T2' })).toEqual({
    'n@1': 'C27-01 T2',
  });
});
