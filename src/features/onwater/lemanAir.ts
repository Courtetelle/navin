import { openMeteoFetch } from '../../lib/openMeteo.ts';
import type { LemanAir } from '../../model/zoneBulletin.ts';
import {
  JURA_VAUDOIS,
  lemanSlopeOf,
  lemanWaterOf,
} from '../../model/zoneBulletin.ts';

/** One place of a reply of Open-Meteo, its hourly series by name. */
interface Place {
  hourly?: Record<string, Array<number | string | null> | undefined>;
}

const JURA_VARS = [
  'temperature_850hPa',
  'wind_direction_850hPa',
  'wind_speed_850hPa',
  'wind_direction_700hPa',
  'cape',
  'convective_inhibition',
  'lightning_potential',
];

/**
 * The places of one request, or null without an answer.
 * @param url - The request.
 * @returns The places, in the order asked.
 */
async function places(url: string): Promise<Place[] | null> {
  try {
    const reply = await openMeteoFetch(url, {
      signal: AbortSignal.timeout(20_000),
    });
    if (!reply.ok) return null;
    const answer = (await reply.json()) as unknown;
    return (Array.isArray(answer) ? answer : [answer]) as Place[];
  } catch {
    return null;
  }
}

/** Hours of a place, epoch ms (the request asks GMT). */
const hoursOf = (place: Place | undefined): number[] =>
  ((place?.hourly?.time ?? []) as string[]).map((time) =>
    Date.parse(`${time}:00Z`),
  );

/** A series of numbers of a place. */
const series = (place: Place | undefined, name: string): Array<number | null> =>
  (place?.hourly?.[name] ?? []).map((value) =>
    typeof value === 'number' ? value : null,
  );

/**
 * What the morget and the joran are read from, on the Léman (Corban,
 * 17/12/2026): the surface of the lake off the place and the air at 2 m on
 * the slope 5 km inland (ICON-CH2, the model of the bulletin), and over the
 * Jura vaudois the air at 850 hPa (≈ 1 500 m) and 700 hPa (≈ 3 000 m),
 * CAPE, CIN and the lightning potential (ICON-D2, 48 h: ICON-CH gives no
 * pressure level). Two requests, kept 30 minutes like every request to
 * Open-Meteo.
 * @param place - The place of the bulletin, on the Léman.
 * @param place.lat - Latitude.
 * @param place.lon - Longitude.
 * @returns The air, or null when either request has no answer.
 */
export async function readLemanAir(place: {
  lat: number;
  lon: number;
}): Promise<LemanAir | null> {
  const water = lemanWaterOf(place);
  const slope = lemanSlopeOf(place);
  const base = 'https://api.open-meteo.com/v1/forecast';
  const [shore, jura] = await Promise.all([
    places(
      `${base}?latitude=${water.lat},${slope.lat.toFixed(3)}&longitude=${water.lon},${slope.lon.toFixed(3)}&hourly=surface_temperature,temperature_2m&models=meteoswiss_icon_ch2&forecast_days=3&timezone=GMT`,
    ),
    places(
      `${base}?latitude=${JURA_VAUDOIS.lat}&longitude=${JURA_VAUDOIS.lon}&hourly=${JURA_VARS.join(',')}&models=icon_d2&wind_speed_unit=kn&forecast_days=3&timezone=GMT`,
    ),
  ]);
  const top = jura?.[0];
  if (!shore || shore.length < 2 || !top) return null;
  return {
    t: hoursOf(shore[0]),
    lake: series(shore[0], 'surface_temperature'),
    slope: series(shore[1], 'temperature_2m'),
    juraT: hoursOf(top),
    jura: {
      t850: series(top, 'temperature_850hPa'),
      from850: series(top, 'wind_direction_850hPa'),
      kn850: series(top, 'wind_speed_850hPa'),
      from700: series(top, 'wind_direction_700hPa'),
      cape: series(top, 'cape'),
      cin: series(top, 'convective_inhibition'),
      lpi: series(top, 'lightning_potential'),
    },
  };
}
