import { distKm } from '../lib/geo.ts';

/** The versions made by the workflow « Analyse météo », published with NavIn. */
export const VERSIONS_DIR = 'analyse/v/';
/** The repository whose workflow makes the analysis. */
export const ANALYSIS_REPO = 'courtetelle/navin';
/** The workflow file of the analysis. */
export const ANALYSIS_WORKFLOW = 'analyse.yml';
/** Its page on GitHub, with the « Run workflow » button. */
export const ANALYSIS_WORKFLOW_PAGE = `https://github.com/${ANALYSIS_REPO}/actions/workflows/${ANALYSIS_WORKFLOW}`;
/** After a day a version is old. */
export const OLD_MS = 24 * 3_600_000;

/** One version of the analysis, as listed in `analyse/v/index.json`. */
export interface AnalysisVersion {
  id: string;
  label: string;
  /** ISO time, Paris offset. */
  at: string;
  /** Relative to `analyse/v/`. */
  path: string;
  /** Made because a new run was out (else asked by hand). */
  auto: boolean;
  /** Lights and strongest values of each day (read by the page itself). */
  jours?: unknown[];
  /** The lines of the large scales for the bulletin (since lot 3). */
  situation?: AnalysisSituation;
  /** On the Léman, the lake, the joran of the scenarios and the fronts. */
  leman?: AnalysisLeman;
}

/**
 * What the analysis reads for the morget and the joran on the Léman
 * (`analyse/bin/leman.py`, lot 2 of Corban, 18/12/2026). Times in epoch ms.
 */
export interface AnalysisLeman {
  /** When it was read. */
  at: number;
  /** Surface of the lake by the 3D model Alplakes (Eawag), °C, or null. */
  lake: {
    source: string;
    points: Array<{ lat: number; lon: number; t: number[]; v: number[] }>;
  } | null;
  /** The surface of the lake measured at LéXPLORE, off Pully, °C, or null. */
  measured: {
    source: string;
    lat: number;
    lon: number;
    t: number;
    v: number;
  } | null;
  /** Share of the scenarios of an ensemble that meet J1 to J3, %, or null. */
  joran: { model: string; members: number; t: number[]; p: number[] } | null;
  /** Valid times of the DWD maps read, and those with a cold front near the Jura. */
  fronts: { read: number[]; near: number[] } | null;
}

/** A low or a high at sea level, near the zone of the analysis. */
export interface AnalysisCentre {
  type: 'D' | 'A';
  hpa: number;
  /** Where it is, said by a known place. */
  lieu: string;
  lat: number;
  lon: number;
  /** Distance to the zone, km. */
  km: number;
}

/**
 * What the analysis says of the large scales, written by its scripts with
 * fixed words (H7): the jet of each day when it passes within 300 km
 * (hemisphere), the axis of a trough or a ridge, the nearest low and high,
 * a cold drop (Europe), each placed by a known place (rule 13).
 */
export interface AnalysisSituation {
  /** ISO time of the hemispheric map, UTC. */
  valid: string | null;
  /** IFS run read, `AAAAMMJJHH`. */
  run: string | null;
  hemisphere: string[];
  europe: string[];
  /**
   * The trough or ridge and the cold drop, said apart from the centres
   * (K10, 20/12/2026); empty in an older version.
   */
  altitude: string[];
  /**
   * The nearest low and high followed every 6 h over 24 h (K8, 20/12/2026);
   * null in a version made before.
   */
  evolution: AnalysisTrack[] | null;
  centres: AnalysisCentre[];
  /** The cold drops confirmed near the zone, at noon UTC of each day (B4). */
  gouttes: AnalysisColdDrop[];
}

/** One position of a centre followed by `evolution.py`. */
export interface AnalysisTrackPoint {
  /** ISO time, UTC, without zone. */
  valid: string;
  hpa: number;
  lat: number;
  lon: number;
  /** Placed from the place of observation, then triangulated (A9). */
  ou: string;
  /** Placed by one known place, for a forecast position (K8). */
  lieu: string;
}

/** A low or a high followed over 24 h (K8). */
export interface AnalysisTrack {
  type: 'D' | 'A';
  /** « se décalant vers le sud-est en se comblant », « quasi stationnaire ». */
  mouvement: string;
  /** Lost before the end: filled, or gone out of the map. */
  fin: boolean;
  suivi: AnalysisTrackPoint[];
}

