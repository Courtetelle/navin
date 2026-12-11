/*
 * The cruising areas of Corban (lot G1, 11/12/2026, choices P1, P2, P3, P7
 * and P11, P12 of « Météo de la croisière anglo-normande »): the Golfe
 * normand-breton of the roadbook of June 2027, from Roscoff to Cherbourg and
 * from Saint-Malo to Alderney, the Channel Islands included; and Porquerolles
 * widened from Toulon to Saint-Tropez with the open sea south of the islands.
 * In them, the point of the bulletin takes the name of the port, the
 * anchorage, the passage or the stretch of water it is at, the hours are
 * French everywhere (also at the islands, whose legal time is one hour
 * behind), and the official buttons follow the point. The coordinates are
 * approximate (about 500 m), for Corban to check.
 */

import { distKm } from '../lib/geo.ts';

/** A cruising area. */
export type CruiseArea = 'golfe-normand-breton' | 'toulon-saint-tropez';

/** Its box, degrees. */
interface AreaBox {
  /** As the texts write it: « le golfe normand-breton ». */
  name: string;
  south: number;
  north: number;
  west: number;
  east: number;
}

/** The two areas (P1, P11). */
export const CRUISE_AREAS: Readonly<Record<CruiseArea, AreaBox>> = {
  'golfe-normand-breton': {
    name: 'golfe normand-breton',
    south: 48.45,
    north: 49.85,
    west: -4.05,
    east: -1.45,
  },
  'toulon-saint-tropez': {
    name: 'de Toulon à Saint-Tropez',
    south: 42.6,
    north: 43.32,
    west: 5.7,
    east: 6.8,
  },
};

/**
 * The cruising area of a point.
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @returns The area, or null outside both.
 */
export function cruiseAreaAt(lat: number, lon: number): CruiseArea | null {
  for (const [id, box] of Object.entries(CRUISE_AREAS) as Array<
    [CruiseArea, AreaBox]
  >) {
    if (
      lat >= box.south &&
      lat <= box.north &&
      lon >= box.west &&
      lon <= box.east
    ) {
      return id;
    }
  }
  return null;
}

/** What a named place is. */
export type PlaceKind = 'port' | 'île' | 'mouillage' | 'passage' | 'plan d’eau';

/** A named place of an area (P2, P12). */
export interface CruisePlace {
  name: string;
  lat: number;
  lon: number;
  kind: PlaceKind;
  /** A point closer than this takes its name, km. */
  km: number;
}

/**
 * A port or an island (3 km), an anchorage (1.5 km), a passage or a
 * stretch of water (its own reach).
 * @param name - Its name.
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @param kind - What it is.
 * @param km - Its reach, when not the port's or the anchorage's.
 * @returns The place.
 */
function place(
  name: string,
  lat: number,
  lon: number,
  kind: PlaceKind = 'port',
  km = kind === 'mouillage' ? 1.5 : 3,
): CruisePlace {
  return { name, lat, lon, kind, km };
}

/**
 * The ports, anchorages and passages of the roadbook, and the places of
 * Toulon – Saint-Tropez. Approximate positions (about 500 m), checked by
 * Corban on the map on 11/12/2026; a port he moved is at the visitors'
 * berth of its sheet (src/features/voyages/portSeeds.ts): Saint-Quay at
 * Port d’Armor, Saint-Malo at the Sablons, Cherbourg at Chantereyne, St
 * Peter Port at Victoria Marina, Erquy and Gorey at their pier;
 * Saint-Mandrier, Port-Cros, Le Lavandou and Saint-Tropez at the position
 * of their sheet, near the berth he asked for; Les Marines de Cogolin
 * added, where he went with a 48-foot boat; the rade d’Hyères moved west,
 * towards Giens.
 */
