/*
 * The maps of the viewer « Cartes annotées » (recadrage des bulletins, lot
 * 3c, rules H2 and G3): `cartes.json` of a version of the analysis gives,
 * for each scale, the days with their map with and without annotations, and
 * the georeferencing of each map (a grid latitude/longitude → pixel, read
 * bilinearly) so that NavIn places the boat and the point on it.
 */

import { VERSIONS_DIR } from './analysis.ts';

/** The four scales, from the largest. */
export type MapScale = 'hemisphere' | 'europe' | 'region' | 'zone';

/** The scales in their order. */
export const MAP_SCALES: readonly MapScale[] = [
  'hemisphere',
  'europe',
  'region',
  'zone',
];

/** The names of the scales, as the Situation of the bulletin writes them (A4). */
export const MAP_SCALE_NAMES: Readonly<Record<MapScale, string>> = {
  hemisphere: 'Hémisphère',
  europe: 'Europe',
  region: 'Région',
  zone: 'Zone',
};

/** Where the pixels of a map are. */
export interface MapGeo {
  /** Size of the image, px. */
  w: number;
  h: number;
  /** The frame of the map in the image: left, top, right, bottom, px. */
  frame: readonly [number, number, number, number];
  lon0: number;
  lat0: number;
  dlon: number;
  dlat: number;
  nlon: number;
  nlat: number;
  /** Pixels of the grid, row by row from the south; null off the map. */
  x: ReadonlyArray<number | null>;
  y: ReadonlyArray<number | null>;
}

/** A day of a scale. */
export interface MapDay {
  /** When the map is valid, epoch ms. */
  valid: number;
  /** The image with annotations, relative to the version, or null. */
  annot: string | null;
  /** Without annotations, or null. */
  base: string | null;
  geo: MapGeo | null;
}

/** The maps of a version. */
export type AnalysisMaps = Record<MapScale, MapDay[]>;

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const cells = (value: unknown, count: number): Array<number | null> | null =>
  Array.isArray(value) &&
  value.length === count &&
  value.every((cell) => cell === null || isNumber(cell))
    ? (value as Array<number | null>)
    : null;

function parseGeo(raw: unknown): MapGeo | null {
  if (!isRecord(raw)) return null;
  const { w, h, frame, lon0, lat0, dlon, dlat, nlon, nlat } = raw;
  if (
    !isNumber(w) ||
    !isNumber(h) ||
    !isNumber(lon0) ||
    !isNumber(lat0) ||
    !isNumber(dlon) ||
    !isNumber(dlat) ||
    !isNumber(nlon) ||
    !isNumber(nlat) ||
    dlon <= 0 ||
    dlat <= 0 ||
    nlon < 2 ||
    nlat < 2 ||
    !Array.isArray(frame) ||
    frame.length !== 4 ||
    !frame.every(isNumber)
  ) {
    return null;
  }
  const x = cells(raw.x, nlon * nlat);
  const y = cells(raw.y, nlon * nlat);
  if (!x || !y) return null;
  const [left, top, right, bottom] = frame;
  return {
    w,
    h,
    frame: [left ?? 0, top ?? 0, right ?? w, bottom ?? h],
    lon0,
    lat0,
    dlon,
    dlat,
    nlon,
    nlat,
    x,
    y,
  };
}

/**
 * Read `cartes.json`.
 * @param raw - The file, parsed.
 * @returns The maps, or null when it is not one.
 */
export function parseMaps(raw: unknown): AnalysisMaps | null {
  if (!isRecord(raw) || !isRecord(raw.scales)) return null;
  const geos = Array.isArray(raw.geo) ? raw.geo.map(parseGeo) : [];
  const { scales } = raw;
  const days = (scale: MapScale): MapDay[] => {
    const list = scales[scale];
    if (!Array.isArray(list)) return [];
    const out: MapDay[] = [];
    for (const one of list) {
      if (!isRecord(one) || typeof one.valid !== 'string') continue;
      const valid = Date.parse(one.valid);
      const annot = typeof one.annot === 'string' ? one.annot : null;
      const base = typeof one.base === 'string' ? one.base : null;
      if (!Number.isFinite(valid) || (!annot && !base)) continue;
      out.push({
        valid,
        annot,
        base,
        geo: isNumber(one.geo) ? (geos[one.geo] ?? null) : null,
      });
    }
    return out.toSorted((a, b) => a.valid - b.valid);
  };
  return {
    hemisphere: days('hemisphere'),
    europe: days('europe'),
    region: days('region'),
    zone: days('zone'),
  };
}

