import type { MapOptions } from 'leaflet';

import { addLemanVector } from '../../features/map/addLemanVector.ts';
import { keepBandsStill } from '../../features/map/bandsStill.ts';
import { keepBoatCentred } from '../../features/map/boatFollow.ts';
import type { LatLngPair } from '../../features/map/constants.ts';
import {
  OSM_TILES,
  SEAMARK_TILES,
  SWISS_BOUNDS,
  SWISS_TILES,
  inSwissArea,
} from '../../features/map/constants.ts';
import { nmeaPosFresh } from '../../features/map/external.ts';
import { lakeCenter, lakeZoom } from '../../features/map/lakeCenter.ts';
import { followLayerPrefs } from '../../features/map/layerPrefs.ts';
import { createMap, leaflet } from '../../features/map/leaflet.ts';
import { addFullscreenControl } from '../../features/map/mapControls.ts';
import { whileMapLive } from '../../features/map/mapExtras.ts';
import { setShownMap } from '../../features/map/mapFull.ts';
import {
  TURNING_MAP_OPTIONS,
  startOrientation,
} from '../../features/map/mapOrientation.ts';
import { setMapWatch } from '../../features/map/mapWatch.ts';
import {
  BACKGROUND_Z,
  addOfflineMaps,
} from '../../features/map/offlineMapLayer.ts';
import { pendingMapArea } from '../../features/map/pendingArea.ts';
import { showPendingPlace } from '../../features/map/placeTarget.ts';
import { recenterAfterDrag } from '../../features/map/recenterAfterDrag.ts';
import {
  SWISS_BOX,
  addRegional,
  boxesMeet,
} from '../../features/map/regionalLayers.ts';
import { addRouteControl } from '../../features/map/routeEditor.ts';
import { addSolidRoute } from '../../features/map/routeSolid.ts';
import { addRulerControl } from '../../features/map/rulerTool.ts';
import { SEA_ZOOM, seaCenter } from '../../features/map/seaCenter.ts';
import { smoothLine } from '../../features/map/smoothLine.ts';
import { keepTilesFilled } from '../../features/map/tileFallback.ts';
import {
  drawTrace,
  takePendingTrace,
} from '../../features/map/traceActions.ts';
import { simLakeMode, simSeaMode } from '../../features/map/trackerRecenter.ts';
import type { TrackerHandle } from '../../features/map/trackerState.ts';
import {
  currentTrackLine,
  setFollow,
  trkDrawPins,
  trkFix,
} from '../../features/map/trackerState.ts';
import { isLake, state } from '../../state/index.ts';
import { LIVE_FOCUS_ZOOM, liveFocusPlace } from '../meteo/liveDetail.ts';

const KNOTS_PER_METRE_SECOND = 1.943_844;

/**
 * Create the map of the tracker (legacy `VIEWS.tracker`, map.js:534-570).
 * @param box - The `#trkMap` element.
 * @param handle - Tracker handle of the screen.
 */