/** A cold drop confirmed by the analysis (cold core at 500 hPa, `gf_auto.py`). */
export interface AnalysisColdDrop {
  /** ISO time, UTC. */
  valid: string;
  /** Its core. */
  lat: number;
  lon: number;
  /** Corban's level of alert, 0 to 3 (3: under 500 km to the W or SW, slow). */
  niveau: number;
}

/** One day of the analysis at its reference point (ICON-EU, 7 h to 18 h). */
export interface AnalysisDay {
  /** `AAAA-MM-JJ`. */
  date: string;
  /** Strongest mean wind, knots. */
  windKn: number;
}

/** One zone and its versions, newest first. */
export interface AnalysisZone {
  nom: string;
  court: string;
  lat: number;
  lon: number;
  versions: AnalysisVersion[];
}

/** The list of the versions. */
export interface AnalysisIndex {
  updated?: string;
  zones: Record<string, AnalysisZone>;
}

/**
 * Fetch the list of the versions published with NavIn.
 * @param base - Base URL of the app.
 * @returns The list, or null without network or before the first version.
 */
export async function readIndex(base: string): Promise<AnalysisIndex | null> {
  try {
    const response = await fetch(`${base}${VERSIONS_DIR}index.json`, {
      cache: 'no-cache',
    });
    if (!response.ok) return null;
    const parsed = parseIndex((await response.json()) as unknown);
    return parsed && Object.keys(parsed.zones).length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Read `analyse/v/index.json`, keeping only what is well formed.
 * @param raw - The parsed JSON.
 * @returns The index, or null when it is not one.
 */
export function parseIndex(raw: unknown): AnalysisIndex | null {
  if (!raw || typeof raw !== 'object') return null;
  const zonesRaw = (raw as { zones?: unknown }).zones;
  if (!zonesRaw || typeof zonesRaw !== 'object') return null;
  const zones: Record<string, AnalysisZone> = {};
  for (const [id, value] of Object.entries(zonesRaw)) {
    const zone = value as Partial<AnalysisZone>;
    if (!Array.isArray(zone.versions)) continue;
    const versions = zone.versions.filter(
      (version): version is AnalysisVersion =>
        typeof version?.id === 'string' &&
        typeof version.path === 'string' &&
        typeof version.label === 'string' &&
        typeof version.at === 'string' &&
        !version.path.includes('//'),
    );
    for (const version of versions) {
      const situation = parseSituation(version.situation);
      if (situation) version.situation = situation;
      else delete version.situation;
      const leman = parseLeman(version.leman);
      if (leman) version.leman = leman;
      else delete version.leman;
    }
    if (versions.length === 0) continue;
    zones[id] = {
      nom: zone.nom ?? id,
      court: zone.court ?? id,
      lat: Number(zone.lat),
      lon: Number(zone.lon),
      versions,
    };
  }
  const updated = (raw as { updated?: unknown }).updated;
  return { updated: typeof updated === 'string' ? updated : undefined, zones };
}

/**
 * Whether a version is more than a day old.
 * @param version - The version.
 * @param now - Now, in ms.
 * @returns True when old.
 */
export function isOld(version: AnalysisVersion, now: number): boolean {
  const at = Date.parse(version.at);
  return Number.isFinite(at) && now - at > OLD_MS;
}

/**
 * The inputs of the workflow for a zone or a GPS point.
 * @param target - A zone id, or a position.
 * @returns The workflow_dispatch inputs.
 */
export function dispatchInputs(
  target: string | { lat: number; lon: number; nom?: string },
): Record<string, string> {
  if (typeof target === 'string') {
    return { zone: target, lat: '', lon: '', nom: '' };
  }
  return {
    zone: '',
    lat: target.lat.toFixed(4),
    lon: target.lon.toFixed(4),
    nom: (target.nom ?? '').slice(0, 60),
  };
}

const texts = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((line): line is string => typeof line === 'string')
    : [];

/**
 * The large scales of a version, kept only when well formed.
 * @param raw - `situation` of the version.
 * @returns It, or null.
 */
export function parseSituation(raw: unknown): AnalysisSituation | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const centres = Array.isArray(value.centres)
    ? value.centres.filter(
        (centre): centre is AnalysisCentre =>
          !!centre &&
          typeof centre === 'object' &&
          ((centre as AnalysisCentre).type === 'D' ||
            (centre as AnalysisCentre).type === 'A') &&
          Number.isFinite((centre as AnalysisCentre).hpa) &&
          typeof (centre as AnalysisCentre).lieu === 'string' &&
          Number.isFinite((centre as AnalysisCentre).km),
      )
    : [];
  const gouttes = Array.isArray(value.gouttes)
    ? value.gouttes.filter(
        (drop): drop is AnalysisColdDrop =>
          !!drop &&
          typeof drop === 'object' &&
          typeof (drop as AnalysisColdDrop).valid === 'string' &&
          Number.isFinite((drop as AnalysisColdDrop).lat) &&
          Number.isFinite((drop as AnalysisColdDrop).lon) &&
          Number.isFinite((drop as AnalysisColdDrop).niveau),
      )
    : [];
  return {
    valid: typeof value.valid === 'string' ? value.valid : null,
    run: typeof value.run === 'string' ? value.run : null,
    hemisphere: texts(value.hemisphere),
    europe: texts(value.europe),
    altitude: texts(value.altitude),
    evolution: Array.isArray(value.evolution)
      ? value.evolution.flatMap(parseTrack)
      : null,
    centres,
    gouttes,
  };
}

/**
 * A centre followed, kept when well formed.
 * @param raw - One of `evolution`.
 * @returns It in a list, or an empty list.
 */
function parseTrack(raw: unknown): AnalysisTrack[] {
  const value = (raw ?? {}) as Record<string, unknown>;
  if (value.type !== 'D' && value.type !== 'A') return [];
  const suivi = (Array.isArray(value.suivi) ? value.suivi : []).flatMap(
    (one: unknown): AnalysisTrackPoint[] => {
      const point = (one ?? {}) as Record<string, unknown>;
      const { valid, ou, lieu } = point;
      const hpa = Number(point.hpa);
      const lat = Number(point.lat);
      const lon = Number(point.lon);
      return typeof valid === 'string' &&
        typeof ou === 'string' &&
        typeof lieu === 'string' &&
        Number.isFinite(hpa) &&
        Number.isFinite(lat) &&
        Number.isFinite(lon)
        ? [{ valid, hpa, lat, lon, ou, lieu }]
        : [];
    },
  );
  return suivi.length > 0
    ? [
        {
          type: value.type,
          mouvement: typeof value.mouvement === 'string' ? value.mouvement : '',
          fin: value.fin === true,
          suivi,
        },
      ]
    : [];
}

/** Seconds of `leman.py` to epoch ms, null when one is not a number. */
function epochsMs(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null;
  const out = raw.map(Number);
  return out.every((one) => Number.isFinite(one))
    ? out.map((one) => one * 1000)
    : null;
}

/** Numbers, null when one is not. */
function numbers(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null;
  const out = raw.map(Number);
  return out.every((one) => Number.isFinite(one)) ? out : null;
}

/**
 * The Léman of a version (`leman` written by `leman.py`, times in seconds),
 * kept only when well formed.
 * @param raw - `leman` of the version.
 * @returns It, times in ms, or null.
 */
export function parseLeman(raw: unknown): AnalysisLeman | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const at =
    typeof value.fait === 'string' ? Date.parse(value.fait) : Number.NaN;
  if (!Number.isFinite(at)) return null;
  const lakeRaw = value.lac as Record<string, unknown> | undefined;
  const points = Array.isArray(lakeRaw?.points)
    ? lakeRaw.points.flatMap((one: unknown) => {
        const point = (one ?? {}) as Record<string, unknown>;
        const t = epochsMs(point.t);
        const v = numbers(point.v);
        const lat = Number(point.lat);
        const lon = Number(point.lon);
        return t?.length &&
          t.length === v?.length &&
          Number.isFinite(lat) &&
          Number.isFinite(lon)
          ? [{ lat, lon, t, v }]
          : [];
      })
    : [];
  const joranRaw = (value.joran ?? {}) as Record<string, unknown>;
  const jt = epochsMs(joranRaw.t);
  const jp = numbers(joranRaw.p);
  const members = Number(joranRaw.scenarios);
  const measuredRaw = (value.mesure ?? {}) as Record<string, unknown>;
  const measured = {
    source:
      typeof measuredRaw.source === 'string' ? measuredRaw.source : 'LéXPLORE',
    lat: Number(measuredRaw.lat),
    lon: Number(measuredRaw.lon),
    t: Number(measuredRaw.t) * 1000,
    v: Number(measuredRaw.v),
  };
  const frontsRaw = (value.fronts ?? {}) as Record<string, unknown>;
  const read = epochsMs(frontsRaw.lus);
  const near = epochsMs(frontsRaw.pres);
  const leman: AnalysisLeman = {
    at,
    lake:
      points.length > 0
        ? {
            source:
              typeof lakeRaw?.source === 'string' ? lakeRaw.source : 'Alplakes',
            points,
          }
        : null,
    measured: [measured.lat, measured.lon, measured.t, measured.v].every(
      (one) => Number.isFinite(one),
    )
      ? measured
      : null,
    joran:
      jt?.length &&
      jt.length === jp?.length &&
      typeof joranRaw.modele === 'string' &&
      Number.isFinite(members)
        ? { model: joranRaw.modele, members, t: jt, p: jp }
        : null,
    fronts: read && read.length > 0 ? { read, near: near ?? [] } : null,
  };
  return leman.lake || leman.measured || leman.joran || leman.fronts
    ? leman
    : null;
}

