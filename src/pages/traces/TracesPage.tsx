import { useSignals } from '@preact/signals-react/runtime';

import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { sortOf } from '../../features/data/dataOrder.ts';
import { traceListVersion } from '../../features/map/traceList.ts';
import { ListPublishRow } from '../../features/publish/index.ts';

import { TraceList } from './TraceList.tsx';
import { removeTraces } from './removeTraces.ts';

/**
 * Screen `traces`: every recorded track (legacy `VIEWS.traces`).
 * @returns The screen content, rendered inside `<main id="view">`.
 */
export function TracesPage() {
  useSignals();
  return (
    <>
      <PageTitle
        sort="traces"
        helps={[
          'Toutes les traces enregistrées. Toucher : l’afficher en violet sur la carte. Appui long : changer son texte. Glisser vers la gauche : 🗑 Supprimer (appui long), 📤 Partager (texte ou GPX). « ☑ Sélectionner », en bas : cocher plusieurs traces pour les supprimer ou les partager d’un coup.',
        ]}
      >
        🛰 Toutes les traces
      </PageTitle>
      <section className="field">
        <TraceList key={`${traceListVersion.value}-${sortOf('traces')}`} />
      </section>
      <ListPublishRow
        kind="traces"
        pick={{ remove: removeTraces, words: ['trace', 'traces'] }}
      />
    </>
  );
}
