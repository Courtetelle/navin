/*
 * The foot of the bulletin (recadrage des bulletins, lot 3, rule A7): what
 * says how far the forecast can be trusted, written by rules without AI.
 * Forecast against measured: the wind of the nearest station on the water
 * over the last 3 hours, against the forecast at the same hours. The hour of
 * the run: the last run the model has published, and whether the forecast
 * was read before it.
 */

import { utcMark } from '../lib/clockMode.ts';
import { fmtHourAt, fmtWhen } from '../lib/format.ts';
import { angDiff } from '../lib/geo.ts';
import { compassPoint } from '../lib/wind.ts';

import type { BulletinData } from './zoneBulletin.ts';

/** One measurement of the wind. */
export interface MeasuredPoint {
  /** Epoch ms. */
  t: number;
  /** Mean wind, knots. */
  avg: number;
  /** Where it comes from, degrees, or null. */
  dir?: number | null;
}

/** The station measured. */
export interface MeasuredStation {
  name: string;
  /** Its network: MeteoSwiss, Météo-France, OpenWindMap… */
  net: string;
  /** Distance from the point, km. */
  km: number;
}

/** The last run of the model, as its publisher says. */
export interface ModelRun {
  /** When the run starts (its « hour »), epoch ms. */
  init: number;
  /** When it was published, epoch ms. */
  available: number;
}

/** The measurements compared, back from now. */
export const MEASURED_SPAN_MS = 3 * 3_600_000;
/** A measurement is compared with the hour of forecast this close. */
const MATCH_MS = 40 * 60_000;
/** Closer than this on average, the forecast is said right. */
const SAME_KN = 2;
/** The direction is said off beyond this, on average. */
const TURNED_DEG = 45;
/** Under this the direction of a light wind is not compared. */
const DIR_FROM_KN = 4;

const fr = (value: number): string =>
  String(Math.round(value)).replace('-', '−');

const from = (dir: number | null | undefined): string =>
  dir == null ? '' : ` ${compassPoint(dir)}`;

/**
 * The forecast at a time: the hour of the data nearest to it, within 40
 * minutes.
 * @param data - The forecast.
 * @param t - Epoch ms.
 * @returns Mean wind (kn) and direction, or null.
 */
function forecastAt(
  data: BulletinData,
  t: number,
): { kn: number; dir: number | null } | null {
  let best = -1;
  for (const [index, at] of data.t.entries()) {
    if (Math.abs(at - t) > MATCH_MS) continue;
    if (best === -1 || Math.abs(at - t) < Math.abs((data.t[best] ?? 0) - t)) {
      best = index;
    }
  }
  const kn = best === -1 ? null : data.v.wind_speed_10m?.[best];
  if (kn == null || !Number.isFinite(kn)) return null;
  const dir = data.v.wind_direction_10m?.[best];
  return { kn, dir: dir == null || !Number.isFinite(dir) ? null : dir };
}

/**
 * Forecast against measured (A7): the last measurement of the station, the
 * forecast at its hour, and the mean gap over the last 3 hours.
 * @param station - The station.
 * @param points - Its measurements, any order.
 * @param data - The forecast of the bulletin.
 * @param now - Epoch ms.
 * @returns The line.
 */
export function measuredLine(
  station: MeasuredStation,
  points: readonly MeasuredPoint[],
  data: BulletinData,
  now: number,
): string {
  const head = `Prévu contre mesuré : ${station.name} (${station.net}, à ${fr(station.km)} km)`;
  const recent = points
    .filter((point) => point.t <= now && now - point.t <= MEASURED_SPAN_MS)
    .toSorted((a, b) => a.t - b.t);
  const pairs = recent.flatMap((point) => {
    const forecast = forecastAt(data, point.t);
    return forecast ? [{ point, forecast }] : [];
  });
  const last = pairs.at(-1);
  if (!last) {
    return recent.length === 0
      ? `${head} : aucune mesure des 3 dernières heures.`
      : `${head} : mesures sans prévision aux mêmes heures, comparaison impossible.`;
  }
  const at = `${fmtHourAt(last.point.t, data.offset)}${utcMark()}`;
  const parts = [
    `mesuré ${fr(last.point.avg)} nd${from(last.point.dir)} à ${at}, prévu ${fr(last.forecast.kn)} nd${from(last.forecast.dir)}`,
  ];
  const gap =
    pairs.reduce(
      (sum, { point, forecast }) => sum + point.avg - forecast.kn,
      0,
    ) / pairs.length;
  const hours = Math.max(
    1,
    Math.round(
      (last.point.t - (pairs[0]?.point.t ?? last.point.t)) / 3_600_000,
    ),
  );
  const over = pairs.length > 1 ? ` en moyenne sur ${hours} h` : '';
  parts.push(
    Math.abs(gap) < SAME_KN
      ? `conforme à la prévision${over} (écart ${fr(Math.abs(gap))} nd)`
      : gap > 0
        ? `le vent mesuré dépasse la prévision de ${fr(gap)} nd${over}`
        : `le vent mesuré reste sous la prévision de ${fr(-gap)} nd${over}`,
  );
  const turns = pairs.flatMap(({ point, forecast }) =>
    point.dir == null || forecast.dir == null || point.avg < DIR_FROM_KN
      ? []
      : [angDiff(point.dir, forecast.dir)],
  );
  const turned =
    turns.length > 0
      ? turns.reduce((sum, one) => sum + one, 0) / turns.length
      : 0;
  if (turned > TURNED_DEG) {
    parts.push(`direction décalée de ${Math.round(turned / 5) * 5}°`);
  }
  return `${head} : ${parts.join(' ; ')}.`;
}

/**
 * The hour of the run (A7): the last run published by the model, and
 * whether the forecast was read before it came out.
 * @param source - The forecast, « ECMWF IFS 0,25° (via Open-Meteo) ».
 * @param run - The last run, or null when it could not be read.
 * @param readAt - When the forecast was read, epoch ms.
 * @param now - Epoch ms.
 * @param offset - Offset of the place's local time, s.
 * @returns The line.
 */
export function runLine(
  source: string,
  run: ModelRun | null,
  readAt: number,
  now: number,
  offset: number,
): string {
  const read = `${fmtWhen(readAt, now, offset)}${utcMark()}`;
  if (!run) {
    return `Run : heure du dernier run de ${source} non lue ; prévision lue à ${read}.`;
  }
  const init = `${fmtWhen(run.init, now, offset)}${utcMark()}`;
  if (run.available > readAt) {
    return `Run : prévision lue à ${read}, avant le run de ${init} de ${source}, publié à ${fmtWhen(run.available, now, offset)}${utcMark()} : à relire.`;
  }
  return `Run : ${source}, run de ${init} (le dernier publié), prévision lue à ${read}.`;
}
