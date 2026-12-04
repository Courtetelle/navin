import { buzz } from '../../lib/dom.ts';
import { setPrep, state, toast } from '../../state/index.ts';
import { hasBodyClass } from '../bodyClass.ts';
import { litTab } from '../litTab.ts';
import {
  clearHistory,
  go,
  goBackInHistory,
  historySnapshot,
  previousView,
} from '../router.ts';
import { VIEW_NAMES } from '../routing.ts';

import {
  firstInDocument,
  navEdit,
  navSteps,
  pageBackTarget,
  validateTargets,
} from './navBarState.ts';

function prepBar() {
  return hasBodyClass('prep-on') ? navSteps.value?.prepBar : undefined;
}

/**
 * `#navBack` (nav.js:87-93): the PréP bar ◀, else the page back button, else
 * the previous screen of the history.
 */
export function navBack(): void {
  const bar = prepBar();
  if (bar) {
    bar.onBack();
    return;
  }
  const back = pageBackTarget();
  if (back?.element()?.isConnected) {
    back.onClick();
    return;
  }
  buzz();
  goBackInHistory();
}

/**
 * Whether the back button goes to the screen this one was opened from
 * (rule E1, Corban 3/12/2026) rather than to the page's fixed parent: when
 * there is such a screen (not the map) and the page's own way back leaves
 * this screen. A page whose way back stays on it (a section, a sub-page)
 * keeps it.
 * @returns True to go back in the history.
 */
export function backInHistory(): boolean {
  const previous = previousView();
  if (previous === null || previous === 'tracker') return false;
  const target = pageBackTarget();
  if (!target) return true;
  const destination = target.element()?.dataset.go;
  if (!destination) return false;
  const current = state.view.currentView.peek();
  return (
    destination !== current &&
    (destination === 'back' ||
      (VIEW_NAMES as readonly string[]).includes(destination))
  );
}

/**
 * One step back (the back button, the back of Android, the gesture of the
 * iPad): to the screen it came from, at the same place, else the page's
 * own way back (rules E1 and E4).
 */
export function stepBack(): void {
  if (prepBar() || !backInHistory()) {
    navBack();
    return;
  }
  buzz();
  goBackInHistory();
}

/**
 * The steps of the way shown under the title line (E8): the screens of the
 * history, the map left out.
 * @returns Each screen with its place in the history.
 */
export function pathSteps(): Array<{ view: string; index: number }> {
  return historySnapshot()
    .map((view, index) => ({ view, index }))
    .filter((step) => step.view !== 'tracker');
}

/** `#navNext` (nav.js:80): the PréP bar « Suivant », else the next step. */
export function navNext(): void {
  const next = prepBar()?.onNext;
  if (next) next();
  else navSteps.value?.onBrowseNext();
}

/** Names of the roots the exit button leads to. */
const ROOT_NAMES: Readonly<Record<string, string>> = {
  tracker: 'NavIn',
  more: 'Données',
  sos: 'SOS',
};

function inPrep(): boolean {
  return state.view.currentView.value === 'prep' || hasBodyClass('prep-on');
}

/**
 * Where the exit button leads: NavIn from PréP, else the root of the lit tab.
 * @returns The root view.
 */
export function navExitView(): string {
  if (inPrep()) return 'tracker';
  const tab = litTab();
  return tab && tab in ROOT_NAMES ? tab : 'more';
}

/**
 * The exit button says where it leads (« NavIn », « Données », « SOS »).
 * @returns Its label.
 */
export function navExitLabel(): string {
  return ROOT_NAMES[navExitView()] ?? 'Données';
}

/** `#navExit` (nav.js:81-86): quit PréP, or go to the root of the lit tab. */
export function navExit(): void {
  buzz();
  clearHistory();
  const target = navExitView();
  if (inPrep()) setPrep(null);
  go(target);
}

/**
 * `#navOk`, the green ✔ (nav.js:1264-1275): the page « Valider » button, else
 * the PréP step validation, else « sheet validated » and back.
 */
export function navOk(): void {
  buzz();
  const edit = navEdit.peek();
  if (edit) {
    edit();
    return;
  }
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) active.blur();
  const validate = firstInDocument(validateTargets.value);
  if (validate?.element()?.isConnected) {
    validate.onClick();
    return;
  }
  const steps = navSteps.value;
  if (steps) {
    const next = prepBar()?.onNext;
    if (next) next();
    else steps.onBrowseNext();
    return;
  }
  toast('✔ Fiche validée · enregistrée');
  setTimeout(navBack, 60);
}

/**
 * A click in the hidden `#navMid` pills (nav.js:76).
 * @param target - Clicked element.
 */
export function navPillClick(target: EventTarget): void {
  if (!(target instanceof Element)) return;
  const pill = target.closest<HTMLElement>('[data-ps]');
  if (pill) navSteps.value?.onPill?.(Number(pill.dataset.ps));
}
