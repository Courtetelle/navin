import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { HoldDeleteButton } from '../../components/shared/HoldDeleteButton.tsx';
import { SwipeRow } from '../../features/prep/index.ts';
import type { TrashLine } from '../../features/trash/trash.ts';
import {
  TRASH_MS,
  TRASH_PLACES,
  purgeTrash,
  restoreTrash,
  trashLines,
} from '../../features/trash/trash.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { fmtShortDate } from '../../lib/format.ts';
import { toast } from '../../state/index.ts';

const DAY_MS = 24 * 3600 * 1000;

function restore(line: TrashLine): void {
  void restoreTrash(line.key).then((back) => {
    toast(
      back
        ? `« ${line.label} » récupéré dans ${TRASH_PLACES[line.kind]}`
        : 'Impossible de le récupérer sur cet appareil',
    );
  });
}

async function restoreAll(lines: readonly TrashLine[]): Promise<void> {
  let back = 0;
  /* eslint-disable no-await-in-loop -- one after the other, as one by one */
  for (const line of lines) if (await restoreTrash(line.key)) back += 1;
  /* eslint-enable no-await-in-loop */
  toast(`${back} sur ${lines.length} récupéré${back > 1 ? 's' : ''}`);
}

/**
 * Paramètres › 🗑 Poubelle: what was deleted on this device or on another one
 * of the skipper, 30 days; « Récupérer » puts it back where it was.
 * @returns The list.
 */
export function TrashSection() {
  useSignals();
  const tr = useTr();
  const lines = trashLines.value;
  // The days left are counted from the opening of the section.
  const [now] = useState(() => Date.now());
  return (
    <>
      <HelpText>
        Ce qui a été effacé ici ou sur un autre appareil (T, P, X) reste 30
        jours dans la Poubelle. Glisser une ligne vers la gauche : « Récupérer »
        la remet dans sa liste, sur tous les appareils synchronisés ; «
        Supprimer » (appui long) l’efface pour de bon.
      </HelpText>
      {lines.length === 0 ? (
        <HelpText>La Poubelle est vide.</HelpText>
      ) : (
        <div className="trash-list">
          {lines.map((line) => {
            const left = Math.max(
              1,
              Math.ceil((line.at + TRASH_MS - now) / DAY_MS),
            );
            return (
              <SwipeRow
                key={line.key}
                id={line.key}
                name={line.label}
                onView={() => restore(line)}
                viewAs={{ icon: '↩', label: 'Récupérer' }}
                onDelete={(key) => {
                  void purgeTrash([key]);
                }}
              >
                <div className="trash-line" data-trash={line.key}>
                  <span className="trash-text">
                    <b>{line.label}</b>
                    <small>
                      {`${tr(TRASH_PLACES[line.kind])} · ${tr('effacé le')} ${fmtShortDate(new Date(line.at))} · ${tr('encore')} ${left} ${tr(left > 1 ? 'jours' : 'jour')}`}
                    </small>
                  </span>
                </div>
              </SwipeRow>
            );
          })}
        </div>
      )}
      {lines.length > 0 ? (
        <ButtonRow className="row c2" style={{ marginTop: 12 }}>
          <HoldDeleteButton
            className="btn big"
            data-trashall="back"
            armedLabel="↩ Appui long pour tout récupérer"
            onClick={buzz}
            onDelete={() => {
              void restoreAll(lines);
            }}
          >
            {tr('↩ Tout récupérer')}
          </HoldDeleteButton>
          <HoldDeleteButton
            className="btn big danger"
            data-trashall="purge"
            armedLabel="🗑 Appui long pour tout supprimer"
            onClick={buzz}
            onDelete={() => {
              void purgeTrash(lines.map((line) => line.key)).then(() =>
                toast('Poubelle vidée'),
              );
            }}
          >
            {tr('🗑 Tout supprimer')}
          </HoldDeleteButton>
        </ButtonRow>
      ) : null}
    </>
  );
}
