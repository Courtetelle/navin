import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import {
  parsePortSheet,
  positionOf,
  sourceLinks,
} from '../../../model/portSheet.ts';
import {
  createVoyage,
  recordAlert,
  setActiveVoyage,
  state,
  updateVoyages,
} from '../../../state/index.ts';
import { store } from '../../../storage/store.ts';
import { load, useHarnessClock } from '../../data/__tests__/fixtures.ts';
import { backupAll } from '../../data/backup.ts';
import type { PortSeed } from '../homePorts.ts';
import {
  addHomePort,
  chooseHomePort,
  fillHomePort,
  homePorts,
  mergeHomePorts,
  patchHomePort,
  removeHomePort,
  seedHomePorts,
} from '../homePorts.ts';
import { PORT_SEEDS } from '../portSeeds.ts';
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

const SHEET = `FICHE NAVIN 1
Nom : Binic
Lieu : Côtes-d’Armor, France
Téléphone de la marina : +33 2 96 73 61 86 [1]
Bassins et zones :
- VISITEURS · Bassin Penthièvre : porte à flot [1]
Sources :
[1] Port de Binic — https://example.org/binic — mise à jour : 2026
FIN FICHE NAVIN`;

test('the sheet of an AI fills the port, keeps what the sailor typed and is to check again', () => {
  load('empty');
  homePorts.value = { list: [], gone: [] };
  const port = addHomePort('', false, {
    vhfMarina: '9',
    notes: 'Ma place : D12',
  });
  patchHomePort(port.id, { fields: { bassins: 'ancienne fiche' } });
  const sheet = parsePortSheet(SHEET);
  if (!sheet) throw new Error('no sheet');

  fillHomePort(port.id, sheet, '2026-12-11');
  const filled = homePorts.value.list[0];

  expect(filled?.name).toBe('Binic');
  expect(filled?.ai).toBe('2026-12-11');
  expect(filled?.fields).toMatchObject({
    vhfMarina: '9',
    notes: 'Ma place : D12',
    telMarina: '+33 2 96 73 61 86 [1]',
    bassins: '- VISITEURS · Bassin Penthièvre : porte à flot [1]',
  });

  // Port d’attache takes the phone without the number of its source.
  const voyage = createVoyage(['info'], true);
  chooseHomePort(voyage.id, filled ?? port);

  expect(state.data.voyages.value.info.telMarina).toBe('+33 2 96 73 61 86');

  patchHomePort(port.id, { checked: true, name: 'Binic (bassin)' });

  expect(homePorts.value.list[0]?.checked).toBe(true);

  // A new sheet is to check again; the name the sailor gave stays.
  fillHomePort(port.id, sheet, '2026-12-12');

  expect(homePorts.value.list[0]?.checked).toBeUndefined();
  expect(homePorts.value.list[0]?.name).toBe('Binic (bassin)');
  // What the backup and the other devices receive keeps the sheet.
  mergeHomePorts(structuredClone(homePorts.value));

  expect(homePorts.value.list[0]?.fields.bassins).toContain('Penthièvre');
});

