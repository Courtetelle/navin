import type { Map as LeafletMap } from 'leaflet';

/** The screen in landscape: a column of buttons at each side of the map. */
const LANDSCAPE = '(orientation: landscape) and (min-width: 560px)';

/**
 * The width a CSS length takes on the screen.
 * @param width - The length.
 * @returns Pixels.
 */
function measure(width: string): number {
  const probe = document.createElement('div');
  probe.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;height:0;width:${width}`;
  document.body.append(probe);
  const found = probe.offsetWidth;
  probe.remove();
  return found;
}

/**
 * The width of the band of buttons at each side, as the buttons stand
 * (`--rb-side` + `--rb-w` + 10 px; at the right `--rb-side-r`).
 * @returns The left and the right band, pixels.
 */
function bandWidths(): { left: number; right: number } {
  return {
    left: measure('calc(var(--rb-side) + var(--rb-w) + 10px)'),
    right: measure('calc(var(--rb-side-r) + var(--rb-w) + 10px)'),
  };
}

/**
 * Whether a finger at this place of the screen is in a band of buttons.
 * @param x - The place, from the left of the screen, pixels.
 * @param width - The width of the screen.
 * @param bands - The two bands.
 * @param bands.left - The band at the left.
 * @param bands.right - The band at the right.
 * @returns The finger is in a band.
 */
export function inBand(
  x: number,
  width: number,
  bands: { left: number; right: number },
): boolean {
  return x < bands.left || x > width - bands.right;
}

/**
 * Whether a touch fell on the map itself (its tiles, its panes), not on a
 * mark, a label or a button drawn on it.
 * @param target - Where it fell.
 * @returns On the bare map.
 */
function isMapBackground(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return (
    target.classList.contains('leaflet-tile') ||
    target.classList.contains('leaflet-pane') ||
    target.classList.contains('leaflet-tile-container') ||
    target.classList.contains('leaflet-container')
  );
}

/**
 * The map does not move under a finger put down in the band of buttons at
 * the left or at the right, in landscape (Corban, 30/11): its dragging is
 * off for that touch, then on again.
 * @param map - The map of NavIn.
 */
export function keepBandsStill(map: LeafletMap): void {
  const box = map.getContainer();
  let stopped = false;
  let swallow = false;
  const release = () => {
    if (!stopped) return;
    stopped = false;
    map.dragging.enable();
  };
  const press = (event: MouseEvent | TouchEvent) => {
    if (!globalThis.matchMedia?.(LANDSCAPE).matches) return;
    const x = 'touches' in event ? event.touches[0]?.clientX : event.clientX;
    if (x === undefined) return;
    if (!inBand(x, globalThis.innerWidth, bandWidths())) return;
    // Nor does a touch there bring the map onto that place.
    swallow = true;
    if (!map.dragging.enabled()) return;
    stopped = true;
    map.dragging.disable();
  };
  box.addEventListener(
    'click',
    (event) => {
      if (!swallow) return;
      swallow = false;
      if (event.target !== box && !isMapBackground(event.target)) return;
      event.stopImmediatePropagation();
    },
    { capture: true },
  );
  box.addEventListener('pointerdown', press, { capture: true });
  box.addEventListener('touchstart', press, { capture: true, passive: true });
  box.addEventListener('mousedown', press, { capture: true });
  for (const name of ['pointerup', 'pointercancel', 'touchend', 'mouseup']) {
    globalThis.addEventListener(name, release, { capture: true });
  }
}
