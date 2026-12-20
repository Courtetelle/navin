/*
 * The second layer of the bulletin, « pourquoi » (recadrage des bulletins,
 * lot 3, rule H): touched, a line of wind opens the low and the high that
 * make it, each placed from the position then by two known places, the gap of
 * pressure between them and the gradients of the region. Written by rules
 * with fixed words, without AI (H7), from the centres of action found by
 * the analysis of the workflow (ECMWF IFS at sea level).
 */

import { fmtWhen } from '../lib/format.ts';
import { angDiff, distNM, rhumbBearing } from '../lib/geo.ts';
import { compassPoint } from '../lib/wind.ts';

import type { AnalysisCentre } from './analysis.ts';
import {
  kmRounded,
  landmark,
  ofPosition,
  positionOnce,
} from './positionWords.ts';

/** The wind a line speaks of. */
export interface WhyWind {
  /** Epoch ms. */
  t: number;
  /** Where it comes from, degrees. */
  from: number;
  /** Mean wind, knots. */
  kn: number;
  /** Its name when it has one (bise, mistral, rebat…), else null. */
  name: string | null;
}

/** What the layer is made from. */
export interface WhyInput {
  wind: WhyWind;
  lat: number;
  lon: number;
  /** The place of observation, as `positionWords` gives it. */
  position: string;
  /** The centres of the analysis, with where they are. */
  centres: readonly AnalysisCentre[];
  /** ISO time of the centres (UTC), or null. */
  valid: string | null;
  /** The zone of the analysis, or null without one. */
  place: string | null;
  /** The lines of the region (gradients of the bise, of Genoa…). */
  region: readonly string[];
  now: number;
  /** Offset of the place's local time, s. */
  offset: number;
}

/** The layer. */
export interface Why {
  /** « Vent de NE, 14 nd, dem. 14:00 ». */
  title: string;
  /** The low that draws the wind, or null when none is found. */
  low: string | null;
  /** The high that pushes it, or null. */
  high: string | null;
  /** The gap of pressure between them. */
  gap: string | null;
  /** The rule read (Buys-Ballot), said once. */
  rule: string;
  /** The gradients of the region. */
  region: string[];
  /** What is missing or uncertain. */
  notes: string[];
}

/** Seen from the point, the low lies about this far left of the wind's way. */
const LOW_FROM_WIND = 110;
/** And the high this far right, a little behind. */
const HIGH_FROM_WIND = -70;
/** A centre further than this from where it should lie is not the one. */
const FIT_DEG = 60;
/** Centres further than this do not make the wind of the point (km). */
const FAR_KM = 3000;
/** Under this, breezes and local effects matter more (knots). */
const LIGHT_KN = 7;
/** The centres are of another time beyond this. */
const OTHER_TIME_MS = 18 * 3_600_000;
const KM_PER_NM = 1.852;

const round = (km: number, step: number): number =>
  Math.round(km / step) * step;

const spaced = (value: number): string =>
  String(value).replaceAll(/\B(?=(?:\d{3})+(?!\d))/gu, ' ');

/**
 * The centre that lies nearest where the rule puts it.
 * @param input - The layer.
 * @param type - Low or high.
 * @param side - Degrees from where the wind comes.
 * @returns The centre, its bearing and distance from the point, or null.
 */
function fitting(
  input: WhyInput,
  type: 'D' | 'A',
  side: number,
): { centre: AnalysisCentre; dir: number; km: number } | null {
  const here = { lat: input.lat, lon: input.lon };
  const want = (input.wind.from + side + 360) % 360;
  let best: { centre: AnalysisCentre; dir: number; km: number } | null = null;
  for (const centre of input.centres) {
    if (centre.type !== type) continue;
    const there = { lat: centre.lat, lon: centre.lon };
    const km = distNM(here, there) * KM_PER_NM;
    if (km > FAR_KM) continue;
    const dir = rhumbBearing(here, there);
    if (angDiff(dir, want) > FIT_DEG) continue;
    if (!best || angDiff(dir, want) < angDiff(best.dir, want)) {
      best = { centre, dir, km };
    }
  }
  return best;
}

/**
 * « au NE », « à l’O ».
 * @param dir - Degrees.
 * @returns The words.
 */
function toward(dir: number): string {
  const point = compassPoint(dir);
  return /^[EO]/u.test(point) ? `à l’${point}` : `au ${point}`;
}

