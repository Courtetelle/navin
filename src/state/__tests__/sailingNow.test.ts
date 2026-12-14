import { beforeEach, expect, test, vi } from 'vitest';

import { createMemoryStorage } from '../../storage/memoryStorage.ts';
import { updateBoat } from '../boats.ts';
import { blankCruise, saveCruise, setCruise } from '../cruise.ts';
import { data } from '../data.ts';
import { initState } from '../init.ts';
import { sailingNow } from '../sailingNow.ts';
import {
  createVoyage,
  setActiveVoyage,
  updateVoyageStore,
} from '../voyages.ts';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 13, 22, 0));
  initState(createMemoryStorage({}));
});

test('without cruise nor navigation, no message source', () => {
  expect(sailingNow()).toBeNull();
});

test('the open navigation, without an active cruise', () => {
  const navigation = blankCruise('Sortie', null);
  navigation.info.boat = 'Savannah';
  setCruise(navigation);
  saveCruise();
  expect(sailingNow()?.info.boat).toBe('Savannah');
});

test('the active cruise wins: its boat sheet and its crew (Corban, 13/12)', () => {
  // A navigation of no cruise is open, on another boat.
  const old = blankCruise('Hier', null);
  old.info.boat = 'Savannah';
  setCruise(old);
  saveCruise();
  const boat = data.boats.value[0];
  if (!boat) throw new Error('no boat');
  updateBoat(boat.id, (draft) => {
    draft.info.boat = 'Monarque';
    draft.info.callsign = 'HBY1234';
    draft.info.mmsi = '269123456';
  });
  const voyage = createVoyage(['boat'], false);
  const member = { id: 'm1', nom: 'Le Goff', prenom: 'Anne' };
  data.members.value = [member];
  updateVoyageStore((draft) => {
    const own = draft.list.find((item) => item.id === voyage.id);
    if (!own) return;
    own.boat = boat.id;
    own.crew = [{ memberId: 'm1', fonction: 'Skipper' }];
  });
  setActiveVoyage(voyage.id);
  const sailing = sailingNow();
  expect(sailing?.info.boat).toBe('Monarque');
  expect(sailing?.info.callsign).toBe('HBY1234');
  expect(sailing?.info.mmsi).toBe('269123456');
  expect(sailing?.crew.map((one) => one.nom)).toEqual(['Anne Le Goff']);
  expect(sailing?.day).toEqual({});
});
