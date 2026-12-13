import { useSignals } from '@preact/signals-react/runtime';
import { useEffect } from 'react';

import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { ROUTINGS_LIST } from '../../shell/routesFace.ts';
import { state } from '../../state/index.ts';

import { RoutesNav } from './RoutesNav.tsx';
import { RoutingPanel } from './RoutingPanel.tsx';

/**
 * Screen `routings` (Routages météo): a routing along a route drawn, with
 * the boat, the wind, the waves and the currents forecast, and under the
 * buttons that make one, the routings kept (each kept as soon as computed).
 * The long press of Routes on « Tous les routages » opens it on that list
 * (argument `liste`). The routes themselves have their own screen, `routes`.
 * @returns The screen content, rendered inside `<main id="view">`.
 */
export function RoutingsPage() {
  useSignals();
  const tr = useTr();
  const list = state.view.viewArg.value === ROUTINGS_LIST;
  useEffect(() => {
    if (!list) return;
    document
      .querySelector('#rtgSaved')
      ?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [list]);
  return (
    <>
      <PageTitle
        helps={[
          'Un routage météo suit une route tracée dans Routes : choisissez la route, le bateau et le modèle, l’heure de départ, puis lancez le calcul. Le routage s’enregistre aussitôt dans la liste en bas de la page ; « ✔ Terminer » l’affiche sur la carte avec ses boutons ▲ ▼.',
          'Les contraintes du meilleur départ, l’incrément des flèches et le contournement de la terre se règlent dans Paramétrages › Routages.',
        ]}
      >
        {tr('⛵ Tous les routages')}
      </PageTitle>
      <RoutesNav to="routes" />
      <RoutingPanel />
    </>
  );
}
