import { expect, test } from 'vitest';

import { splitIcon } from '../menuIcon.ts';

test('the sign at the head of a menu title becomes its icon (B1)', () => {
  expect(splitIcon('🛰 Toutes les traces')).toStrictEqual([
    '🛰',
    'Toutes les traces',
  ]);
  expect(splitIcon('✏️ Toutes les routes')).toStrictEqual([
    '✏️',
    'Toutes les routes',
  ]);
  expect(splitIcon('🧑‍🤝‍🧑 Modèle des tâches')).toStrictEqual([
    '🧑‍🤝‍🧑',
    'Modèle des tâches',
  ]);
  expect(splitIcon('Paramétrages')).toStrictEqual(['', 'Paramétrages']);
});
