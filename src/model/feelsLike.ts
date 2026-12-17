/*
 * The air and the felt temperature (Corban, 17/12/2026, rule C9 of
 * docs/METEO.md): measured now at the nearest station on the water, and
 * forecast hour by hour. NavIn computes the felt temperature as Météo-France
 * shows it, with the formulas of Environment and Climate Change Canada
 * (ECCC), without AI:
 * - air under 10 °C: wind chill (JAG/TI 2001), from the air and the mean wind
 *   at 10 m in km/h; under 5 km/h, the formula of ECCC for light winds at
 *   0 °C or below, else the air (the value MeteoSwiss gives, `xchills0`);
 * - air above 15 °C: humidex (Masterton and Richardson, 1979), from the air
 *   and the dew point, never under the air;
 * - from 10 to 15 °C: the air.
 * Sources: Météo-France, « Qu'est-ce que la température ressentie ? »;
 * ECCC, documentation of the hourly climate data (humidex, wind chill).
 */

/** Under this air temperature, the wind chills (Météo-France), °C. */
export const CHILL_UNDER_C = 10;
/** Above this air temperature, the humidity heats (Météo-France), °C. */
export const HUMIDEX_OVER_C = 15;
/** The wind chill of JAG/TI holds from this wind, km/h (ECCC). */
const CHILL_FROM_KMH = 5;
/** Kilometres per hour in one knot. */
const KMH_PER_KNOT = 1.852;
/** A measure older than this is not « now » (rule E1). */
export const NOW_MAX_MS = 90 * 60_000;
/** The forecast of an hour stands for a time this close to it. */
const MATCH_MS = 40 * 60_000;

/** How the felt temperature is computed, said at the foot (C9). */
export const FELT_HOW =
  'Ressenti : refroidissement éolien sous 10 °C (air et vent), humidex au-dessus de 15 °C (air et humidité), sinon la température de l’air, comme Météo-France ; formules d’Environnement Canada.';

/** What makes the felt temperature: the wind, the humidity, or neither. */
export type FeltBy = 'vent' | 'humidex' | 'air';

/** A felt temperature. */
export interface Felt {
  /** °C. */
  c: number;
  by: FeltBy;
}

/**
 * The wind chill of ECCC (JAG/TI 2001).
 * @param airC - Air temperature, °C.
 * @param windKmh - Mean wind at 10 m, km/h.
 * @returns The wind chill, °C, never above the air.
 */
export function windChill(airC: number, windKmh: number): number {
  if (windKmh >= CHILL_FROM_KMH) {
    const v = windKmh ** 0.16;
    return Math.min(
      airC,
      13.12 + 0.6215 * airC - 11.37 * v + 0.3965 * airC * v,
    );
  }
  // Light winds: ECCC gives a formula at 0 °C or below only.
  if (airC > 0 || windKmh <= 0) return airC;
  return Math.min(airC, airC + ((-1.59 + 0.1345 * airC) / 5) * windKmh);
}

/**
 * The pressure of the water vapour, from the dew point (formula of the
 * humidex).
 * @param dewC - Dew point, °C.
 * @returns hPa.
 */
export function vapourPressure(dewC: number): number {
  return 6.11 * Math.exp(5417.753 * (1 / 273.16 - 1 / (273.15 + dewC)));
}

/**
 * The humidex of ECCC, never under the air (it says the heat that the
 * humidity adds).
 * @param airC - Air temperature, °C.
 * @param dewC - Dew point, °C.
 * @returns °C.
 */
export function humidex(airC: number, dewC: number): number {
  const dew = Math.min(dewC, airC);
  return Math.max(airC, airC + 0.5555 * (vapourPressure(dew) - 10));
}

/**
 * The exponent of Magnus for a temperature (Alduchov and Eskridge, 1996).
 * @param c - °C.
 * @returns It.
 */
const magnus = (c: number): number => (17.625 * c) / (243.04 + c);

