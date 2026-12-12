import { useSignals } from '@preact/signals-react/runtime';

import { Button } from '../../components/shared/Button.tsx';
import {
  LongPressMark,
  UnrollSign,
} from '../../components/shared/LongPressMark.tsx';
import { markupToReact } from '../../components/shared/markupToReact.ts';
import { editRoute } from '../../features/map/routeEditor.ts';
import {
  ROUTE_ICON,
  ROUTE_NEW_ICON,
  ROUTE_WX_ICON,
} from '../../features/map/routeMode.ts';
import { clearRouting } from '../../features/map/routingShown.ts';
import { shownRouting } from '../../features/map/routingState.ts';
import { buzz } from '../../lib/dom.ts';
import { state, toast } from '../../state/index.ts';
import { inMenu, menuButtonPress } from '../menuOwner.ts';
import { navBack } from '../navbar/navActions.ts';
import { navinRowChosen } from '../navinRow.ts';
import { go } from '../router.ts';
import {
  closeRoutesRow,
  openRoutesRow,
  routesRowFading,
  routesRowOpen,
} from '../routesRow.ts';

/** A routing on the map: Routes leaves it (back to the map, and the track). */
function leaveRouting(): void {
  clearRouting();
  if (state.view.currentView.peek() !== 'tracker') go('tracker');
  toast('Sortie du routage : retour à la carte');
}

/**
 * Routes: the routes drawn on the map (screen Routes). With the buttons
 * around the map, under START in the column (in the row upright), where a
 * touch only unrolls Nouvelle route and Routages météo (no page opens); at
 * the top elsewhere, where it opens the screen Routes. It blinks while its page shows; with a
 * routing on the map, a red cross blinks on it and a touch leaves the
 * routing.
 * @param props - Where it stands.
 * @param props.rail - With the buttons around the map.
 * @returns The button.
 */
export function RoutesButton({ rail = false }: { rail?: boolean }) {
  useSignals();
  const view = state.view.currentView.value;
  const here = view === 'routes' || view === 'routings' || inMenu('routes');
  const routing = shownRouting.value !== null;
  return (
    <Button
      noUiEdit={rail}
      className={[
        rail ? 'rail-btn rail-routes' : 'theme-btn routes-top',
        here && !routing && 'menu-here',
        routing && 'routing-on',
        rail && routesRowOpen.value && 'rail-on',
      ]
        .filter(Boolean)
        .join(' ')}
      id="routesBtn"
      aria-label={routing ? 'Sortir du routage' : 'Routes'}
      aria-expanded={rail ? routesRowOpen.value : undefined}
      title={routing ? 'Sortir du routage' : 'Routes'}
      onClick={() => {
        buzz();
        if (shownRouting.peek()) {
          closeRoutesRow();
          leaveRouting();
          return;
        }
        navinRowChosen();
        // In the column, it only unrolls its two buttons (Corban, 30/11),
        // which roll back on their own as ＋ and − (Corban, 12/12).
        if (rail) {
          if (routesRowOpen.peek()) closeRoutesRow();
          else openRoutesRow();
          return;
        }
        menuButtonPress('routes', navBack);
      }}
    >
      {/* A routing on the map: the button of the routing, crossed. */}
      <span className="routes-ico">
        {markupToReact(routing ? ROUTE_WX_ICON : ROUTE_ICON)}
      </span>
      {routing ? (
        <svg
          className="routes-x"
          viewBox="0 0 40 40"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            className="live-radius-cross"
            d="M5 5l30 30m0-30-30 30"
            stroke="#e00016"
            strokeWidth="6"
            strokeLinecap="round"
          />
        </svg>
      ) : null}
      {/* In the column, a touch unrolls its two buttons (rule G7) */}
      {rail && !routing ? (
        <LongPressMark corner="top-right">
          <UnrollSign />
        </LongPressMark>
      ) : null}
    </Button>
  );
}

/**
 * « Nouvelle route », drawn at once on the map of NavIn, and « Routages
 * météo » (its own screen), unrolled by Routes: at its right in the column
 * sideways, under it in the row upright (rule H1); they roll back on their
 * own, 3 s shown then 3 s fading, as ＋ and − of the boat (rule G7).
 * @returns The two buttons, or nothing while rolled.
 */
export function RoutesUnroll() {
  useSignals();
  if (!routesRowOpen.value) return null;
  const done = closeRoutesRow;
  // As ＋ and −: 3 s fully shown, then 3 s fading out (rule G7).
  const sub = `rail-btn routes-rail-sub${routesRowFading.value ? ' fading' : ''}`;
  return (
    <>
      <Button
        type="button"
        noUiEdit
        className={`${sub} routes-sub-new`}
        id="routeNewBtn"
        aria-label="Nouvelle route"
        title="Nouvelle route"
        onClick={() => {
          buzz();
          done();
          editRoute(null);
        }}
      >
        <span className="rail-icon">{markupToReact(ROUTE_NEW_ICON)}</span>
      </Button>
      <Button
        type="button"
        noUiEdit
        className={`${sub} routes-sub-wx`}
        id="routeWxBtn"
        aria-label="Tous les routages"
        title="Tous les routages"
        onClick={() => {
          buzz();
          done();
          go('routings');
        }}
      >
        <span className="rail-icon">{markupToReact(ROUTE_WX_ICON)}</span>
      </Button>
    </>
  );
}
