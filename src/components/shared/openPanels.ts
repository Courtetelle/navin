import { state } from '../../state/index.ts';

import { foldKey, folds, setFolded } from './folds.ts';

/**
 * The title of a panel that opens by its summary: the words of the summary.
 * @param details - The panel.
 * @returns Its title, or `''` without one.
 */
function panelTitle(details: HTMLDetailsElement): string {
  const summary = details.querySelector(':scope > summary');
  return (summary?.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
}

/**
 * Open or close a panel as it was left on this screen.
 * @param details - The panel.
 */
function restore(details: HTMLDetailsElement): void {
  const title = panelTitle(details);
  if (!title) return;
  const kept = folds.peek()[foldKey(state.view.currentView.peek(), title)];
  if (kept === 0 && !details.open) details.open = true;
  if (kept === 1 && details.open) details.open = false;
}

/**
 * Keep the state of a panel the finger opens or closes by its summary. Heard
 * once the click has gone through the page, before the browser turns the
 * panel: what the summary is about to do.
 * @param event - The click.
 */
function keepClick(event: MouseEvent): void {
  if (event.defaultPrevented || !(event.target instanceof Element)) return;
  const summary = event.target.closest('summary');
  const details = summary?.parentElement;
  if (!(details instanceof HTMLDetailsElement)) return;
  if (details.querySelector(':scope > summary') !== summary) return;
  if (!details.closest('main#view')) return;
  // A button, a link or a field inside the summary keeps its own role.
  const own = event.target.closest('button, a, input, select, label');
  if (own && summary?.contains(own)) return;
  const title = panelTitle(details);
  if (title) setFolded(state.view.currentView.peek(), title, details.open);
}

/**
 * The panels that open by their summary (`details`) come back as they were
 * left, as the folding sections do (docs/STYLE.md, rule E1): the same store,
 * per screen and title, so that the back button finds them open or closed.
 * @returns Stop following them.
 */
export function keepOpenPanels(): () => void {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node instanceof HTMLDetailsElement) restore(node);
        for (const details of node.querySelectorAll('details')) {
          restore(details);
        }
      }
    }
  });
  const view = document.querySelector('main#view') ?? document.body;
  observer.observe(view, { childList: true, subtree: true });
  document.addEventListener('click', keepClick);
  return () => {
    observer.disconnect();
    document.removeEventListener('click', keepClick);
  };
}
