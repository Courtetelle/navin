/*
 * The way through the screens survives a reload (rule E3 of docs/STYLE.md,
 * lot 3): NavIn opens again on the last screen, with the screens before it
 * for the back button, unless a track is recording (then the map).
 */

import { state } from '../state/index.ts';
import { store } from '../storage/store.ts';

import type { NavPath } from './router.ts';
import { addNavigationListener, navPath, reopenPath } from './router.ts';
import { VIEW_NAMES } from './routing.ts';

/** Where the way is kept, on this device only. */
export const NAV_PATH_KEY = 'ldb.navPath';

/** Screens a reload never opens again. */
const NOT_AGAIN = new Set(['new', 'nonav', 'print']);

/**
 * What can be written: a part named by a word or a number; anything else
 * opens the screen at its start.
 * @param arg - The argument of a screen.
 * @returns It, or null.
 */
function plainArg(arg: unknown): unknown {
  return typeof arg === 'string' ||
    typeof arg === 'number' ||
    typeof arg === 'boolean'
    ? arg
    : null;
}

function known(view: unknown): view is string {
  return (
    typeof view === 'string' &&
    (VIEW_NAMES as readonly string[]).includes(view) &&
    !NOT_AGAIN.has(view)
  );
}

/**
 * Write the way after each screen opened.
 * @returns Stop writing it.
 */
export function keepNavPath(): () => void {
  return addNavigationListener((event) => {
    if (event.phase !== 'after') return;
    const path = navPath();
    store.set(NAV_PATH_KEY, {
      view: path.view,
      arg: plainArg(path.arg),
      history: path.history,
      args: path.args.map(plainArg),
    });
  });
}

/**
 * Open again the screen of the last visit, at start.
 * @returns Whether a screen was opened (else the map is the one to open).
 */
export function reopenNavPath(): boolean {
  if (state.view.tracking.peek()) return false;
  const path = store.get<Partial<NavPath> | null>(NAV_PATH_KEY, null);
  if (!path || !known(path.view) || path.view === 'tracker') return false;
  const history = Array.isArray(path.history) ? path.history : [];
  const args = Array.isArray(path.args) ? path.args : [];
  reopenPath({
    view: path.view,
    arg: plainArg(path.arg),
    history: history.filter((view) => known(view)),
    args: args.filter((_, index) => known(history[index])),
  });
  return true;
}
