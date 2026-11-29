import { expect, test } from 'vitest';

import type { CruiseInfo } from '../../../model/types.ts';
import {
  NATO,
  NATO_KEYS,
  callsignSaid,
  mmsiSaid,
  spell,
  withoutAccents,
} from '../nato.ts';
import { sosContext } from '../sosContext.ts';
import { SOS } from '../sosScripts.ts';
import { VHF_CALLS, VHF_CALL_KEYS } from '../vhfCalls.ts';
import { vhfContext } from '../vhfContext.ts';
import { vhfDialog } from '../vhfDialog.ts';

const now = new Date('2026-07-15T08:30:00.000Z');

const info: CruiseInfo = {
  boat: 'Inspiration',
  callsign: 'FAA8554',
  mmsi: '227163660',
  model: 'Dufour 445 GL',
  loa: '13,4',
  hullColor: 'Blanche',
  sailColor: 'Blanches',
};
const crew = [{ nom: 'Corban' }, { nom: 'Elena' }, { nom: 'Luca' }];

test('the alphabet has the comma, said Decimal', () => {
  expect(NATO_KEYS.at(-1)).toBe(',');
  expect(NATO[',']).toBe('Decimal');
});

test('accented letters are spelled as their plain letter', () => {
  expect(withoutAccents('Éole à Saint-Brévin, cœur')).toBe(
    'Eole a Saint-Brevin, coeur',
  );
  expect(spell('é')).toBe('Echo');
  expect(spell('Ça')).toBe('Charlie Alfa');
});

test('call sign and MMSI: the words said first, the figures in brackets', () => {
  expect(callsignSaid('faa8554')).toBe(
    'Foxtrot Alfa Alfa Eight Five Five Four (FAA8554)',
  );
  expect(mmsiSaid('227163660')).toBe(
    'Two Two Seven · One Six Three · Six Six Zero (227 163 660)',
  );
  expect(callsignSaid('')).toBe('');
  expect(mmsiSaid('abc')).toBe('');
});

test('the PAN PAN says the call sign and the MMSI before their figures', () => {
  const context = sosContext({ info, crew, position: null, now }, null);
  expect(SOS.pan.script(context)[2]).toStrictEqual([
    'This is sailing yacht INSPIRATION INSPIRATION INSPIRATION',
    'Call sign Foxtrot Alfa Alfa Eight Five Five Four (FAA8554) · MMSI Two Two Seven · One Six Three · Six Six Zero (227 163 660)',
  ]);
});

test('the example dialogue speaks with the boat of the active cruise', () => {
  const boat = sosContext({ info, crew, position: null, now }, null);
  const said = vhfDialog(boat, 'ALBATROS')
    .map((turn) => `${turn[2]} ${turn[3]}`)
    .join('\n');
  expect(said).toContain(
    'this is INSPIRATION, INSPIRATION, INSPIRATION, call sign Foxtrot Alfa Alfa Eight Five Five Four (FAA8554). Over.',
  );
  expect(said).toContain(
    'Our MMSI is Two Two Seven · One Six Three · Six Six Zero (227 163 660)',
  );
  expect(said).toContain('3 people on board');
  expect(said).toContain('white sails');
  expect(said).not.toContain('Inspiration ');
});

test('without call sign nor MMSI the dialogue says neither', () => {
  const boat = sosContext(
    { info: { boat: 'Savannah' }, crew: [], position: null, now },
    null,
  );
  const said = vhfDialog(boat, 'ALBATROS')
    .map((turn) => turn[2])
    .join('\n');
  expect(said).not.toContain('call sign');
  expect(said).not.toContain('MMSI');
  expect(said).toContain('[nombre] people on board');
});

test('every routine call says the identity of the boat', () => {
  for (const call of VHF_CALL_KEYS) {
    const context = vhfContext(call, {
      info,
      crew,
      position: null,
      now,
      day: {},
      remembered: {},
      nearestPort: '',
    });
    const lines = VHF_CALLS[call].script(context);
    const identity = lines.find((line) =>
      line?.[0].startsWith('This is sailing yacht INSPIRATION'),
    );
    expect(identity?.[1], call).toContain('(FAA8554)');
    expect(identity?.[1], call).toContain('(227 163 660)');
  }
});
