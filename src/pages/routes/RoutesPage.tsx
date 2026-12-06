import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { EmptyList } from '../../components/shared/EmptyList.tsx';
import { ListSearch } from '../../components/shared/ListSearch.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { matchesSearch } from '../../components/shared/listSearch.ts';
import { useLongPress } from '../../components/shared/useLongPress.ts';
import { inMenuOrder } from '../../features/data/dataOrder.ts';
import { editRoute, routeSummary } from '../../features/map/routeEditor.ts';
import { SwipeRow } from '../../features/prep/index.ts';
import {
  ListPublishRow,
  PickAll,
  openListPublish,
  pickOf,
} from '../../features/publish/index.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import type { NavRoute } from '../../model/routes.ts';
import { routeToGpx } from '../../model/routes.ts';
import { deliver, removeRoute, renameRoute, state } from '../../state/index.ts';

import { RoutesNav } from './RoutesNav.tsx';

/**
 * Screen `routes` (Routes): the routes drawn on the map, a new one, and
 * Partager. The weather routings have their own screen, `routings`.
 * @returns The screen content, rendered inside `<main id="view">`.
 */
export function RoutesPage() {
  useSignals();
  const tr = useTr();
  const routes = inMenuOrder(
    'routes',
    state.data.routes.value.toSorted((a, b) =>
      (b.mod || '').localeCompare(a.mod || ''),
    ),
    (route) => route.id,
    (route) => route.name,
  );
  const [query, setQuery] = useState('');
  const shown = routes.filter((route) => matchesSearch(query, route.name));
  return (
    <>
      <PageTitle
        sort="routes"
        helps={[
          'Une route se trace sur la carte de NavIn : touchez la carte pour poser les points dans l’ordre, le ＋ au milieu d’un segment le plie, un appui long sur un point le supprime, glisser un point le déplace. Chaque segment donne son cap et sa distance ; « ✓ Terminer » contourne la terre si c’est réglé dans Paramétrages › Routages.',
          'Toucher une route : l’ouvrir sur la carte. Appui long : changer son nom. Glisser vers la gauche : 🗺 Sur la carte, 🗑 Supprimer (appui long), 📤 Partager (texte ou GPX). Sur la carte, 🎯 Go to mène au prochain point. « ☑ Sélectionner », en bas : cocher plusieurs routes pour les supprimer ou les partager d’un coup.',
        ]}
      >
        {tr('✏️ Toutes les routes')}
      </PageTitle>
      <RoutesNav to="routings" />
      <ButtonRow>
        <Button
          className="btn primary"
          data-rt="new"
          onClick={() => {
            buzz();
            editRoute(null);
          }}
        >
          {tr('＋ Nouvelle route sur la carte')}
        </Button>
      </ButtonRow>
      <ListSearch
        id="routesSearch"
        count={routes.length}
        value={query}
        onChange={setQuery}
      />
      <section className="field">
        <div id="rtList">
          <PickAll kind="routes" ids={shown.map((route) => route.id)} />
          {shown.map((route) => (
            <RouteItem key={route.id} route={route} />
          ))}
          {routes.length === 0 ? (
            <EmptyList>Aucune route pour l’instant.</EmptyList>
          ) : null}
          {routes.length > 0 && shown.length === 0 ? (
            <EmptyList>Aucune route ne correspond à la recherche.</EmptyList>
          ) : null}
        </div>
      </section>
      <ListPublishRow
        kind="routes"
        pick={{ remove: removeRoutes, words: ['route', 'routes'] }}
      />
    </>
  );
}

/**
 * Delete several routes at once (rule F11).
 * @param ids - Their ids.
 * @returns How many.
 */
function removeRoutes(ids: readonly string[]): number {
  for (const id of ids) removeRoute(id);
  return ids.length;
}

function slug(name: string): string {
  return (
    name
      .normalize('NFD')
      .replaceAll(/[̀-ͯ]/g, '')
      .replaceAll(/[^a-z0-9]+/gi, '-')
      .replaceAll(/^-|-$/g, '')
      .toLowerCase() || 'route'
  );
}

/**
 * One route, a band as a trace: a touch opens it on the map, a long press
 * changes its name in place; swiped, Go to its first point, Partager
 * (texte or GPX) and Supprimer.
 * @param props - The route.
 * @param props.route - The route.
 * @returns The band.
 */
function RouteItem({ route }: { route: NavRoute }) {
  useSignals();
  const tr = useTr();
  const [editing, setEditing] = useState<string | null>(null);
  const press = useLongPress(() => setEditing(route.name));
  const auto = route.how === 'auto' ? ' · calculée' : '';
  const save = (text: string) => {
    setEditing(null);
    if (text.trim() && text.trim() !== route.name) renameRoute(route.id, text);
  };
  return (
    <SwipeRow
      id={route.id}
      name={route.name}
      onView={() => {
        buzz();
        editRoute(route.id);
      }}
      viewAs={{ icon: '🗺', label: 'Sur la carte' }}
      onShare={(format) => openListPublish('routes', route.id, format)}
      onGpx={() => {
        void deliver(
          routeToGpx(route),
          `${slug(route.name)}-route.gpx`,
          'application/gpx+xml',
        );
      }}
      onDelete={(id) => {
        removeRoute(id);
      }}
      pick={pickOf('routes', route.id)}
    >
      <div className="section mark-item rt-band" data-route={route.id}>
        {editing === null ? (
          <button
            type="button"
            className={`mark-head${press.hit ? ' lp-hit' : ''}`}
            aria-label={tr(
              `${route.name} · toucher : sur la carte · appui long : changer le nom`,
            )}
            onClick={() => {
              buzz();
              editRoute(route.id);
            }}
            {...press.handlers}
          >
            <span className="mk-pin" aria-hidden="true">
              🧭
            </span>
            <span className="mk-text">
              <b className="b-nm">{route.name}</b>
              <small>{tr(`${routeSummary(route)}${auto}`)}</small>
            </span>
          </button>
        ) : (
          <form
            className="mark-head mark-edit"
            onSubmit={(event) => {
              event.preventDefault();
              save(editing);
            }}
          >
            <span className="mk-pin" aria-hidden="true">
              🧭
            </span>
            <input
              className="text"
              data-rt="text"
              // Opened by a long press, to be written in at once.
              autoFocus
              enterKeyHint="done"
              value={editing}
              aria-label={tr(`Nom de ${route.name}`)}
              onChange={(event) => setEditing(event.target.value)}
              onBlur={() => save(editing)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setEditing(null);
              }}
            />
          </form>
        )}
      </div>
    </SwipeRow>
  );
}
