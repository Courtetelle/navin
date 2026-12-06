import { expect, test } from 'vitest';

import { backName, navBackLabel } from '../navbar/navBarState.ts';

test('the nav bar back button reads the page back button without its arrow', () => {
  expect(navBackLabel({ label: '◀ Équipages' }, false)).toBe('Équipages');
  expect(navBackLabel({ label: '◀ Plus' }, false)).toBe('data');
  expect(navBackLabel({ label: '✔ Terminé' }, false)).toBe('✔ Terminé');
  expect(navBackLabel(null, false)).toBe('Retour');
  expect(navBackLabel({ label: '◀ Équipages' }, true)).toBe('Retour');
});

test('the back button names the screen it goes back to (rule H5)', () => {
  expect(backName('Équipages', 'crews', 'tracker')).toBe('Équipages');
  expect(backName('data', 'more', 'tracker')).toBe('Données');
  expect(backName('Retour', 'back', 'routes')).toBe('Toutes les routes');
  expect(backName('Revenir', 'settings', 'tracker')).toBe('Paramétrages');
  expect(backName('✔ Terminé', undefined, 'boats')).toBe('Bateaux');
  expect(backName('Retour', undefined, null)).toBe('Retour');
});
