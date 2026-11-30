import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { useTr } from '../../i18n/useTr.ts';

import { RoutesNav } from './RoutesNav.tsx';
import { RoutingPanel } from './RoutingPanel.tsx';
import { ROUTES_CLOSE } from './routesClose.ts';

/**
 * Screen `routings` (Routages météo): a routing along a route drawn, with
 * the boat, the wind, the waves and the currents forecast, and the routings
 * kept. The routes themselves have their own screen, `routes`.
 * @returns The screen content, rendered inside `<main id="view">`.
 */
export function RoutingsPage() {
  const tr = useTr();
  return (
    <>
      <PageTitle
        close={ROUTES_CLOSE}
        helps={[
          'Un routage météo suit une route tracée dans Routes : choisissez la route, le bateau et le modèle, l’heure de départ, puis lancez le calcul. Le routage s’affiche sur la carte avec ses boutons ▲ ▼ ; il est gardé dans la liste ci-dessous.',
          'Les contraintes du meilleur départ, l’incrément des flèches et le contournement de la terre se règlent dans Paramétrages › Routages.',
        ]}
      >
        {tr('⛵ Routages météo')}
      </PageTitle>
      <RoutesNav to="routes" />
      <RoutingPanel />
    </>
  );
}
