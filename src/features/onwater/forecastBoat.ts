import { distKm } from '../../lib/geo.ts';
import { parseTyped } from '../../model/beaufortDouglas.ts';
import type { BoatProfile, Thresholds } from '../../model/goNoGo.ts';
import {
  boatKindOf,
  boatLength,
  lakeLimits,
  thresholdsOf,
} from '../../model/goNoGo.ts';
import { isBoatPolar } from '../../model/polars.ts';
import type { NavRoute } from '../../model/routes.ts';
import type { Boat, Cruise } from '../../model/types.ts';
import type { ZoneKind } from '../../model/zoneBulletin.ts';
import { onLeman, zoneKindOf } from '../../model/zoneBulletin.ts';
import {
  boatById,
  seaCruiseBoat,
  state,
  traceVoyageOf,
} from '../../state/index.ts';
import { store } from '../../storage/store.ts';
import { allLakeTracks } from '../map/trackStats.ts';
import { voyageBoat } from '../voyages/voyageBoat.ts';

/*
 * The boat whose thresholds the go / no-go and the warnings of the bulletin
 * use (rule B5 of the bulletins, Corban 3/12 and 4/12/2026): the boat of the
 * cruise or outing in progress in the zone; else the boat chosen by hand for
 * this kind of water in the go / no-go; else, zone by zone, the last boat
 * that recorded a trace there (a trace with Savannah on the Léman on Tuesday:
 * a week later, without a boat defined, NavIn takes Savannah again); else the
 * reference boat, the Dufour 445 Grand Large.
 */

/** Where the boat comes from. */
export type BoatWhy = 'croisiere' | 'choisi' | 'trace' | 'reference';

/** The boat of the forecast, and why this one. */
export interface ForecastBoat {
  /** The boat; undefined: the reference boat. */
  boat: Boat | undefined;
  why: BoatWhy;
}

/** What the go / no-go adds to the boat: a crew short-handed. */
export interface BoatSettings {
  smallCrew: boolean;
}

/** The boats chosen by hand, one for the lakes and one for the sea. */
const CHOSEN_KEY = 'navin.gngBoatZone';
/** The settings of each boat (the crew), by boat id or `ref`. */
const PROFILES_KEY = 'navin.gngProfiles';
/** The course typed in the go / no-go, for the point of sail. */
const COURSE_KEY = 'navin.gngCourse';
/** The reference boat, when chosen by hand. */
export const REF = 'ref';
/** Within this distance, a trace was sailed in the same zone (km). */
const SEA_ZONE_KM = 100;
const LAKE_ZONE_KM = 30;

const DEFAULT_SETTINGS: BoatSettings = { smallCrew: false };

/** The water of a zone, for the boat chosen by hand. */
type Water = 'lac' | 'mer';

const waterOf = (kind: ZoneKind): Water => (kind === 'lac' ? 'lac' : 'mer');

/**
 * The boat chosen by hand for this water in the go / no-go, or ''.
 * @param kind - The kind of the zone.
 * @returns A boat id, `ref`, or '' (none: NavIn chooses).
 */
export function chosenBoatId(kind: ZoneKind): string {
  return (
    store.get<Partial<Record<Water, string>>>(CHOSEN_KEY, {})[waterOf(kind)] ??
    ''
  );
}

/**
 * Choose the boat by hand for this water, or give the choice back to NavIn.
 * @param kind - The kind of the zone.
 * @param id - A boat id, `ref`, or '' for NavIn's own choice.
 */
export function chooseBoat(kind: ZoneKind, id: string): void {
  const all = store.get<Partial<Record<Water, string>>>(CHOSEN_KEY, {});
  store.set(CHOSEN_KEY, { ...all, [waterOf(kind)]: id });
}

/**
 * The boat of the cruise or outing in progress, when it sails this water.
 * @param kind - The kind of the zone.
 * @returns The boat, or undefined.
 */
