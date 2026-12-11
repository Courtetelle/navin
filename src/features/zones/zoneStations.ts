import type { Settings } from '../../model/settings.ts';
import { METAR } from '../onwater/euStations.ts';
import { AIRPORT_SEA_KM, nearSea500, seaWithin } from '../onwater/shoreFar.ts';

import type { MeteoZone } from './meteoZones.ts';
import {
  ZONE_MARGIN_KM,
  stationInZones,
  zoneDistanceKm,
} from './meteoZones.ts';

/** A station of LiveMétéo: its place and its network. */
interface PlacedStation {
  lat: number;
  lon: number;
  net?: string;
}

/** The distances of an airport from the sea Paramétrages accepts, km. */
export const AIRPORT_KM_LEAST = 0.5;
export const AIRPORT_KM_MOST = 10;

/**
 * How far from the sea an airport stays on the map: the setting of
 * Paramétrages › LiveMétéo, {@link AIRPORT_SEA_KM} without it.
 * @param settings - The settings.
 * @returns The distance, km.
 */
export function airportKmOf(settings: Pick<Settings, 'airportSeaKm'>): number {
  const value = settings.airportSeaKm;
  return typeof value === 'number' &&
    value >= AIRPORT_KM_LEAST &&
    value <= AIRPORT_KM_MOST
    ? value
    : AIRPORT_SEA_KM;
}

/**
 * Whether a station is an airport, read from its METAR.
 * @param station - The station.
 * @returns `true` for an airport.
 */
export function isAirport(station: { net?: string }): boolean {
  return station.net === METAR;
}

/**
 * How far inland a station still belongs to a zone: 1.5 km, and up to the
 * distance of the airports for an airport by the sea (not on a lake, where
 * MeteoSwiss measures on the shore).
 * @param zone - The zone.
 * @param station - The station.
 * @param airportKm - Distance of an airport from the sea, km.
 * @returns The margin, km.
 */
export function zoneMargin(
  zone: MeteoZone,
  station: { net?: string },
  airportKm = AIRPORT_SEA_KM,
): number {
  return isAirport(station) && zone.kind !== 'lac'
    ? Math.max(airportKm, ZONE_MARGIN_KM)
    : ZONE_MARGIN_KM;
}

/**
 * The zones a station stands in, or on land within its margin of.
 * @param zones - The zones.
 * @param station - The station.
 * @param airportKm - Distance of an airport from the sea, km.
 * @returns Their ids.
 */
export function zonesOfStation(
  zones: readonly MeteoZone[],
  station: PlacedStation,
  airportKm = AIRPORT_SEA_KM,
): string[] {
  return zones
    .filter(
      (zone) =>
        zoneDistanceKm(zone, station.lat, station.lon) <=
        zoneMargin(zone, station, airportKm),
    )
    .map((zone) => zone.id);
}

/**
 * The stations LiveMétéo shows in some zones: in a zone or on land within
 * 1.5 km of it, then at most 500 m from the sea, 1 km from a lake (Corban,
 * 22/11 and 6/12/2026). An airport by the sea (METAR) stays up to
 * `airportKm` from the sea, 4 km unless Paramétrages says otherwise:
 * Guernsey, Jersey, Cherbourg-Maupertus and Dinard (Corban, 11/12/2026).
 * @param stations - The stations read, each once.
 * @param zones - The zones shown.
 * @param airportKm - Distance of an airport from the sea, km.
 * @returns Those kept, in the same order.
 */
export async function keptInZones<T extends PlacedStation>(
  stations: readonly T[],
  zones: readonly MeteoZone[],
  airportKm = AIRPORT_SEA_KM,
): Promise<T[]> {
  const inZones = stations.filter(
    (station) => zonesOfStation(zones, station, airportKm).length > 0,
  );
  const lakes = zones.filter((zone) => zone.kind === 'lac');
  const onLake = (lat: number, lon: number) => stationInZones(lakes, lat, lon);
  const kept = new Set(await nearSea500(inZones, onLake));
  const airports = inZones.filter(
    (station) =>
      !kept.has(station) &&
      isAirport(station) &&
      !onLake(station.lat, station.lon),
  );
  if (airports.length > 0) {
    const nearSea = await seaWithin(airportKm);
    for (const airport of airports) {
      if (nearSea(airport.lat, airport.lon)) kept.add(airport);
    }
  }
  return inZones.filter((station) => kept.has(station));
}
