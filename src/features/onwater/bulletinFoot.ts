/*
 * What the foot of the bulletin reads besides the forecast (recadrage des
 * bulletins, lot 3, rule A7): the last run of the model, from the file that
 * Open-Meteo publishes for each model (kept 30 minutes), and the wind of the
 * nearest station on the water over the last 3 hours (LiveMétéo). The same
 * reading gives the air of « Maintenant » (rule C9, 17/12/2026): the nearest
 * station on the water that measures it.
 */

import { bearing } from '../../lib/geo.ts';
import type {
  MeasuredPoint,
  MeasuredStation,
  ModelRun,
} from '../../model/bulletinFoot.ts';
import { MEASURED_SPAN_MS } from '../../model/bulletinFoot.ts';
import type { AirMeasured } from '../../model/feelsLike.ts';
import type { Observed } from '../../model/observations.ts';
import { OBS_KM, OBS_MAX_MS, OBS_MOST } from '../../model/observations.ts';
import { store } from '../../storage/store.ts';

import type { LiveStation } from './liveStations.ts';
import { liveStations } from './liveStations.ts';
import { weatherWords } from './metarText.ts';
import { nearSea500 } from './shoreFar.ts';
import type { WindPoint } from './stationHistory.ts';
import { stationHistory } from './stationHistory.ts';

/** Kept this long before the file of the model is read again. */
const RUN_KEEP_MS = 30 * 60_000;
/** Stations farther than this say little of the wind at the point (km). */
export const MEASURED_KM = 15;

/**
 * The model of a forecast, as Open-Meteo names it.
 * @param source - The source written in the forecast.
 * @returns The id of the model.
 */
export function modelOfSource(source: string): string {
  return source.includes('ICON-CH2') ? 'meteoswiss_icon_ch2' : 'ecmwf_ifs025';
}

/**
 * The run of a model in the file of Open-Meteo.
 * @param raw - The parsed `meta.json`.
 * @returns The run, or null when the file is not one.
 */
export function parseModelRun(raw: unknown): ModelRun | null {
  const value = (raw ?? {}) as Record<string, unknown>;
  const init = value.last_run_initialisation_time;
  const available = value.last_run_availability_time;
  return typeof init === 'number' && typeof available === 'number'
    ? { init: init * 1000, available: available * 1000 }
    : null;
}

/**
 * The last run of a model (kept 30 minutes on the device).
 * @param model - The id of the model.
 * @param now - Epoch ms.
 * @returns The run, or null without network.
 */
export async function readModelRun(
  model: string,
  now = Date.now(),
): Promise<ModelRun | null> {
  const key = `ldb.modelRun.${model}`;
  const kept = store.get<{ at: number; run: ModelRun } | null>(key, null);
  if (kept && now - kept.at < RUN_KEEP_MS) return kept.run;
  try {
    const response = await fetch(
      `https://api.open-meteo.com/data/${model}/static/meta.json`,
      { signal: AbortSignal.timeout(15_000) },
    );
    const run = response.ok ? parseModelRun(await response.json()) : null;
    if (run) store.set(key, { at: now, run });
    return run ?? kept?.run ?? null;
  } catch {
    return kept?.run ?? null;
  }
}

/** The station nearest the point on the water, and its last hours. */
export interface Measured {
  station: MeasuredStation;
  points: MeasuredPoint[];
  /** The air of the nearest station on the water that measures it, or null. */
  air: AirMeasured | null;
}

/** What one reading of the stations gives the bulletin. */
export interface StationsRead {
  /** The nearest station on the water, for the foot and « Maintenant ». */
  measured: Measured | null;
  /** The stations of the Observations (K9), nearest first; empty unasked. */
  observed: Observed[];
}

/** Stations read per network when the Observations are asked. */
const OBS_PER_NET = { open: 8, mf: 6 } as const;

/** Statute miles of a METAR to metres; `6+`: 10 km or more. */
function metarMetres(visib: string | number | undefined): number | null {
  if (visib == null || visib === '') return null;
  if (typeof visib === 'string' && visib.endsWith('+')) return 10_000;
  const miles = Number(visib);
  return Number.isFinite(miles) ? miles * 1609.344 : null;
}

