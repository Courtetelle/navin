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

/**
 * The other map of a day (rule H2, Corban 11/12/2026): the jet streams at
 * the scale Hémisphère, the official DWD chart with its fronts at the scale
 * Europe; an image left as it is, georeferenced so that NavIn places the
 * point and the boat on it (G3).
 */
export interface MapLayer {
  kind: 'jets' | 'fronts';
  /** The image, relative to the version. */
  img: string;
  /** When it is valid, epoch ms (the DWD chart of the day may be at 00 UTC). */
  valid: number;
  /** The run of its model, epoch ms, or null. */
  run: number | null;
  geo: MapGeo;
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
  /** Its other map, when the analysis has one that day (H2). */
  layer?: MapLayer;
}

/** A regional wind the analysis looks for at the zone (lot 4, Q9). */
export interface RegionalWind {
  /** `bise`, `foehn`, `vent-est`… */
  id: string;
  /** « Bise », « Fœhn », « Vent d'est ». */
  name: string;
  /** The directions it blows from at the zone, degrees, clockwise. */
  sector: readonly [number, number];
  /** Its rule on the fields of IFS, in fixed words. */
  rule: string;
  /** What to say when the rule is not met that day, in fixed words. */
  none: string;
}

/**
 * The plan and the section of a regional wind for a day (couche 3 of the
 * bulletin, rule H4): its words, written by the analysis (H7), and its two
 * figures, the plan georeferenced.
 */
export interface WindPlan {
  id: string;
  name: string;
  sector: readonly [number, number];
  /** When it is valid, epoch ms. */
  valid: number;
  strong: boolean;
  /** « Bise forte ». */
  title: string;
  lines: readonly string[];
  notes: readonly string[];
  plan: MapDay;
  coupe: MapDay;
}

/** The maps of a version: by scale, then the regional winds (lot 4). */
export type AnalysisMaps = Record<MapScale, MapDay[]> & {
  winds: RegionalWind[];
  plans: WindPlan[];
};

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

const isText = (value: unknown): value is string => typeof value === 'string';

function parseLayer(
  raw: unknown,
  geos: ReadonlyArray<MapGeo | null>,
): MapLayer | null {
  if (!isRecord(raw) || !isText(raw.img) || !isText(raw.valid)) return null;
  const { kind, img } = raw;
  if (kind !== 'jets' && kind !== 'fronts') return null;
  const valid = Date.parse(raw.valid);
  const geo = isNumber(raw.geo) ? geos[raw.geo] : null;
  if (!Number.isFinite(valid) || !geo) return null;
  const run = isText(raw.run) ? Date.parse(raw.run) : Number.NaN;
  return {
    kind,
    img,
    valid,
    run: Number.isFinite(run) ? run : null,
    geo,
  };
}

const sectorOf = (value: unknown): readonly [number, number] | null => {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [from, to] = value as unknown[];
  return isNumber(from) && isNumber(to) ? [from, to] : null;
};

const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter(isText) : [];

function parseWinds(raw: unknown): RegionalWind[] {
  if (!Array.isArray(raw)) return [];
  const out: RegionalWind[] = [];
  for (const one of raw) {
    if (!isRecord(one) || !isText(one.id) || !isText(one.name)) continue;
    const sector = sectorOf(one.sector);
    if (!sector) continue;
    out.push({
      id: one.id,
      name: one.name,
      sector,
      rule: isText(one.rule) ? one.rule : '',
      none: isText(one.none) ? one.none : '',
    });
  }
  return out;
}

function figure(
  raw: unknown,
  valid: number,
  geos: ReadonlyArray<MapGeo | null>,
): MapDay | null {
  if (!isRecord(raw)) return null;
  const annot = isText(raw.annot) ? raw.annot : null;
  const base = isText(raw.base) ? raw.base : null;
  if (!annot && !base) return null;
  return {
    valid,
    annot,
    base,
    geo: isNumber(raw.geo) ? (geos[raw.geo] ?? null) : null,
  };
}