test('the sheets of the cruising areas come once, complete a port of the list and never bring back an erased one', () => {
  load('empty');
  homePorts.value = { list: [], gone: ['seed-gone'] };
  const mine = addHomePort('Saint-Quay-Portrieux', false, {
    telMarina: '+33 0 00 00 00 00',
  });
  const seeds: PortSeed[] = [
    { id: 'seed-quay', day: '2026-12-11', match: ['portrieux'], text: SHEET },
    { id: 'seed-binic', day: '2026-12-11', match: ['binic'], text: SHEET },
    { id: 'seed-gone', day: '2026-12-11', match: ['erquy'], text: SHEET },
    { id: 'seed-bad', day: '2026-12-11', match: ['x'], text: 'Rien' },
  ];

  expect(seedHomePorts(seeds, 1)).toBe(2);

  const list = homePorts.value.list;
  const quay = list.find((port) => port.id === mine.id);

  expect(list.map((port) => port.id).toSorted()).toStrictEqual(
    [mine.id, 'seed-binic'].toSorted(),
  );
  // The port of the list keeps its name and its own phone, takes the rest.
  expect(quay?.name).toBe('Saint-Quay-Portrieux');
  expect(quay?.fields.telMarina).toBe('+33 0 00 00 00 00');
  expect(quay?.fields.bassins).toContain('Penthièvre');
  expect(quay?.ai).toBe('2026-12-11');
  expect(seedHomePorts(seeds, 1)).toBe(0);

  // A newer version adds only the new ports.
  removeHomePort('seed-binic');

  expect(
    seedHomePorts(
      [
        ...seeds,
        { id: 'seed-new', day: '2026-12-12', match: ['lannion'], text: SHEET },
      ],
      2,
    ),
  ).toBe(1);
  expect(homePorts.value.list.map((port) => port.id)).toContain('seed-new');
  expect(homePorts.value.list.map((port) => port.id)).not.toContain(
    'seed-binic',
  );
  expect(store.get<number>('ldb.homePorts.seeded', 0)).toBe(2);

  // A corrected sheet replaces only the copy nobody changed nor checked.
  const FIXED = SHEET.replace('Penthièvre', 'Corrigé');
  patchHomePort('seed-new', { checked: true });

  expect(
    seedHomePorts(
      [
        {
          id: 'seed-quay',
          day: '2026-12-11',
          match: ['portrieux'],
          text: FIXED,
          fixed: 3,
        },
        {
          id: 'seed-new',
          day: '2026-12-12',
          match: ['lannion'],
          text: FIXED,
          fixed: 3,
        },
        { id: 'seed-old', day: '2026-12-11', match: ['paimpol'], text: SHEET },
      ],
      3,
    ),
  ).toBe(1);
  expect(
    homePorts.value.list.find((port) => port.id === mine.id)?.fields.bassins,
  ).toContain('Penthièvre');
  expect(
    homePorts.value.list.find((port) => port.id === 'seed-new')?.fields.bassins,
  ).toContain('Penthièvre');
});

test('a corrected sheet replaces the copy of the device, once', () => {
  load('empty');
  homePorts.value = { list: [], gone: [] };
  const seed: PortSeed = {
    id: 'seed-binic',
    day: '2026-12-11',
    match: ['binic'],
    text: SHEET,
  };
  seedHomePorts([seed], 1);
  const fixed = {
    ...seed,
    text: SHEET.replace('Penthièvre', 'Corrigé'),
    fixed: 2,
  };

  expect(seedHomePorts([fixed], 2)).toBe(1);
  expect(homePorts.value.list[0]?.fields.bassins).toContain('Corrigé');
  expect(homePorts.value.list[0]?.mod).toBe('2026-12-11T00:00:00.000Z');

  // Changed by the sailor afterwards: a later version leaves it.
  patchHomePort('seed-binic', { name: 'Binic (bassin)' });

  expect(seedHomePorts([fixed], 3)).toBe(0);
  expect(homePorts.value.list[0]?.name).toBe('Binic (bassin)');
});

test('every sheet of the cruising areas reads whole, with its position and the source of each [n]', () => {
  const ids = new Set(PORT_SEEDS.map((seed) => seed.id));

  expect(ids.size).toBe(PORT_SEEDS.length);

  for (const seed of PORT_SEEDS) {
    const sheet = parsePortSheet(seed.text);
    const links = sourceLinks(sheet?.fields.sources);

    expect(sheet?.name, seed.id).toBeTruthy();
    expect(positionOf(sheet?.fields.position), seed.id).not.toBeNull();
    expect(sheet?.fields.accoster, seed.id).toBeTruthy();
    expect(links.size, seed.id).toBeGreaterThan(0);
    for (const [key, value] of Object.entries(sheet?.fields ?? {})) {
      for (const line of value.split('\n')) {
        for (const cite of line.matchAll(/\[(\d+)\]/gu)) {
          expect(links.has(Number(cite[1])), `${seed.id} ${key} ${line}`).toBe(
            true,
          );
        }
        // Rule F18: each line of these parts cites its source.
        if (
          [
            'bassins',
            'acces',
            'vhf',
            'contacts',
            'regles',
            'tarifs',
            'services',
          ].includes(key)
        ) {
          expect(line, `${seed.id} ${key}`).toMatch(/\[\d+\]/u);
        }
      }
    }
  }
});