/** The change of pressure over the last 3 hours, hPa, or null. */
function baro3h(
  points: readonly WindPoint[],
  last: LiveStation,
): number | null {
  if (last.baro == null) return null;
  const before = points
    .filter(
      (point) => point.baro != null && last.t - point.t >= 2.5 * 3_600_000,
    )
    .toSorted((a, b) => b.t - a.t)[0];
  return before?.baro == null || last.t - before.t > 4 * 3_600_000
    ? null
    : last.baro - before.baro;
}

/**
 * The stations on the water around the point, read once for a screen: the
 * nearest, within {@link MEASURED_KM}, for the foot (its wind of the last
 * 3 hours) and the air of « Maintenant » (C9); asked by the bulletin, the
 * nearest {@link OBS_MOST} within {@link OBS_KM} for its Observations (K9),
 * each with its pressure 3 hours before.
 * @param point - The point of the bulletin.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @param lake - On a lake.
 * @param mfKey - Météo-France key, empty without one.
 * @param now - Epoch ms.
 * @param observe - Also read the Observations.
 * @returns What was read.
 */
export async function readStations(
  point: { lat: number; lon: number },
  lake: boolean,
  mfKey: string,
  now = Date.now(),
  observe = false,
): Promise<StationsRead> {
  const radius = observe ? OBS_KM[lake ? 'lake' : 'sea'] : MEASURED_KM;
  const found = await liveStations(
    point,
    radius,
    mfKey,
    null,
    observe ? OBS_PER_NET : null,
  ).catch(() => []);
  const near = await nearSea500(found, () => lake).catch(() => found);
  const station = near.find((one) => (one.km ?? 0) <= MEASURED_KM);
  const chosen = observe
    ? near.filter((one) => now - one.t <= OBS_MAX_MS).slice(0, OBS_MOST)
    : [];
  const histories = new Map<LiveStation, Promise<WindPoint[]>>();
  const historyOf = (one: LiveStation): Promise<WindPoint[]> => {
    const known = histories.get(one);
    if (known) return known;
    const read = stationHistory(one, mfKey, now, MEASURED_SPAN_MS).catch(
      () => [],
    );
    histories.set(one, read);
    return read;
  };
  const observed = await Promise.all(
    chosen.map(async (one): Promise<Observed> => {
      const points = one.baro == null ? [] : await historyOf(one);
      return {
        name: one.name,
        net: one.net,
        km: one.km ?? 0,
        bearing: bearing(point, { lat: one.lat, lon: one.lon }),
        t: one.t,
        windKn: one.avg,
        gustKn: one.gust,
        dir: one.dir,
        baro: one.baro ?? null,
        baro3h: baro3h(points, one),
        visibilityM: metarMetres(one.metar?.visib),
        weather: one.metar?.wx ? weatherWords(one.metar.wx) : null,
        airC: one.air ?? null,
        dewC: one.dew ?? one.metar?.dewp ?? null,
      };
    }),
  );
  if (!station) return { measured: null, observed };
  const warm = near.find(
    (one) => (one.km ?? 0) <= MEASURED_KM && one.air != null,
  );
  const air: AirMeasured | null =
    warm?.air == null
      ? null
      : {
          name: warm.name,
          net: warm.net ?? '',
          km: warm.km ?? 0,
          t: warm.t,
          airC: warm.air,
          windKn: warm.avg,
          dewC: warm.dew ?? warm.metar?.dewp ?? null,
        };
  const points = await historyOf(station);
  const last = { t: station.t, avg: station.avg, dir: station.dir };
  return {
    measured: {
      station: { name: station.name, net: station.net, km: station.km ?? 0 },
      points: points.some((one) => one.t === last.t)
        ? points
        : [...points, last],
      air,
    },
    observed,
  };
}

/**
 * The nearest station on the water, within {@link MEASURED_KM}: its wind of
 * the last 3 hours for the foot, the air of « Maintenant » (C9).
 * @param point - The point of the bulletin.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @param lake - On a lake.
 * @param mfKey - Météo-France key, empty without one.
 * @param now - Epoch ms.
 * @returns It, or null when no station measures near the point.
 */
export async function readMeasured(
  point: { lat: number; lon: number },
  lake: boolean,
  mfKey: string,
  now = Date.now(),
): Promise<Measured | null> {
  const read = await readStations(point, lake, mfKey, now);
  return read.measured;
}