function cruiseBoat(kind: ZoneKind): Boat | undefined {
  const cruise = state.data.cruise.value;
  if (!cruise) return undefined;
  const today = new Date().toISOString().slice(0, 10);
  const { du, au } = cruise.info ?? {};
  const from = typeof du === 'string' && du ? du : '';
  const to = typeof au === 'string' && au ? au : '';
  if ((from && from > today) || (to && to < today)) return undefined;
  if ((cruise.type === 'lac') !== (kind === 'lac')) return undefined;
  return cruise.boatId ? boatById(cruise.boatId) : seaCruiseBoat(cruise);
}

/**
 * The trace was sailed in the zone of the point.
 * @param at - Its first point.
 * @param at.lat - Latitude.
 * @param at.lon - Longitude.
 * @param point - The point of the forecast.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @param kind - The kind of the zone.
 * @returns Whether it was.
 */
export function inSameZone(
  at: { lat: number; lon: number },
  point: { lat: number; lon: number },
  kind: ZoneKind,
): boolean {
  if (kind === 'lac') {
    if (onLeman(point)) return onLeman(at);
    return distKm(at.lat, at.lon, point.lat, point.lon) <= LAKE_ZONE_KM;
  }
  return (
    zoneKindOf(at, false) === kind &&
    distKm(at.lat, at.lon, point.lat, point.lon) <= SEA_ZONE_KM
  );
}

/**
 * The boat of a cruise or outing.
 * @param cruise - It, or null.
 * @returns Its boat, or undefined.
 */
function boatOfCruise(cruise: Cruise | null | undefined): Boat | undefined {
  if (!cruise) return undefined;
  return cruise.boatId ? boatById(cruise.boatId) : seaCruiseBoat(cruise);
}

/**
 * The last boat that recorded a trace in the zone of the point.
 * @param point - The point of the forecast.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @param kind - The kind of the zone.
 * @returns The boat, or undefined.
 */
function traceBoat(
  point: { lat: number; lon: number },
  kind: ZoneKind,
): Boat | undefined {
  for (const trace of allLakeTracks()) {
    const first = trace.track[0];
    if (!first) continue;
    const [time, lat, lon] = first;
    if (!inSameZone({ lat, lon }, point, kind)) continue;
    const navigation = trace.id.split('#', 1)[0] ?? trace.id;
    const voyage = traceVoyageOf(navigation, time);
    const cruise = voyage
      ? store.get<Cruise | null>(`ldb.cruise.${voyage}`, null)
      : trace.cruise;
    const boat = boatOfCruise(cruise) ?? boatOfCruise(trace.cruise);
    if (boat) return boat;
  }
  return undefined;
}

/**
 * The boat of the forecast at a point (rule B5).
 * @param point - The point of the forecast.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @param kind - The kind of the zone.
 * @returns The boat and why.
 */
export function forecastBoat(
  point: { lat: number; lon: number },
  kind: ZoneKind,
): ForecastBoat {
  const fromCruise = cruiseBoat(kind);
  if (fromCruise) return { boat: fromCruise, why: 'croisiere' };
  const chosen = chosenBoatId(kind);
  if (chosen === REF) return { boat: undefined, why: 'choisi' };
  const picked = chosen ? boatById(chosen) : undefined;
  if (picked) return { boat: picked, why: 'choisi' };
  const fromTrace = traceBoat(point, kind);
  if (fromTrace) return { boat: fromTrace, why: 'trace' };
  return { boat: undefined, why: 'reference' };
}

/**
 * The boat that sails a route, for its routing in the go / no-go (Corban,
 * 13/12/2026: « ce bateau n'a pas de polaire » although Monarque, the boat
 * of the active cruise, has its polars). The forecast boat follows rule B5,
 * where the cruise counts only on its dates; the route belongs to its
 * cruise whatever the day: the boat of the cruise of the route, else of the
 * active cruise or outing, when it has a polar; else the forecast boat.
 * @param route - The route, or undefined.
 * @param boat - The forecast boat.
 * @returns The boat of the routing.
 */
