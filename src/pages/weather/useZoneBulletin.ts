/*
 * The bulletin of the zone, read and written once for the screen of the
 * bulletin and for its layers « pourquoi » (recadrage des bulletins, lot 3).
 */

import { useEffect, useState } from 'react';

import { keepAnalysis } from '../../features/onwater/analysisKeep.ts';
import type { BriefingData } from '../../features/onwater/briefing.ts';
import {
  hoursOf,
  keptMeasure,
  keptPackets,
  readBriefing,
} from '../../features/onwater/briefing.ts';
import {
  boatSettings,
  forecastBoat,
  limitsOf,
  plannedCourse,
} from '../../features/onwater/forecastBoat.ts';
import {
  lakeWarnState,
  readLakeWarnings,
} from '../../features/onwater/lakeWarnWatch.ts';
import type { LakeWarning } from '../../features/onwater/lakeWarnings.ts';
import { lakeSpot, warningsNear } from '../../features/onwater/lakeWarnings.ts';
import { readLemanAir } from '../../features/onwater/lemanAir.ts';
import type { ScalePoint } from '../../features/onwater/pointSea.ts';
import { scalePoint } from '../../features/onwater/pointSea.ts';
import { farFromShore, shoreGrid } from '../../features/onwater/shoreFar.ts';
import { readGradient } from '../../features/onwater/zoneGradient.ts';
import { distKm } from '../../lib/geo.ts';
import type { NearAnalysis, NearLeman } from '../../model/analysis.ts';
import { analysisNear, lemanNear, readIndex } from '../../model/analysis.ts';
import type { Bulletin as BulletinText } from '../../model/bulletin.ts';
import { buildBulletin } from '../../model/bulletin.ts';
import { inInland } from '../../model/contacts.ts';
import { fetchOf } from '../../model/fetchWaves.ts';
import type { Thresholds } from '../../model/goNoGo.ts';
import type { Gradient, LemanAir } from '../../model/zoneBulletin.ts';
import { onLeman, zoneKindOf } from '../../model/zoneBulletin.ts';

/** What was read for the bulletin. */
interface Read {
  data: BriefingData | null;
  /** Read now; false: the packet kept on the device. */
  live: boolean;
  gradient: Gradient | null;
  fetchKm: ((from: number) => number | null) | null;
  /** The newest analysis near the point (large scales), or null. */
  analysis: NearAnalysis | null;
  /** On the Léman, the lake, the slope and the Jura, or null. */
  leman: LemanAir | null;
  /** On the Léman, the newest analysis of the lake (lot 2), or null. */
  lemanAnalysis: NearLeman | null;
}

/**
 * The lit and coming warnings of MeteoSwiss on the lake of the point.
 * @param warnings - All warnings read.
 * @param point - The point.
 * @returns Those of its lake.
 */
function lakeAlertsAt(
  warnings: readonly LakeWarning[],
  point: ScalePoint,
): LakeWarning[] {
  if (onLeman(point)) return warningsNear(warnings, point);
  return warnings.filter((warning) => {
    const spot = lakeSpot(warning.name);
    return (
      spot != null && distKm(spot.lat, spot.lon, point.lat, point.lon) < 25
    );
  });
}

/**
 * Read the forecast of the point (the same as the go / no-go, kept 30
 * minutes), the pressures of the regional winds and, on a lake, the shores
 * for the chop; offline, the packet kept on the device.
 * @param point - The point.
 * @param lake - On a lake.
 * @returns What was read, or 'reading'.
 */
function useRead(point: ScalePoint, lake: boolean): Read | 'reading' {
  const kind = zoneKindOf(point, lake);
  const [read, setRead] = useState<Read | 'reading'>('reading');
  useEffect(() => {
    let closed = false;
    if (kind === 'lac' && lakeWarnState.peek().at === 0) {
      void readLakeWarnings();
    }
    void Promise.all([
      readBriefing(point, lake).catch(() => null),
      readGradient(kind),
      lake ? shoreGrid().catch(() => null) : Promise.resolve(null),
      readIndex(import.meta.env.BASE_URL),
      kind === 'lac' && onLeman(point)
        ? readLemanAir(point)
        : Promise.resolve(null),
    ]).then(([data, gradient, grid, index, leman]) => {
      if (closed) return;
      const analysis = index ? analysisNear(index, point.lat, point.lon) : null;
      const lemanAnalysis =
        index && kind === 'lac' && onLeman(point)
          ? lemanNear(index, Date.now())
          : null;
      const fetchKm = grid
        ? (from: number) =>
            fetchOf(
              (lat, lon) => farFromShore(grid, lat, lon),
              point.lat,
              point.lon,
              from,
            )?.km ?? null
        : null;
      if (data) {
        // H6: the analysis of the layers kept for the next time off the network.
        if (analysis) void keepAnalysis(analysis.version.path);
        setRead({
          data,
          live: true,
          gradient,
          fetchKm,
          analysis,
          leman,
          lemanAnalysis,
        });
        return;
      }
      const kept = keptPackets();
      const packet = kept.full ?? kept.light;
      const near =
        packet && distKm(packet.lat, packet.lon, point.lat, point.lon) < 30
          ? packet
          : null;
      setRead({
        data: near,
        live: false,
        gradient,
        fetchKm,
        analysis,
        leman,
        lemanAnalysis,
      });
    });
    return () => {
      closed = true;
    };
  }, [point, lake, kind]);
  return read;
}

/** The bulletin of the zone, and what it was made from. */
export interface ZoneBulletin {
  point: ScalePoint;
  lake: boolean;
  kind: ReturnType<typeof zoneKindOf>;
  read: Read | 'reading';
  data: BriefingData | null;
  bulletin: BulletinText | null;
  boat: ReturnType<typeof forecastBoat>['boat'];
  why: ReturnType<typeof forecastBoat>['why'];
  /** The thresholds of that boat. */
  limits: Thresholds;
  now: number;
}

/**
 * Read and write the bulletin of the zone: the place of the zone chosen in
 * Paramétrages (sea or lake), else the GPS, with the thresholds of the boat
 * of rule B5. The bulletin and its layers « pourquoi » read it the same way
 * (the forecast is kept 30 minutes).
 * @returns The bulletin and what it was made from.
 */
export function useZoneBulletin(): ZoneBulletin {
  const [point] = useState<ScalePoint>(() => scalePoint(null));
  const lake = point.kind === 'zone-lake' || inInland(point);
  const kind = zoneKindOf(point, lake);
  const read = useRead(point, lake);
  // The hour of the bulletin: when the screen opened.
  const [now] = useState(() => Date.now());
  // The boats and the cruise are read through signals: a change redraws.
  const { boat, why } = forecastBoat(point, kind);
  const { warnings, trouble } = lakeWarnState.value;
  const data = read === 'reading' ? null : read.data;
  const limits = limitsOf(boat, boatSettings(boat), kind);
  const bulletin: BulletinText | null = data
    ? buildBulletin({
        kind,
        lat: point.lat,
        lon: point.lon,
        data,
        hours: hoursOf(data, keptMeasure()),
        limits,
        course: plannedCourse(),
        now,
        gradient: read === 'reading' ? null : read.gradient,
        lakeAlerts: trouble ? null : lakeAlertsAt(warnings, point),
        fetchKm: read === 'reading' ? null : read.fetchKm,
        analysis: read === 'reading' ? null : read.analysis,
        leman: read === 'reading' ? null : read.leman,
        lemanAnalysis: read === 'reading' ? null : read.lemanAnalysis,
      })
    : null;
  return { point, lake, kind, read, data, bulletin, boat, why, limits, now };
}
