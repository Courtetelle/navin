/*
 * The second layer of the bulletin, « pourquoi » (recadrage des bulletins,
 * lot 3, rule H1): a line of wind of the bulletin opens it. Its screen is a
 * part of Météo, `why:<line>`: `p0` the first period, `a1` the second
 * warning, `d2` the third day of the tendency. The lines of the Situation
 * open the viewer « Cartes annotées », `cartes:<scale>[:<time>]` (H2).
 */

import { buzz } from '../../lib/dom.ts';
import { compassPoint } from '../../lib/wind.ts';
import type { MapScale } from '../../model/analysisMaps.ts';
import { MAP_SCALES } from '../../model/analysisMaps.ts';
import type { Bulletin } from '../../model/bulletin.ts';
import type { WhyWind } from '../../model/bulletinWhy.ts';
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