/**
 * The relative humidity from the air and the dew point (Magnus, constants
 * of Alduchov and Eskridge, 1996).
 * @param airC - Air temperature, °C.
 * @param dewC - Dew point, °C.
 * @returns %, 0 to 100.
 */
export function relativeHumidity(airC: number, dewC: number): number {
  return Math.min(100, 100 * Math.exp(magnus(dewC) - magnus(airC)));
}

/**
 * The felt temperature, as Météo-France shows it.
 * @param airC - Air temperature, °C, or null.
 * @param windKn - Mean wind at 10 m, knots, or null.
 * @param dewC - Dew point, °C, or null.
 * @returns It, or null when what it needs is missing.
 */
export function felt(
  airC: number | null | undefined,
  windKn: number | null | undefined,
  dewC: number | null | undefined,
): Felt | null {
  if (airC == null || !Number.isFinite(airC)) return null;
  if (airC < CHILL_UNDER_C) {
    if (windKn == null) return null;
    const c = windChill(airC, windKn * KMH_PER_KNOT);
    return { c, by: Math.round(c) < Math.round(airC) ? 'vent' : 'air' };
  }
  if (airC > HUMIDEX_OVER_C) {
    if (dewC == null) return null;
    const c = humidex(airC, dewC);
    return { c, by: Math.round(c) > Math.round(airC) ? 'humidex' : 'air' };
  }
  return { c: airC, by: 'air' };
}

/**
 * A temperature in whole degrees, `−1`.
 * @param c - °C.
 * @returns The digits, without unit.
 */
export function degrees(c: number): string {
  const whole = Math.round(c);
  return String(whole === 0 ? 0 : whole).replace('-', '−');
}

/**
 * « 4 à 7 » or « 5 ».
 * @param values - °C.
 * @returns The range, without unit, or null without value.
 */
function rangeOf(values: readonly number[]): string | null {
  if (values.length === 0) return null;
  const low = degrees(Math.min(...values));
  const high = degrees(Math.max(...values));
  return low === high ? low : `${low} à ${high}`;
}

/**
 * The temperatures of a span of hours: « air 4 à 7 °C, ressenti −1 à 3 °C ».
 * @param hours - The hours: air, mean wind (kn) and dew point.
 * @returns The words, or null when no hour has its air.
 */
export function tempRange(
  hours: ReadonlyArray<{
    airC?: number | null;
    windKn?: number | null;
    dewC?: number | null;
  }>,
): string | null {
  const airs = hours.flatMap((hour) =>
    hour.airC == null || !Number.isFinite(hour.airC) ? [] : [hour.airC],
  );
  const air = rangeOf(airs);
  if (air == null) return null;
  const feels = rangeOf(
    hours.flatMap((hour) => {
      const one = felt(hour.airC, hour.windKn, hour.dewC);
      return one ? [one.c] : [];
    }),
  );
  return `air ${air} °C${feels == null ? '' : `, ressenti ${feels} °C`}`;
}

/** A temperature measured at a station. */
export interface AirMeasured {
  /** The station, its network, its distance from the point (km). */
  name: string;
  net: string;
  km: number;
  /** When, epoch ms. */
  t: number;
  airC: number;
  /** Mean wind measured with it, knots. */
  windKn: number | null;
  /** Dew point measured with it, °C, or null. */
  dewC: number | null;
}

/** What « now » reads in the forecast: its hours and their values. */
interface Forecast {
  t: readonly number[];
  v: Readonly<Record<string, ReadonlyArray<number | null>>>;
}

/**
 * The forecast at a time: the hour nearest to it, within 40 minutes.
 * @param data - The forecast.
 * @param t - Epoch ms.
 * @returns The air, the wind and the dew point of that hour, or null.
 */
