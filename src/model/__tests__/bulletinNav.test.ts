import { expect, test } from 'vitest';

import type { NavHour } from '../bulletinNav.ts';
import {
  allureOf,
  inMorgesLausanne,
  inPorquerolles,
  inSaintQuay,
  navWords,
} from '../bulletinNav.ts';

const hour = (windFrom: number, windKn = 12): NavHour => ({
  windFrom,
  windKn,
  currentKn: null,
  currentToward: null,
});

const morges = { lat: 46.505, lon: 6.5 };
const saintQuay = { lat: 48.65, lon: -2.82 };
const porquerolles = { lat: 43, lon: 6.2 };
const rolle = { lat: 46.46, lon: 6.338 };

test('the basins whose table Corban validated (11/12/2026)', () => {
  expect(inMorgesLausanne(morges)).toBe(true);
  expect(inMorgesLausanne({ lat: 46.505, lon: 6.627 })).toBe(true); // Ouchy
  expect(inMorgesLausanne(rolle)).toBe(false);
  expect(inMorgesLausanne({ lat: 46.4, lon: 6.59 })).toBe(false); // Évian
  expect(inSaintQuay(saintQuay)).toBe(true);
  expect(inSaintQuay({ lat: 48.65, lon: -2.03 })).toBe(false); // Saint-Malo
  expect(inPorquerolles(porquerolles)).toBe(true);
  expect(inPorquerolles({ lat: 43.1, lon: 5.93 })).toBe(false); // Toulon
});

test('Morges – Lausanne: by the name of the wind', () => {
  const bise = hour(50);
  expect(navWords(morges, bise, 'bise', [bise])).toMatch(
    /^côte de Morges à Lausanne.*éviter le large vers l’ouest\. Allures/u,
  );
  expect(navWords(morges, hour(240), 'vent (SO à O)', [])).toMatch(
    /^ports abrités \(Morges, Saint-Sulpice, Vidy, Ouchy\)/u,
  );
  expect(navWords(morges, hour(320), 'joran possible', [])).toMatch(
    /port dès les premiers signes/u,
  );
  expect(navWords(morges, hour(160), 'bornan possible', [])).toMatch(
    /^au port avant l’orage/u,
  );
  expect(navWords(morges, hour(200, 4), 'rebat possible', [])).toMatch(
    /^brises faibles/u,
  );
  // No row for the vent blanc: no words; nor off the validated water.
  expect(navWords(morges, hour(240), 'vent blanc possible', [])).toBeNull();
  expect(navWords(rolle, bise, 'bise', [bise])).toBeNull();
});

test('Saint-Quay: by the sector of the wind, and wind against current', () => {
  expect(navWords(saintQuay, hour(250), null, [])).toMatch(
    /^mer plate de Saint-Quay à Binic.*éviter de traverser la baie vers Erquy : la mer s’y forme et la côte d’Erquy est sous le vent\. Allures au cap direct : Bréhat 328° travers, Binic 180° travers, Erquy 95° vent arrière\.$/u,
  );
  expect(navWords(saintQuay, hour(315), null, [])).toMatch(
    /^rade de Saint-Quay/u,
  );
  expect(navWords(saintQuay, hour(45), null, [])).toMatch(
    /^aucun mouillage abrité : bassin de Port d’Armor/u,
  );
  expect(navWords(saintQuay, hour(160), null, [])).toMatch(
    /^rade au nord du port, grève de l’Isnain ou sous l’île Harbour\. Allures/u,
  );
  const towardNW = { ...hour(160), currentKn: 0.8, currentToward: 315 };
  expect(navWords(saintQuay, hour(160), null, [towardNW])).toMatch(
    /éviter le large vers le cap Fréhel, courant au nord-ouest\. Allures/u,
  );
  // A north-west wind on a current of 2 knots going north-west.
  const against = { ...hour(315), currentKn: 2, currentToward: 300 };
  expect(navWords(saintQuay, hour(315), null, [against])).toMatch(
    /Vent contre courant : éviter les passages de Bréhat/u,
  );
});

test('Porquerolles: by the sector of the wind and its force', () => {
  expect(navWords(porquerolles, hour(300, 15), 'mistral', [])).toBe(
    'sous le vent de la côte sud, anse de la Galère, est du Langoustier ou port ; éviter le large au sud-est et les calanques sud. Allures au cap direct : Port-Cros 86° largue, Hyères 340° près en louvoyant, Toulon 301° près en louvoyant.',
  );
  // The Petite Passe past force 5.
  expect(navWords(porquerolles, hour(300, 25), 'mistral', [])).toMatch(
    /éviter le large au sud-est, la Petite Passe et les calanques sud\. /u,
  );
  expect(navWords(porquerolles, hour(90, 12), null, [])).toMatch(
    /^côte ouest et nord-ouest, anse du Bon Renaud/u,
  );
  expect(navWords(porquerolles, hour(200, 10), null, [])).toMatch(
    /^côte nord, sur sable en baie d’Alicastre/u,
  );
  expect(navWords(porquerolles, hour(20, 10), null, [])).toMatch(
    /^sous la côte sud par vent modéré/u,
  );
  expect(navWords(porquerolles, hour(20, 20), null, [])).toMatch(
    /^repli au port de Porquerolles/u,
  );
});

test('the allure on the direct course', () => {
  expect(allureOf(0, 20)).toBe('près en louvoyant');
  expect(allureOf(0, 60)).toBe('près');
  expect(allureOf(0, 270)).toBe('travers');
  expect(allureOf(0, 135)).toBe('largue');
  expect(allureOf(0, 180)).toBe('vent arrière');
  // A breeze: no allures; the bise: the ports of the lake.
  const morges = { lat: 46.505, lon: 6.5 };
  expect(navWords(morges, hour(200, 4), 'rebat possible', [])).not.toContain(
    'Allures',
  );
  expect(navWords(morges, hour(50), 'bise', [])).toMatch(
    /Allures au cap direct : Ouchy 89° près en louvoyant, Rolle 248° vent arrière, Thonon 186° largue\.$/u,
  );
});
