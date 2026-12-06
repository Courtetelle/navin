import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { EmptyList } from '../../components/shared/EmptyList.tsx';
import { ListSearch } from '../../components/shared/ListSearch.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { matchesSearch } from '../../components/shared/listSearch.ts';
import { inMenuOrder } from '../../features/data/dataOrder.ts';
import { gotoTarget, setGoto } from '../../features/map/goto.ts';
import { ListPublishRow, PickAll } from '../../features/publish/index.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { go } from '../../shell/router.ts';
import { state, updateMarks } from '../../state/index.ts';

import { MarkItem } from './MarkItem.tsx';

/**
 * Delete several marks at once (rule F11).
 * @param ids - Their ids.
 * @returns How many.
 */
function removeMarks(ids: readonly string[]): number {
  const gone = new Set(ids);
  let count = 0;
  updateMarks((marks) => {
    for (let index = marks.length - 1; index >= 0; index -= 1) {
      if (gone.has(marks[index]?.id ?? '')) {
        marks.splice(index, 1);
        count += 1;
      }
    }
  });
  return count;
}

/**
 * Screen `marks`: the directory of marks, Go to and exports (legacy `VIEWS.marks`).
 * @returns The screen content, rendered inside `<main id="view">`.
 */
export function MarksPage() {
  useSignals();
  const tr = useTr();
  const inCruise = Boolean(state.data.cruise.value);
  const target = gotoTarget.value;
  const marks = inMenuOrder(
    'marks',
    state.data.marks.value.toSorted((a, b) => b.n - a.n),
    (mark) => mark.id,
    (mark) => mark.name,
  );
  const [query, setQuery] = useState('');
  const shown = marks.filter((mark) =>
    matchesSearch(query, mark.name, mark.note),
  );
  const backTo = inCruise ? 'more' : 'tracker';
  const backLabel = inCruise ? '◀ Plus' : '◀ Traceur';
  return (
    <>
      <PageBack
        label={backLabel}
        data-go={backTo}
        onClick={() => {
          buzz();
          go(backTo);
        }}
      >
        {tr(backLabel)}
      </PageBack>
      <PageTitle
        sort="marks"
        helps={[
          'Appui long d’un doigt sur la carte (traceur ou carte du journal) › « Enregistrer une marque ». Numérotées dans l’ordre, avec date, heure et position. « ☑ Sélectionner », en bas : cocher plusieurs marques pour les supprimer ou les partager d’un coup.',
        ]}
      >
        📌 Toutes les marques
      </PageTitle>
      {target ? (
        <ButtonRow>
          <Button
            className="btn danger"
            data-mk="stopgo"
            onClick={() => {
              buzz();
              setGoto(null);
            }}
          >
            {tr(`■ Arrêter le Go to (${target.name})`)}
          </Button>
        </ButtonRow>
      ) : null}
      <ListSearch
        id="marksSearch"
        count={marks.length}
        value={query}
        onChange={setQuery}
      />
      <div id="mkList">
        <PickAll kind="marks" ids={shown.map((mark) => mark.id)} />
        {shown.map((mark) => (
          <MarkItem key={mark.id} mark={mark} />
        ))}
        {marks.length === 0 ? (
          <EmptyList>
            Aucune marque pour l’instant : l’épingle de la carte en pose une.
          </EmptyList>
        ) : null}
        {marks.length > 0 && shown.length === 0 ? (
          <EmptyList>Aucune marque ne correspond à la recherche.</EmptyList>
        ) : null}
      </div>
      <ListPublishRow
        kind="marks"
        pick={{ remove: removeMarks, words: ['marque', 'marques'] }}
      />
    </>
  );
}
