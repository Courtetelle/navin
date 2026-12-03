/*
 * The back of Android and the gesture of the iPad (rule E4 of docs/STYLE.md,
 * lot 3) do what the back button of the title line does. Away from the map,
 * NavIn keeps one step of its own in the history of the browser; the system
 * back takes it, NavIn steps back and puts it again. On the map there is
 * none: the system back leaves NavIn, as before.
 */

import { state } from '../state/index.ts';

import { addNavigationListener, go } from './router.ts';

/** The step of NavIn in the history of the browser. */
const GUARD = { navin: 'step' };

let armed = false;
/** The step is being taken away (back on the map): its pop is not a back. */
let dropping = false;

function onMap(): boolean {
  return state.view.currentView.peek() === 'tracker';
}

function arm(): void {
  if (armed || onMap()) return;
  globalThis.history.pushState(GUARD, '');
  armed = true;
}

/** Back on the map by another way: the step of NavIn is taken away. */
function disarm(): void {
  if (!armed) return;
  armed = false;
  dropping = true;
  globalThis.history.back();
}

/**
 * One step back, as the back button: the one of the title line when shown,
 * else the map.
 */
export function systemStep(): void {
  const bar = document.querySelector<HTMLElement>('#navtop');
  const back = document.querySelector<HTMLButtonElement>('#navBack');
  if (bar && !bar.hidden && back && !back.hidden) {
    back.click();
    return;
  }
  if (!onMap()) go('tracker');
}

function onPop(): void {
  if (dropping) {
    dropping = false;
    return;
  }
  armed = false;
  systemStep();
  arm();
}

/**
 * Follow the system back from now on.
 * @returns Stop following it.
 */
export function followSystemBack(): () => void {
  if (typeof globalThis.history?.pushState !== 'function') {
    return () => undefined;
  }
  globalThis.addEventListener('popstate', onPop);
  const stop = addNavigationListener((event) => {
    if (event.phase !== 'after') return;
    if (event.to === 'tracker') disarm();
    else arm();
  });
  arm();
  return () => {
    globalThis.removeEventListener('popstate', onPop);
    stop();
  };
}
