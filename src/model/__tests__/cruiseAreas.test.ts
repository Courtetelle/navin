import { expect, test } from 'vitest';

import { briefingUrls } from '../../features/onwater/briefing.ts';
import { PROFILES, headAt } from '../bulletinProfiles.ts';
import {
  CRUISE_PLACES,
  OPEN_SEA,
  cruiseAreaAt,
  cruisePlaceAt,
  forecastTimeZone,
  inIslandWaters,
} from '../cruiseAreas.ts';

const saintQuay = { lat: 48.652, lon: -2.831 };
const stPeterPort = { lat: 49.457, lon: -2.533 };
const cherbourg = { lat: 49.645, lon: -1.62 };
const saintTropez = { lat: 43.272, lon: 6.637 };
const offPorquerolles = { lat: 42.75, lon: 6.2 }; // the open sea, P11

test('the two cruising areas of Corban (P1, P11, 11/12/2026)', () => {
  expect(cruiseAreaAt(saintQuay.lat, saintQuay.lon)).toBe(
    'golfe-normand-breton',
  );
  expect(cruiseAreaAt(48.719, -3.966)).toBe('golfe-normand-breton'); // Roscoff
  expect(cruiseAreaAt(cherbourg.lat, cherbourg.lon)).toBe(
    'golfe-normand-breton',
  );
  expect(cruiseAreaAt(49.722, -2.197)).toBe('golfe-normand-breton'); // Aurigny
  expect(cruiseAreaAt(48.38, -4.49)).toBeNull(); // Brest
  expect(cruiseAreaAt(43.119, 5.931)).toBe('toulon-saint-tropez'); // Toulon
  expect(cruiseAreaAt(saintTropez.lat, saintTropez.lon)).toBe(
    'toulon-saint-tropez',
  );
  expect(cruiseAreaAt(offPorquerolles.lat, offPorquerolles.lon)).toBe(
    'toulon-saint-tropez',
  );
  expect(cruiseAreaAt(43.27, 5.32)).toBeNull(); // Marseille
  expect(cruiseAreaAt(46.46, 6.338)).toBeNull(); // Rolle
});

test('every named place is in its area, and gives its own name', () => {
  for (const place of CRUISE_PLACES) {
    expect(cruiseAreaAt(place.lat, place.lon), place.name).not.toBeNull();
    expect(cruisePlaceAt(place.lat, place.lon)).toBe(place.name);
  }
});

test('a point takes the name of the place it is at (P2, P12)', () => {
  expect(cruisePlaceAt(49.46, -2.525)).toBe('St Peter Port');
  expect(cruisePlaceAt(49.432, -2.38)).toBe('Sercq, Havre Gosselin');
  expect(cruisePlaceAt(43.268, 6.64)).toBe('Saint-Tropez');
  // The ports Corban moved to their visitors' berth (11/12/2026), the
  // island of Bréhat.
  expect(cruisePlaceAt(48.648, -2.815)).toBe('Saint-Quay-Portrieux');
  expect(cruisePlaceAt(48.639, -2.025)).toBe('Saint-Malo');
  expect(cruisePlaceAt(49.648, -1.622)).toBe('Cherbourg');
  expect(cruisePlaceAt(48.85, -3.005)).toBe('Bréhat');
  expect(CRUISE_PLACES.find((one) => one.name === 'Bréhat')?.kind).toBe('île');
  // The places of the Var he moved or added (11/12/2026).
  expect(cruisePlaceAt(43.268, 6.59)).toBe('Marines de Cogolin');
  expect(cruisePlaceAt(43.0805, 5.926)).toBe('Saint-Mandrier');
  expect(cruisePlaceAt(43.06, 6.21)).toBe('Rade d’Hyères');
  // A passage, nearer than the port: its name.
  expect(cruisePlaceAt(49.728, -2.245)).toBe('Swinge');
  expect(cruisePlaceAt(49.7, -2)).toBe('Raz Blanchard');
  // A port inside a stretch of water: the port.
  expect(cruisePlaceAt(43.12, 5.93)).toBe('Toulon');
  expect(cruisePlaceAt(43.1, 5.97)).toBe('Rade de Toulon');
  // South of the islands of Hyères: the open sea (P11, P14).
  expect(cruisePlaceAt(offPorquerolles.lat, offPorquerolles.lon)).toBe(
    OPEN_SEA,
  );
  // At sea, between the ports of the golfe: no name.
  expect(cruisePlaceAt(49.1, -2.5)).toBeNull();
  // Out of the areas: no name, even near a port.
  expect(cruisePlaceAt(48.38, -4.49)).toBeNull();
});

