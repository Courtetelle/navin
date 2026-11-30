import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import {
  createVoyage,
  recordAlert,
  setActiveVoyage,
  state,
  updateVoyages,
} from '../../../state/index.ts';
import { load, useHarnessClock } from '../../data/__tests__/fixtures.ts';
import { backupAll } from '../../data/backup.ts';
import {
  addHomePort,
  chooseHomePort,
  homePorts,
  mergeHomePorts,
  removeHomePort,
} from '../homePorts.ts';
import { voyageAlerts } from '../voyageJournals.ts';

beforeEach(useHarnessClock);

afterEach(() => {
  vi.useRealTimers();
});

test('a port of the list, ticked, fills the home port of the cruise and goes in the backup', () => {
  load('empty');
  const voyage = createVoyage(['info'], true);
  const port = addHomePort('Saint-Quay-Portrieux', false, {
    vhfMarina: '9',
    telMarina: '+33 2 96 70 81 30',
  });
  chooseHomePort(voyage.id, port);

  expect(state.data.voyages.value.homePort).toBe(port.id);
  expect(state.data.voyages.value.info.ports).toBe('Saint-Quay-Portrieux');
  expect(state.data.voyages.value.info.vhfMarina).toBe('9');
  expect(backupAll().data.homePorts).toStrictEqual(homePorts.value);

  const saved = homePorts.value;
  removeHomePort(port.id);
  mergeHomePorts(saved);

  // An erased port does not come back from another device.
  expect(homePorts.value.list).toHaveLength(0);
});

test('the journals of a cruise: alerts given while active, and older ones between its dates', () => {
  load('empty');
  const voyage = createVoyage(['info'], true);
  setActiveVoyage(voyage.id);
  recordAlert('vent', 'Alerte vent', 'Force 6');
  setActiveVoyage(null);
  recordAlert('vent', 'Alerte vent', 'Force 7', '2026-06-08T10:00:00Z');
  recordAlert('vent', 'Alerte vent', 'Force 5', '2026-07-08T10:00:00Z');

  expect(voyageAlerts(state.data.voyages.value)).toHaveLength(1);

  updateVoyages((draft) => {
    draft.info.du = '2026-06-05';
    draft.info.au = '2026-06-12';
  });

  expect(
    voyageAlerts(state.data.voyages.value).map((alert) => alert.text),
  ).toStrictEqual(['Force 6', 'Force 7']);
});