export function forecastAirAt(
  data: Forecast,
  t: number,
): {
  t: number;
  airC: number | null;
  windKn: number | null;
  dewC: number | null;
} | null {
  let best = -1;
  for (const [index, at] of data.t.entries()) {
    if (Math.abs(at - t) > MATCH_MS) continue;
    if (best === -1 || Math.abs(at - t) < Math.abs((data.t[best] ?? 0) - t)) {
      best = index;
    }
  }
  if (best === -1) return null;
  const value = (name: string) => {
    const found = data.v[name]?.[best];
    return found == null || !Number.isFinite(found) ? null : found;
  };
  return {
    t: data.t[best] ?? t,
    airC: value('temperature_2m'),
    windKn: value('wind_speed_10m'),
    dewC: value('dew_point_2m'),
  };
}

/**
 * Why the felt temperature is what it is, in a few words.
 * @param one - The felt temperature.
 * @param airC - The air, °C.
 * @param windKn - The wind, knots.
 * @param humidity - The relative humidity, %, or null.
 * @param forecastDew - The humidity is the forecast's, not measured.
 * @returns The words.
 */
function whyWords(
  one: Felt,
  airC: number,
  windKn: number | null,
  humidity: number | null,
  forecastDew: boolean,
): string {
  if (one.by === 'vent') {
    return `refroidissement éolien, vent ${Math.round(windKn ?? 0)} nd`;
  }
  if (one.by === 'humidex') {
    return `humidex, humidité ${Math.round(humidity ?? 0)} %${forecastDew ? ' prévue' : ''}`;
  }
  if (airC < CHILL_UNDER_C) return 'l’air, vent trop faible pour refroidir';
  if (airC > HUMIDEX_OVER_C) return 'l’air, air trop sec pour réchauffer';
  return 'l’air, entre 10 et 15 °C';
}

/**
 * « air 4 °C, ressenti −1 °C (refroidissement éolien, vent 12 nd) ».
 * @param airC - The air, °C.
 * @param windKn - The wind, knots, or null.
 * @param dewC - The dew point, °C, or null.
 * @param forecastDew - The dew point is the forecast's.
 * @returns The words.
 */
function airWords(
  airC: number,
  windKn: number | null,
  dewC: number | null,
  forecastDew: boolean,
): string {
  const one = felt(airC, windKn, dewC);
  const air = `air ${degrees(airC)} °C`;
  if (!one) {
    return `${air}, ressenti inconnu (${airC < CHILL_UNDER_C ? 'vent' : 'humidité'} non lu${airC < CHILL_UNDER_C ? '' : 'e'})`;
  }
  const humidity = dewC == null ? null : relativeHumidity(airC, dewC);
  return `${air}, ressenti ${degrees(one.c)} °C (${whyWords(one, airC, windKn, humidity, forecastDew)})`;
}

/**
 * The line « Maintenant » of the Prévision and of the GoNoGo (rule C9): the
 * air measured at the nearest station on the water and its felt
 * temperature; without a recent measure, the forecast of the hour, said so.
 * @param measured - The temperature measured, or null.
 * @param data - The forecast, or null.
 * @param now - Epoch ms.
 * @param when - Writes a time (`06:40`, with « UTC » when the clock shows it).
 * @param far - The radius of the stations read, km.
 * @returns The line.
 */
export function nowLine(
  measured: AirMeasured | null,
  data: Forecast | null,
  now: number,
  when: (t: number) => string,
  far: number,
): string {
  const fresh =
    measured && now - measured.t <= NOW_MAX_MS && measured.t <= now + MATCH_MS
      ? measured
      : null;
  const forecast = data ? forecastAirAt(data, fresh?.t ?? now) : null;
  if (fresh) {
    const dew = fresh.dewC ?? forecast?.dewC ?? null;
    return `Maintenant : ${airWords(fresh.airC, fresh.windKn, dew, fresh.dewC == null)} · mesuré à ${fresh.name} (${fresh.net}, à ${Math.round(fresh.km)} km), ${when(fresh.t)}.`;
  }
  const none = `aucune température mesurée à moins de ${far} km`;
  if (forecast?.airC == null) return `Maintenant : ${none}, ni prévue.`;
  return `Maintenant : ${none} ; prévu à ${when(forecast.t)} : ${airWords(forecast.airC, forecast.windKn, forecast.dewC, false)}.`;
}
