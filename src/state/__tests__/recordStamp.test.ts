import { beforeEach, expect, test } from 'vitest';

import { createMemoryStorage } from '../../storage/memoryStorage.ts';
import { store } from '../../storage/store.ts';
import * as actions from '../actions.ts';
import { state } from '../index.ts';
import { receivedWins, sameContent, stampChanged } from '../recordStamp.ts';

const T0 = '2026-12-18T12:00:00.000Z';
const T1 = '2026-12-18T13:00:00.000Z';
const T2 = '2026-12-18T14:00:00.000Z';

function card(id: string) {
  return state.data.members.value.find((member) => member.id === id);
}

beforeEach(() => {
  actions.initState(createMemoryStorage({}));
});

test('a record changed here takes the time of the change, the others keep theirs', () => {
  const before = [
    { id: 'a', nom: 'Rochat', mod: T0 },
    { id: 'b', nom: 'Muller', mod: T0 },
    { id: 'c', nom: 'Aubert' },
  ];
  const after = stampChanged(
    before,
    [
      { id: 'a', nom: 'Rochat-Vidal', mod: T0 },
      // Saved again from its form, unchanged: no time, empty fields left out.
      { id: 'b', nom: 'Muller' },
      { ...before[2], tel: '' } as never,
      { id: 'd', nom: 'Nouveau' },
    ],
    T2,
  );

  // A new record is only here: it takes a time at its first change.
  expect(after.map((record) => record.mod)).toStrictEqual([
    T2,
    T0,
    undefined,
    undefined,
  ]);
});

test('the same content whatever the order of the keys, the time aside', () => {
  expect(
    sameContent(
      { id: 'a', piece: 'X1', photos: [], mod: T0 },
      { piece: 'X1', id: 'a', mod: T1 },
    ),
  ).toBe(true);
  expect(sameContent({ id: 'a', piece: 'X1' }, { id: 'a', piece: 'X2' })).toBe(
    false,
  );
});

test('the record changed last wins, whatever the time of its list', () => {
  const here = { id: 'a', mod: T0 };

  expect(receivedWins({ id: 'a', mod: T1 }, here, T0, T2)).toBe(true);
  expect(receivedWins({ id: 'a' }, here, T2, T0)).toBe(false);
  expect(receivedWins({ id: 'a', mod: T1 }, { id: 'a' }, T0, T2)).toBe(true);
  // Never changed since NavIn keeps the time: the newer list, as before.
  expect(receivedWins({ id: 'a' }, { id: 'a' }, T2, T1)).toBe(true);
  expect(receivedWins({ id: 'a' }, { id: 'a' }, T1, T2)).toBe(false);
});

test('a passport changed on X reaches a device whose list changed later', () => {
  // Here (T): two cards, then another card changed after X's change.
  actions.updateMembers((members) => {
    members.push(
      { id: 'lea', prenom: 'Léa', piece: 'OLD', mod: T0 },
      { id: 'marc', prenom: 'Marc', mod: T0 },
    );
  });
  actions.updateMembers((members) => {
    const marc = members.find((member) => member.id === 'marc');
    if (marc) marc.nom = 'Muller';
  });
  const hereAt = store.get('ldb.members.at', '');
  // X sends its list, older than the one here, with Léa's new passport.
  const changed = actions.mergeMembers(
    [
      { id: 'lea', prenom: 'Léa', piece: 'NEW', mod: T1 },
      { id: 'marc', prenom: 'Marc', mod: T0 },
    ],
    T1,
  );

  expect(card('lea')?.piece).toBe('NEW');
  expect(card('marc')?.nom).toBe('Muller');
  expect(changed).toStrictEqual(['lea']);
  expect(store.get('ldb.members.at', '')).toBe(hereAt);
});

test('a boat changed on another device replaces the one here alone', () => {
  actions.updateBoats((boats) => {
    boats.push(
      { id: 'b1', info: { boat: 'Savannah' }, mod: T0 },
      { id: 'b2', info: { boat: 'Alizé' }, mod: T0 },
    );
  });
  actions.updateBoat('b2', (boat) => {
    boat.info.boat = 'Alizé II';
  });
  actions.mergeBoats(
    [
      { id: 'b1', info: { boat: 'Savannah', loa: '13,4' }, mod: T1 },
      { id: 'b2', info: { boat: 'Alizé' }, mod: T0 },
    ],
    T1,
  );

  expect(actions.boatById('b1')?.info.loa).toBe('13,4');
  expect(actions.boatById('b2')?.info.boat).toBe('Alizé II');
});
