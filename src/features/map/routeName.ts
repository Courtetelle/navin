import { distKm } from '../../lib/geo.ts';
import { CRUISE_PLACES } from '../../model/cruiseAreas.ts';
import {
  codeOf,
  coded,
  freeOf,
  withoutOldNumber,
} from '../../model/numbering.ts';
import type { NavRoute, RoutePoint } from '../../model/routes.ts';
import { LEMAN_MARKS, SOS_PLACES } from '../safety/sosPlaceMarks.ts';

/*
 * The name a route gives itself when it is saved (Corban 13/12/2026): the
 * place nearest its first point, a dash, the place nearest its last point,
 * « Portrieux - Jersey ». Nothing is asked of a server: the places are
 * those NavIn already knows, the ports, anchorages and islands of the
 * cruising areas, the coast from Marseille to Saint-Raphaël and the shores
 * of Lake Geneva.
 */

/** A named place. */
interface Place {
  name: string;
  lat: number;
  lon: number;
}

/** An island: a point within its reach takes its name, before its ports. */
interface Island extends Place {
  km: number;
}

/**
 * The islands said by their own name, the way a sailor says it (« Jersey »
 * rather than St Helier): centre and reach over its waters.
 */
const ISLANDS: readonly Island[] = [
  { name: 'Jersey', lat: 49.215, lon: -2.135, km: 13 },
  { name: 'Guernesey', lat: 49.455, lon: -2.585, km: 10 },
  { name: 'Aurigny', lat: 49.715, lon: -2.2, km: 7 },
  { name: 'Sercq', lat: 49.43, lon: -2.36, km: 5 },
  { name: 'Herm', lat: 49.472, lon: -2.448, km: 3 },
  { name: 'Chausey', lat: 48.875, lon: -1.825, km: 5 },
  { name: 'Bréhat', lat: 48.845, lon: -3, km: 4 },
];

/** Shorter names, as Corban says them. */
const SHORT: Readonly<Record<string, string>> = {
  'Saint-Quay-Portrieux': 'Portrieux',
};

/** Ports and towns of the golfe normand-breton not in the cruising places. */
const GULF_TOWNS: readonly Place[] = [
  { name: 'Trébeurden', lat: 48.77, lon: -3.587 },
  { name: 'Perros-Guirec', lat: 48.806, lon: -3.443 },
  { name: 'Paimpol', lat: 48.781, lon: -3.046 },
  { name: 'Saint-Brieuc', lat: 48.53, lon: -2.735 },
  { name: 'Dahouët', lat: 48.58, lon: -2.568 },
  { name: 'Dinard', lat: 48.633, lon: -2.061 },
  { name: 'Cancale', lat: 48.676, lon: -1.852 },
  { name: 'Granville', lat: 48.833, lon: -1.597 },
  { name: 'Carteret', lat: 49.374, lon: -1.792 },
  { name: 'Diélette', lat: 49.553, lon: -1.862 },
];

/** Farther than this from every place, a point has no name. */
const FAR_KM = 40;

/** « Genève (Jet d’eau) » is Genève. */
function bare(name: string): string {
  return name.replace(/\s*\(.*\)\s*$/u, '').trim();
}

const PLACES: readonly Place[] = [
  ...CRUISE_PLACES.filter(
    (place) => place.kind !== 'passage' && place.kind !== 'plan d’eau',
  ).map(({ name, lat, lon }) => ({ name: SHORT[name] ?? name, lat, lon })),
  ...GULF_TOWNS,
  ...SOS_PLACES.map(([name, lat, lon]) => ({ name, lat, lon })),
  ...Object.entries(LEMAN_MARKS).map(([name, [lat, lon]]) => ({
    name: bare(name),
    lat,
    lon,
  })),
];

/**
 * The place a point is nearest: the island whose waters it is in, else the
 * nearest port, town or anchorage, within 40 km.
 * @param point - The point.
 * @returns Its name, or null far from every place.
 */
export function placeNear(
  point: Pick<RoutePoint, 'lat' | 'lon'>,
): string | null {
  const km = (place: Place) =>
    distKm(point.lat, point.lon, place.lat, place.lon);
  let island: Island | null = null;
  for (const one of ISLANDS) {
    if (km(one) <= one.km && (!island || km(one) < km(island))) island = one;
  }
  if (island) return island.name;
  let best: Place | null = null;
  let bestKm = FAR_KM;
  for (const place of PLACES) {
    const far = km(place);
    if (far <= bestKm) {
      best = place;
      bestKm = far;
    }
  }
  return best?.name ?? null;
}

/** The places of {@link placeWithin}, with their full names. */
const WITHIN: readonly Place[] = PLACES.map((place) => ({
  ...place,
  name:
    Object.entries(SHORT).find(([, short]) => short === place.name)?.[0] ??
    place.name,
}));

/**
 * The known place nearest a point within a few km (the general rule of
 * locating, Corban 13/12/2026: « le lieu le plus proche à 5 km »): an
 * island by its centre, a port, a town, an anchorage.
 * @param point - The point.
 * @param maxKm - The farthest, km.
 * @returns Its full name, or null.
 */
export function placeWithin(
  point: Pick<RoutePoint, 'lat' | 'lon'>,
  maxKm: number,
): string | null {
  let best: string | null = null;
  let bestKm = maxKm;
  for (const place of [...ISLANDS, ...WITHIN]) {
    const far = distKm(point.lat, point.lon, place.lat, place.lon);
    if (far <= bestKm) {
      best = place.name;
      bestKm = far;
    }
  }
  return best;
}

/**
 * The name of a route by its ends: « Portrieux - Jersey ».
 * @param points - The route.
 * @returns The name, or null without two points or a place near each end.
 */
export function autoRouteName(points: readonly RoutePoint[]): string | null {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || points.length < 2) return null;
  const from = placeNear(first);
  const to = placeNear(last);
  return from && to ? `${from} - ${to}` : null;
}

/**
 * The name a route takes when saved: its ends, as long as nobody named it
 * by hand (its free name empty, an old « Route 3 », or the name it gave
 * itself before); its code stays at its head (rule F16).
 * @param route - The route as kept, or null for a new one.
 * @param points - Its points now.
 * @returns The name and the name given, or nothing to change.
 */
export function autoNamed(
  route: Pick<NavRoute, 'name'> & { autoName?: unknown },
  points: readonly RoutePoint[],
): { name: string; autoName: string } | null {
  const auto = autoRouteName(points);
  if (!auto) return null;
  const free = withoutOldNumber(freeOf(route.name), 'route');
  const before = typeof route.autoName === 'string' ? route.autoName : '';
  if (free && free !== before) return null;
  const code = codeOf(route.name);
  return { name: code ? coded(code, auto) : auto, autoName: auto };
}
