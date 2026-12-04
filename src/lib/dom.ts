/**
 * Short vibration on a touch (legacy `buzz`), ignored where unsupported: the
 * same on every button (docs/STYLE.md, rule F14).
 */
export function buzz(): void {
  try {
    navigator.vibrate?.(15);
  } catch {
    // No vibration on this device.
  }
}

/**
 * The firmer vibration of a deletion confirmed by the long press (rule F14).
 */
export function buzzDeleted(): void {
  try {
    navigator.vibrate?.([40, 60, 40]);
  } catch {
    // No vibration on this device.
  }
}

/**
 * Open a `tel:` / `mailto:` / web link through a real anchor click; inside a
 * frame the link opens in a new tab (legacy `openLink`).
 * @param url - The link.
 */
export function openLink(url: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.rel = 'noopener';
  if (document.documentElement.classList.contains('in-frame')) {
    anchor.target = '_blank';
  }
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}
