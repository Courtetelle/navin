import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { EmptyList } from '../../components/shared/EmptyList.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { ShareButton } from '../../components/shared/ShareButton.tsx';
import type { ShareFormat } from '../../components/shared/shareFormat.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { textOf } from '../../lib/format.ts';
import { keyedItems } from '../../lib/keyedItems.ts';
import { MEMBER_KEYS } from '../../model/crewFields.ts';
import type { CrewMember, Member } from '../../model/types.ts';
import { isLake, memberName, state } from '../../state/index.ts';

import { CrewOnBoard } from './CrewOnBoard.tsx';
import { CrewPublish } from './CrewPublish.tsx';
import { LongPressButton } from './LongPressButton.tsx';
import { toggleAboard } from './aboard.ts';
import { openFiche } from './ficheNavigation.ts';
import { membersInOrder } from './peopleOrder.ts';
import { crewPickTitle, showCrewPick } from './screen.ts';

/** Props of {@link CrewPickScreen}. */
interface CrewPickScreenProps {
  /** The title differs from the screen drawn before. */
  lead: boolean;
}

/**
 * Who is on board (legacy `renderCrewPick`, lake.js:1819): the real crew, a
 * tap puts a card on board or takes it off, a long press opens it.
 * @param props - Drawing context.
 * @returns The screen.
 */
export function CrewPickScreen({ lead }: CrewPickScreenProps) {
  useSignals();
  const tr = useTr();
  const [publishing, setPublishing] = useState<ShareFormat | null>(null);
  const cruise = state.data.cruise.value;
  if (!cruise) return null;
  const sorted = membersInOrder();
  const extra = cruise.crew.filter((line) => !line.memberId);
  const place = isLake() ? 'sortie' : 'navigation';
  return (
    <>
      <PageTitle
        atTop={lead}
        sort="people"
        helps={[
          `Équipage réel, modifiable à tout moment (absence de dernière minute, départ en cours de route) : touchez un nom pour le mettre à bord de cette ${place} ou l’en retirer ; une fois parti, c’est noté au journal. Les fiches restent enregistrées pour les prochaines fois, uniquement sur ce téléphone.`,
        ]}
      >
        {crewPickTitle()}
      </PageTitle>
      {cruise.crew.length > 0 ? (
        <>
          <h2 className="sub-h">{tr('À bord')}</h2>
          {keyedItems(cruise.crew, crewLineName).map(({ key, item, index }) => (
            <CrewOnBoard key={key} line={item} index={index} />
          ))}
        </>
      ) : null}
      <h2 className="sub-h">{tr('Mettre à bord ou retirer')}</h2>
      <ButtonRow>
        <Button
          className="btn big primary"
          id="mNew"
          onClick={() => {
            buzz();
            state.view.crewFiche.value = 'new';
            showCrewPick();
          }}
        >
          {tr('＋ Nouvel·le équipier·ère')}
        </Button>
      </ButtonRow>
      {sorted.length > 0 ? (
        <ButtonRow className="row c2 crew-pick">
          {sorted.map((member) => (
            <PickButton
              key={member.id}
              className={`btn big ${isAboard(member) ? 'on' : ''}`}
              member={member}
            />
          ))}
        </ButtonRow>
      ) : (
        <EmptyList>Aucune fiche pour l’instant.</EmptyList>
      )}
      {extra.length > 0 ? (
        <HelpText>
          {`Aussi à bord (sans fiche) : ${extra.map((line) => line.nom).join(', ')}`}
        </HelpText>
      ) : null}
      {cruise.crew.length > 0 ? (
        <ButtonRow className="row ck-pub-row">
          <ShareButton big id="crewPub" onShare={setPublishing} />
        </ButtonRow>
      ) : null}
      {publishing ? (
        <CrewPublish format={publishing} onClose={() => setPublishing(null)} />
      ) : null}
    </>
  );
}

function crewLineName(line: CrewMember): string {
  return line.memberId ?? line.nom ?? '';
}

function isAboard(member: Member): boolean {
  return (state.data.cruise.value?.crew ?? []).some(
    (line) => line.memberId === member.id,
  );
}

interface PickButtonProps {
  member: Member;
  className: string;
}

function PickButton({ member, className }: PickButtonProps) {
  const tr = useTr();
  let filled = 0;
  for (const key of MEMBER_KEYS) if (member[key]) filled++;
  const details = filled > 1 ? tr(` · ${filled} infos`) : '';
  return (
    <LongPressButton
      className={className}
      data-m={member.id}
      onClick={() => {
        buzz();
        toggleAboard(member);
        showCrewPick();
      }}
      onLongPress={() => openFiche(member.id, null)}
    >
      {isAboard(member) ? '✔ ' : ''}
      {memberName(member) || '…'}
      <small>
        {textOf(member.tel)}
        {details}
      </small>
    </LongPressButton>
  );
}