/** The Léman of an analysis is read while younger than this. */
export const LEMAN_FRESH_MS = 6 * 3_600_000;

/** The Léman of the newest analysis, and where it was made. */
export interface NearLeman {
  /** Short name of its zone. */
  place: string;
  leman: AnalysisLeman;
}

/**
 * The newest Léman of the list, any zone of the lake: the lake, the
 * ensemble and the fronts are the same for the whole lake.
 * @param index - The list of the versions.
 * @param now - Now, epoch ms.
 * @returns It, or null when none is younger than {@link LEMAN_FRESH_MS}.
 */
export function lemanNear(index: AnalysisIndex, now: number): NearLeman | null {
  let best: NearLeman | null = null;
  for (const zone of Object.values(index.zones)) {
    const leman = zone.versions[0]?.leman;
    if (!leman || now - leman.at > LEMAN_FRESH_MS) continue;
    if (!best || leman.at > best.leman.at) best = { place: zone.court, leman };
  }
  return best;
}

/**
 * The days of a version: the strongest mean wind at its reference point.
 * @param version - The version.
 * @returns The days that carry one.
 */
export function analysisDays(version: AnalysisVersion): AnalysisDay[] {
  return (version.jours ?? []).flatMap((day) => {
    const { date } = (day ?? {}) as { date?: unknown };
    const windKn = (day as Record<string, unknown> | null)?.vent_kn;
    return typeof date === 'string' && typeof windKn === 'number'
      ? [{ date, windKn }]
      : [];
  });
}

