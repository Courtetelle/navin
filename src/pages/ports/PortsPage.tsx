import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { EmptyList } from '../../components/shared/EmptyList.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { HoldDeleteButton } from '../../components/shared/HoldDeleteButton.tsx';
import { ListSearch } from '../../components/shared/ListSearch.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { matchesSearch } from '../../components/shared/listSearch.ts';
import type { HomePort } from '../../features/voyages/homePorts.ts';
import {
  PORT_KEYS,
  addHomePort,
  homePorts,
  patchHomePort,
  removeHomePort,
} from '../../features/voyages/homePorts.ts';
import { useChapterEdit } from '../../features/voyages/useChapterEdit.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { portPlace } from '../../model/portSheet.ts';
import { infoFieldsOf } from '../../model/voyages.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { go } from '../../shell/router.ts';
import { state } from '../../state/index.ts';

import {
  PortAsk,
  PortSheetEdit,
  PortSheetView,
  PortValue,
} from './PortSheet.tsx';

/**
 * The fields of a port, by its waters.
 * @param lake - A lake port.
 * @returns Key, label and kind of each.
 */
function portFields(lake: boolean) {
  return infoFieldsOf(lake).filter(([key]) => PORT_KEYS.includes(key));
}

/**
 * The cruises and outings whose home port it is.
 * @param id - The port.
 * @returns Their names.
 */
function homeOf(id: string): string[] {
  return state.data.voyageStore.value.list
    .filter((voyage) => voyage.homePort === id)
    .map((voyage) => voyage.name);
}

/**
 * One port of the list, as a label (Corban, 13/12/2026): its name, then its
 * place when it is not the name, its region and its country, from « Lieu »;
 * touched, it unrolls what was gathered, and under the pencil ✎ of the page
 * its sheet to fill, like the boats.
 * @param props - The port.
 * @param props.port - The port.
 * @param props.editing - The pencil of the page is on.
 * @param props.fresh - Just added: open.
 * @returns The label and its content.
 */
function PortCard({
  port,
  editing,
  fresh,
}: {
  port: HomePort;
  editing: boolean;
  fresh: boolean;
}) {
  const tr = useTr();
  const [open, setOpen] = useState(fresh);
  const where = portPlace(port.name, port.fields.lieu);
  return (
    <details
      className="section port-card"
      data-port={port.id}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className="port-nm">{`${port.lake ? '🏞' : '⚓'} ${port.name || tr('Nouveau port')}`}</span>
        {where ? <small>{where}</small> : null}
      </summary>
      {editing ? <PortEdit port={port} /> : <PortReading port={port} />}
    </details>
  );
}

