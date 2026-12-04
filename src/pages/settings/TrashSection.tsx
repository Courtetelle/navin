import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { EmptyList } from '../../components/shared/EmptyList.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { HoldDeleteButton } from '../../components/shared/HoldDeleteButton.tsx';
import { usePhotoUrl } from '../../features/onwater/usePhotoUrl.ts';
import { SwipeRow } from '../../features/prep/index.ts';
import type { TrashLine } from '../../features/trash/trash.ts';
import {
  TRASH_KIND_NAMES,
  TRASH_MS,
  TRASH_PLACES,
  purgeTrash,
  restoreTrash,
  trashLines,
} from '../../features/trash/trash.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { fmtDateTime } from '../../lib/format.ts';
import { toast } from '../../state/index.ts';

const DAY_MS = 24 * 3600 * 1000;
/** Beyond this many lines, a filter by type (rule D8). */
const FILTER_FROM = 20;

function restore(line: TrashLine): void {
  void restoreTrash(line.key).then((why) => {
    toast(
      why ?? `« ${line.label} » est de retour · ${TRASH_PLACES[line.kind]}`,
    );
  });
}

async function restoreAll(lines: readonly TrashLine[]): Promise<void> {
  let back = 0;
  let why = '';
  /* eslint-disable no-await-in-loop -- one after the other, as one by one */
  for (const line of lines) {
    const answer = await restoreTrash(line.key);
    if (answer === null) back += 1;
    else why = answer;
  }
  /* eslint-enable no-await-in-loop */
  toast(
    back === lines.length
      ? `${back} élément${back > 1 ? 's' : ''} de retour`
      : `${back} sur ${lines.length} de retour · ${why}`,
  );
}

/**
 * Paramétrages › 🗑 Poubelle (rules D5 to D8 of docs/STYLE.md): what was
 * deleted here or on another device of the skipper, 30 days, newest first.
 * A touch on a line offers « Récupérer »; its 🗑 (swiped) deletes it for
 * good, with the long press of rule C1.
 * @returns The list.
 */
export function TrashSection() {
  useSignals();
  const tr = useTr();
  const lines = trashLines.value.toSorted((a, b) => b.at - a.at);
  // The days left are counted from the opening of the section.
  const [now] = useState(() => Date.now());
  const [type, setType] = useState('');
  const [opened, setOpened] = useState<string | null>(null);
  const types = [...new Set(lines.map((line) => TRASH_KIND_NAMES[line.kind]))];
  const filtering = lines.length > FILTER_FROM && types.length > 1;
  const shown =
    filtering && type
      ? lines.filter((line) => TRASH_KIND_NAMES[line.kind] === type)
      : lines;
  return (
    <>
      <HelpText>
        Ce qui est supprimé reste 30 jours dans la Poubelle, et ce qui se
        synchronise y arrive aussi des autres appareils (T, P, X). Toucher une
        ligne : « Récupérer » la remet dans sa liste. Glisser vers la gauche :
        🗑, appui long, la supprime définitivement.
      </HelpText>
      {lines.length === 0 ? (
        <EmptyList>Aucune ligne dans la Poubelle pour l’instant.</EmptyList>
      ) : null}
      {filtering ? (
        <div className="chips trash-types">
          <Button
            choice
            className={type ? 'btn' : 'btn on'}
            data-trashtype=""
            onClick={() => setType('')}
          >
            {`${tr('Tout')} (${lines.length})`}
          </Button>
          {types.map((name) => (
            <Button
              key={name}
              choice
              className={name === type ? 'btn on' : 'btn'}
              data-trashtype={name}
              onClick={() => setType(name)}
            >
              {`${tr(name)} (${lines.filter((line) => TRASH_KIND_NAMES[line.kind] === name).length})`}
            </Button>
          ))}
        </div>
      ) : null}
      {shown.length > 0 ? (
        <div className="trash-list">
          {shown.map((line) => (
            <TrashRow
              key={line.key}
              line={line}
              now={now}
              open={opened === line.key}
              onToggle={() => {
                buzz();
                setOpened(opened === line.key ? null : line.key);
              }}
            />
          ))}
        </div>
      ) : null}
      {shown.length > 1 ? (
        <ButtonRow className="row c2" style={{ marginTop: 12 }}>
          <HoldDeleteButton
            className="btn big"
            data-trashall="back"
            armedLabel="Appui long pour tout récupérer"
            doneLabel="✓ Fait"
            onClick={buzz}
            onDelete={() => {
              void restoreAll(shown);
            }}
          >
            {`${tr('Tout récupérer')} (${shown.length})`}
          </HoldDeleteButton>
          <HoldDeleteButton
            className="btn big danger"
            data-trashall="purge"
            onClick={buzz}
            onDelete={() => {
              void purgeTrash(shown.map((line) => line.key)).then(() =>
                toast(`${shown.length} éléments supprimés définitivement`),
              );
            }}
          >
            {`${tr('🗑 Supprimer définitivement')} (${shown.length})`}
          </HoldDeleteButton>
        </ButtonRow>
      ) : null}
    </>
  );
}

interface TrashRowProps {
  line: TrashLine;
  now: number;
  /** « Récupérer » shown under it. */
  open: boolean;
  onToggle: () => void;
}

/**
 * One line (rule D5): its type and name, where it goes back, when it was
 * deleted, the days left; a thumbnail for photos and documents (D2).
 * @param props - The line.
 * @returns The line.
 */
function TrashRow({ line, now, open, onToggle }: TrashRowProps) {
  const tr = useTr();
  const left = Math.max(1, Math.ceil((line.at + TRASH_MS - now) / DAY_MS));
  return (
    <>
      <SwipeRow
        id={line.key}
        name={line.label}
        silent
        onDelete={(key) => {
          void purgeTrash([key]).then(() =>
            toast(`« ${line.label} » supprimé définitivement`),
          );
        }}
      >
        <button
          type="button"
          className={open ? 'trash-line on' : 'trash-line'}
          data-trash={line.key}
          aria-expanded={open}
          onClick={onToggle}
        >
          <TrashThumb line={line} />
          <span className="trash-text">
            <b>{`${tr(TRASH_KIND_NAMES[line.kind])} · ${line.label}`}</b>
            <small>
              {`${tr(TRASH_PLACES[line.kind])} · ${tr('supprimé le')} ${fmtDateTime(new Date(line.at))} · ${tr('encore')} ${left} ${tr(left > 1 ? 'jours' : 'jour')}`}
            </small>
          </span>
        </button>
      </SwipeRow>
      {open ? (
        <ButtonRow className="row trash-back">
          <Button
            className="btn big primary"
            data-trashback={line.key}
            onClick={() => {
              buzz();
              restore(line);
            }}
          >
            {tr('Récupérer')}
          </Button>
        </ButtonRow>
      ) : null}
    </>
  );
}

function TrashThumb({ line }: { line: TrashLine }) {
  if (line.kind === 'photos' || line.kind === 'docs') {
    return <PhotoThumb id={line.id} />;
  }
  if (line.kind === 'files') {
    return (
      <span className="trash-thumb" aria-hidden="true">
        📄
      </span>
    );
  }
  return null;
}

function PhotoThumb({ id }: { id: string }) {
  const url = usePhotoUrl(id);
  if (url?.startsWith('data:image')) {
    return <img className="trash-thumb" src={url} alt="" />;
  }
  return (
    <span className="trash-thumb" aria-hidden="true">
      {url === undefined ? '' : '📄'}
    </span>
  );
}
