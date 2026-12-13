import { useSignals } from '@preact/signals-react/runtime';

import { Button } from '../../components/shared/Button.tsx';
import { LongPressMark } from '../../components/shared/LongPressMark.tsx';
import { markupToReact } from '../../components/shared/markupToReact.ts';
import { useLongPress } from '../../components/shared/useLongPress.ts';
import { editRoute, leaveRouteMode } from '../../features/map/routeEditor.ts';
import {
  ROUTE_NEW_ICON,
  ROUTE_WX_ICON,
  routeEditing,
} from '../../features/map/routeMode.ts';
import { solidRoute } from '../../features/map/routeSolid.ts';
import { clearRouting } from '../../features/map/routingShown.ts';
import { shownRouting } from '../../features/map/routingState.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { ListSign } from '../../pages/tracker/ListSign.tsx';
import { state, toast } from '../../state/index.ts';
import { navinRowChosen } from '../navinRow.ts';
import { go } from '../router.ts';
import type { RoutesFace } from '../routesFace.ts';
import {
  ROUTINGS_LIST,
  forgetRoutesTouch,
  routesFace,
  touchRoutesFace,
} from '../routesFace.ts';

/** A routing on the map: Routes leaves it (back to the map, and the track). */
function leaveRouting(): void {
  clearRouting();
  if (state.view.currentView.peek() !== 'tracker') go('tracker');
  toast('Sortie du routage : retour à la carte');
}

/** What a mode on the map shows on the button: a red cross over it. */
type Mode = 'routing' | 'route' | null;

/**
 * A touch on a face: « Nouvelle route » draws one at once on the map of
 * NavIn, « Tous les routages » opens their screen, where a routing is made.
 * @param face - The face the touch acts as.
 */
function act(face: RoutesFace): void {
  if (face === 'route') editRoute(null);
  else go('routings');
}

/**
 * The long press: the list of the face shown, « ✏️ Toutes les routes » or
 * the routings kept, under the buttons that make one.
 * @param face - The face shown.
 */
function openList(face: RoutesFace): void {
  buzz();
  if (face === 'route') go('routes');
  else go('routings', ROUTINGS_LIST);
}

/**
 * The button of the routes, under START in the column (in the row upright),
 * at the top on a screen without the buttons around the map. It has two
 * faces at one place (rule G14, Corban 13/12/2026): « Nouvelle route »,
 * drawn at once on the map, and « Tous les routages », their screen; two
 * touches within 2 s turn it into the other face, the second touch acting
 * already as a touch on it. Its top left corner shows the face two touches
 * bring, blinking while « Tous les routages » shows (G11); its bottom right
 * corner the list its long press opens, the list of the face shown (G2). A
 * mode on the map — a route drawn, a route shown solid, a routing — puts a
 * blinking red cross on it, and a touch leaves the mode.
 * @param props - Where it stands.
 * @param props.rail - With the buttons around the map.
 * @returns The button.
 */
export function RoutesButton({ rail = false }: { rail?: boolean }) {
  useSignals();
  const tr = useTr();
  const face = routesFace.value;
  const press = useLongPress(() => openList(routesFace.peek()));
  const view = state.view.currentView.value;
  let mode: Mode = null;
  if (shownRouting.value !== null) mode = 'routing';
  else if (routeEditing.value || solidRoute.value !== null) mode = 'route';
  const here =
    mode === null &&
    (face === 'route' ? view === 'routes' : view === 'routings');
  const other = face === 'route' ? 'routing' : 'route';
  const name = face === 'route' ? 'Nouvelle route' : 'Tous les routages';
  const otherName = face === 'route' ? 'Tous les routages' : 'Nouvelle route';
  const list = face === 'route' ? 'Toutes les routes' : 'les routages';
  let label = `${name} · deux touchers : ${otherName} · appui long : ${list}`;
  if (mode === 'routing') label = 'Sortir du routage';
  else if (mode === 'route') label = 'Sortir de la route';
  let icon = face === 'route' ? ROUTE_NEW_ICON : ROUTE_WX_ICON;
  if (mode) icon = mode === 'route' ? ROUTE_NEW_ICON : ROUTE_WX_ICON;
  return (
    <Button
      noUiEdit={rail}
      className={[
        rail ? 'rail-btn rail-routes' : 'theme-btn routes-top',
        `routes-face-${face}`,
        here && 'menu-here',
        mode && 'routing-on',
        press.hit && 'lp-hit',
      ]
        .filter(Boolean)
        .join(' ')}
      id="routesBtn"
      data-face={face}
      aria-label={tr(label)}
      title={tr(label)}
      onClick={() => {
        buzz();
        navinRowChosen();
        const shown = routesFace.peek();
        const face = touchRoutesFace(shown);
        // The second touch within 2 s of a touch on a face: the other face,
        // the new route the first touch began left (it has no point).
        if (face !== shown) {
          if (routeEditing.peek()) leaveRouteMode();
          act(face);
          return;
        }
        // A mode on the map: the touch leaves it, and counts for nothing.
        if (shownRouting.peek()) {
          forgetRoutesTouch();
          leaveRouting();
          return;
        }
        if (routeEditing.peek() || solidRoute.peek()) {
          forgetRoutesTouch();
          leaveRouteMode();
          toast('Sortie de la route');
          return;
        }
        act(face);
      }}
      {...press.handlers}
    >
      <span className="routes-ico">{markupToReact(icon)}</span>
      {mode ? (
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
      ) : (
        // Top left, the face two touches bring; it blinks while « Tous les
        // routages » shows, the face of the second touch (G11, G14).
        <LongPressMark corner="top-left" blink={face === 'routing'}>
          <span className={`routes-other routes-other-${other}`}>
            {markupToReact(other === 'route' ? ROUTE_NEW_ICON : ROUTE_WX_ICON)}
          </span>
        </LongPressMark>
      )}
      {/* Its long press opens the list of the face shown (G2) */}
      <ListSign />
    </Button>
  );
}
