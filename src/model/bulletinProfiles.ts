/*
 * The profile of each kind of water (rules D1 to D4 of the bulletins, lot 2
 * on 7/12/2026): one engine, but each basin has its own rubrics, words,
 * official warnings and sources. The Léman never takes the words of the sea
 * (no « mer », « houle », « marée » nor « BMS »: rule D2); its gusts get their
 * own rubric, since they decide there. A new basin (Atlantic coast, Corsica,
 * Croatia) is a new profile, without touching the engine.
 */

import { inIslandWaters } from './cruiseAreas.ts';
import type { ZoneKind } from './zoneBulletin.ts';

/** A rubric of a period. */
export type Rubric =
  | 'vent'
  | 'rafales'
  | 'mer'
  | 'houle'
  | 'courant'
  | 'plan'
  | 'temps'
  | 'visibilite'
  | 'temperature';

/** A row of the frieze of 24 h. */
export type FriseRow =
  | 'vent'
  | 'bft'
  | 'rafales'
  | 'mer'
  | 'houle'
  | 'courant'
  | 'clapot'
  | 'pluie'
  | 'air'
  | 'ressenti';

/** The profile of a kind of water. */
export interface BulletinProfile {
  kind: ZoneKind;
  /** Its name, after the place. */
  title: string;
  /** The rubrics of each period, in order. */
  rubrics: readonly Rubric[];
  /** The word of the water in the warnings. */
  seaWord: string;
  /** Gusts said in km/h too (the lakes, as MeteoSwiss: Q3). */
  kmh: boolean;
  /**
   * The official bulletin and warnings, at the head of the Avis block (B6,
   * E3): the BMS in force and the vigilance at sea, the warnings of
   * MeteoSwiss on the lakes. The first is the official bulletin.
   */
  head: readonly string[];
  /** The other sources, at the foot. */
  links: readonly string[];
  /** The rows of the frieze. */
  frise: readonly FriseRow[];
}

/** The rows of the frieze: their name and unit (C6, units always shown). */
export const FRISE_LABELS: Readonly<Record<FriseRow, string>> = {
  vent: 'Vent (nd)',
  bft: 'Beaufort (force)',
  rafales: 'Rafales (nd)',
  mer: 'Mer (m)',
  houle: 'Houle (m)',
  courant: 'Courant (nd)',
  clapot: 'Clapot (cm)',
  pluie: 'Pluie (mm)',
  air: 'Air (°C)',
  ressenti: 'Ressenti (°C)',
};

/** The three profiles of lot 1. */
export const PROFILES: Readonly<Record<ZoneKind, BulletinProfile>> = {
  manche: {
    kind: 'manche',
    title: 'Manche et Atlantique',
    rubrics: [
      'vent',
      'mer',
      'houle',
      'courant',
      'temps',
      'visibilite',
      'temperature',
    ],
    seaWord: 'Mer',
    kmh: false,
    head: ['wx-bms-manche', 'wx-vigilance'],
    links: ['wx-shom-marees', 'wx-mf-marine', 'wx-meteoconsult'],
    frise: [
      'vent',
      'bft',
      'rafales',
      'mer',
      'houle',
      'courant',
      'pluie',
      'air',
      'ressenti',
    ],
  },
  med: {
    kind: 'med',
    title: 'Méditerranée',
    rubrics: ['vent', 'mer', 'houle', 'temps', 'visibilite', 'temperature'],
    seaWord: 'Mer',
    kmh: false,
    head: ['wx-bms-provence', 'wx-vigilance'],
    links: ['wx-mf-marine', 'wx-meteoconsult'],
    frise: [
      'vent',
      'bft',
      'rafales',
      'mer',
      'houle',
      'pluie',
      'air',
      'ressenti',
    ],
  },
  lac: {
    kind: 'lac',
    title: 'Léman et lacs',
    rubrics: ['vent', 'rafales', 'plan', 'temps', 'visibilite', 'temperature'],
    seaWord: 'Plan d’eau',
    kmh: true,
    head: ['wx-meteoswiss'],
    links: ['wx-meteoswiss-mesures', 'wx-windfinder'],
    frise: ['vent', 'bft', 'rafales', 'clapot', 'pluie', 'air', 'ressenti'],
  },
};

/**
 * The BMS of the coast zones of Météo-France that are not the profile's
 * own: from Cap de la Hague eastward, Cherbourg included (P3, 11/12/2026).
 */
const BMS_OF_COAST: Readonly<Record<string, string>> = {
  'somme-hague': 'wx-bms-somme-hague',
};

/**
 * The official buttons at the head of the Avis block for a point (P3, lot
 * G1, 11/12/2026): the BMS of the coast zone of Météo-France the point is
 * in (Cherbourg: Baie de Somme – Cap de la Hague); in the waters of the
 * Channel Islands (the area of Jersey Met's forecast, from Bréhat to the
 * Hague, Saint-Quay included), the forecasts of Jersey Met and of the Met
 * Office right after it. Elsewhere, the profile's own.
 * @param profile - The profile of the water.
 * @param point - The point.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @param coast - The coast zone of Météo-France at the point (its id in
 * `meteo-zones.json`), or null when unknown.
 * @returns The ids of the sites, in order.
 */
export function headAt(
  profile: BulletinProfile,
  point: { lat: number; lon: number },
  coast: string | null,
): readonly string[] {
  if (profile.kind !== 'manche') return profile.head;
  const bms =
    (coast === null ? undefined : BMS_OF_COAST[coast]) ?? 'wx-bms-manche';
  const islands = inIslandWaters(point.lat, point.lon)
    ? ['wx-jersey-met', 'wx-metoffice-shipping']
    : [];
  return profile.head.flatMap((id) =>
    id === 'wx-bms-manche' ? [bms, ...islands] : [id],
  );
}
