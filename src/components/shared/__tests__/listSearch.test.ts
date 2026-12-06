import { expect, test } from 'vitest';

import { matchesSearch } from '../listSearch.ts';

test('an empty search shows every line', () => {
  expect(matchesSearch('', 'Saint-Quay')).toBe(true);
  expect(matchesSearch(' '.repeat(3), 'Saint-Quay')).toBe(true);
});

test('each word typed is found, without case or accents', () => {
  expect(matchesSearch('quay saint', 'Saint-Quay-Portrieux')).toBe(true);
  expect(matchesSearch('equipe', 'Équipe du matin')).toBe(true);
  expect(matchesSearch('porquerolles', 'Saint-Quay')).toBe(false);
});

test('the words may be in any text of the line', () => {
  expect(matchesSearch('paul 06', 'Paul Martin', null, '06 12 34 56 78')).toBe(
    true,
  );
});
