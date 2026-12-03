import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { initState, state } from '../../state/index.ts';
import { createMemoryStorage } from '../../storage/memoryStorage.ts';
import { store } from '../../storage/store.ts';
import { NAV_PATH_KEY, keepNavPath, reopenNavPath } from '../navPath.ts';
import { backInHistory, pathSteps, stepBack } from '../navbar/navActions.ts';
import { backTargets } from '../navbar/navBarState.ts';
import { clearHistory, go, goBackTo, historySnapshot } from '../router.ts';
import { followSystemBack, systemStep } from '../systemBack.ts';

let stops: Array<() => void> = [];

beforeEach(() => {
  initState(createMemoryStorage({}));
  clearHistory();
  state.view.currentView.value = 'new';
  backTargets.value = [];
});

afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  clearHistory();
  backTargets.value = [];
  vi.unstubAllGlobals();
});

/**
 * A page back button going to a screen, as PageBack registers it.
 * @param goTo - Its `data-go`.
 * @param run - What it does.
 * @returns What it does.
 */
function pageBack(goTo: string, run = vi.fn()) {
  const element = {
    dataset: { go: goTo },
    isConnected: true,
  } as unknown as HTMLElement;
  backTargets.value = [
    { id: 1, kind: 'back', label: '◀ x', onClick: run, element: () => element },
  ];
  return run;
}

test('the back button goes to the screen it came from, not to the fixed parent (E1)', () => {
  go('more');
  go('cruises');
  go('voyage', 'v1');
  go('alerts');
  // Alerts goes back to data by itself; it was opened from the cruise.
  const own = pageBack('more');
  expect(backInHistory()).toBe(true);
  stepBack();
  expect(own).not.toHaveBeenCalled();
  expect(state.view.currentView.value).toBe('voyage');
  expect(state.view.viewArg.value).toBe('v1');
});

test('a page whose back stays on it, or goes to a part, keeps its own (E1)', () => {
  go('more');
  go('weather', 'forecast');
  const own = pageBack('weather');
  stepBack();
  expect(own).toHaveBeenCalledOnce();
  const part = pageBack('forecast');
  expect(backInHistory()).toBe(false);
  stepBack();
  expect(part).toHaveBeenCalledOnce();
});

test('nothing behind but the map: the page goes back by itself (E1)', () => {
  go('tracker');
  go('marks');
  const own = pageBack('tracker');
  expect(backInHistory()).toBe(false);
  stepBack();
  expect(own).toHaveBeenCalledOnce();
});

test('a reload opens the last screen again, with the way there (E3)', () => {
  stops.push(keepNavPath());
  go('more');
  go('cruises');
  go('voyage', 'v1');
  expect(store.get(NAV_PATH_KEY, null)).toStrictEqual({
    view: 'voyage',
    arg: 'v1',
    history: ['more', 'cruises'],
    args: [null, null],
  });
  clearHistory();
  state.view.currentView.value = 'new';
  expect(reopenNavPath()).toBe(true);
  expect(state.view.currentView.value).toBe('voyage');
  expect(state.view.viewArg.value).toBe('v1');
  expect(historySnapshot()).toStrictEqual(['more', 'cruises']);
});

test('a reload during a track, or on the map, opens the map (E3)', () => {
  store.set(NAV_PATH_KEY, {
    view: 'cruises',
    arg: null,
    history: ['more'],
    args: [null],
  });
  state.view.tracking.value = true;
  expect(reopenNavPath()).toBe(false);
  state.view.tracking.value = false;
  store.set(NAV_PATH_KEY, { view: 'print', arg: null, history: [], args: [] });
  expect(reopenNavPath()).toBe(false);
  store.set(NAV_PATH_KEY, { view: 'nowhere' });
  expect(reopenNavPath()).toBe(false);
});

function noop(): void {
  // Nothing yet.
}

/** The title line of the page, and its back button, as systemStep sees them. */
function titleLine(shown: boolean, click: () => void): void {
  const bar = { hidden: !shown };
  const back = { hidden: false, click };
  vi.stubGlobal('document', {
    querySelector: (selector: string) =>
      selector === '#navtop' ? bar : selector === '#navBack' ? back : null,
  });
}

test('the back of Android steps back as the back button, and leaves NavIn from the map (E4)', () => {
  let pop: () => void = noop;
  const push = vi.fn();
  const back = vi.fn(() => pop());
  vi.stubGlobal('history', { pushState: push, back });
  vi.stubGlobal('addEventListener', (name: string, listener: () => void) => {
    if (name === 'popstate') pop = listener;
  });
  vi.stubGlobal('removeEventListener', () => undefined);
  go('tracker');
  stops.push(followSystemBack());
  // On the map: no step of NavIn, the system back leaves.
  expect(push).not.toHaveBeenCalled();
  go('more');
  expect(push).toHaveBeenCalledOnce();
  go('cruises');
  expect(push).toHaveBeenCalledOnce();
  // The title line is there: its back button is touched.
  const clicked = vi.fn(() => go('more'));
  titleLine(true, clicked);
  pop();
  expect(clicked).toHaveBeenCalledOnce();
  expect(state.view.currentView.value).toBe('more');
  expect(push).toHaveBeenCalledTimes(2);
  // A menu without the title line: the map, and the step is not put again.
  titleLine(false, clicked);
  pop();
  expect(state.view.currentView.value).toBe('tracker');
  expect(push).toHaveBeenCalledTimes(2);
  expect(back).not.toHaveBeenCalled();
  // Back on the map by a button: the step is taken away, quietly.
  go('more');
  expect(push).toHaveBeenCalledTimes(3);
  go('tracker');
  expect(back).toHaveBeenCalledOnce();
  expect(state.view.currentView.value).toBe('tracker');
  expect(clicked).toHaveBeenCalledOnce();
});

test('systemStep without a title line goes to the map', () => {
  titleLine(false, vi.fn());
  go('more');
  systemStep();
  expect(state.view.currentView.value).toBe('tracker');
});

test('the way under the title line: its steps, the map left out, each one goes back at once (E8)', () => {
  go('tracker');
  go('more');
  go('cruises');
  go('voyage', 'v1');
  go('vcrew');
  expect(pathSteps()).toStrictEqual([
    { view: 'more', index: 0 },
    { view: 'cruises', index: 1 },
    { view: 'voyage', index: 2 },
  ]);
  goBackTo(1);
  expect(state.view.currentView.value).toBe('cruises');
  expect(historySnapshot()).toStrictEqual(['more']);
  goBackTo(5);
  expect(state.view.currentView.value).toBe('cruises');
  go('tracker');
  go('marks');
  go('alpha');
  expect(pathSteps()).toStrictEqual([{ view: 'marks', index: 1 }]);
});
