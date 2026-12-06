import { useSignals } from '@preact/signals-react/runtime';
import { Fragment, useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { EmptyList } from '../../components/shared/EmptyList.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { HoldDeleteButton } from '../../components/shared/HoldDeleteButton.tsx';
import { MasterCheck } from '../../components/shared/MasterCheck.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { PickLine } from '../../components/shared/PickLine.tsx';
import { NoVoyage } from '../../features/voyages/NoVoyage.tsx';
import type {
  RecordKind,
  RecordLine,
} from '../../features/voyages/recordKinds.ts';
import {
  deleteRecord,
  moveRecord,
  openRecord,
  recordKind,
  recordLines,
  renameRecord,
} from '../../features/voyages/recordKinds.ts';
import { useChapterEdit } from '../../features/voyages/useChapterEdit.tsx';
import {
  freeRecords,
  voyageRecords,
} from '../../features/voyages/voyageRecords.ts';
import { voyageBack } from '../../features/voyages/voyageWords.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { go } from '../../shell/router.ts';
import { state, toast } from '../../state/index.ts';

/** Another cruise or outing a record can go to. */
interface Elsewhere {
  id: string;
  name: string;
}

/**
 * One record being changed: its name, « ↪ Déplacer » to another cruise or
 * outing, « Retirer » and « 🗑 Supprimer » (button, then long press).
 * @param props - The record and where it can go.
 * @param props.kind - Its kind.
 * @param props.line - The record.
 * @param props.elsewhere - The other cruises and outings.
 * @returns The line.
 */
function EditLine({
  kind,
  line,
  elsewhere,
}: {
  kind: RecordKind;
  line: RecordLine;
  elsewhere: readonly Elsewhere[];
}) {
  const tr = useTr();
  const [name, setName] = useState(line.name);
  const [moving, setMoving] = useState(false);
  return (
    <Fragment>
      <div className="voy-record" data-voyrec={`${kind}:${line.id}`}>
        <span className="voy-record-text">
          {line.renamable ? (
            <input
              className="text"
              data-voyrecname={`${kind}:${line.id}`}
              aria-label={tr('Nom')}
              value={name}
              onChange={(event) => setName(event.target.value)}
              onBlur={() => {
                if (name.trim() && name !== line.name) {
                  renameRecord(kind, line.id, name);
                }
              }}
            />
          ) : (
            <b>{line.name}</b>
          )}
          {line.when ? <small>{line.when}</small> : null}
        </span>
        {elsewhere.length > 0 ? (
          <Button
            className={`btn ${moving ? 'on' : ''}`}
            data-voyrecto={`${kind}:${line.id}`}
            onClick={() => {
              buzz();
              setMoving(!moving);
            }}
          >
            {tr('Déplacer')}
          </Button>
        ) : null}
        <Button
          className="btn"
          data-voyrecmove={`${kind}:${line.id}`}
          onClick={() => {
            buzz();
            moveRecord(kind, line.id, undefined);
          }}
        >
          {tr('Retirer')}
        </Button>
        <HoldDeleteButton
          className="btn danger"
          data-voyrecdel={`${kind}:${line.id}`}
          onClick={buzz}
          onDelete={() => {
            deleteRecord(kind, line.id);
            toast(
              `« ${line.name} » ${tr(kind === 'nav' ? 'supprimée' : 'mis à la Poubelle (30 jours)')}`,
            );
          }}
        >
          {tr('🗑 Supprimer')}
        </HoldDeleteButton>
      </div>
      {moving ? (
        <div className="voy-record-to">
          {elsewhere.map((other) => (
            <Button
              key={other.id}
              className="btn"
              data-voyrecdest={other.id}
              onClick={() => {
                buzz();
                setMoving(false);
                moveRecord(kind, line.id, other.id);
                toast(`« ${line.name} » ${tr('déplacé dans')} ${other.name}`);
              }}
            >
              {other.name}
            </Button>
          ))}
        </div>
      ) : null}
    </Fragment>
  );
}

/**
 * Several lines said at once: « 2 lignes déplacées ».
 * @param count - How many.
 * @param done - What happened, in the feminine singular.
 * @returns The words.
 */
function linesWord(count: number, done: string): string {
  const plural = count > 1 ? 's' : '';
  return `${count} ligne${plural} ${done}${plural}`;
}

/** Props of {@link RecordPicker}. */
interface RecordPickerProps {
  kind: RecordKind;
  lines: readonly RecordLine[];
  chosen: readonly string[];
  elsewhere: readonly Elsewhere[];
  voyageId: string;
  onChosen: (chosen: string[] | null) => void;
}

/**
 * The records of a cruise picked several at once (rule F11): « Tout », a
 * box on each line, and at the bottom of the screen « ☑ Sélectionner »
 * (ends), « Déplacer (n) », « Retirer (n) », « 🗑 Supprimer (n) ».
 * @param props - The lines, those checked, where they can go.
 * @returns The block.
 */
function RecordPicker({
  kind,
  lines,
  chosen,
  elsewhere,
  voyageId,
  onChosen,
}: RecordPickerProps) {
  const tr = useTr();
  const [moving, setMoving] = useState(false);
  const count = chosen.length;
  const toggle = (id: string) =>
    onChosen(
      chosen.includes(id)
        ? chosen.filter((one) => one !== id)
        : [...chosen, id],
    );
  const remaining = () =>
    new Set(recordLines(kind, voyageRecords(voyageId)).map((line) => line.id));
  return (
    <>
      <div className="checks voy-records">
        <MasterCheck
          checked={count}
          total={lines.length}
          attribute="data-voyrecall"
          onClick={() =>
            onChosen(count === lines.length ? [] : lines.map((line) => line.id))
          }
        />
        {lines.map((line) => (
          <PickLine
            key={line.id}
            id={`${kind}:${line.id}`}
            name={line.name}
            on={chosen.includes(line.id)}
            onToggle={() => toggle(line.id)}
          >
            <div className="voy-record">
              <span className="voy-record-text">
                <b>{line.name}</b>
                {line.when ? <small>{line.when}</small> : null}
              </span>
            </div>
          </PickLine>
        ))}
      </div>
      <div className="pick-dock no-print">
        {moving && count > 0 ? (
          <div className="voy-record-to">
            {elsewhere.map((other) => (
              <Button
                key={other.id}
                className="btn"
                data-voyrecdest={other.id}
                onClick={() => {
                  for (const id of chosen) moveRecord(kind, id, other.id);
                  onChosen(null);
                  toast(
                    `${linesWord(count, 'déplacée')} ${tr('dans')} ${other.name}`,
                  );
                }}
              >
                {other.name}
              </Button>
            ))}
          </div>
        ) : null}
        <div className="sw-confirm sw-menu pick-bar">
          <Button
            choice
            className="btn on"
            data-voyrecpick={kind}
            aria-pressed
            onClick={() => onChosen(null)}
          >
            ☑<small>{tr('Sélectionner')}</small>
          </Button>
          {elsewhere.length > 0 ? (
            <Button
              className={moving ? 'btn on' : 'btn'}
              data-voyrecpickto={kind}
              disabled={count === 0}
              onClick={() => setMoving(!moving)}
            >
              <small>{`${tr('Déplacer')} (${count})`}</small>
            </Button>
          ) : null}
          <Button
            className="btn"
            data-voyrecpickout={kind}
            disabled={count === 0}
            onClick={() => {
              for (const id of chosen) moveRecord(kind, id, undefined);
              onChosen(null);
              toast(linesWord(count, 'retirée'));
            }}
          >
            <small>{`${tr('Retirer')} (${count})`}</small>
          </Button>
          <HoldDeleteButton
            compact
            className="btn danger"
            data-voyrecpickdel={kind}
            disabled={count === 0}
            onDelete={() => {
              for (const id of chosen) deleteRecord(kind, id);
              const left = remaining();
              const done = chosen.filter((id) => !left.has(id)).length;
              onChosen(null);
              if (done > 0) toast(linesWord(done, 'supprimée'));
            }}
          >
            🗑<small>{`${tr('Supprimer')} (${count})`}</small>
          </HoldDeleteButton>
        </div>
      </div>
    </>
  );
}

/**
 * Screen `vrecs` (a cruise › Enregistrements › Traces, Routes, Routages or
 * Marques): its records of that kind. Read: a touch opens one. With the
 * pencil at the top: move one to another cruise or outing, rename it,
 * delete it, or add one made before; the green ✔ ends.
 * @returns The screen content.
 */
export function VoyageRecordListPage() {
  useSignals();
  const tr = useTr();
  const arg: unknown = state.view.viewArg.value;
  const info = recordKind(typeof arg === 'string' ? arg : null);
  const voyage = state.data.voyages.value;
  const mine = voyage.id
    ? recordLines(info.kind, voyageRecords(voyage.id))
    : [];
  const { editing, validate } = useChapterEdit(undefined, mine.length === 0);
  // The lines checked while picking (rule F11); null: not picking.
  const [chosen, setChosen] = useState<string[] | null>(null);
  // The ✔ that ends the changes ends the picking too.
  if (!editing && chosen) setChosen(null);
  const back = (
    <PageBack
      label={voyageBack()}
      data-go="voyage"
      onClick={() => {
        buzz();
        go('voyage');
      }}
    >
      {tr(voyageBack())}
    </PageBack>
  );
  if (!voyage.id) {
    return (
      <>
        {back}
        <NoVoyage />
      </>
    );
  }
  const word = voyage.lake ? 'sortie' : 'croisière';
  const free = recordLines(info.kind, freeRecords());
  const elsewhere: Elsewhere[] = state.data.voyageStore.value.list
    .filter((item) => item.id !== voyage.id)
    .map((item) => ({
      id: item.id,
      name: `${item.lake ? '🏞' : '⛵'} ${item.name}`,
    }));
  return (
    <>
      {back}
      {validate}
      <PageTitle
        helps={[
          `Les ${info.title.toLowerCase()} de la ${word}. Toucher : l’ouvrir. Le crayon en haut permet de les déplacer dans une autre croisière ou sortie, de les renommer, de les supprimer (elles restent 30 jours dans Paramétrages › Poubelle) ou d’y ajouter celles d’avant ; « ☑ Sélectionner » en fait plusieurs d’un coup ; la coche verte termine.`,
        ]}
      >
        {`${info.icon} ${info.title} · ${mine.length}`}
      </PageTitle>
      <h2 className="sub-h">{voyage.name}</h2>
      {mine.length === 0 ? (
        <EmptyList>{`Aucune ligne dans cette ${word} pour l’instant.`}</EmptyList>
      ) : null}
      {editing && chosen ? (
        <RecordPicker
          kind={info.kind}
          lines={mine}
          chosen={chosen}
          elsewhere={elsewhere}
          voyageId={voyage.id}
          onChosen={setChosen}
        />
      ) : null}
      <div className="voy-records" hidden={Boolean(editing && chosen)}>
        {mine.map((line) =>
          editing ? (
            <EditLine
              key={line.id}
              kind={info.kind}
              line={line}
              elsewhere={elsewhere}
            />
          ) : (
            <Button
              key={line.id}
              className="btn big voy-record-open"
              data-voyrecopen={`${info.kind}:${line.id}`}
              onClick={() => openRecord(info.kind, line.id)}
            >
              {`${info.icon} ${line.name}`}
              {line.when ? <small>{line.when}</small> : null}
            </Button>
          ),
        )}
      </div>
      {editing && !chosen && mine.length > 1 ? (
        <ButtonRow>
          <Button
            choice
            className="btn"
            data-voyrecpick={info.kind}
            aria-pressed={false}
            onClick={() => setChosen([])}
          >
            {tr('☑ Sélectionner')}
          </Button>
        </ButtonRow>
      ) : null}
      {editing && !chosen ? (
        <>
          <h2 className="sub-h">{tr(`＋ Ajouter à la ${word}`)}</h2>
          {free.length === 0 ? (
            <HelpText>Rien d’autre à ajouter.</HelpText>
          ) : (
            <div className="voy-records">
              {free.map((line) => (
                <div
                  key={line.id}
                  className="voy-record"
                  data-voyrec={`${info.kind}:${line.id}`}
                >
                  <span className="voy-record-text">
                    <b>{line.name}</b>
                    {line.when ? <small>{line.when}</small> : null}
                  </span>
                  <Button
                    className="btn act-add"
                    data-voyrecadd={`${info.kind}:${line.id}`}
                    onClick={() => {
                      buzz();
                      moveRecord(info.kind, line.id, voyage.id);
                    }}
                  >
                    {tr('＋ Ajouter')}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </>
  );
}