/** The large scales are read from an analysis made closer than this (km). */
export const SITUATION_KM = 250;
/** Its winds are compared with the bulletin closer than this (km). */
export const COMPARE_KM = 30;

/** The newest analysis near a point, for the bulletin. */
export interface NearAnalysis {
  /** Short name of its zone. */
  place: string;
  /** Distance from the point to the zone, km. */
  km: number;
  version: AnalysisVersion;
  /** Epoch ms when it was made. */
  at: number;
}

/**
 * The newest version of the nearest zone of the list, within `SITUATION_KM`.
 * @param index - The list of the versions.
 * @param lat - Latitude of the point.
 * @param lon - Longitude of the point.
 * @returns It, or null.
 */
export function analysisNear(
  index: AnalysisIndex,
  lat: number,
  lon: number,
): NearAnalysis | null {
  let best: NearAnalysis | null = null;
  for (const zone of Object.values(index.zones)) {
    if (!Number.isFinite(zone.lat) || !Number.isFinite(zone.lon)) continue;
    const version = zone.versions[0];
    if (!version) continue;
    const far = distKm(lat, lon, zone.lat, zone.lon);
    if (far > SITUATION_KM || (best && far >= best.km)) continue;
    best = { place: zone.court, km: far, version, at: Date.parse(version.at) };
  }
  return best;
}

/** A zone of the list serves a point closer than this (km). */
export const SAME_PLACE_KM = 5;
/**
 * Followed under way, the boat is served from farther: about an hour at
 * 6 knots, well inside the local map of its analysis.
 */
export const BOAT_SAME_KM = 10;
/** The name of the boat's position, that the workflow follows alone. */
export const BOAT_NAME = 'Position GPS';
/** NavIn looks whether the boat needs an analysis this often. */
export const FOLLOW_EVERY_MS = 15 * 60_000;
/** NavIn asks for the boat at most this often, wherever it goes. */
export const FOLLOW_GAP_MS = 3_600_000;
/** Without a version this recent, NavIn asks for a new one by itself. */
export const STALE_MS = 6 * 3_600_000;
/** NavIn asks at most this often for the same point. */
export const ASK_EVERY_MS = 3 * 3_600_000;

