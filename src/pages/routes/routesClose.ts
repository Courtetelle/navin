import { buzz } from '../../lib/dom.ts';
import { openMenu } from '../../shell/menuOwner.ts';
import { closeMenus } from '../../shell/menusRoll.ts';
import { clearHistory, go } from '../../shell/router.ts';
import { routesRowOpen } from '../../shell/routesRow.ts';

/**
 * The ✕ of the title line of Routes and of Routages météo: back to the
 * map, the menus closed (Corban, 30/11).
 */
export const ROUTES_CLOSE = {
  label: 'Sortir des routes, vers la carte',
  id: 'rtNavExit',
  onClose: (): void => {
    buzz();
    openMenu.value = null;
    routesRowOpen.value = false;
    closeMenus();
    clearHistory();
    go('tracker');
  },
};
