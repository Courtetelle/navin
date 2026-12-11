import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterEach, expect, test, vi } from 'vitest';

import { METAR } from '../../onwater/euStations.ts';
import { forgetShoreGrid } from '../../onwater/shoreFar.ts';
import { parseZones } from '../meteoZones.ts';
import {
  airportKmOf,
  keptInZones,
  zoneAirports,
  zonesOfStation,
} from '../zoneStations.ts';

const zones = parseZones(
  JSON.parse(readFileSync('public/meteo-zones.json', 'utf8')),
);
const golfe = zones.filter((zone) =>
  ['somme-hague', 'hague-penmarch', 'casquets'].includes(zone.id),
);
const leman = zones.filter((zone) => zone.id === 'leman');

afterEach(() => {
  vi.unstubAllGlobals();
  forgetShoreGrid();
});

/** The grids of NavIn itself (public/). */
function realGrids(): void {
  vi.stubGlobal('fetch', (url: string) =>
    Promise.resolve(
      new Response(
        readFileSync(
          fileURLToPath(
            new URL(
              `../../../../public/${url.split('/').pop()}`,
              import.meta.url,
            ),
          ),
        ),
      ),
    ),
  );
}

/** Airports with a METAR (places of OurAirports). */
const airport = (id: string, lat: number, lon: number) => ({
  id,
  lat,
  lon,
  net: METAR,
});
const alderney = airport('EGJA', 49.706104, -2.21472);
const guernsey = airport('EGJB', 49.435001, -2.60197);
const jersey = airport('EGJJ', 49.207901, -2.19551);
const cherbourg = airport('LFRC', 49.650101, -1.47028);
const dinard = airport('LFRD', 48.5877, -2.07996);
const saintBrieuc = airport('LFRT', 48.538628, -2.853518);
const caen = airport('LFRK', 49.17678, -0.454883);
const geneva = airport('LSGG', 46.238, 6.109);

test('the airports of the gulf stay within 4 km of the sea (Corban, 11/12/2026)', async () => {
  realGrids();
  const kept = await keptInZones(
    [alderney, guernsey, jersey, cherbourg, dinard, saintBrieuc, caen],
    golfe,
  );
  expect(kept.map(({ id }) => id)).toEqual([
    'EGJA',
    'EGJB',
    'EGJJ',
    'LFRC',
    'LFRD',
  ]);
});

test('another station keeps its 500 m from the sea', async () => {
  realGrids();
  const inland = { ...guernsey, id: 'x', net: 'OpenWindMap' };
  expect(await keptInZones([inland], golfe)).toEqual([]);
});

test('on the Léman an airport keeps the 1 km of the lake', async () => {
  realGrids();
  expect(await keptInZones([geneva], leman)).toEqual([]);
});

test('an airport takes the zones of the sea within 4 km', () => {
  expect(zonesOfStation(golfe, cherbourg)).toEqual(['somme-hague']);
  expect(zonesOfStation(golfe, { ...cherbourg, net: 'Météo-France' })).toEqual(
    [],
  );
  expect(zonesOfStation(golfe, jersey)).toEqual(['hague-penmarch', 'casquets']);
});

test('the distance of Paramétrages: 3 km leaves Dinard out', async () => {
  realGrids();
  const kept = await keptInZones([guernsey, dinard], golfe, 3);
  expect(kept.map(({ id }) => id)).toEqual(['EGJB']);
});

test('the setting is read between 0.5 and 10 km, 4 km otherwise', () => {
  expect(airportKmOf({})).toBe(4);
  expect(airportKmOf({ airportSeaKm: 2.5 })).toBe(2.5);
  expect(airportKmOf({ airportSeaKm: 0.2 })).toBe(4);
  expect(airportKmOf({ airportSeaKm: 25 })).toBe(4);
});

test('the airports are read once over the box of the zones, the islands too', async () => {
  const asked: string[] = [];
  const obsTime = Math.floor(Date.now() / 1000) - 600;
  vi.stubGlobal('fetch', (url: string) => {
    asked.push(decodeURIComponent(url));
    return Promise.resolve(
      Response.json(
        [guernsey, jersey].map(({ id, lat, lon }) => ({
          icaoId: id,
          name: `${id} Arpt`,
          lat,
          lon,
          obsTime,
          wdir: 240,
          wspd: 14,
        })),
      ),
    );
  });
  const read = await zoneAirports(golfe, 'https://relay.test');
  expect(asked).toHaveLength(1);
  const box = /bbox=(?<box>[^&]+)/u.exec(asked[0] ?? '')?.groups?.box ?? '';
  const [south, west, north, east] = box.split(',').map(Number);
  expect(south).toBeLessThan(guernsey.lat);
  expect(north).toBeGreaterThan(alderney.lat);
  expect(west).toBeLessThan(guernsey.lon);
  expect(east).toBeGreaterThan(cherbourg.lon);
  expect(read.map(({ id, net }) => `${net}:${id}`)).toEqual([
    'METAR:EGJJ',
    'METAR:EGJB',
  ]);
  expect(await zoneAirports(golfe, '')).toEqual([]);
  expect(await zoneAirports(leman, 'https://relay.test')).toEqual([]);
});