function parsePlans(
  raw: unknown,
  geos: ReadonlyArray<MapGeo | null>,
): WindPlan[] {
  if (!Array.isArray(raw)) return [];
  const out: WindPlan[] = [];
  for (const one of raw) {
    if (!isRecord(one) || !isText(one.id) || !isText(one.valid)) continue;
    const valid = Date.parse(one.valid);
    const sector = sectorOf(one.sector);
    if (!Number.isFinite(valid) || !sector) continue;
    const plan = figure(one.plan, valid, geos);
    const coupe = figure(one.coupe, valid, []);
    if (!plan || !coupe) continue;
    out.push({
      id: one.id,
      name: isText(one.name) ? one.name : one.id,
      sector,
      valid,
      strong: one.strong === true,
      title: isText(one.title) ? one.title : '',
      lines: texts(one.lines),
      notes: texts(one.notes),
      plan,
      coupe,
    });
  }
  return out.toSorted((a, b) => a.valid - b.valid);
}

/**
 * Read `cartes.json`.
 * @param raw - The file, parsed.
 * @returns The maps, or null when it is not one.
 */
export function parseMaps(raw: unknown): AnalysisMaps | null {
  if (!isRecord(raw) || !isRecord(raw.scales)) return null;
  const geos = Array.isArray(raw.geo) ? raw.geo.map(parseGeo) : [];
  const { scales, winds, plans } = raw;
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
      const layer = parseLayer(one.layer, geos);
      out.push({
        valid,
        annot,
        base,
        geo: isNumber(one.geo) ? (geos[one.geo] ?? null) : null,
        ...(layer ? { layer } : {}),
      });
    }
    return out.toSorted((a, b) => a.valid - b.valid);
  };
  return {
    hemisphere: days('hemisphere'),
    europe: days('europe'),
    region: days('region'),
    zone: days('zone'),
    winds: parseWinds(winds),
    plans: parsePlans(plans, geos),
  };
}

/** A plan further than this from the wind is of another day. */
export const PLAN_DAY_MS = 18 * 3_600_000;

const inSector = (from: number, [a, b]: readonly [number, number]): boolean => {
  const d = ((from % 360) + 360) % 360;
  return a <= b ? d >= a && d <= b : d >= a || d <= b;
};

/** « vent d’est » and « Vent d'est » are the same name. */
const plainName = (name: string): string =>
  name
    .toLowerCase()
    .replaceAll('’', "'")
    .replace(/\s+possible$/u, '')
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .replaceAll('œ', 'oe');

/**
 * The plans and sections for a wind of the bulletin (couche 3, H4): of each
 * regional wind whose sector holds the wind's direction, the plan nearest
 * its time within 18 h; and the regional wind the line names that the
 * analysis looked for without finding it that day, with its rule.
 * @param maps - The maps of the version.
 * @param wind - The wind of the line.
 * @param wind.t - Epoch ms.
 * @param wind.from - Where it comes from, degrees.
 * @param wind.name - Its name in the bulletin (bise, joran possible…), or null.
 * @returns The plans, and the named wind without a plan, or null.
 */
export function plansFor(
  maps: AnalysisMaps,
  wind: { t: number; from: number; name: string | null },
): { plans: WindPlan[]; quiet: RegionalWind | null } {
  const plans: WindPlan[] = [];
  for (const one of maps.winds) {
    if (!inSector(wind.from, one.sector)) continue;
    let best: WindPlan | null = null;
    for (const plan of maps.plans) {
      if (plan.id !== one.id) continue;
      const gap = Math.abs(plan.valid - wind.t);
      if (gap > PLAN_DAY_MS) continue;
      if (!best || gap < Math.abs(best.valid - wind.t)) best = plan;
    }
    if (best) plans.push(best);
  }
  const named = wind.name ? plainName(wind.name) : null;
  const quiet =
    maps.winds.find(
      (one) =>
        named === plainName(one.name) &&
        !plans.some((plan) => plan.id === one.id),
    ) ?? null;
  return { plans, quiet };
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
