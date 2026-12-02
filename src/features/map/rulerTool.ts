import { signal } from '@preact/signals-react';
import type {
  Control,
  LatLng,
  Map as LeafletMap,
  Marker,
  Polyline,
} from 'leaflet';

import { buzz } from '../../lib/dom.ts';
import type { LatLon } from '../../lib/geo.ts';
import { bearing, destination, distNM } from '../../lib/geo.ts';
import { state, toast } from '../../state/index.ts';

import { escapeHtml } from './escapeHtml.ts';
import { leaflet } from './leaflet.ts';
import { openRulerEditor } from './rulerEditor.ts';
import { shareRulerImage, shareRulerPdf } from './rulerShare.tsx';
import { rulerText, segmentsSummary, totalText } from './rulerText.ts';
import { tracker } from './trackerState.ts';

/** How often a point stuck to the boat looks where the boat is. */
const FOLLOW_MS = 1000;

/** A point dropped this close to the boat (screen pixels) sticks to it. */
const SNAP_PX = 40;

/** The dividers are laid on a map, for the button of the tablet column. */
export const rulerOn = signal(false);

/** Turns about the arrow of the dividers laid, if any. */
let flipLaid: (() => void) | null = null;

/** Several segments, or back to two points, on the dividers laid, if any. */
let segmentsLaid: (() => void) | null = null;

/**
 * The dividers laid measure several segments, or come back to two points:
 * the long press of the compass button (Corban 2/12/2026).
 * @returns Whether dividers were laid.
 */
export function toggleRulerSegments(): boolean {
  if (!segmentsLaid) return false;
  segmentsLaid();
  return true;
}

/**
 * The arrow of the dividers laid goes to the other point.
 * @returns Whether dividers were laid to turn.
 */
export function flipRuler(): boolean {
  if (!flipLaid) return false;
  buzz();
  flipLaid();
  return true;
}

/** The dividers of each map, laid from the boat to a point. */
const toPoint = new WeakMap<LeafletMap, (to: LatLng) => void>();

/**
 * The dividers laid from the boat (stuck to it) to a point, the arrow on the
 * point: the course and the distance to go there.
 * @param map - The map.
 * @param to - The point.
 */
export function rulerToPoint(map: LeafletMap, to: LatLng): void {
  toPoint.get(map)?.(to);
}

/** The drawing of the dividers. */
export const DIVIDERS_ICON =
  '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 .9v1.2" stroke-width="1.6"/><circle cx="12" cy="4.4" r="2.2" stroke-width="1.6"/><path d="M10.9 6.4 5.9 19.8M13.1 6.4l5 13.4" stroke-width="2"/><path d="M5.9 19.8 5.3 22.8" stroke-width="1.1"/><path d="m18.1 19.8.7 2.6" stroke="#e6007e" stroke-width="1.8"/><path d="M7.9 14.6q4.1 1.9 8.2 0" stroke-width="1.3"/></svg>';

interface End {
  marker: Marker;
  /** Stuck to the boat: follows it until moved by hand. */
  onBoat: boolean;
}

function boatLatLng(): LatLng | null {
  const me = tracker.current?.me?.getLatLng();
  if (me) return me;
  const fix = state.view.lastFix.peek();
  return fix ? leaflet().latLng(fix.lat, fix.lon) : null;
}

const ARROW =
  '<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true"><path d="M17 2 29 30 17 23 5 30z"/></svg>';

