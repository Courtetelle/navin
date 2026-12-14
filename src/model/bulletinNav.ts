/**
 * Rule D5: the recommendations of sailing, by basin, as Corban validated
 * them on 11/12/2026 (fiche https://claude.ai/artifact/Nn3YjuRw1h64rcnR5jaDdq):
 * for the wind of the day, where it is pleasant and what to avoid. Only the
 * basins whose table he validated have words: Morges – Lausanne on the
 * Léman, Saint-Quay-Portrieux in the Manche, Porquerolles and the îles
 * d'Hyères in the Mediterranean; elsewhere NavIn says nothing.
 */

import { bearing, distNM } from '../lib/geo.ts';
import { bft } from '../lib/wind.ts';

import { inSector, onMorgetShore, turn } from './zoneBulletin.ts';

/** An hour of the day, as the words read it. */
export interface NavHour {
  /** Where the wind comes from, degrees, or null. */
  windFrom: number | null;
  /** Mean wind, knots, or null. */
  windKn: number | null;
  /** The current, knots, or null. */
  currentKn: number | null;
  /** Where the current goes, degrees, or null. */
  currentToward: number | null;
}

/** Saint-Quay-Portrieux, the port of Corban (48°39,126' N 002°49,838' W). */
const SAINT_QUAY = { lat: 48.6521, lon: -2.8306 };

/** The water of the Saint-Quay table: the bay, up to Bréhat and Erquy. */
const SAINT_QUAY_NM = 15;

/** Porquerolles, the village (43°00,015' N 006°12,138' E). */
const PORQUEROLLES = { lat: 43.0003, lon: 6.2023 };

/** The water of the Porquerolles table: the island, the Petite Passe, the rade. */
const PORQUEROLLES_NM = 8;

/**
 * The water of the Léman table: the north half of the lake from Saint-Prex
 * to Lutry, Morges and Lausanne in it.
 * @param place - The point.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @returns Whether it is there.
 */
export function inMorgesLausanne(place: { lat: number; lon: number }): boolean {
  return onMorgetShore(place) && place.lon >= 6.46 && place.lon <= 6.7;
}

/**
 * The water of the Saint-Quay table.
 * @param place - The point.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @returns Whether it is there.
 */
export function inSaintQuay(place: { lat: number; lon: number }): boolean {
  return distNM(place, SAINT_QUAY) <= SAINT_QUAY_NM;
}

/**
 * The water of the Porquerolles table.
 * @param place - The point.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @returns Whether it is there.
 */
export function inPorquerolles(place: { lat: number; lon: number }): boolean {
  return distNM(place, PORQUEROLLES) <= PORQUEROLLES_NM;
}

/** A port of the basin, to say the allure that reaches it. */
interface Port {
  name: string;
  lat: number;
  lon: number;
}

/** The usual ports of each basin (fiche D5, « Ce que NavIn écrira »). */
const PORTS: Readonly<Record<'leman' | 'saintQuay' | 'porquerolles', Port[]>> =
  {
    leman: [
      { name: 'Ouchy', lat: 46.506, lon: 6.627 },
      { name: 'Rolle', lat: 46.459, lon: 6.338 },
      { name: 'Thonon', lat: 46.377, lon: 6.48 },
    ],
    saintQuay: [
      { name: 'Bréhat', lat: 48.84, lon: -3 },
      { name: 'Binic', lat: 48.6, lon: -2.82 },
      { name: 'Erquy', lat: 48.63, lon: -2.47 },
    ],
    porquerolles: [
      { name: 'Port-Cros', lat: 43.01, lon: 6.38 },
      { name: 'Hyères', lat: 43.08, lon: 6.16 },
      { name: 'Toulon', lat: 43.12, lon: 5.93 },
    ],
  };

/**
 * The allure on the direct course, by the angle between the wind and the
 * course: under 45°, close-hauled while tacking; then close-hauled, beam
 * reach, broad reach, running.
 * @param windFrom - Where the wind comes from, degrees.
 * @param course - The direct course, degrees.
 * @returns The allure, in words.
 */
export function allureOf(windFrom: number, course: number): string {
  const angle = Math.abs(turn(windFrom, course));
  if (angle < 45) return 'près en louvoyant';
  if (angle < 70) return 'près';
  if (angle < 110) return 'travers';
  if (angle < 150) return 'largue';
  return 'vent arrière';
}

/**
 * The allures to the usual ports, on their direct course, from the point:
 * « Allures, cap direct : Bréhat près, Binic largue, Erquy travers. »
 * @param place - The point.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @param windFrom - Where the wind comes from, degrees.
 * @param ports - The ports of the basin.
 * @returns The words, or empty when every port is at the point.
 */
function allureWords(
  place: { lat: number; lon: number },
  windFrom: number,
  ports: readonly Port[],
): string {
  const words = ports
    .filter((port) => distNM(place, port) >= 1)
    .map(
      (port) =>
        `${port.name} ${Math.round(bearing(place, port))}° ${allureOf(windFrom, bearing(place, port))}`,
    );
  return words.length > 0
    ? ` Allures au cap direct : ${words.join(', ')}.`
    : '';
}

/** The validated rows of Morges – Lausanne, by the name of the wind. */
const LEMAN_WORDS: Readonly<Record<string, string>> = {
  bise: 'côte de Morges à Lausanne (baie de Saint-Sulpice) et ports ; éviter le large vers l’ouest.',
  vent: 'ports abrités (Morges, Saint-Sulpice, Vidy, Ouchy) ou Petit-Lac ; éviter la côte de Morges à Lausanne.',
  joran:
    'près de la rive au début, port dès les premiers signes ; éviter le large sous voilure pleine.',
  vaudaire:
    'baie de Morges et ports ; éviter le Haut-Lac et le large devant Morges.',
  bornan: 'au port avant l’orage ; éviter tout le Grand-Lac de Rolle à Lutry.',
  brise: 'brises faibles, agréables près de la rive comme au large.',
};

