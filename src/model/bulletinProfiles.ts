/*
 * The profile of each kind of water (rules D1 to D4 of the bulletins, lot 2
 * on 7/12/2026): one engine, but each basin has its own rubrics, words,
 * official warnings and sources. The Léman never takes the words of the sea
 * (no « mer », « houle », « marée » nor « BMS »: rule D2); its gusts get their
 * own rubric, since they decide there. A new basin (Atlantic coast, Corsica,
 * Croatia) is a new profile, without touching the engine.
 */

import type { ZoneKind } from './zoneBulletin.ts';

/** A rubric of a period. */
export type Rubric = 'vent' | 'rafales' | 'mer' | 'courant' | 'plan' | 'temps';

/** A row of the frieze of 24 h. */
export type FriseRow =
  'vent' | 'bft' | 'rafales' | 'mer' | 'houle' | 'courant' | 'clapot' | 'pluie';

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
};

/** The three profiles of lot 1. */
export const PROFILES: Readonly<Record<ZoneKind, BulletinProfile>> = {
  manche: {
    kind: 'manche',
    title: 'Manche et Atlantique',
    rubrics: ['vent', 'mer', 'courant', 'temps'],
    seaWord: 'Mer',
    kmh: false,
    head: ['wx-bms-manche', 'wx-vigilance'],
    links: ['wx-shom-marees', 'wx-mf-marine', 'wx-meteoconsult'],
    frise: ['vent', 'bft', 'rafales', 'mer', 'houle', 'courant', 'pluie'],
  },
  med: {
    kind: 'med',
    title: 'Méditerranée',
    rubrics: ['vent', 'mer', 'temps'],
    seaWord: 'Mer',
    kmh: false,
    head: ['wx-bms-provence', 'wx-vigilance'],
    links: ['wx-mf-marine', 'wx-meteoconsult'],
    frise: ['vent', 'bft', 'rafales', 'mer', 'houle', 'pluie'],
  },
  lac: {
    kind: 'lac',
    title: 'Léman et lacs',
    rubrics: ['vent', 'rafales', 'plan', 'temps'],
    seaWord: 'Plan d’eau',
    kmh: true,
    head: ['wx-meteoswiss'],
    links: ['wx-meteoswiss-mesures', 'wx-windfinder'],
    frise: ['vent', 'bft', 'rafales', 'clapot', 'pluie'],
  },
};