/**
 * Where a place falls on a map.
 * @param geo - Its georeferencing.
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @returns The pixel of the image, or null outside the grid or the frame.
 */
export function mapPixel(
  geo: MapGeo,
  lat: number,
  lon: number,
): { x: number; y: number } | null {
  const fi = (lon - geo.lon0) / geo.dlon;
  const fj = (lat - geo.lat0) / geo.dlat;
  if (fi < 0 || fj < 0 || fi > geo.nlon - 1 || fj > geo.nlat - 1) return null;
  const i = Math.min(Math.floor(fi), geo.nlon - 2);
  const j = Math.min(Math.floor(fj), geo.nlat - 2);
  const a = fi - i;
  const b = fj - j;
  const at = (grid: ReadonlyArray<number | null>): number | null => {
    const corners = [
      grid[j * geo.nlon + i],
      grid[j * geo.nlon + i + 1],
      grid[(j + 1) * geo.nlon + i],
      grid[(j + 1) * geo.nlon + i + 1],
    ];
    if (!corners.every(isNumber)) return null;
    const [c00, c10, c01, c11] = corners;
    return (
      (1 - a) * (1 - b) * (c00 ?? 0) +
      a * (1 - b) * (c10 ?? 0) +
      (1 - a) * b * (c01 ?? 0) +
      a * b * (c11 ?? 0)
    );
  };
  const x = at(geo.x);
  const y = at(geo.y);
  if (x === null || y === null) return null;
  const [left, top, right, bottom] = geo.frame;
  if (x < left || x > right || y < top || y > bottom) return null;
  return { x, y };
}

/**
 * Where north points at a place of the map (the projections turn it).
 * @param geo - Its georeferencing.
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @returns Degrees clockwise from the top of the image, 0 when unknown.
 */
export function northOnMap(geo: MapGeo, lat: number, lon: number): number {
  const here = mapPixel(geo, lat, lon);
  const north = mapPixel(geo, lat + geo.dlat / 2, lon);
  if (!here || !north) return 0;
  return (Math.atan2(north.x - here.x, here.y - north.y) * 180) / Math.PI;
}

/**
 * The day of a scale nearest a time.
 * @param days - The days of the scale.
 * @param t - Epoch ms.
 * @returns Its index, or -1 without a day.
 */
export function nearestDay(days: readonly MapDay[], t: number): number {
  let best = -1;
  for (const [index, day] of days.entries()) {
    const old = days[best];
    if (!old || Math.abs(day.valid - t) < Math.abs(old.valid - t)) {
      best = index;
    }
  }
  return best;
}

/**
 * The folder of a version, from the page of the version.
 * @param base - The base of the site.
 * @param path - The page, relative to `analyse/v/`.
 * @returns The folder, with its last `/`.
 */
export function versionDir(base: string, path: string): string {
  return `${base}${VERSIONS_DIR}${path.slice(0, path.lastIndexOf('/') + 1)}`;
}

const read = new Map<string, Promise<AnalysisMaps | null>>();

/**
 * The maps of a version, read once (a version never changes).
 * @param dir - Its folder ({@link versionDir}).
 * @returns The maps, or null when the version has none (before 7/12/2026).
 */
export function readMaps(dir: string): Promise<AnalysisMaps | null> {
  const kept = read.get(dir);
  if (kept) return kept;
  const reading = fetch(`${dir}cartes.json`)
    .then(async (response) =>
      response.ok ? parseMaps((await response.json()) as unknown) : null,
    )
    .catch(() => null);
  read.set(dir, reading);
  void reading.then((maps) => {
    if (!maps) read.delete(dir);
  });
  return reading;
}