export const CRUISE_PLACES: readonly CruisePlace[] = [
  // Golfe normand-breton: the French coast, west to east.
  place('Roscoff', 48.719, -3.966),
  place('Tréguier', 48.786, -3.222),
  place('Lézardrieux', 48.787, -3.101),
  place('Bréhat', 48.84, -3, 'île'),
  place('Saint-Quay-Portrieux', 48.6465, -2.8184),
  place('Binic', 48.6, -2.82),
  place('Erquy', 48.635, -2.4783),
  place('Saint-Cast', 48.638, -2.249),
  place('Saint-Malo', 48.6396, -2.0263),
  place('Cherbourg', 49.6474, -1.6215),
  // The Channel Islands, their ports then the anchorages of the roadbook.
  place('St Peter Port', 49.4552, -2.5275),
  place('St Helier', 49.179, -2.113),
  place('Gorey', 49.1983, -2.0217),
  place('Braye (Aurigny)', 49.722, -2.197),
  place('Sercq, Havre Gosselin', 49.431, -2.383, 'mouillage'),
  place('Sercq, Grève de la Ville', 49.441, -2.349, 'mouillage'),
  place('Herm, Shell Beach', 49.474, -2.443, 'mouillage'),
  place('Jersey, St Brelade’s Bay', 49.183, -2.2, 'mouillage'),
  place('Jersey, Bouley Bay', 49.24, -2.08, 'mouillage'),
  // The passages of the roadbook.
  place('Raz Blanchard', 49.705, -2.03, 'passage', 6),
  place('Swinge', 49.727, -2.24, 'passage', 2),
  place('Petit Russel', 49.465, -2.48, 'passage', 2),
  place('Grand Russel', 49.45, -2.41, 'passage', 2.5),
  place('Passage de la Corbière', 49.178, -2.249, 'passage', 2),
  place('Passage de la Déroute', 49.2, -1.85, 'passage', 8),
  place('Plateau des Minquiers', 48.97, -2.12, 'passage', 8),
  // From Toulon to Saint-Tropez, west to east.
  place('Toulon', 43.119, 5.931),
  place('Saint-Mandrier', 43.0805, 5.9252),
  place('Hyères', 43.081, 6.158),
  place('Porquerolles', 43, 6.203),
  place('Port-Cros', 43.0086, 6.3815),
  place('Le Lavandou', 43.1358, 6.3722),
  place('Cavalaire', 43.172, 6.535),
  place('Marines de Cogolin', 43.2678, 6.5899),
  place('Saint-Tropez', 43.2725, 6.6333),
  place('Rade de Toulon', 43.095, 5.96, 'plan d’eau', 4),
  place('Presqu’île de Giens', 43.035, 6.135, 'plan d’eau', 2),
  place('Golfe de Giens', 43.06, 6.1, 'plan d’eau', 4),
  place('Rade d’Hyères', 43.06, 6.2, 'plan d’eau', 6),
  place('Rade de Bormes', 43.11, 6.36, 'plan d’eau', 4),
  place('Golfe de Saint-Tropez', 43.29, 6.68, 'plan d’eau', 4),
];

/** South of this, between Toulon and Saint-Tropez: the open sea (P11, P14). */
const OPEN_SEA_SOUTH_OF = 42.97;

/** The name of the open sea south of the islands. */
export const OPEN_SEA = 'Large au sud des îles d’Hyères';

/**
 * The named place a point is at, in a cruising area (P2, P12): the nearest
 * port, anchorage or passage within its reach; else the nearest stretch of
 * water; else, south of the islands of Hyères, the open sea.
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @returns Its name, or null.
 */
export function cruisePlaceAt(lat: number, lon: number): string | null {
  const area = cruiseAreaAt(lat, lon);
  if (!area) return null;
  const nearest = (water: boolean): CruisePlace | null => {
    let best: CruisePlace | null = null;
    let bestKm = Number.POSITIVE_INFINITY;
    for (const one of CRUISE_PLACES) {
      if ((one.kind === 'plan d’eau') !== water) continue;
      const km = distKm(lat, lon, one.lat, one.lon);
      if (km <= one.km && km < bestKm) {
        best = one;
        bestKm = km;
      }
    }
    return best;
  };
  const found = nearest(false) ?? nearest(true);
  if (found) return found.name;
  return area === 'toulon-saint-tropez' && lat < OPEN_SEA_SOUTH_OF
    ? OPEN_SEA
    : null;
}

/** West edge of the area of Jersey Met's forecast: 3° W. */
const JERSEY_MET_WEST = -3;
/** Its north edge: 50° N. */
const JERSEY_MET_NORTH = 50;
/** Cap de la Hague: east of it and north of the Cotentin, outside. */
const HAGUE = { lat: 49.6, lon: -1.94 };

/**
 * In the waters of the Channel Islands (P3): the area of the « Channel
 * Islands shipping forecast » of Jersey Met, as its page says (read
 * 11/12/2026): bounded by 50° N, 3° W and the French coast from Cap de la
 * Hague to Île de Bréhat. So Saint-Quay and Saint-Malo are in it, Roscoff,
 * Tréguier and Cherbourg are not.
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @returns Whether it is.
 */
export function inIslandWaters(lat: number, lon: number): boolean {
  return (
    cruiseAreaAt(lat, lon) === 'golfe-normand-breton' &&
    lat <= JERSEY_MET_NORTH &&
    lon >= JERSEY_MET_WEST &&
    !(lon > HAGUE.lon && lat > HAGUE.lat)
  );
}

/**
 * The time zone of the forecast (P7, « heure française partout »): French
 * in the Golfe normand-breton, at the islands too; elsewhere, the place's.
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @returns `Europe/Paris`, or `auto` (the place's, as Open-Meteo knows it).
 */
export function forecastTimeZone(lat: number, lon: number): string {
  return cruiseAreaAt(lat, lon) === 'golfe-normand-breton'
    ? 'Europe/Paris'
    : 'auto';
}
