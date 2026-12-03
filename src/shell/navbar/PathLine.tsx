import { Fragment } from 'react';

import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { goBackTo } from '../router.ts';

import { pathSteps } from './navActions.ts';
import { screenName } from './navBarState.ts';

/**
 * The way under the title line (rule E8 of docs/STYLE.md, Corban 3/12/2026):
 * from two steps deep, the screens gone through, « Données › Croisières »,
 * each touched goes back to it at once. The screen shown is the title above
 * it; with one step, the back button says it all (Concision).
 * @returns The line, or nothing.
 */
export function PathLine() {
  const tr = useTr();
  const steps = pathSteps();
  if (steps.length < 2) return null;
  return (
    <nav id="navPath" aria-label={tr('Chemin')}>
      {steps.map((step, place) => (
        <Fragment key={step.index}>
          {place > 0 ? (
            <span className="nav-path-sep" aria-hidden="true">
              ›
            </span>
          ) : null}
          <button
            type="button"
            className="nav-path-step"
            data-path={step.view}
            onClick={() => {
              buzz();
              goBackTo(step.index);
            }}
          >
            {tr(screenName(step.view))}
          </button>
        </Fragment>
      ))}
    </nav>
  );
}