test('the waters of the Channel Islands: the area of Jersey Met (P3)', () => {
  expect(inIslandWaters(stPeterPort.lat, stPeterPort.lon)).toBe(true);
  expect(inIslandWaters(49.722, -2.197)).toBe(true); // Aurigny
  expect(inIslandWaters(49.37, -1.79)).toBe(true); // Carteret side
  expect(inIslandWaters(saintQuay.lat, saintQuay.lon)).toBe(true);
  expect(inIslandWaters(48.646, -2.017)).toBe(true); // Saint-Malo
  expect(inIslandWaters(cherbourg.lat, cherbourg.lon)).toBe(false);
  expect(inIslandWaters(48.786, -3.222)).toBe(false); // Tréguier
  expect(inIslandWaters(48.719, -3.966)).toBe(false); // Roscoff
  expect(inIslandWaters(saintTropez.lat, saintTropez.lon)).toBe(false);
});

test('French hours everywhere in the golfe, at the islands too (P7)', () => {
  expect(forecastTimeZone(stPeterPort.lat, stPeterPort.lon)).toBe(
    'Europe/Paris',
  );
  expect(forecastTimeZone(saintQuay.lat, saintQuay.lon)).toBe('Europe/Paris');
  expect(forecastTimeZone(saintTropez.lat, saintTropez.lon)).toBe('auto');
  expect(forecastTimeZone(46.46, 6.338)).toBe('auto');
  const { weather, sea } = briefingUrls([stPeterPort], false);
  expect(weather).toContain('timezone=Europe/Paris');
  expect(sea).toContain('timezone=Europe/Paris');
  expect(briefingUrls([{ lat: 46.46, lon: 6.338 }], true).weather).toContain(
    'timezone=auto',
  );
});

test('the official buttons follow the point (P3)', () => {
  const manche = PROFILES.manche;
  // Tréguier: the profile's own BMS (Cap de la Hague – Penmarc'h).
  const treguier = { lat: 48.786, lon: -3.222 };
  expect(headAt(manche, treguier, 'hague-penmarch')).toEqual(manche.head);
  // Cherbourg: the BMS Baie de Somme – Cap de la Hague instead.
  const atCherbourg = headAt(manche, cherbourg, 'somme-hague');
  expect(atCherbourg).toContain('wx-bms-somme-hague');
  expect(atCherbourg).not.toContain('wx-bms-manche');
  // The islands (Saint-Quay too): the BMS, then Jersey Met and the Met Office.
  const atIslands = headAt(manche, stPeterPort, 'hague-penmarch');
  const bms = atIslands.indexOf('wx-bms-manche');
  expect(atIslands.slice(bms, bms + 3)).toEqual([
    'wx-bms-manche',
    'wx-jersey-met',
    'wx-metoffice-shipping',
  ]);
  // Zones not yet read: the profile's own BMS.
  expect(headAt(manche, treguier, null)).toEqual(manche.head);
  // The Mediterranean and the lake keep theirs.
  expect(headAt(PROFILES.med, saintTropez, null)).toEqual(PROFILES.med.head);
  expect(headAt(PROFILES.lac, { lat: 46.46, lon: 6.338 }, null)).toEqual(
    PROFILES.lac.head,
  );
});
