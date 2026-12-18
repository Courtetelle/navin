/*
 * A screen whose file could not be fetched: a new version of NavIn was
 * published while the old one was open, or the network dropped while it
 * loaded. NavIn reloads itself once and opens on the same screen again
 * (rule E3), instead of an empty page (Corban, 18/12/2026: « Données ›
 * Échanges de fichiers » stayed white).
 */

/** Time of the last reload asked by a failed screen, in the session. */
export const PAGE_RELOAD_KEY = 'ldb.pageReloadAt';

/** No second reload within this time: a screen that still fails says so. */
const QUIET_MS = 60_000;

/** Messages of a failed module fetch: Safari, Chrome, Firefox, Vite. */
const MODULE_LOAD =
  /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/iu;

/**
 * Whether an error is a screen file that could not be fetched.
 * @param error - What the screen threw.
 * @returns `true` for a failed module load.
 */
export function isModuleLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === 'ChunkLoadError' || MODULE_LOAD.test(error.message);
}

/**
 * Reload NavIn, unless a failed screen already did it within the last
 * minute (no reload loop when the file is really missing).
 * @param now - Current time, in ms.
 * @param session - Session storage.
 * @param reload - What reloads the app.
 * @returns `true` when the reload was asked.
 */
export function reloadOnce(
  now: number = Date.now(),
  session:
    | Pick<Storage, 'getItem' | 'setItem'>
    | undefined = globalThis.sessionStorage,
  reload: () => void = () => {
    globalThis.location.reload();
  },
): boolean {
  try {
    const last = Number(session?.getItem(PAGE_RELOAD_KEY) ?? 0);
    if (now - last < QUIET_MS) return false;
    session?.setItem(PAGE_RELOAD_KEY, String(now));
  } catch {
    return false;
  }
  reload();
  return true;
}

/**
 * A file that Vite preloads for a screen failed: reload once, as for the
 * screen itself (`vite:preloadError`, Vite's own advice).
 * @param target - The window.
 */
export function reloadOnPreloadError(target: Window = globalThis.window): void {
  target.addEventListener('vite:preloadError', (event) => {
    if (reloadOnce()) event.preventDefault();
  });
}