export function routeBoat(
  route: NavRoute | undefined,
  boat: Boat | undefined,
): Boat | undefined {
  const voyages = state.data.voyageStore.value;
  const own = typeof route?.voyage === 'string' ? route.voyage : null;
  for (const id of [own, voyages.active]) {
    const voyage = id ? voyages.list.find((one) => one.id === id) : undefined;
    const sails = voyage ? voyageBoat(voyage) : undefined;
    if (sails && isBoatPolar(sails.polar)) return sails;
  }
  return boat;
}

/** Why this boat, in words. */
export const BOAT_WHY: Readonly<Record<BoatWhy, string>> = {
  croisiere: 'bateau de la croisière ou de la sortie en cours',
  choisi: 'choisi dans le GoNoGo pour ce plan d’eau',
  trace: 'dernier bateau qui a enregistré une trace dans cette zone',
  reference: 'aucune trace dans cette zone : seuils du bateau de référence',
};

/**
 * The settings of a boat in the go / no-go.
 * @param boat - The boat, or undefined for the reference.
 * @returns Its settings.
 */
export function boatSettings(boat: Boat | undefined): BoatSettings {
  return (
    store.get<Record<string, BoatSettings>>(PROFILES_KEY, {})[
      boat?.id ?? REF
    ] ?? DEFAULT_SETTINGS
  );
}

/**
 * Keep the settings of a boat.
 * @param boat - The boat, or undefined for the reference.
 * @param next - The settings.
 */
export function keepBoatSettings(
  boat: Boat | undefined,
  next: BoatSettings,
): void {
  const all = store.get<Record<string, BoatSettings>>(PROFILES_KEY, {});
  store.set(PROFILES_KEY, { ...all, [boat?.id ?? REF]: next });
}

/**
 * The course typed in the go / no-go (text as typed).
 * @returns The text.
 */
export function typedCourse(): string {
  return store.get<string>(COURSE_KEY, '');
}

/**
 * Keep the course typed in the go / no-go.
 * @param text - The text as typed.
 */
export function keepCourse(text: string): void {
  store.set(COURSE_KEY, text);
}

/**
 * The planned course, degrees, or null (upwind).
 * @returns The course.
 */
export function plannedCourse(): number | null {
  const course = parseTyped(typedCourse());
  return course == null ? null : course % 360;
}

/**
 * The thresholds of a boat, with its settings, on the water of the zone: on
 * a lake, the gusts of the warnings of MeteoSwiss (Q4).
 * @param boat - The boat, or undefined for the reference.
 * @param settings - Its settings.
 * @param kind - The kind of the zone.
 * @returns The thresholds.
 */
export function limitsOf(
  boat: Boat | undefined,
  settings: BoatSettings,
  kind: ZoneKind,
): Thresholds {
  const sheet = boatKindOf(boat?.info);
  const profile: BoatProfile = {
    loa: boat ? boatLength(boat.info) : 13.6,
    ce: sheet.ce,
    kind: sheet.kind ?? 'monocoque',
    smallCrew: settings.smallCrew,
  };
  const limits = thresholdsOf(profile);
  return kind === 'lac' ? lakeLimits(limits) : limits;
}

/**
 * The name of a boat, with its model and length.
 * @param boat - The boat, or undefined for the reference.
 * @returns The words.
 */
export function boatName(boat: Boat | undefined): string {
  if (!boat) return 'Dufour 445 Grand Large (bateau de référence, 13,6 m)';
  const loa = boatLength(boat.info);
  const metres = loa
    ? `, ${(Math.round(loa * 10) / 10).toString().replace('.', ',')} m`
    : '';
  return `${boat.info.boat || 'Bateau sans nom'}${boat.info.model ? ` (${boat.info.model})` : ''}${metres}`;
}