function km(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const radians = Math.PI / 180;
  const x = (bLon - aLon) * radians * Math.cos(((aLat + bLat) / 2) * radians);
  return Math.hypot(x, (bLat - aLat) * radians) * 6371;
}

/**
 * The zone of the list that serves a point: the nearest one closer than
 * {@link SAME_PLACE_KM} ({@link BOAT_SAME_KM} for the boat).
 * @param index - The list of the versions.
 * @param lat - Latitude of the point (zone of NavIn or GPS).
 * @param lon - Longitude.
 * @param within - How far a zone serves it (km).
 * @returns Its id, or null when no analysis was made there yet.
 */
export function zoneForPoint(
  index: AnalysisIndex,
  lat: number,
  lon: number,
  within = SAME_PLACE_KM,
): string | null {
  let best: { id: string; d: number } | null = null;
  for (const [id, zone] of Object.entries(index.zones)) {
    if (!Number.isFinite(zone.lat) || !Number.isFinite(zone.lon)) continue;
    const d = km(lat, lon, zone.lat, zone.lon);
    if (d <= within && (!best || d < best.d)) best = { id, d };
  }
  return best?.id ?? null;
}

/** A point of the forecasts, as the analysis needs it. */
export interface AnalysisPoint {
  lat: number;
  lon: number;
  /** `gps` for the boat's position. */
  kind: string;
  /** Its place, or its position written as on charts. */
  name: string;
}

/**
 * How far an analysis serves a point: farther for the boat, which moves.
 * @param point - The point.
 * @returns Kilometres.
 */
export function servingKm(point: AnalysisPoint): number {
  return point.kind === 'gps' ? BOAT_SAME_KM : SAME_PLACE_KM;
}

/**
 * The workflow inputs for a point: the boat's position is named « Position
 * GPS … », so that the workflow follows only its last one (Corban
 * 2/12/2026).
 * @param point - The point.
 * @returns The workflow_dispatch inputs.
 */
export function pointInputs(point: AnalysisPoint): Record<string, string> {
  return dispatchInputs({
    lat: point.lat,
    lon: point.lon,
    nom: point.kind === 'gps' ? `${BOAT_NAME} ${point.name}` : point.name,
  });
}

/**
 * Whether the workflow can make an analysis there: the domain of ICON-EU
 * and EWAM (as `analyse/zones.py`).
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @returns True inside.
 */
export function inAnalysisDomain(lat: number, lon: number): boolean {
  return lat >= 30 && lat <= 66 && lon >= -10.5 && lon <= 30;
}

/**
 * Whether NavIn should ask by itself, the page closed, for an analysis
 * around the boat: forecasts on the GPS, a key kept, inside the domain, no
 * recent version within {@link BOAT_SAME_KM}, not asked there in
 * {@link ASK_EVERY_MS} nor for the boat in {@link FOLLOW_GAP_MS} (Corban
 * 2/12/2026: the GPS position automatic too).
 * @param input - What NavIn knows.
 * @param input.point - The point of the forecasts.
 * @param input.index - The list of the versions.
 * @param input.askedHere - When it was last asked there (ms), or 0.
 * @param input.askedBoat - When it was last asked for the boat (ms), or 0.
 * @param input.now - Now (ms).
 * @returns True when it should ask.
 */
export function shouldFollowBoat(input: {
  point: AnalysisPoint;
  index: AnalysisIndex;
  askedHere: number;
  askedBoat: number;
  now: number;
}): boolean {
  const { point, index, askedHere, askedBoat, now } = input;
  if (point.kind !== 'gps') return false;
  if (!inAnalysisDomain(point.lat, point.lon)) return false;
  if (now - askedBoat < FOLLOW_GAP_MS) return false;
  const id = zoneForPoint(index, point.lat, point.lon, BOAT_SAME_KM);
  const latest = id ? index.zones[id]?.versions[0] : undefined;
  return shouldAsk(latest ? latest.at : null, askedHere, now);
}

/**
 * Whether NavIn should ask for a new analysis of the point by itself.
 * @param newestAt - Time of the newest version there (ISO), or null.
 * @param askedAt - When it was last asked for that point (ms), or 0.
 * @param now - Now (ms).
 * @returns True when there is none, or it is old, and it was not just asked.
 */