function endIcon(onBoat: boolean, arrow: number | null) {
  const classes = ['ruler-end'];
  if (onBoat) classes.push('on-boat');
  if (arrow !== null) classes.push('ruler-arrow');
  return leaflet().divIcon({
    className: classes.join(' '),
    html:
      arrow === null
        ? ''
        : `<span style="transform: rotate(${Math.round(arrow)}deg)">${ARROW}</span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

/**
 * A finger held this long on the label: the measure in several segments
 * (the same as the long press of the buttons, `useLongPress`).
 */
const LONG_MS = 550;

/**
 * A finger that moves this far (pixels) pans the map: no long press (the
 * same as the buttons).
 */
const MOVE_PX = 10;

/**
 * The small sign, in the top right corner of the label, of what its long
 * press does (docs/STYLE.md, rule G1, Corban 2/12/2026): a broken line, the
 * measure in several segments, or one straight segment, back to two points.
 * @param multi - The label measures several segments now.
 * @returns The sign, HTML.
 */
export function rulerLongSign(multi: boolean): string {
  const dots = multi
    ? [
        [2, 15],
        [16, 3],
      ]
    : [
        [2, 15],
        [6.5, 7],
        [11, 12],
        [16, 3],
      ];
  const path = dots.map(([x, y], rank) => `${rank ? 'L' : 'M'}${x} ${y}`);
  const circles = dots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7"/>`);
  return `<i class="lp-mark ruler-lp" data-ruler-sign="${multi ? 'two' : 'multi'}" aria-hidden="true"><svg viewBox="0 0 18 18" fill="currentColor"><path d="${path.join(' ')}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>${circles.join('')}</svg></i>`;
}

/**
 * Where the label goes: the middle of the part of the line seen on the
 * screen (the whole line when it is all seen).
 * @param points - The line, screen pixels.
 * @param width - Width of the map, pixels.
 * @param height - Height of the map, pixels.
 * @returns The point, or `null` when no part is seen.
 */
export function seenMiddle(
  points: ReadonlyArray<{ x: number; y: number }>,
  width: number,
  height: number,
): { x: number; y: number } | null {
  const pieces: Array<[{ x: number; y: number }, { x: number; y: number }]> =
    [];
  for (let rank = 1; rank < points.length; rank++) {
    const piece = clip(
      points[rank - 1] as { x: number; y: number },
      points[rank] as { x: number; y: number },
      width,
      height,
    );
    if (piece) pieces.push(piece);
  }
  let total = 0;
  for (const [a, b] of pieces) total += Math.hypot(b.x - a.x, b.y - a.y);
  if (pieces.length === 0) return null;
  let left = total / 2;
  for (const [a, b] of pieces) {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= length || length === 0) {
      const share = length === 0 ? 0 : left / length;
      return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
    }
    left -= length;
  }
  const last = pieces.at(-1) as [
    { x: number; y: number },
    { x: number; y: number },
  ];
  return last[1];
}

/** A segment cut to the screen (Liang–Barsky), `null` when outside. */
function clip(
  a: { x: number; y: number },
  b: { x: number; y: number },
  width: number,
  height: number,
): [{ x: number; y: number }, { x: number; y: number }] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let low = 0;
  let high = 1;
  const sides: Array<[number, number]> = [
    [-dx, a.x],
    [dx, width - a.x],
    [-dy, a.y],
    [dy, height - a.y],
  ];
  for (const [p, q] of sides) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) low = Math.max(low, r);
    else high = Math.min(high, r);
    if (low > high) return null;
  }
  return [
    { x: a.x + dx * low, y: a.y + dy * low },
    { x: a.x + dx * high, y: a.y + dy * high },
  ];
}

/**
 * The text of a measure in several segments: each one, then the total and
 * the course from the first point to the last.
 * @param points - The points, in order.
 * @returns The lines.
 */
export function multiText(points: readonly LatLon[]): string[] {
  const lines: string[] = [];
  for (let rank = 1; rank < points.length; rank++) {
    const a = points[rank - 1] as LatLon;
    const b = points[rank] as LatLon;
    lines.push(`${rank}. ${rulerText(a, b)}`);
  }
  if (points.length > 0) {
    lines.push(`${totalText(points)} du départ à l’arrivée`);
  }
  return lines;
}

/** The dividers measure several segments (a tap on the map adds a point). */
export const rulerMulti = signal(false);

/**
 * Dividers on a map: a button shows two points joined by a line; each point
 * moves with one finger. The point touched last is an arrow, and the label
 * gives the distance and the course from the other point towards it. A point
 * dropped near the boat sticks to it and follows it; while a track is
 * recorded, the dividers start on the boat. A second short tap on the
 * button, its long press, a long press on the label (its small sign says
 * so) or its box measure several segments: each tap on the map adds a
 * point; each segment carries its distance and course, the last point the
 * total, and a thin bar at the bottom unfolds the list and the shares, so
 * that nothing big covers the points being laid (Corban 2/12/2026).
 * @param map - Leaflet map.
 */
