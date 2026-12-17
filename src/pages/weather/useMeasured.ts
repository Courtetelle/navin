/*
 * The nearest station on the water, read once for a screen (recadrage des
 * bulletins, lot 3, rule A7; the air of « Maintenant », rule C9): its wind
 * of the last 3 hours for the foot of the bulletin, its air for the line
 * « Maintenant » of the Prévision and of the GoNoGo.
 */

import { useEffect, useState } from 'react';

import type { Measured } from '../../features/onwater/bulletinFoot.ts';
import { readMeasured } from '../../features/onwater/bulletinFoot.ts';
import { windConfig } from '../../features/onwater/windWatch.ts';

/**
 * The station nearest the point, read when the point changes.
 * @param point - The point of the bulletin.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @param lake - On a lake.
 * @returns It, null when no station measures near the point, or 'reading';
 * and the time of the reading, epoch ms.
 */
export function useMeasured(
  point: { lat: number; lon: number },
  lake: boolean,
): { measured: Measured | null | 'reading'; now: number } {
  const [measured, setMeasured] = useState<Measured | null | 'reading'>(
    'reading',
  );
  const [now] = useState(() => Date.now());
  const { lat, lon } = point;
  useEffect(() => {
    let closed = false;
    void readMeasured({ lat, lon }, lake, windConfig().mfKey, now)
      .catch(() => null)
      .then((found) => {
        if (!closed) setMeasured(found);
      });
    return () => {
      closed = true;
    };
  }, [lat, lon, lake, now]);
  return { measured, now };
}
