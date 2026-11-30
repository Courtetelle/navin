import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { openMenu } from '../../shell/menuOwner.ts';
import { closeMenus } from '../../shell/menusRoll.ts';
import { go } from '../../shell/router.ts';
import { routesRowOpen } from '../../shell/routesRow.ts';

/**
 * At the top of Routes and of Routages météo: the way to the other page
 * (between brackets, a blue arrow), and « Sortir », back to the map with
 * the menus closed (Corban, 30/11).
 * @param props - The other page.
 * @param props.to - `routes` or `routings`.
 * @returns The two buttons.
 */
export function RoutesNav({ to }: { to: 'routes' | 'routings' }) {
  const tr = useTr();
  return (
    <ButtonRow className="row c2 rt-nav">
      <Button
        type="button"
        className="btn rt-nav-go"
        id="rtNavGo"
        data-to={to}
        onClick={() => {
          buzz();
          go(to);
        }}
      >
        {'( '}
        {tr(to === 'routings' ? '⛵ Routages météo' : '✏️ Routes')}{' '}
        <span className="rt-nav-arrow" aria-hidden="true">
          ➜
        </span>
        {' )'}
      </Button>
      <Button
        type="button"
        className="btn rt-nav-exit"
        id="rtNavExit"
        onClick={() => {
          buzz();
          openMenu.value = null;
          routesRowOpen.value = false;
          closeMenus();
          go('tracker');
        }}
      >
        {tr('✕ Sortir')}
      </Button>
    </ButtonRow>
  );
}
