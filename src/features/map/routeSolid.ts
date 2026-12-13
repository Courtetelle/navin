import { computed, effect } from '@preact/signals-react';
import type { Map as LeafletMap, Marker, Polyline } from 'leaflet';

import { buzz } from '../../lib/dom.ts';
import { fr } from '../../lib/format.ts';
import type { NavRoute } from '../../model/routes.ts';
import { midpoint, pointName, routeLegs } from '../../model/routes.ts';
import { state } from '../../state/index.ts';

import { escapeHtml } from './escapeHtml.ts';
import { leaflet } from './leaflet.ts';
import { editRoute, routeSummary, routingOf } from './routeEditor.ts';
import { routeEditing, shownRouteId } from './routeMode.ts';

/** A leg this long on screen (pixels) shows its course and distance. */
const LABEL_PX = 110;

/**
 * The route shown solid on the map, while no route is drawn: the one of
 * ✓ Terminer, if it is still there with two points at least.
 */
export const solidRoute = computed<NavRoute | null>(() => {
  const id = shownRouteId.value;
  if (!id || routeEditing.value) return null;
  const found = state.data.routes.value.find((route) => route.id === id);
  return found && found.points.length > 1 ? found : null;
});

/**
 * The text of each leg, for the list of the bar.
 * @param route - The route.
 * @returns « P1 → P2 · 045° · 12,3 NM », one per leg.
 */
export function legLines(route: Pick<NavRoute, 'points'>): string[] {
  return routeLegs(route.points).map((leg, index) => {
    const from = pointName(route.points, index);
    const to = pointName(route.points, index + 1);
    const course = String(leg.course).padStart(3, '0');
    return `${from} → ${to} · ${course}° · ${fr(leg.nm, leg.nm < 10 ? 2 : 1)} NM`;
  });
}

/**
 * The route left solid on the map by ✓ Terminer (Corban 13/12/2026): its
 * line, its numbered points and the course and distance of its legs, which
 * let the finger through; under it a thin bar, as the one of the
 * dividers, unfolded by a touch: the legs, « ✎ Modifier » (back to the
 * drawing) and « ⛵ Routage » (the routings open on it). The red cross of
 * Routes takes it away.
 * @param map - Leaflet map of NavIn.
 */
export function addSolidRoute(map: LeafletMap): void {
  const L = leaflet();
  let line: Polyline | null = null;
  let marks: Marker[] = [];
  let bar: HTMLElement | null = null;
  let open = false;
  let shown: NavRoute | null = null;

  const clear = () => {
    line?.remove();
    line = null;
    for (const mark of marks) mark.remove();
    marks = [];
  };

  /** The bar stands above the strip of the instruments, as the dividers'. */
  const placeBar = () => {
    if (!bar) return;
    const box = map.getContainer().getBoundingClientRect();
    const dash = document.querySelector('.trk-dash')?.getBoundingClientRect();
    const up =
      dash && dash.height > 0 && dash.top < box.bottom && dash.bottom > box.top;
    bar.style.bottom = up ? `${Math.round(box.bottom - dash.top + 8)}px` : '';
  };

  const makeBar = (): HTMLElement => {
    const made = L.DomUtil.create('div', 'route-bar', map.getContainer());
    made.innerHTML = `
      <button type="button" class="ruler-bar-sum" aria-expanded="false">
        <span data-sum></span><span class="ruler-bar-fold" aria-hidden="true">▴</span>
      </button>
      <div class="ruler-bar-more">
        <ol></ol>
        <button type="button" class="btn" data-edit>✎ Modifier</button>
        <button type="button" class="btn primary" data-routing>⛵ Routage</button>
      </div>`;
    // Its touches stay in the bar: no cross laid, no map moved.
    L.DomEvent.disableClickPropagation(made);
    L.DomEvent.disableScrollPropagation(made);
    made.querySelector('.ruler-bar-sum')?.addEventListener('click', () => {
      buzz();
      open = !open;
      drawBar();
    });
    made.querySelector('[data-edit]')?.addEventListener('click', () => {
      buzz();
      if (shown) editRoute(shown.id);
    });
    made.querySelector('[data-routing]')?.addEventListener('click', () => {
      buzz();
      if (shown) routingOf(shown.id);
    });
    return made;
  };

  const drawBar = () => {
    if (!shown) {
      bar?.remove();
      bar = null;
      return;
    }
    bar ??= makeBar();
    const sum = bar.querySelector('[data-sum]');
    const html = `<b>${escapeHtml(shown.name)}</b> · ${escapeHtml(routeSummary(shown))}`;
    if (sum && sum.innerHTML !== html) sum.innerHTML = html;
    const list = bar.querySelector('ol');
    const items = legLines(shown)
      .map((text) => `<li>${escapeHtml(text)}</li>`)
      .join('');
    if (list && list.innerHTML !== items) list.innerHTML = items;
    bar.classList.toggle('open', open);
    bar
      .querySelector('.ruler-bar-sum')
      ?.setAttribute('aria-expanded', String(open));
    placeBar();
  };

  const draw = () => {
    clear();
    if (!shown) return;
    const { points } = shown;
    line = L.polyline(
      points.map((point) => [point.lat, point.lon]),
      {
        className: 'route-line route-solid',
        color: '#1452cc',
        weight: 4,
        opacity: 0.95,
        interactive: false,
      },
    ).addTo(map);
    for (const [index, point] of points.entries()) {
      const classes = ['route-pt', 'route-solid-pt'];
      if (index === 0) classes.push('route-first');
      if (index === points.length - 1 && index > 0) classes.push('route-last');
      marks.push(
        L.marker([point.lat, point.lon], {
          interactive: false,
          keyboard: false,
          icon: L.divIcon({
            className: classes.join(' '),
            html: `<span class="route-n">${index + 1}</span>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          }),
        }).addTo(map),
      );
    }
    for (const leg of routeLegs(points)) {
      const pixels = map
        .latLngToContainerPoint([leg.from.lat, leg.from.lon])
        .distanceTo(map.latLngToContainerPoint([leg.to.lat, leg.to.lon]));
      if (pixels < LABEL_PX) continue;
      const middle = midpoint(leg.from, leg.to);
      const text = `${String(leg.course).padStart(3, '0')}° · ${fr(leg.nm, leg.nm < 10 ? 2 : 1)} NM`;
      marks.push(
        L.marker([middle.lat, middle.lon], {
          interactive: false,
          keyboard: false,
          icon: L.divIcon({
            className: 'route-leg',
            html: `<span>${escapeHtml(text)}</span>`,
            iconSize: [0, 0],
          }),
        }).addTo(map),
      );
    }
  };

  const redraw = () => {
    draw();
    drawBar();
  };

  const stop = effect(() => {
    // While a route is drawn, the editor shows it.
    shown = solidRoute.value;
    if (!shown) open = false;
    redraw();
  });
  const onMove = () => {
    if (shown) draw();
    placeBar();
  };
  map.on('zoomend rotate', onMove);
  map.on('unload', () => {
    stop();
    map.off('zoomend rotate', onMove);
    clear();
    bar?.remove();
    bar = null;
  });
}
