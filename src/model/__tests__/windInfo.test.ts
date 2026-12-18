import { expect, test } from 'vitest';

import { LEMAN_RULES } from '../../pages/rules/lemanRules.ts';
import { NAMED_WINDS, windInfoText, windWhat, windsIn } from '../windInfo.ts';
import { lemanWind, provenceWind } from '../zoneBulletin.ts';

const keys = (text: string) => windsIn(text).map((one) => one.key);

test('the winds a line names', () => {
  expect(keys('Vent : Vent blanc possible, OSO 3 (7 à 10 nd).')).toEqual([
    'vent-blanc',
  ]);
  // The « vent » of the Léman says only its direction: no ⓘ.
  expect(keys('Vent : OSO 3 (7 à 10 nd).')).toEqual([]);
  expect(keys("Vent : vent d'est, E 5 (17 à 21 nd).")).toEqual(['vent-est']);
  expect(
    keys('Orages, dem. : bornan possible, rafales jusqu’à 40 nd.'),
  ).toEqual(['bornan']);
  expect(keys('Bise, NE 4 ; joran possible en soirée.')).toEqual([
    'bise',
    'joran',
  ]);
  // A word that holds a name is not the name.
  expect(keys('Vent : brise de mer, SO 2.')).toEqual(['brise-mer']);
  expect(keys('Temps : brise légère.')).toEqual([]);
});

test('every wind NavIn names has its ⓘ', () => {
  const rolle = { lat: 46.46, lon: 6.338 };
  const nyon = { lat: 46.3, lon: 6.2 };
  const names = new Set<string>();
  const none = {
    night: false,
    lakeOverLand: null,
    zurichOverGeneve: null,
    besanconOverGeneve: null,
    cooling850: null,
    from850: null,
    kn850: null,
    from700: null,
    cape: null,
    cin: null,
    lpi: null,
    joranShare: null,
    frontNear: false,
  };
  // The air of the morget, of the joran of a front, of the joran of a storm.
  const airs = [
    { ...none, night: true, lakeOverLand: 4, zurichOverGeneve: 0 },
    { ...none, cooling850: 4, besanconOverGeneve: 2, from850: 310, kn850: 20 },
    { ...none, cape: 900, cin: 0, from700: 290 },
  ];
  for (const air of airs) {
    const name = lemanWind({
      from: 340,
      wind: 4,
      hour: 22,
      place: rolle,
      month: 7,
      cloud: 10,
      fetchKm: 0.5,
      air,
    });
    if (name) names.add(name);
  }
  for (const from of [0, 30, 50, 120, 150, 160, 230, 250, 300, 340]) {
    for (const wind of [3, 6, 9, 15, 25]) {
      for (const hour of [3, 12, 15, 22]) {
        for (const place of [rolle, nyon]) {
          for (const storm of [false, true]) {
            const name = lemanWind({
              from,
              wind,
              hour,
              place,
              month: 7,
              storm,
              cloud: 10,
              pressure: 1024,
              rain: 0,
              fetchKm: hour === 22 ? 0.5 : 12,
            });
            if (name) names.add(name);
          }
        }
        const name = provenceWind({ from, wind, hour });
        if (name) names.add(name);
      }
    }
  }
  names.delete('vent (SO à O)');
  expect(names.size).toBeGreaterThan(13);
  for (const name of names) {
    expect(windsIn(name).length, name).toBe(1);
  }
});

test('the ⓘ says what the wind is, then when NavIn names it', () => {
  const blanc = NAMED_WINDS.find((one) => one.key === 'vent-blanc');
  expect(blanc && windInfoText(blanc)).toMatch(
    /^Vent blanc \(sud-ouest, l’été\).*NavIn le nomme : de juin à août/u,
  );
  // The screen Règles du Léman says the same words.
  const rules = LEMAN_RULES.flatMap(([, items]) => items);
  for (const key of ['bise', 'joran', 'vaudaire', 'vent-blanc', 'bornan']) {
    expect(rules).toContain(windWhat(key));
  }
});
