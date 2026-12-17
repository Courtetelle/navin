import type { BriefingData } from '../../features/onwater/briefing.ts';
import type { Measured } from '../../features/onwater/bulletinFoot.ts';
import { MEASURED_KM } from '../../features/onwater/bulletinFoot.ts';
import { useTr } from '../../i18n/useTr.ts';
import { fmtWhen } from '../../lib/format.ts';
import { nowLine } from '../../model/feelsLike.ts';

/**
 * The line « Maintenant » (rule C9 of docs/METEO.md, Corban 17/12/2026): the
 * air measured at the nearest station on the water and its felt
 * temperature; without a recent measure, the forecast of the hour, said so.
 * @param props - The line.
 * @param props.measured - The station read, null without, or 'reading'.
 * @param props.data - The forecast, or null.
 * @param props.now - Epoch ms.
 * @returns The line.
 */
export function NowTemp({
  measured,
  data,
  now,
}: {
  measured: Measured | null | 'reading';
  data: BriefingData | null;
  now: number;
}) {
  const tr = useTr();
  const offset = data?.offset;
  const line =
    measured === 'reading'
      ? 'Maintenant : lecture des stations…'
      : nowLine(
          measured?.air ?? null,
          data,
          now,
          (t) => fmtWhen(t, now, offset),
          MEASURED_KM,
        );
  const [head, ...rest] = line.split(' : ');
  return (
    <p className="bl-now" data-now-temp>
      <b>{tr(head ?? '')}</b>
      {tr(` : ${rest.join(' : ')}`)}
    </p>
  );
}
