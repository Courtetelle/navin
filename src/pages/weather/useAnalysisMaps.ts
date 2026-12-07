/*
 * The maps of the analysis near the point of the bulletin (recadrage des
 * bulletins, lot 3c), and what NavIn puts on them (rule G3, Corban 3/12 and
 * 4/12/2026): the place of the zone consulted, with its name (the maps carry
 * the place of their analysis already), and the boat with the sign of the
 * chart as soon as a track is recording or the GPS is on the water.
 */

import { useEffect, useState } from 'react';

import type { ScalePoint } from '../../features/onwater/pointSea.ts';
import { landTest } from '../../features/onwater/shoreFar.ts';
import type { AnalysisMaps } from '../../model/analysisMaps.ts';
import { readMaps } from '../../model/analysisMaps.ts';
import { view } from '../../state/view.ts';

/** The large scales of an analysis older than this are not read any more. */
export const STALE_MS = 24 * 3_600_000;

/**
 * The maps of a version of the analysis.
 * @param dir - Its folder, or null.
 * @returns The maps, null without them, or 'reading'.
 */
export function useMaps(dir: string | null): AnalysisMaps | null | 'reading' {
  const [maps, setMaps] = useState<{
    dir: string | null;
    maps: AnalysisMaps | null;
  } | null>(null);
  useEffect(() => {
    if (!dir) return;
    let closed = false;
    void readMaps(dir).then((found) => {
      if (!closed) setMaps({ dir, maps: found });
    });
    return () => {
      closed = true;
    };
  }, [dir]);
  if (!dir) return null;
  return maps?.dir === dir ? maps.maps : 'reading';
}

/** A sign NavIn puts on a map. */
export interface MapMark {
  kind: 'place' | 'boat';
  lat: number;
  lon: number;
  /** The name of the place; empty for the boat. */
  name: string;
  /** Course of the boat over ground, degrees, or null. */
  course: number | null;
}

/** A position of the GPS older than this does not show the boat. */
const FRESH_MS = 10 * 60_000;
/** The place of the zone is on the map already nearer than this to the place of the analysis. */
const SAME_KM = 10;

/**
 * The position of the boat and its course: while a track records, the last
 * one; else a position of the GPS of less than 10 minutes.
 * @param now - Epoch ms.
 * @param tracking - A track is recording.
 * @returns It, or null.
 */
function boatNow(
  now: number,
  tracking: boolean,
): { lat: number; lon: number; course: number | null } | null {
  const live = view.myPos.value;
  if (live && (tracking || now - live.t <= FRESH_MS)) {
    return { lat: live.lat, lon: live.lon, course: live.cog };
  }
  const fix = view.lastFix.value;
  if (!fix) return null;
  const at = typeof fix.at === 'string' ? Date.parse(fix.at) : Number.NaN;
  return tracking || (Number.isFinite(at) && now - at <= FRESH_MS)
    ? { lat: fix.lat, lon: fix.lon, course: null }
    : null;
}

/**
 * The signs of NavIn on the maps of an analysis.
 * @param point - The point of the bulletin (the zone consulted).
 * @param analysisKm - How far the place of the analysis is from it, km.
 * @returns The place (when the maps do not show it already), then the boat.
 */
export function useMapMarks(point: ScalePoint, analysisKm: number): MapMark[] {
  const [now] = useState(() => Date.now());
  const tracking = view.tracking.value;
  const boat = boatNow(now, tracking);
  const [onWater, setOnWater] = useState<boolean | null>(null);
  const lat = boat?.lat;
  const lon = boat?.lon;
  useEffect(() => {
    if (lat === undefined || lon === undefined) return;
    let closed = false;
    void landTest().then((onLand) => {
      if (!closed) setOnWater(!onLand(lat, lon));
    });
    return () => {
      closed = true;
    };
  }, [lat, lon]);
  const showBoat = boat !== null && (tracking || onWater === true);
  const marks: MapMark[] = [];
  const known = analysisKm < SAME_KM;
  // Following the GPS, the point is the boat.
  if (!known && !(point.kind === 'gps' && showBoat)) {
    marks.push({
      kind: 'place',
      lat: point.lat,
      lon: point.lon,
      name: point.name,
      course: null,
    });
  }
  if (showBoat) {
    marks.push({
      kind: 'boat',
      lat: boat.lat,
      lon: boat.lon,
      name: '',
      course: boat.course,
    });
  }
  return marks;
}