/**
 * « 1029 hPa à 2 100 km à l’OSO de ta position (…), triangulé à … » : from
 * the position first, then the landmarks (Corban, 13/12/2026).
 * @param found - The centre, its direction and distance from the position.
 * @param found.centre - The centre.
 * @param found.dir - Its direction, degrees.
 * @param found.km - Its distance, km.
 * @param position - The position, as `positionWords` gives it.
 * @returns The words.
 */
function placed(
  found: { centre: AnalysisCentre; dir: number; km: number },
  position: string,
) {
  const { centre, dir, km } = found;
  return `${centre.hpa} hPa à ${spaced(kmRounded(km))} km ${toward(dir)} ${ofPosition(position)}, ${landmark(centre.lieu, centre.type === 'D')}`;
}

/**
 * The layer « pourquoi » of a line of wind.
 * @param input - What it is made from.
 * @returns The layer.
 */
export function whyWind(input: WhyInput): Why {
  const { wind, centres, place, region, valid, now, offset, position } = input;
  const when = fmtWhen(wind.t, now, offset);
  const title = `${wind.name ? `${wind.name[0]?.toUpperCase() ?? ''}${wind.name.slice(1)}, vent` : 'Vent'} de ${compassPoint(wind.from)}, ${Math.round(wind.kn)} nd, ${when}`;
  const notes: string[] = [];
  const rule =
    'L’air va des hautes vers les basses pressions, dévié vers la droite par la rotation de la Terre : dos au vent, la dépression est à gauche et un peu devant, l’anticyclone à droite et un peu derrière (loi de Buys-Ballot).';
  if (centres.length === 0 || !place) {
    notes.push(
      'Centres d’action non lus : aucune analyse récente près de la position ; « Analyse complète » pour en demander une.',
    );
    return {
      title,
      low: null,
      high: null,
      gap: null,
      rule,
      region: [...region],
      notes,
    };
  }
  const low = fitting(input, 'D', LOW_FROM_WIND);
  const high = fitting(input, 'A', HIGH_FROM_WIND);
  if (!low) {
    notes.push(
      'Aucune des dépressions trouvées par l’analyse ne se tient à gauche du vent : il dépend d’un creux plus petit ou d’un effet local.',
    );
  }
  if (!high) {
    notes.push(
      'Aucun des anticyclones trouvés par l’analyse ne se tient à droite du vent.',
    );
  }
  let gap: string | null = null;
  if (low && high) {
    const apart =
      distNM(
        { lat: low.centre.lat, lon: low.centre.lon },
        { lat: high.centre.lat, lon: high.centre.lon },
      ) * KM_PER_NM;
    const hpa = high.centre.hpa - low.centre.hpa;
    gap = `Écart de ${hpa} hPa entre l’anticyclone et la dépression, distants de ${spaced(round(apart, 100))} km, soit ${(Math.round((hpa / apart) * 10_000) / 10).toString().replace('.', ',')} hPa pour 1 000 km : plus l’écart est grand et les centres proches, plus le vent est fort.`;
  }
  if (wind.kn < LIGHT_KN) {
    notes.push(
      'Vent faible : les brises de terre et de mer et les effets du relief comptent ici plus que les centres d’action.',
    );
  }
  // The time of the analysis is written in UTC, without its zone.
  const centresAt = valid
    ? Date.parse(/(?:Z|[+-]\d\d:\d\d)$/u.test(valid) ? valid : `${valid}Z`)
    : Number.NaN;
  if (Number.isFinite(centresAt)) {
    const at = fmtWhen(centresAt, now, offset);
    notes.push(
      Math.abs(centresAt - wind.t) > OTHER_TIME_MS
        ? `Centres au sol de ${at} (analyse de ${place}, ECMWF IFS) : la situation peut avoir changé d’ici ${when}.`
        : `Centres au sol de ${at} (analyse de ${place}, ECMWF IFS).`,
    );
  }
  // The position said once (F25): with the low, else with the high.
  const [lowText, highText] = positionOnce([
    low ? `Dépression ${placed(low, position)}.` : '',
    high ? `Anticyclone ${placed(high, position)}.` : '',
  ]);
  return {
    title,
    low: lowText || null,
    high: highText || null,
    gap,
    rule,
    region: [...region],
    notes,
  };
}
