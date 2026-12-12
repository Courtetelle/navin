/*
 * The second layer of the bulletin, « pourquoi » (recadrage des bulletins,
 * lot 3, rule H1): a line of wind of the bulletin opens it. Its screen is a
 * part of Météo, `why:<line>`: `p0` the first period, `a1` the second
 * warning, `d2` the third day of the tendency. The lines of the Situation
 * open the viewer « Cartes annotées », `cartes:<scale>[:<time>]` (H2). The
 * layer « pourquoi » opens the plan and the section of a regional wind,
 * `plan:<wind>:<time>:<line>` (couche 3, lot 4, H4).
 */

import { buzz } from '../../lib/dom.ts';
import { compassPoint } from '../../lib/wind.ts';
import type { MapScale } from '../../model/analysisMaps.ts';
import { MAP_SCALES } from '../../model/analysisMaps.ts';
import type { Bulletin } from '../../model/bulletin.ts';
import type { WhyWind } from '../../model/bulletinWhy.ts';
import type { TrailStep } from '../../shell/navbar/pathTrail.ts';
import { go } from '../../shell/router.ts';

/** The start of the argument of the screen « pourquoi ». */
export const WHY = 'why:';

/**
 * Open the layer « pourquoi » of a line.
 * @param line - `p0`, `a1`, `d2`…
 */
export function openWhy(line: string): void {
  buzz();
  go('weather', `${WHY}${line}`);
}

/** The start of the argument of the viewer « Cartes annotées » (H2). */
export const MAPS = 'cartes:';

/**
 * Open the viewer « Cartes annotées » at a scale (a line of the Situation,
 * H1), or at the day of a wind from its layer « pourquoi » (couche 3), to
 * which its back button then goes (H3).
 * @param scale - The scale.
 * @param from - The time to show first (epoch ms) and the line of the
 * layer it comes from; none: now, from the bulletin.
 * @param from.t - Epoch ms.
 * @param from.line - `p0`, `a1`, `d2`…
 */
export function openMaps(
  scale: MapScale,
  from?: { t: number; line: string },
): void {
  buzz();
  const rest = from ? `:${Math.round(from.t)}:${from.line}` : '';
  go('weather', `${MAPS}${scale}${rest}`);
}

/**
 * The scale, the time and the layer of the viewer from its argument.
 * @param arg - `region`, `region:1765123200000:p0`…
 * @returns The scale (Région when unknown), the time and the line of the
 * layer « pourquoi » it comes from, or null.
 */
export function mapsOfArg(arg: string): {
  scale: MapScale;
  t: number | null;
  line: string | null;
} {
  const [name, time, line] = arg.split(':');
  const scale = MAP_SCALES.find((one) => one === name) ?? 'region';
  const t = Number(time);
  return {
    scale,
    t: time && Number.isFinite(t) ? t : null,
    line: line && /^[pad]\d+$/u.test(line) ? line : null,
  };
}

/** The start of the argument of the screen « Plan et coupe » (H4). */
export const PLAN = 'plan:';

/**
 * Open the plan and the section of a regional wind (couche 3), from the
 * layer « pourquoi » of a line, to which its back button goes (H3).
 * @param wind - The id of the regional wind (`bise`, `vent-est`…).
 * @param valid - The time of its plan, epoch ms.
 * @param line - The line, `p0`, `a1`, `d2`…
 */
export function openPlan(wind: string, valid: number, line: string): void {
  buzz();
  go('weather', `${PLAN}${wind}:${Math.round(valid)}:${line}`);
}

/**
 * The wind, the time and the line of the screen « Plan et coupe ».
 * @param arg - `bise:1765123200000:p0`…
 * @returns Them, or null when the argument is not one.
 */
export function planOfArg(
  arg: string,
): { wind: string; valid: number; line: string } | null {
  const [wind, time, line] = arg.split(':');
  const valid = Number(time);
  if (!wind || !/^[a-z-]+$/u.test(wind) || !time || !Number.isFinite(valid)) {
    return null;
  }
  if (!line || !/^[pad]\d+$/u.test(line)) return null;
  return { wind, valid, line };
}

/** Back to the bulletin, where it was left (the router keeps the place). */
export function openForecastAgain(): void {
  buzz();
  go('weather', 'forecast');
}

/**
 * The wind of a line of the bulletin.
 * @param bulletin - The bulletin.
 * @param line - `p0`, `a1`, `d2`…
 * @returns The wind, or null when the line is no more there.
 */
export function windOfLine(bulletin: Bulletin, line: string): WhyWind | null {
  const index = Number(line.slice(1));
  if (!Number.isInteger(index)) return null;
  const kind = line[0];
  if (kind === 'p') return bulletin.periods[index]?.wind ?? null;
  if (kind === 'a') return bulletin.avis[index]?.wind ?? null;
  if (kind === 'd') return bulletin.days[index]?.wind ?? null;
  return null;
}

/**
 * The name of the layer, its title (H3): the name of the wind, « Bise »,
 * else « Vent de NE ».
 * @param wind - The wind.
 * @returns The name.
 */
export function whyName(wind: WhyWind): string {
  if (wind.name) {
    return `${wind.name[0]?.toUpperCase() ?? ''}${wind.name.slice(1)}`;
  }
  return `Vent de ${compassPoint(wind.from)}`;
}

/**
 * The layers above a layer of Prévisions, for the way under the title line
 * (H3, E8): « Météo › Prévisions », then the line « pourquoi » when the
 * layer was opened from it (« Prévisions › Bise › Plan et coupe »).
 * @param why - The layer « pourquoi » above, or none.
 * @param why.name - Its title (« Bise »).
 * @param why.line - Its line, `p0`, `a1`, `d2`…
 * @returns The steps, from the top.
 */
export function layerTrail(why?: { name: string; line: string }): TrailStep[] {
  const steps: TrailStep[] = [
    { name: 'Météo', key: 'weather', open: () => go('weather') },
    {
      name: 'Prévisions',
      key: 'forecast',
      open: () => go('weather', 'forecast'),
    },
  ];
  if (why) {
    steps.push({
      name: why.name,
      key: `${WHY}${why.line}`,
      open: () => go('weather', `${WHY}${why.line}`),
    });
  }
  return steps;
}

/**
 * The start of the argument of the screen of the full analysis
 * (« Analyse complète », rule F21): `analyse:<zone>/<version>/index.html`,
 * the page relative to `analyse/v/`.
 */
export const ANALYSIS = 'analyse:';

/**
 * Open the full analysis inside NavIn, over the whole screen (F21).
 * @param path - The page, relative to `analyse/v/`.
 */
export function openAnalysis(path: string): void {
  buzz();
  go('weather', `${ANALYSIS}${path}`);
}

/** A page of the analysis: `<zone>/<version>/index.html`. */
const ANALYSIS_PAGE = /^[\w-]+\/\d{12}\/index\.html$/;

/**
 * Whether the argument of the screen names a page of the analysis.
 * @param path - The page, relative to `analyse/v/`.
 * @returns True when it is one.
 */
export function isAnalysisPage(path: string): boolean {
  return ANALYSIS_PAGE.test(path);
}

/** What the page of the analysis posts when its « Prévisions » is touched. */
export const ANALYSIS_BACK = 'analysis-back';