export function addRulerControl(map: LeafletMap): void {
  const L = leaflet();
  let ends: End[] | null = null;
  /** Rank of the arrow, the point the course leads to (two points). */
  let target = 1;
  let multi = false;
  let line: Polyline | null = null;
  let label: Marker | null = null;
  let stopFollow: (() => void) | null = null;
  /** Several segments: the label of each one, and the total at the end. */
  const segments: Array<{ marker: Marker; text: string }> = [];
  let total: { marker: Marker; text: string } | null = null;
  /** Several segments: the thin bar at the bottom, and whether unfolded. */
  let bar: HTMLElement | null = null;
  let barOpen = false;

  /** The points in the order of the course, the arrow last. */
  const ordered = (): End[] => {
    if (!ends) return [];
    if (multi || ends.length !== 2) return ends;
    return target === 1 ? ends : [ends[1] as End, ends[0] as End];
  };

  /** The label at the middle of the part of the line seen. */
  const placeLabel = () => {
    if (!label) return;
    const points = ordered().map((end) =>
      map.latLngToContainerPoint(end.marker.getLatLng()),
    );
    const size = map.getSize();
    const middle = seenMiddle(points, size.x, size.y);
    if (middle) {
      label.setLatLng(map.containerPointToLatLng([middle.x, middle.y]));
    }
  };

  const redraw = () => {
    if (!ends || !line || !label) return;
    const order = ordered();
    const at = order.map((end) => end.marker.getLatLng());
    if (at.length < 2) return;
    line.setLatLngs(at);
    const places = at.map((point) => ({ lat: point.lat, lon: point.lng }));
    const text = multi
      ? multiText(places)
          .map((one) => escapeHtml(one))
          .join('<br>')
      : rulerText(places[0] as LatLon, places[1] as LatLon);
    const html = `${text}${rulerLongSign(multi)}`;
    const element = label.getElement();
    const span = element?.querySelector('span');
    if (element && span) {
      // In place: the finger held on the label keeps its target, so that its
      // lift still reaches the page; otherwise Leaflet, after a long tap on
      // the iPad, swallows the next tap on the map.
      element.classList.toggle('ruler-multi', multi);
      if (span.innerHTML !== html) span.innerHTML = html;
    } else {
      label.setIcon(
        L.divIcon({
          className: multi ? 'ruler-label ruler-multi' : 'ruler-label',
          html: `<span>${html}</span>`,
          iconSize: [0, 0],
        }),
      );
    }
    bindLabel();
    placeLabel();
    drawSegments(places);
    drawBar(places);
    const a = map.latLngToContainerPoint(at.at(-2) as LatLng);
    const b = map.latLngToContainerPoint(at.at(-1) as LatLng);
    const screenAngle = (Math.atan2(b.x - a.x, a.y - b.y) * 180) / Math.PI;
    const arrow = order.at(-1);
    for (const [rank, end] of ends.entries()) {
      end.marker.setIcon(
        endIcon(end.onBoat, end === arrow ? screenAngle : null),
      );
      bindDrag(end, rank);
    }
  };

  /** A small text on the map that never catches a finger. */
  const tagAt = (
    at: LatLng,
    text: string,
    kind: string,
    shown: { marker: Marker; text: string } | undefined,
  ): { marker: Marker; text: string } => {
    const marker =
      shown?.marker ??
      L.marker(at, {
        interactive: false,
        keyboard: false,
        zIndexOffset: 1900,
      }).addTo(map);
    marker.setLatLng(at);
    if (shown?.text !== text) {
      marker.setIcon(
        L.divIcon({
          className: kind,
          html: `<span>${escapeHtml(text)}</span>`,
          iconSize: [0, 0],
        }),
      );
    }
    return { marker, text };
  };

  /** Several segments: each one labelled at its middle, the total at the end. */
  const drawSegments = (places: LatLon[]) => {
    const count = multi ? places.length - 1 : 0;
    while (segments.length > count) segments.pop()?.marker.remove();
    for (let rank = 1; rank <= count; rank++) {
      const a = places[rank - 1] as LatLon;
      const b = places[rank] as LatLon;
      segments[rank - 1] = tagAt(
        L.latLng((a.lat + b.lat) / 2, (a.lon + b.lon) / 2),
        `${count > 1 ? `${rank}. ` : ''}${rulerText(a, b)}`,
        'ruler-seg',
        segments[rank - 1],
      );
    }
    const last = places.at(-1);
    if (count > 1 && last) {
      total = tagAt(
        L.latLng(last.lat, last.lon),
        totalText(places),
        'ruler-seg ruler-total',
        total ?? undefined,
      );
    } else {
      total?.marker.remove();
      total = null;
    }
  };

  /** Several segments: the thin bar at the bottom, folded or unfolded. */
  const drawBar = (places: LatLon[]) => {
    if (!multi) {
      bar?.remove();
      bar = null;
      barOpen = false;
      return;
    }
    if (!bar) bar = makeBar();
    const summary = bar.querySelector('[data-sum]') as HTMLElement;
    const text = segmentsSummary(places);
    if (summary.textContent !== text) summary.textContent = text;
    const list = bar.querySelector('ol') as HTMLElement;
    const html = multiText(places)
      .slice(0, -1)
      .map((one) => `<li>${escapeHtml(one.replace(/^\d+\. /u, ''))}</li>`)
      .join('');
    if (list.innerHTML !== html) list.innerHTML = html;
    bar.classList.toggle('open', barOpen);
    placeBar();
    bar
      .querySelector('.ruler-bar-sum')
      ?.setAttribute('aria-expanded', String(barOpen));
  };

  /**
   * The bar stands above the strip of the instruments when it is up, so as
   * never to hide the speed or the depth.
   */
  const placeBar = () => {
    if (!bar) return;
    const box = map.getContainer().getBoundingClientRect();
    const dash = document.querySelector('.trk-dash')?.getBoundingClientRect();
    const up =
      dash && dash.height > 0 && dash.top < box.bottom && dash.bottom > box.top;
    bar.style.bottom = up ? `${Math.round(box.bottom - dash.top + 8)}px` : '';
  };

  const onMove = () => {
    placeLabel();
    placeBar();
  };

  /** The places of the points, in order. */
  const shownPlaces = (): LatLon[] =>
    ordered().map((end) => {
      const at = end.marker.getLatLng();
      return { lat: at.lat, lon: at.lng };
    });

  const makeBar = (): HTMLElement => {
    const made = L.DomUtil.create('div', 'ruler-bar', map.getContainer());
    made.innerHTML = `
      <button type="button" class="ruler-bar-sum" aria-expanded="false">
        <span data-sum></span><span class="ruler-bar-fold" aria-hidden="true">▴</span>
      </button>
      <div class="ruler-bar-more">
        <ol></ol>
        <button type="button" class="btn" data-two>Revenir à deux points</button>
        <button type="button" class="btn" data-image>📤 Partager le plan</button>
        <button type="button" class="btn" data-pdf>📤 Partager en PDF</button>
      </div>`;
    // Its touches stay in the bar: no point added, no map moved.
    L.DomEvent.disableClickPropagation(made);
    L.DomEvent.disableScrollPropagation(made);
    made.querySelector('.ruler-bar-sum')?.addEventListener('click', () => {
      buzz();
      barOpen = !barOpen;
      redraw();
    });
    made.querySelector('[data-two]')?.addEventListener('click', () => {
      toggleMulti();
    });
    made.querySelector('[data-image]')?.addEventListener('click', () => {
      buzz();
      void shareRulerImage(shownPlaces());
    });
    made.querySelector('[data-pdf]')?.addEventListener('click', () => {
      buzz();
      const places = shownPlaces();
      void shareRulerPdf(places, multiText(places));
    });
    return made;
  };

  /** A finger held on the label: one measure in several segments, or back. */
  const bindLabel = () => {
    const element = label?.getElement();
    if (!element || element.dataset.ruler === '1') return;
    element.dataset.ruler = '1';
    let timer: ReturnType<typeof setTimeout> | undefined;
    let downX = 0;
    let downY = 0;
    const cancel = () => clearTimeout(timer);
    /** Once per press, whichever comes first: the timer or the system. */
    const fire = () => {
      cancel();
      if (longDone) return;
      longDone = true;
      toggleMulti();
    };
    element.addEventListener('pointerdown', (event) => {
      cancel();
      longDone = false;
      downX = event.clientX;
      downY = event.clientY;
      timer = setTimeout(fire, LONG_MS);
    });
    // The long press of the system (tablet, phone, pen) comes as a context
    // menu, often before the timer and then cancelling the finger: it
    // measures several segments too, and no menu opens.
    element.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      event.stopPropagation();
      fire();
    });
    // A finger that slides pans the map: it is not a long press.
    element.addEventListener('pointermove', (event) => {
      if (Math.hypot(event.clientX - downX, event.clientY - downY) > MOVE_PX) {
        cancel();
      }
    });
    element.addEventListener('pointerup', cancel);
    element.addEventListener('pointercancel', cancel);
    element.addEventListener('pointerleave', cancel);
  };

  /** The finger now lifted made a long press: its click is not a tap. */
  let longDone = false;

  const toggleMulti = () => {
    if (!ends) return;
    buzz();
    if (multi) {
      // Back to two points: the first and the last.
      const order = ordered();
      for (const end of order.slice(1, -1)) end.marker.remove();
      ends = [order[0] as End, order.at(-1) as End];
      target = 1;
      multi = false;
      rulerMulti.value = false;
      toast('Compas : deux points');
    } else {
      ends = ordered();
      multi = true;
      rulerMulti.value = true;
      toast('Plusieurs segments : touchez la carte pour ajouter un point');
    }
    redraw();
  };

  /** A tap on the map, measuring several segments: one more point. */
  const addPoint = (event: { latlng: LatLng }) => {
    if (!multi || !ends) return;
    buzz();
    ends.push(makeEnd(event.latlng, false));
    redraw();
  };

  /** A finger on a point moves it; the map stays still meanwhile. */
  const bindDrag = (end: End, rank: number) => {
    const element = end.marker.getElement();
    if (!element || element.dataset.ruler === '1') return;
    element.dataset.ruler = '1';
    element.style.touchAction = 'none';
    element.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      element.setPointerCapture(event.pointerId);
      map.dragging.disable();
      end.onBoat = false;
      if (!multi) target = rank;
      const box = map.getContainer().getBoundingClientRect();
      const move = (next: PointerEvent) => {
        next.preventDefault();
        end.marker.setLatLng(
          map.containerPointToLatLng(
            L.point(next.clientX - box.left, next.clientY - box.top),
          ),
        );
        redraw();
      };
      const up = () => {
        element.removeEventListener('pointermove', move);
        element.removeEventListener('pointerup', up);
        element.removeEventListener('pointercancel', up);
        map.dragging.enable();
        const boat = boatLatLng();
        if (boat) {
          const gap = map
            .latLngToContainerPoint(boat)
            .distanceTo(map.latLngToContainerPoint(end.marker.getLatLng()));
          if (gap <= SNAP_PX) {
            end.marker.setLatLng(boat);
            end.onBoat = true;
            buzz();
          }
        }
        redraw();
      };
      element.addEventListener('pointermove', move);
      element.addEventListener('pointerup', up);
      element.addEventListener('pointercancel', up);
      redraw();
    });
  };

  const makeEnd = (at: LatLng, onBoat: boolean): End => {
    const marker = L.marker(at, {
      icon: endIcon(onBoat, null),
      zIndexOffset: 2000,
      bubblingMouseEvents: false,
    }).addTo(map);
    return { marker, onBoat };
  };

  /** The last segment as the course reads: from the point before to the arrow. */
  const course = () => {
    const order = ordered();
    const from = order.at(-2)?.marker.getLatLng();
    const arrow = order.at(-1);
    const to = arrow?.marker.getLatLng();
    if (!from || !to || !arrow) return null;
    return {
      from,
      arrow,
      start: { lat: from.lat, lon: from.lng },
      end: { lat: to.lat, lon: to.lng },
    };
  };

  /** A touch on the label: type the course and the distance of the arrow. */
  const editCourse = () => {
    if (longDone) {
      longDone = false;
      return;
    }
    const shown = course();
    if (!shown) return;
    buzz();
    openRulerEditor(
      Math.round(bearing(shown.start, shown.end)) % 360,
      distNM(shown.start, shown.end),
      (chosen, nm) => {
        const now = course();
        if (!now) return;
        const reached = destination(now.start, chosen, nm);
        now.arrow.marker.setLatLng(L.latLng(reached.lat, reached.lon));
        now.arrow.onBoat = false;
        redraw();
        if (!map.getBounds().contains([reached.lat, reached.lon])) {
          map.fitBounds(
            L.latLngBounds([now.from, [reached.lat, reached.lon]]),
            { padding: [60, 60] },
          );
        }
      },
      () => flipLaid?.(),
      { multi, onMulti: toggleMulti },
      () => {
        void shareRulerImage(shownPlaces());
      },
    );
  };

  let button: HTMLElement | null = null;
  const show = (to?: LatLng) => {
    rulerOn.value = true;
    button?.classList.add('on');
    flipLaid = () => {
      if (multi && ends) ends.reverse();
      else target = 1 - target;
      redraw();
    };
    segmentsLaid = toggleMulti;
    const boat = boatLatLng();
    // While a track is recorded, from the boat (Corban 29/11); towards a
    // point, from the boat wherever it is; otherwise from the boat when it
    // is on screen.
    const recording = state.view.tracking.peek();
    const boatSeen =
      boat !== null &&
      (to !== undefined || recording || map.getBounds().contains(boat));
    if (
      boat &&
      recording &&
      to === undefined &&
      !map.getBounds().contains(boat)
    ) {
      map.panTo(boat, { animate: false });
    }
    const first = boatSeen ? boat : map.getCenter();
    const size = map.getSize();
    const second =
      to ??
      map.containerPointToLatLng(
        map.latLngToContainerPoint(first).add([size.x * 0.22, -size.y * 0.18]),
      );
    line = L.polyline([first, second], {
      color: '#e6007e',
      weight: 3,
      dashArray: '8 6',
      interactive: false,
    }).addTo(map);
    label = L.marker(first, {
      keyboard: false,
      zIndexOffset: 2100,
      bubblingMouseEvents: false,
    }).addTo(map);
    label.on('click', () => editCourse());
    target = 1;
    multi = false;
    ends = [makeEnd(first, boatSeen), makeEnd(second, false)];
    redraw();
    map.on('rotate zoomend', redraw);
    map.on('move', onMove);
    map.on('click', addPoint);
    // The boat marker moves with every GPS position, recorded or not.
    const timer = setInterval(() => {
      const here = boatLatLng();
      if (!ends || !here) return;
      let moved = false;
      for (const end of ends) {
        if (end.onBoat && !end.marker.getLatLng().equals(here)) {
          end.marker.setLatLng(here);
          moved = true;
        }
      }
      if (moved) redraw();
    }, FOLLOW_MS);
    stopFollow = () => clearInterval(timer);
  };

  const hide = () => {
    button?.classList.remove('on');
    if (ends) {
      rulerOn.value = false;
      flipLaid = null;
      segmentsLaid = null;
    }
    stopFollow?.();
    stopFollow = null;
    map.off('rotate zoomend', redraw);
    map.off('move', onMove);
    map.off('click', addPoint);
    for (const end of ends ?? []) end.marker.remove();
    line?.remove();
    label?.remove();
    for (const one of segments.splice(0)) one.marker.remove();
    total?.marker.remove();
    total = null;
    bar?.remove();
    bar = null;
    barOpen = false;
    ends = null;
    line = null;
    label = null;
    multi = false;
    rulerMulti.value = false;
  };

  const control = new L.Control({ position: 'topleft' }) as Control;
  control.onAdd = () => {
    const created = L.DomUtil.create('a', 'leaflet-bar map-full-btn ruler-btn');
    button = created;
    created.href = '#';
    created.setAttribute('role', 'button');
    created.title =
      'Compas : distance et cap · touchez encore : plusieurs segments · encore : fermer';
    created.innerHTML = DIVIDERS_ICON;
    // One touch lays the dividers, the second measures several segments,
    // the third takes them away (Corban 2/12/2026).
    L.DomEvent.on(created, 'click', (event) => {
      L.DomEvent.stop(event);
      if (!ends) {
        buzz();
        show();
      } else if (multi) {
        buzz();
        hide();
      } else {
        toggleMulti();
      }
    });
    L.DomEvent.disableClickPropagation(created);
    return created;
  };
  map.addControl(control);
  toPoint.set(map, (to) => {
    hide();
    show(to);
    const shown = ends?.map((end) => end.marker.getLatLng()) ?? [];
    if (!shown.every((at) => map.getBounds().contains(at))) {
      map.fitBounds(L.latLngBounds(shown), { padding: [60, 60] });
    }
  });
  map.on('unload', hide);
}
