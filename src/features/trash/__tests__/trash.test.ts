import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { noteDeleteIntent, state } from '../../../state/index.ts';
import { load, useHarnessClock } from '../../data/__tests__/fixtures.ts';
import { addPhone, deletePhone, savedPhones } from '../../safety/phoneBook.ts';
import {
  addHomePort,
  homePorts,
  removeHomePort,
} from '../../voyages/homePorts.ts';
import { registerTrashKinds } from '../kinds.ts';
import { restoreTrash, throwAway, trashLines } from '../trash.ts';

/** The photo database, in memory (no IndexedDB here). */
const pictures = vi.hoisted(() => new Map<string, string>());
vi.mock('../../../storage/photos.ts', () => ({
  TRASH_PREFIX: 'trash:',
  getPhoto: async (id: string) => pictures.get(id),
  putPhoto: async (id: string, value: string) => {
    pictures.set(id, value);
    return id;
  },
  dropPhoto: async (id: string) => {
    pictures.delete(id);
  },
  delPhoto: async () => undefined,
  keepPhotos: () => undefined,
  binnedPhotos: () => [],
  emptyPhotoBin: async () => undefined,
}));

beforeEach(() => {
  useHarnessClock();
  load('empty');
  trashLines.value = [];
  pictures.clear();
  registerTrashKinds();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Let the deferred work run (message, IndexedDB writes). */
async function settle(): Promise<void> {
  await Promise.resolve();
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

test('a number deleted by a finger is announced with Annuler, which brings it back (C5)', async () => {
  addPhone('Capitainerie', '+33 2 96 70 42 26', 'port');
  const phone = savedPhones()[0];
  expect(phone).toBeDefined();
  noteDeleteIntent();
  deletePhone(phone?.id ?? '');
  await settle();

  expect(savedPhones()).toHaveLength(0);
  expect(trashLines.value.map((line) => line.key)).toStrictEqual([
    `phones:${phone?.id}`,
  ]);
  const bubble = state.view.toast.value;
  expect(bubble?.message).toBe('« Capitainerie » est dans la Poubelle');
  expect(bubble?.actions?.map((action) => action.label)).toStrictEqual([
    'Annuler',
    '🗑 Poubelle',
  ]);

  bubble?.actions?.[0]?.run();
  await settle();
  await settle();
  expect(savedPhones().map((item) => item.name)).toStrictEqual([
    'Capitainerie',
  ]);
  expect(trashLines.value).toHaveLength(0);
});

test('what another device deleted goes to the Poubelle without a message', async () => {
  // Long after any long press.
  vi.setSystemTime(Date.now() + 60_000);
  state.view.toast.value = null;
  throwAway('marks', 'm1', 'Bouée', { id: 'm1' });
  await settle();

  expect(trashLines.value).toHaveLength(1);
  expect(state.view.toast.value).toBeNull();
});

test('a port comes back to its list, and is no longer deleted for the sync (D1, D4)', async () => {
  const port = addHomePort('Saint-Quay-Portrieux', false);
  removeHomePort(port.id);
  expect(homePorts.value.gone).toContain(port.id);
  await settle();

  expect(await restoreTrash(`ports:${port.id}`)).toBeNull();
  expect(homePorts.value.list.map((item) => item.name)).toContain(
    'Saint-Quay-Portrieux',
  );
  expect(homePorts.value.gone).not.toContain(port.id);
});

test('a project of a cruise no longer there asks to take the cruise back first', async () => {
  throwAway('plans', 'p1', 'Tour de Bréhat', {
    voyageId: 'missing',
    item: { id: 'p1', name: 'Tour de Bréhat' },
  });
  await settle();

  expect(await restoreTrash('plans:p1')).toBe(
    'Sa croisière n’est plus là : la récupérer d’abord',
  );
  expect(trashLines.value.map((line) => line.key)).toStrictEqual(['plans:p1']);
});
