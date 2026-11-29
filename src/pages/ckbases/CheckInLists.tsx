import { useSignals } from '@preact/signals-react/runtime';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import type { PrepListKind } from '../../features/prep/prepLists.ts';
import { PREP_SUBJECTS, prepListBase } from '../../features/prep/prepLists.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { go } from '../../shell/router.ts';
import { state } from '../../state/index.ts';

/**
 * The check-in and check-out of the outing and the ready lists by subject,
 * once in the PréP menu (Corban, 29/11: all the check-in lists in data).
 * @param props - Navigation.
 * @param props.onBase - Opens a base.
 * @returns The section.
 */
export function CheckInLists({ onBase }: { onBase: (id: string) => void }) {
  useSignals();
  const tr = useTr();
  const open = state.data.cruise.value !== null;
  const subjects = (kind: PrepListKind) => (
    <div className="prep-lists">
      {PREP_SUBJECTS.map((subject) => (
        <Button
          key={subject}
          className="btn prep-list-btn"
          data-pl={`${kind}:${subject}`}
          onClick={() => {
            buzz();
            onBase(prepListBase(kind, subject));
          }}
        >
          {tr(subject)}
        </Button>
      ))}
    </div>
  );
  return (
    <>
      <h2 className="sub-h">{tr('Check-in et check-out de la sortie')}</h2>
      {open ? (
        <ButtonRow className="row c2">
          <Button
            className="btn big"
            data-pm="checkin"
            onClick={() => {
              buzz();
              go('checklist', 'dep');
            }}
          >
            {tr('✔️ Check-in de la sortie')}
            <small>{tr('la liste du bateau, avant le départ')}</small>
          </Button>
          <Button
            className="btn big"
            data-pm="checkout"
            onClick={() => {
              buzz();
              go('checklist', 'quit');
            }}
          >
            {tr('🔒 Check-out de la sortie')}
            <small>{tr('la liste du bateau, en le quittant')}</small>
          </Button>
        </ButtonRow>
      ) : (
        <HelpText>
          La check-in et la check-out de la sortie s’ouvrent ici dès qu’une
          navigation est en cours (START sur la carte).
        </HelpText>
      )}
      <p className="prep-lists-lead">
        {tr('Check-in : listes prêtes, à copier et à modifier ligne par ligne')}
      </p>
      {subjects('in')}
      <p className="prep-lists-lead">
        {tr(
          'Check-out : listes prêtes, à copier et à modifier ligne par ligne',
        )}
      </p>
      {subjects('out')}
    </>
  );
}
