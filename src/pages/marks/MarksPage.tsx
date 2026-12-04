import { useSignals } from '@preact/signals-react/runtime';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { EmptyList } from '../../components/shared/EmptyList.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { inMenuOrder } from '../../features/data/dataOrder.ts';
import { gotoTarget, setGoto } from '../../features/map/goto.ts';
import { ListPublishRow } from '../../features/publish/index.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { go } from '../../shell/router.ts';
import { state } from '../../state/index.ts';

import { MarkItem } from './MarkItem.tsx';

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
          'Appui long d’un doigt sur la carte (traceur ou carte du journal) › « Enregistrer une marque ». Numérotées dans l’ordre, avec date, heure et position.',
        ]}
      >
        Marques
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
      <div id="mkList">
        {marks.length > 0 ? (
          marks.map((mark) => <MarkItem key={mark.id} mark={mark} />)
        ) : (
          <EmptyList>
            Aucune marque pour l’instant : l’épingle de la carte en pose une.
          </EmptyList>
        )}
      </div>
      <ListPublishRow kind="marks" />
    </>
  );
}
