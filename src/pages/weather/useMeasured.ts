/*
 * The stations on the water, read once for a screen (recadrage des
 * bulletins, lot 3, rule A7; the air of « Maintenant », rule C9; the
 * Observations of the bulletin, rule K9): the nearest station's wind of the
 * last 3 hours for the foot of the bulletin, its air for the line
 * « Maintenant », and in the bulletin the nearest stations of its
 * Observations.
 */

import { useEffect, useState } from 'react';

import type { Measured } from '../../features/onwater/bulletinFoot.ts';
import { readStations } from '../../features/onwater/bulletinFoot.ts';
import { windConfig } from '../../features/onwater/windWatch.ts';
import type { Observed } from '../../model/observations.ts';

/**
 * The stations around the point, read when the point changes.
 * @param point - The point of the bulletin.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @param lake - On a lake.
 * @param observe - Also read the Observations (the bulletin, K9).
 * @returns The nearest station, null when none measures near the point, or
 * 'reading'; the stations of the Observations, or 'reading'; and the time
 * of the reading, epoch ms.
 */
export function useMeasured(
  point: { lat: number; lon: number },
  lake: boolean,
  observe = false,
): {
  measured: Measured | null | 'reading';
  observed: Observed[] | 'reading';
  now: number;
} {
  const [read, setRead] = useState<{
    measured: Measured | null | 'reading';
    observed: Observed[] | 'reading';
  }>({ measured: 'reading', observed: 'reading' });
  const [now] = useState(() => Date.now());
  const { lat, lon } = point;
  useEffect(() => {
    let closed = false;
    void readStations({ lat, lon }, lake, windConfig().mfKey, now, observe)
      .catch(() => ({ measured: null, observed: [] }))
      .then((found) => {
        if (!closed) setRead(found);
      });
    return () => {
      closed = true;
    };
  }, [lat, lon, lake, now, observe]);
  return { ...read, now };
}