export function buildTrackerMap(box: HTMLElement, handle: TrackerHandle): void {
  const L = leaflet();
  const map = createMap(box, {
    ...TURNING_MAP_OPTIONS,
    zoomControl: true,
    tap: true,
  } as MapOptions);
  handle.map = map;
  setShownMap(map);
  const tiles = { maxZoom: 19, maxNativeZoom: 18 };
  const osm = L.tileLayer(OSM_TILES, {
    ...tiles,
    zIndex: BACKGROUND_Z,
    subdomains: 'abc',
    crossOrigin: true,
    attribution: '© OpenStreetMap France',
  });
  const seamark = L.tileLayer(SEAMARK_TILES, {
    ...tiles,
    attribution: '© OpenSeaMap',
  });
  const swiss = L.tileLayer(SWISS_TILES, {
    ...tiles,
    zIndex: BACKGROUND_Z,
    crossOrigin: true,
    bounds: SWISS_BOUNDS,
    attribution: '© swisstopo',
  });
  const simulatedSea = simSeaMode();
  const simulatedLake = simLakeMode();
  const fix = state.view.lastFix.value;
  const cruise = state.data.cruise.value;
  let here: LatLngPair | null = fix ? [fix.lat, fix.lon] : null;
  // On a simulated sea, the real position in Switzerland no longer imposes the lake.
  if (simulatedSea && inSwissArea(fix)) here = null;
  // The lake chosen with NavIn opens on its place, not on the boat.
  if (simulatedLake) here = null;
  const inSwissWaters = here ? inSwissArea(fix) : !cruise;
  // The lake chosen with NavIn always has its Swiss layers, whatever the
  // cruise open.
  const useSwiss =
    !simulatedSea && (simulatedLake || (cruise && isLake()) || inSwissWaters);
  osm.addTo(map);
  seamark.addTo(map);
  // Fixed order, not the menu's: background, map files, overlays. The menu
  // stays out of sight: the layers are chosen in « Fonds de cartes ».
  const layers = L.control
    .layers({}, {}, { position: 'topright', autoZIndex: false })
    .addTo(map);
  followLayerPrefs(map, layers);
  layers.addBaseLayer(osm, 'Plan OpenStreetMap');
  layers.addOverlay(seamark, 'Balisage OpenSeaMap');
  // The Swiss map only in the menu over Switzerland.
  addRegional(map, layers, swiss, 'Carte nationale suisse', SWISS_BOX, osm);
  let swissAdded = false;
  handle.addSwiss = () => {
    if (swissAdded) return;
    swissAdded = true;
    void addLemanVector(map, layers, osm);
  };
  if (useSwiss) handle.addSwiss();
  // The map brought over Switzerland by the fingers gets its Swiss layers.
  map.on('moveend', () => {
    const bounds = map.getBounds();
    const view = {
      s: bounds.getSouth(),
      n: bounds.getNorth(),
      w: bounds.getWest(),
      e: bounds.getEast(),
    };
    if (boxesMeet(view, SWISS_BOX)) handle.addSwiss?.();
  });
  keepTilesFilled(map, [osm, swiss]);
  void addOfflineMaps(map, layers);
  addFullscreenControl(map);
  addRulerControl(map);
  addRouteControl(map);
  addSolidRoute(map);
  startOrientation(map);
  keepBoatCentred(map, () =>
    handle.follow && handle.me ? handle.me.getLatLng() : null,
  );
  setFollow(!((simulatedSea || simulatedLake) && !here));
  recenterAfterDrag(map, handle);
  keepBandsStill(map);
  const live = L.polyline([], {
    color: '#d00000',
    weight: 5,
    opacity: 0.9,
    // A tap on the track is a tap on the map: it lays the cross.
    interactive: false,
  }).addTo(map);
  handle.live = live;
  handle.tail = L.polyline([], {
    color: '#d00000',
    weight: 5,
    opacity: 0.9,
    // A tap on the track is a tap on the map: it lays the cross.
    interactive: false,
  }).addTo(map);
  const track = currentTrackLine();
  trkDrawPins();
  if (track.length > 1) {
    live.setLatLngs(smoothLine(track));
    map.fitBounds(live.getBounds(), { padding: [30, 30], maxZoom: 15 });
  } else if (here) {
    map.setView(here, 14);
  } else if (useSwiss) {
    map.setView(lakeCenter(), lakeZoom());
  } else {
    map.setView(seaCenter(), SEA_ZOOM);
  }
  // Back from a LiveMétéo station card: straight on its badge, zoomed in,
  // the map no longer following the boat.
  const focus = liveFocusPlace();
  if (focus) {
    map.setView([focus.lat, focus.lon], LIVE_FOCUS_ZOOM, { animate: false });
    setFollow(false);
  }
  // A warning light of a lake touched in its list: the map on its part of
  // the lake, the whole of it in view.
  const area = pendingMapArea();
  if (area) {
    map.fitBounds(L.latLng(area.lat, area.lon).toBounds(2 * area.km * 1000), {
      padding: [20, 20],
      animate: false,
    });
    setFollow(false);
  }
  showPosition();
  whileMapLive(map, () => map.invalidateSize(), 100);
  showPendingPlace(map);
  const pending = takePendingTrace();
  if (pending) whileMapLive(map, () => drawTrace(pending), 200);
}

// The position shows even when nothing records.
function showPosition(): void {
  const fix = state.view.lastFix.value;
  if (!state.view.tracking.value && navigator.geolocation) {
    setMapWatch(
      navigator.geolocation.watchPosition(
        ({ coords }) => {
          if (nmeaPosFresh()) return;
          trkFix({
            lat: coords.latitude,
            lon: coords.longitude,
            acc: coords.accuracy,
            sog:
              coords.speed !== null && coords.speed >= 0
                ? coords.speed * KNOTS_PER_METRE_SECOND
                : null,
            cog: coords.heading,
          });
        },
        () => undefined,
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 30_000 },
      ),
    );
  } else if (fix) {
    trkFix({ lat: fix.lat, lon: fix.lon });
  }
}
