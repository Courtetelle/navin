import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { EmptyList } from '../../components/shared/EmptyList.tsx';
import { ListSearch } from '../../components/shared/ListSearch.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { matchesSearch } from '../../components/shared/listSearch.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { textOf } from '../../lib/format.ts';
import type { Member } from '../../model/types.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { go } from '../../shell/router.ts';
import { memberLockMsg, memberName, state } from '../../state/index.ts';
import { sortOf } from '../data/dataOrder.ts';
import { SwipeRow } from '../prep/index.ts';
import {
  ListPublishRow,
  PickAll,
  openListPublish,
  pickOf,
} from '../publish/index.ts';

import { CrewSends } from './CrewSends.tsx';
import { deleteMemberCard, openFiche } from './ficheNavigation.ts';
import { familyName, membersInOrder } from './peopleOrder.ts';
import { showCrewPick, showFiche } from './screen.ts';

/**
 * Delete several cards at once (rule F11); a card in a crew stays.
 * @param ids - Their ids.
 * @returns How many.
 */
function removeFiches(ids: readonly string[]): number {
  const free = ids.filter((id) => !memberLockMsg(id));
  for (const id of free) deleteMemberCard(id);
  return free.length;
}

/** Props of {@link FicheListScreen}. */
interface FicheListScreenProps {
  /** The title differs from the screen drawn before. */
  lead: boolean;
}

/**
 * List of the member cards (legacy `renderFicheList`, lake.js:2005): a tap opens
 * a card; 🗑 deletes it.
 * @param props - Drawing context.
 * @returns The screen.
 */
export function FicheListScreen({ lead }: FicheListScreenProps) {
  useSignals();
  const tr = useTr();
  // A→Z, or the most often aboard first: the button at the right of the title.
  // By last name: the last name first, in the list too.
  const family = sortOf('people') === 'family';
  const sorted = membersInOrder();
  const [query, setQuery] = useState('');
  const shown = sorted.filter((member) =>
    matchesSearch(
      query,
      memberName(member),
      familyName(member),
      textOf(member.tel),
      textOf(member.email),
    ),
  );
  const toData = !state.data.cruise.value || state.view.ficheFromData.value;
  const backLabel = `◀ ${toData ? 'data' : 'Équipage'}`;
  return (
    <>
      <PageBack
        id="flBack"
        label={backLabel}
        onClick={() => {
          buzz();
          if (toData) go('more');
          else showCrewPick();
        }}
      >
        {tr(backLabel)}
      </PageBack>
      <PageTitle
        atTop={lead}
        sort="people"
        helps={[
          'Touchez une fiche pour la compléter ou la modifier. Glisser une fiche vers la gauche : la supprimer (avec confirmation). « ☑ Sélectionner », en bas : cocher plusieurs fiches pour les supprimer ou les partager d’un coup.',
        ]}
      >
        🧭 Équipiers·ères
      </PageTitle>
      <ButtonRow>
        <Button
          className="btn big primary"
          id="mNew"
          onClick={() => {
            buzz();
            state.view.crewFicheBack.value = 'list';
            state.view.crewFiche.value = 'new';
            showFiche('new');
          }}
        >
          {tr('＋ Nouvelle fiche')}
        </Button>
      </ButtonRow>
      <ListSearch
        id="peopleSearch"
        count={sorted.length}
        value={query}
        onChange={setQuery}
      />
      <div className="checks">
        <PickAll kind="people" ids={shown.map((member) => member.id)} />
        {shown.map((member) => (
          <CardButton key={member.id} member={member} family={family} />
        ))}
        {sorted.length === 0 ? (
          <EmptyList>Aucune fiche pour l’instant.</EmptyList>
        ) : null}
        {sorted.length > 0 && shown.length === 0 ? (
          <EmptyList>Aucune fiche ne correspond à la recherche.</EmptyList>
        ) : null}
      </div>
      {state.view.currentView.value === 'people' ? <CrewSends /> : null}
      {state.view.currentView.value === 'people' && sorted.length > 0 ? (
        <ListPublishRow
          kind="people"
          pick={{ remove: removeFiches, words: ['fiche', 'fiches'] }}
        />
      ) : null}
    </>
  );
}

function CardButton({ member, family }: { member: Member; family: boolean }) {
  useSignals();
  const name = (family ? familyName(member) : memberName(member)) || '…';
  const contacts = [member.tel, member.email].filter(Boolean).join(' · ');
  return (
    <SwipeRow
      id={member.id}
      name={name}
      block={memberLockMsg}
      onDelete={deleteMemberCard}
      onShare={(format) => openListPublish('people', member.id, format)}
      pick={pickOf('people', member.id)}
    >
      <Button
        className="btn"
        data-fiche={member.id}
        onClick={() => {
          buzz();
          openFiche(member.id, 'list');
        }}
      >
        {name}
        <small>{contacts}</small>
      </Button>
    </SwipeRow>
  );
}
