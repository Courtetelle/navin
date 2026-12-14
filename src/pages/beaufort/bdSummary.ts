import {
  deepWavelength,
  steepnessOf,
} from '../../features/onwater/steepness.ts';
import type { Combined } from '../../model/beaufortDouglas.ts';
import { BEAUFORT_TBL, DOUGLAS } from '../../model/lists.ts';

const one = (value: number) =>
  (Math.round(value * 10) / 10).toString().replace('.', ',');

/**
 * The one line above the combined reading (Corban, 13/12/2026): the wind
 * of the force, the height of the waves, then the period, the steepness
 * and the length between the crests, computed from the period; the
 * details follow below.
 * @param combined - The reading.
 * @param waveM - Waves typed or read, m.
 * @param periodS - Period typed or read, s.
 * @param english - In English.
 * @returns The line.
 */
export function summaryLine(
  combined: Pick<Combined, 'force' | 'degree'>,
  waveM: number | null,
  periodS: number | null,
  english: boolean,
): string {
  const knots = (BEAUFORT_TBL[combined.force]?.[1] ?? '').replace(' à ', '–');
  const waves =
    waveM == null
      ? `${(DOUGLAS[combined.degree]?.[2] ?? '').replace(' à ', '–')}${english ? ' (theory)' : ' (théorie)'}`
      : `${one(waveM)} m`;
  const parts = [`${knots} ${english ? 'kn' : 'nd'}`, waves];
  if (periodS != null && periodS > 0) {
    parts.push(`${one(periodS)} s`);
    const steep = steepnessOf(waveM, periodS);
    if (steep) {
      parts.push(`${english ? 'steepness' : 'cambrure'} 1/${steep.oneIn}`);
    }
    const length = Math.round(deepWavelength(periodS));
    parts.push(
      english
        ? `${length} m between crests (computed)`
        : `${length} m entre les crêtes (calculé)`,
    );
  }
  return parts.join(' · ');
}
