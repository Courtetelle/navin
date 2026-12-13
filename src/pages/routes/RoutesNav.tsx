import { Button } from '../../components/shared/Button.tsx';
import { ExitIcon } from '../../components/shared/ExitIcon.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { clearHistory, go } from '../../shell/router.ts';
import { setRoutesFace } from '../../shell/routesFace.ts';

/**
 * The way to the other page of the routes, with the blue sign of leaving a
 * menu for another; the page reached has no « Revenir », only the same sign
 * back (Corban, 30/11). The button of the routes turns with it to the face
 * of the page reached: « Nouvelle route » on the routes, « Tous les
 * routages » on the routings (G14, Corban 13/12).
 * @param props - The other page.
 * @param props.to - `routes` or `routings`.
 * @returns The button.
 */
export function RoutesNav({ to }: { to: 'routes' | 'routings' }) {
  const tr = useTr();
  const routings = to === 'routings';
  return (
    <Button
      type="button"
      className="btn big wx-entry wx-keys-link rt-nav-go"
      id="rtNavGo"
      data-to={to}
      onClick={() => {
        buzz();
        setRoutesFace(routings ? 'routing' : 'route');
        go(to);
        // The other page of the same menu: no « Revenir » to this one.
        clearHistory();
      }}
    >
      <ExitIcon />
      <span>
        <b>{tr(routings ? '⛵ Tous les routages' : '✏️ Toutes les routes')}</b>
        <small>
          {tr(
            routings
              ? 'sortir des routes, vers tous les routages'
              : 'sortir des routages, vers toutes les routes',
          )}
        </small>
      </span>
    </Button>
  );
}