export function shouldAsk(
  newestAt: string | null,
  askedAt: number,
  now: number,
): boolean {
  if (now - askedAt < ASK_EVERY_MS) return false;
  if (!newestAt) return true;
  const at = Date.parse(newestAt);
  return !Number.isFinite(at) || now - at > STALE_MS;
}

/**
 * Ask GitHub to run a workflow of the repository now, on main.
 * @param token - A GitHub token allowed to run the workflows of the repository.
 * @param workflow - The workflow file (`analyse.yml`).
 * @param inputs - The workflow inputs.
 * @param fetcher - fetch (tests pass their own).
 * @returns Null when asked, else what went wrong.
 */
export async function dispatchWorkflow(
  token: string,
  workflow: string,
  inputs: Record<string, string>,
  fetcher: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const response = await fetcher(
      `https://api.github.com/repos/${ANALYSIS_REPO}/actions/workflows/${workflow}/dispatches`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: JSON.stringify({ ref: 'main', inputs }),
      },
    );
    if (response.status === 204) return null;
    if (response.status === 401 || response.status === 403) {
      return 'clé GitHub refusée (droits « Actions : écriture » sur le dépôt navin)';
    }
    return `GitHub a répondu ${response.status}`;
  } catch {
    return 'pas de réseau';
  }
}

/**
 * Ask GitHub to run the workflow of the analysis now.
 * @param token - A GitHub token allowed to run the workflows of the repository.
 * @param inputs - The workflow inputs.
 * @param fetcher - fetch (tests pass their own).
 * @returns Null when asked, else what went wrong.
 */
export function dispatchAnalysis(
  token: string,
  inputs: Record<string, string>,
  fetcher: typeof fetch = fetch,
): Promise<string | null> {
  return dispatchWorkflow(token, ANALYSIS_WORKFLOW, inputs, fetcher);
}

function degMin(value: number, width: number): string {
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const min = ((abs - deg) * 60).toFixed(1).replace('.', ',');
  return `${String(deg).padStart(width, '0')}°${min.padStart(4, '0')}'`;
}

/**
 * A position as degrees and minutes, the way charts write it.
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @returns e.g. `48°43,0' N 002°45,0' W`.
 */
export function formatPosition(lat: number, lon: number): string {
  return `${degMin(lat, 2)} ${lat >= 0 ? 'N' : 'S'} ${degMin(lon, 3)} ${lon >= 0 ? 'E' : 'W'}`;
}

/** Where NavIn keeps the GitHub key, in `settings.windAlert`. */
export const GITHUB_KEY_SETTING = 'githubKey';

/** What GitHub says of a key. */
export interface GithubKeyCheck {
  /** True accepted, false refused, null no answer (network). */
  ok: boolean | null;
  /** Its end date (epoch ms), when GitHub tells it. */
  end: number | null;
}

/**
 * Try a GitHub key on the workflow of the analysis: read it, as running it
 * would start an analysis.
 * @param token - The key.
 * @param fetcher - fetch (tests pass their own).
 * @returns Whether GitHub accepts it, and until when.
 */
export async function checkGithubKey(
  token: string,
  fetcher: typeof fetch = fetch,
): Promise<GithubKeyCheck> {
  try {
    const response = await fetcher(
      `https://api.github.com/repos/${ANALYSIS_REPO}/actions/workflows/${ANALYSIS_WORKFLOW}`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
        },
      },
    );
    const said = response.headers.get('github-authentication-token-expiration');
    const end = said
      ? Date.parse(said.replace(' UTC', 'Z').replace(' ', 'T'))
      : Number.NaN;
    if (response.ok) {
      return { ok: true, end: Number.isFinite(end) ? end : null };
    }
    if ([401, 403, 404].includes(response.status)) {
      return { ok: false, end: null };
    }
    return { ok: null, end: null };
  } catch {
    return { ok: null, end: null };
  }
}

/**
 * The runs of a version, as its label says them after its time: `IFS 12/12
 * 00 UTC, ICON 06 UTC` (UTC times, painted red, rule F23). Its time itself
 * is written by NavIn, at the clock's time.
 * @param version - The version.
 * @returns The runs, or `runs inconnus`.
 */
export function versionRuns(version: AnalysisVersion): string {
  const runs = version.label.split(' · ').slice(1).join(' · ');
  return runs ? `runs ${runs}` : 'runs inconnus';
}
