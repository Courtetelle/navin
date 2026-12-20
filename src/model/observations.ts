/*
 * The Observations of the bulletin, as the BMS gives them (Corban,
 * 20/12/2026, rule K9 of docs/METEO.md): the stations on the water nearest
 * the point, each with its wind, its gusts, its pressure and how it moves,
 * its visibility when it measures it, its air and felt temperature (C9).
 * « Ploumanac'h (Météo-France, à 51 km à l'ouest-nord-ouest), 07:00 :
 * Ouest-Nord-Ouest 5 (17 nd), rafales 27 nd ; 992 hPa en hausse rapide ;
 * air 10 °C, ressenti 10 °C. »
 */

import { bft } from '../lib/wind.ts';

import { directionWords, milesWords } from './bmsWords.ts';
import { degrees, felt } from './feelsLike.ts';
import { tendencyWords } from './zoneBulletin.ts';

/** Stations read at most, nearest first (K9). */
export const OBS_MOST = 4;

/** How far the stations are read: at sea, on a lake, km (K9). */
export const OBS_KM = { sea: 200, lake: 30 } as const;

/** A measurement older than this is not an observation, ms. */
export const OBS_MAX_MS = 90 * 60_000;

/** The 16 directions « au nord », « à l'ouest-nord-ouest »… */
const TOWARD = [
  'au nord',
  'au nord-nord-est',
  'au nord-est',
  'à l’est-nord-est',
  'à l’est',
  'à l’est-sud-est',
  'au sud-est',
  'au sud-sud-est',
  'au sud',
  'au sud-sud-ouest',
  'au sud-ouest',
  'à l’ouest-sud-ouest',
  'à l’ouest',
  'à l’ouest-nord-ouest',
  'au nord-ouest',
  'au nord-nord-ouest',
] as const;

/** One station observed. */
export interface Observed {
  name: string;
  /** Its network: Météo-France, MeteoSwiss, OpenWindMap… */
  net: string;
  /** Distance from the point, km. */
  km: number;
  /** Where it is seen from the point, degrees. */
  bearing: number;
  /** When it measured, epoch ms. */
  t: number;
  /** Mean wind, knots. */
  windKn: number;
  gustKn: number | null;
  /** Where the wind comes from, degrees, or null. */
  dir: number | null;
  /** Sea-level pressure, hPa, or null. */
  baro: number | null;
  /** Its change over the last 3 hours, hPa, or null. */
  baro3h: number | null;
  /** Visibility, m, or null. */
  visibilityM: number | null;
  /** The weather it reports, in French (« pluie faible »), or null. */
  weather: string | null;
  airC: number | null;
  dewC: number | null;
}

/**
 * The line of a station.
 * @param one - The station.
 * @param when - Writes a time (`07:00`, with « UTC » when the clock shows it).
 * @returns The line, with its final point.
 */
export function observedLine(
  one: Observed,
  when: (t: number) => string,
): string {
  const toward =
    TOWARD[Math.round((((one.bearing % 360) + 360) % 360) / 22.5) % 16];
  const head = `${one.name} (${one.net}, à ${Math.round(one.km)} km ${toward}), ${when(one.t)}`;
  const parts: string[] = [];
  const from =
    one.dir == null || one.windKn < 1 ? '' : `${directionWords(one.dir)} `;
  const gust =
    one.gustKn != null && one.gustKn >= one.windKn + 5
      ? `, rafales ${Math.round(one.gustKn)} nd`
      : '';
  parts.push(
    one.windKn < 1
      ? 'calme'
      : `${from}${bft(one.windKn)} (${Math.round(one.windKn)} nd)${gust}`,
  );
  if (one.baro != null) {
    // « 992 hPa en hausse rapide », « 1018 hPa, stationnaire » (WMO, 3 h).
    const trend = one.baro3h == null ? '' : tendencyWords(one.baro3h);
    const said =
      trend === ''
        ? ''
        : trend === 'stationnaire'
          ? ', stationnaire'
          : ` en ${trend}`;
    parts.push(`${Math.round(one.baro)} hPa${said}`);
  }
  const seen = [
    one.weather,
    one.visibilityM == null
      ? null
      : `visibilité ${visibilityText(one.visibilityM)}`,
  ].filter((word): word is string => !!word);
  if (seen.length > 0) parts.push(seen.join(', '));
  if (one.airC != null) {
    const feels = felt(one.airC, one.windKn, one.dewC);
    parts.push(
      `air ${degrees(one.airC)} °C${feels ? `, ressenti ${degrees(feels.c)} °C` : ''}`,
    );
  }
  return `${head} : ${parts.join(' ; ')}.`;
}

/** « 1,9 mille », « 5 milles ou plus » from 10 km (an airport's « 6+ »). */
function visibilityText(metres: number): string {
  return metres >= 9999 ? '5 milles ou plus' : milesWords(metres);
}
