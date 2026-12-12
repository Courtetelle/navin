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
  // An arrow too, in the box of the icons (Corban, 12/12).
  expect(splitIcon('⇪ Échanges de fichiers')).toStrictEqual([
    '⇪',
    'Échanges de fichiers',
  ]);
  expect(splitIcon('Paramétrages')).toStrictEqual(['', 'Paramétrages']);
});
