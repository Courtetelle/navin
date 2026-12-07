/*
 * The second layer of the bulletin, « pourquoi » (recadrage des bulletins,
 * lot 3, rule H1): a line of wind of the bulletin opens it. Its screen is a
 * part of Météo, `why:<line>`: `p0` the first period, `a1` the second
 * warning, `d2` the third day of the tendency.
 */

import { buzz } from '../../lib/dom.ts';
import { compassPoint } from '../../lib/wind.ts';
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
