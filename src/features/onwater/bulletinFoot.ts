/*
 * What the foot of the bulletin reads besides the forecast (recadrage des
 * bulletins, lot 3, rule A7): the last run of the model, from the file that
 * Open-Meteo publishes for each model (kept 30 minutes), and the wind of the
 * nearest station on the water over the last 3 hours (LiveMétéo). The same
 * reading gives the air of « Maintenant » (rule C9, 17/12/2026): the nearest
 * station on the water that measures it.
 */

import type {
  MeasuredPoint,
  MeasuredStation,
  ModelRun,
} from '../../model/bulletinFoot.ts';
import { MEASURED_SPAN_MS } from '../../model/bulletinFoot.ts';
import type { AirMeasured } from '../../model/feelsLike.ts';
import { store } from '../../storage/store.ts';

import { liveStations } from './liveStations.ts';
import { nearSea500 } from './shoreFar.ts';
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

/**
 * The wind of the nearest station within 15 km, on the water (500 m of the
 * sea, 1 km of a lake, the rule of LiveMétéo), over the last 3 hours, and
 * the air of the nearest one that measures it.
 * @param point - The point of the bulletin.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @param lake - On a lake.
 * @param mfKey - The key of Météo-France, empty without one.
 * @param now - Epoch ms.
 * @returns It, or null when no station measures near the point.
 */
export async function readMeasured(
  point: { lat: number; lon: number },
  lake: boolean,
  mfKey: string,
  now = Date.now(),
): Promise<Measured | null> {
  const found = await liveStations(point, MEASURED_KM, mfKey).catch(() => []);
  const near = await nearSea500(found, () => lake).catch(() => found);
  const station = near.find((one) => (one.km ?? 0) <= MEASURED_KM);
  if (!station) return null;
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
  const points = await stationHistory(
    station,
    mfKey,
    now,
    MEASURED_SPAN_MS,
  ).catch(() => []);
  const last = { t: station.t, avg: station.avg, dir: station.dir };
  return {
    station: { name: station.name, net: station.net, km: station.km ?? 0 },
    points: points.some((one) => one.t === last.t) ? points : [...points, last],
    air,
  };
}
