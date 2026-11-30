import { expect, test } from 'vitest';

import { printedAt } from '../printedAt.ts';

test('the foot of a print gives its date and time, not a web address', () => {
  expect(printedAt(new Date(2026, 10, 30, 17, 5))).toBe(
    'Imprimé le 30.11.26 · 17:05',
  );
});