function PortReading({ port }: { port: HomePort }) {
  const tr = useTr();
  const lines = portFields(port.lake).filter(([key]) =>
    port.fields[key]?.trim(),
  );
  const home = homeOf(port.id);
  return (
    <section className="field voy-plan">
      {home.length > 0 ? (
        <HelpText>{`Port d’attache de : ${home.join(', ')}`}</HelpText>
      ) : null}
      {lines.length > 0 ? (
        <dl className="voy-lines">
          {lines.map(([key, label, kind]) => (
            <div key={key} className="voy-line">
              <dt>{tr(label)}</dt>
              <dd>
                <PortValue port={port} field={key} tel={kind === 'tel'} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <PortSheetView port={port} />
    </section>
  );
}

function PortEdit({ port }: { port: HomePort }) {
  const tr = useTr();
  const [name, setName] = useState(port.name);
  return (
    <section className="field voy-plan">
      <div className="cgrid">
        <div className="cf wide">
          <label htmlFor={`pt-${port.id}-name`}>{tr('Nom du port')}</label>
          <input
            id={`pt-${port.id}-name`}
            className="text"
            value={name}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
            onBlur={() => {
              if (name.trim()) patchHomePort(port.id, { name: name.trim() });
              else setName(port.name);
            }}
          />
        </div>
        <PortAsk port={port} />
        {portFields(port.lake).map(([key, label, kind]) => (
          <div key={key} className="cf wide">
            <label htmlFor={`pt-${port.id}-${key}`}>{tr(label)}</label>
            <input
              id={`pt-${port.id}-${key}`}
              className="text"
              type={kind === 'tel' || kind === 'url' ? kind : 'text'}
              value={port.fields[key] ?? ''}
              autoComplete="off"
              onChange={(event) =>
                patchHomePort(port.id, {
                  fields: { [key]: event.target.value },
                })
              }
            />
          </div>
        ))}
        <PortSheetEdit port={port} />
      </div>
      <ButtonRow>
        <HoldDeleteButton
          className="btn danger"
          data-portdel={port.id}
          onClick={buzz}
          onDelete={() => removeHomePort(port.id)}
        >
          {tr('🗑 Supprimer ce port')}
        </HoldDeleteButton>
      </ButtonRow>
    </section>
  );
}

/**
 * Screen `ports` (data › Liste des ports, Corban 29-30/11): the ports, sea
 * and lake, like the boats. A cruise or outing ticks its home port among
 * them in « Port d’attache ». The pencil at the top adds, changes or erases.
 * @returns The screen content.
 */
export function PortsPage() {
  useSignals();
  const tr = useTr();
  const { list } = homePorts.value;
  const { editing, validate } = useChapterEdit(undefined, list.length === 0);
  const [query, setQuery] = useState('');
  const [added, setAdded] = useState<string | null>(null);
  const found = (port: (typeof list)[number]) =>
    editing || matchesSearch(query, port.name, ...Object.values(port.fields));
  const groups = [
    { lake: false, title: '⚓ Ports maritimes' },
    { lake: true, title: '🏞 Ports lacustres' },
  ];
  return (
    <>
      <PageBack
        label="◀ data"
        data-go="more"
        onClick={() => {
          buzz();
          go('more');
        }}
      >
        {tr('◀ data')}
      </PageBack>
      {validate}
      <PageTitle
        helps={[
          'Les ports où l’on part, comme la liste des bateaux. Dans une croisière ou une sortie, « Port d’attache » montre cette liste : cocher un port en fait son port d’attache et reprend son nom, sa VHF, ses téléphones et son site.',
          'Fiche d’escale : au crayon ✎, « Demander la fiche à une IA » copie la demande pour Claude, Gemini, ChatGPT ou Le Chat ; le bloc FICHE NAVIN de sa réponse, collé dans « Réponse de l’IA », remplit le port. Chaque ligne cite sa source [n] ; la fiche reste « À vérifier » jusqu’à « Vérifiée ».',
        ]}
      >
        ⚓ Liste des ports
      </PageTitle>
      {editing ? null : (
        <ListSearch
          id="portsSearch"
          count={list.length}
          value={query}
          onChange={setQuery}
        />
      )}
      {groups.map((group) => {
        const ports = list.filter(
          (port) => port.lake === group.lake && found(port),
        );
        if (ports.length === 0 && !editing) return null;
        return (
          <div key={group.title} className="ports-group">
            <h3>{tr(group.title)}</h3>
            {ports.map((port) => (
              <PortCard
                key={port.id}
                port={port}
                editing={editing}
                fresh={port.id === added}
              />
            ))}
            {editing ? (
              <ButtonRow>
                <Button
                  className="btn big act-add"
                  data-portadd={group.lake ? 'lake' : 'sea'}
                  onClick={() => {
                    buzz();
                    setAdded(addHomePort('', group.lake).id);
                  }}
                >
                  {tr(group.lake ? '＋ Port lacustre' : '＋ Port maritime')}
                </Button>
              </ButtonRow>
            ) : null}
          </div>
        );
      })}
      {list.length === 0 && !editing ? (
        <EmptyList>Aucun port pour l’instant : touchez le crayon ✎.</EmptyList>
      ) : null}
      {list.length > 0 && !list.some(found) ? (
        <EmptyList>Aucun port ne correspond à la recherche.</EmptyList>
      ) : null}
    </>
  );
}
