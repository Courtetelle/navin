import { expect, test } from 'vitest';

import { summaryLine } from '../bdSummary.ts';

test('one line: wind, waves, period, steepness, length between crests (Corban, 13/12)', () => {
  expect(summaryLine({ force: 5, degree: 4 }, 1.5, 6, false)).toBe(
    '17–21 nd · 1,5 m · 6 s · cambrure 1/37 · 56 m entre les crêtes (calculé)',
  );
});

test('without waves typed, the theory; without a period, nothing more', () => {
  expect(summaryLine({ force: 3, degree: 3 }, null, null, false)).toBe(
    '7–10 nd · 0,5–1,25 m (théorie)',
  );
});