/**
 * The row of the Léman table for a named wind. The vent blanc, the séchard
 * and the môlan have no row: no words.
 * @param name - The name `lemanWind` gives.
 * @returns The key of the row, or null.
 */
function lemanRow(name: string | null): string | null {
  if (name == null) return null;
  if (name === 'bise') return 'bise';
  if (name === 'vent (SO à O)') return 'vent';
  if (name.startsWith('joran')) return 'joran';
  if (name.startsWith('vaudaire')) return 'vaudaire';
  if (name.startsWith('bornan')) return 'bornan';
  if (/^(?:rebat|morget|brise)/u.test(name)) return 'brise';
  return null;
}

/**
 * The validated rows of Saint-Quay, by the sector of the wind.
 * @param from - Where the wind comes from, degrees.
 * @param currentNW - The current goes to the north-west.
 * @returns The words.
 */
function saintQuayWords(from: number, currentNW: boolean): string {
  if (inSector(from, 202.5, 292.5)) {
    // « éviter le large vers Erquy » was not clear (Corban, 13/12/2026): the
    // wind blows off the shore of Saint-Quay, the sea builds across the bay
    // and breaks on the coast of Erquy, under the wind.
    return 'mer plate de Saint-Quay à Binic, mouillages de la Comtesse, du Casino ou de Binic ; éviter de traverser la baie vers Erquy : la mer s’y forme et la côte d’Erquy est sous le vent.';
  }
  if (inSector(from, 292.5, 337.5)) {
    return 'rade de Saint-Quay, abritée par la digue de Port d’Armor sauf forte houle de nord ; éviter l’approche de la Madeux par mer formée.';
  }
  if (inSector(from, 112.5, 202.5)) {
    return currentNW
      ? 'rade au nord du port, grève de l’Isnain ou sous l’île Harbour ; éviter le large vers le cap Fréhel, courant au nord-ouest.'
      : 'rade au nord du port, grève de l’Isnain ou sous l’île Harbour.';
  }
  return 'aucun mouillage abrité : bassin de Port d’Armor ou rivière du Trieux ; éviter la côte jusqu’à Binic et la passe d’entrée.';
}

/**
 * The validated rows of Porquerolles, by the sector of the wind. The Petite
 * Passe is to avoid once the mistral or the levant is past force 5; by
 * grécal, past a moderate wind (force 4), back to the port.
 * @param from - Where the wind comes from, degrees.
 * @param force - Its strongest force of the day.
 * @returns The words.
 */
function porquerollesWords(from: number, force: number): string {
  const passe = force > 5 ? ', la Petite Passe' : '';
  if (inSector(from, 247.5, 337.5)) {
    return `sous le vent de la côte sud, anse de la Galère, est du Langoustier ou port ; éviter le large au sud-est${passe} et les calanques sud.`;
  }
  if (inSector(from, 67.5, 157.5)) {
    return `côte ouest et nord-ouest, anse du Bon Renaud (plage d’Argent) ou baie du Langoustier ; éviter la rade d’Hyères${passe} et la côte est.`;
  }
  if (inSector(from, 157.5, 247.5)) {
    return 'côte nord, sur sable en baie d’Alicastre (Notre-Dame), devant la Courtade ou au port ; éviter toute la côte sud.';
  }
  return force <= 4
    ? 'sous la côte sud par vent modéré, port de Porquerolles s’il forcit ; éviter la côte nord et les calanques sud.'
    : 'repli au port de Porquerolles ; éviter la côte nord, les plages nord et les calanques sud.';
}

/**
 * The recommendation of a day (D5): where it is pleasant, what to avoid,
 * for the strongest wind of the day, on a basin whose table is validated.
 * @param place - The point of the bulletin.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @param top - The strongest hour of the day.
 * @param name - The name of its wind on the Léman (`lemanWind`), or null.
 * @param hours - The hours of the day, 08:00 to 18:00.
 * @returns The words, or null.
 */
export function navWords(
  place: { lat: number; lon: number },
  top: NavHour,
  name: string | null,
  hours: readonly NavHour[],
): string | null {
  if (top.windFrom == null) return null;
  if (inMorgesLausanne(place)) {
    const row = lemanRow(name);
    const words = row ? LEMAN_WORDS[row] : undefined;
    // A breeze has no steady direction to sail by.
    return words
      ? `${words}${row === 'brise' ? '' : allureWords(place, top.windFrom, PORTS.leman)}`
      : null;
  }
  if (inPorquerolles(place)) {
    return `${porquerollesWords(top.windFrom, bft(top.windKn ?? 0))}${allureWords(place, top.windFrom, PORTS.porquerolles)}`;
  }
  if (!inSaintQuay(place)) return null;
  const currentNW = hours.some(
    (hour) =>
      (hour.currentKn ?? 0) > 0 && inSector(hour.currentToward, 292.5, 337.5),
  );
  const words = `${saintQuayWords(top.windFrom, currentNW)}${allureWords(place, top.windFrom, PORTS.saintQuay)}`;
  // Wind against a current of 1 knot or more, as the bulletin says it.
  const against = hours.some(
    (hour) =>
      hour.windFrom != null &&
      hour.currentKn != null &&
      hour.currentKn >= 1 &&
      hour.currentToward != null &&
      Math.abs(turn(hour.windFrom, hour.currentToward)) <= 45,
  );
  return against
    ? `${words} Vent contre courant : éviter les passages de Bréhat et les pointes d’Erquy et de Fréhel.`
    : words;
}
