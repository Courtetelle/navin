import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import type { HomePort } from '../../features/voyages/homePorts.ts';
import {
  PORT_KEYS,
  fillHomePort,
  patchHomePort,
} from '../../features/voyages/homePorts.ts';
import { useTr } from '../../i18n/useTr.ts';
import { fmtShortDate } from '../../lib/format.ts';
import { CRUISE_PLACES } from '../../model/cruiseAreas.ts';
import { boatLength } from '../../model/goNoGo.ts';
import type { SheetPart } from '../../model/portSheet.ts';
import {
  BASIN_STATUS,
  NOTES_KEY,
  linePieces,
  parsePortSheet,
  portRequest,
  positionNote,
  positionOf,
  positionText,
  sheetPartsOf,
  sourceLinks,
  withoutCites,
} from '../../model/portSheet.ts';
import { boatById } from '../../state/boats.ts';
import { state, toast } from '../../state/index.ts';
import { AiPrompt } from '../weather/AiPrompt.tsx';

/** The parts shown under « Fiche d’escale »: not those of Port d’attache. */
function ownParts(lake: boolean): readonly SheetPart[] {
  return sheetPartsOf(lake).filter((part) => !PORT_KEYS.includes(part.key));
}

const day = (iso: string): string => fmtShortDate(new Date(`${iso}T12:00:00`));

/**
 * One line of a part: its status in small capitals (R3), its addresses as
 * links, each [n] as the link of its source.
 * @param props - The line.
 * @param props.line - Its text.
 * @param props.links - The sources by number.
 * @returns The line.
 */
function SheetLine({
  line,
  links,
}: {
  line: string;
  links: ReadonlyMap<number, string>;
}) {
  const status = BASIN_STATUS.exec(line);
  const rest = status ? line.slice(status[0].length) : line;
  return (
    <>
      {status ? <b className="port-status">{status[1]}</b> : null}
      {linePieces(rest).map((piece, index) => {
        if (piece.kind === 'text') return piece.text;
        const url = piece.kind === 'url' ? piece.text : links.get(piece.n);
        const label = piece.kind === 'url' ? piece.text : `[${piece.n}]`;
        return url ? (
          <a
            key={index}
            className={piece.kind === 'cite' ? 'port-cite' : 'voy-link'}
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            {label}
          </a>
        ) : (
          label
        );
      })}
    </>
  );
}

/**
 * A field of « Port d’attache » read under the port: a phone as the link
 * that calls it, without its [n], which follows, small, as the link of its
 * source; the rest as a line of the sheet, its addresses as links.
 * @param props - The field.
 * @param props.port - The port.
 * @param props.field - Its key.
 * @param props.tel - A phone.
 * @returns The value.
 */
export function PortValue({
  port,
  field,
  tel,
}: {
  port: HomePort;
  field: string;
  tel: boolean;
}) {
  const value = port.fields[field] ?? '';
  const links = sourceLinks(port.fields.sources);
  if (!tel) {
    return (
      <p className="voy-text port-line" data-no-hr="">
        <SheetLine line={value} links={links} />
      </p>
    );
  }
  const number = withoutCites(value);
  const cites = value.match(/\[\d+\]/gu)?.join('') ?? '';
  return (
    <>
      <a className="voy-link" href={`tel:${number.replaceAll(/[^\d+]/gu, '')}`}>
        📞 {number}
      </a>
      {cites ? (
        <small>
          <SheetLine line={cites} links={links} />
        </small>
      ) : null}
    </>
  );
}

/**
 * The text of a part: « - » lines as a list, the others as paragraphs.
 * @param props - The part.
 * @param props.text - Its text.
 * @param props.links - The sources by number.
 * @returns Its lines.
 */
function SheetText({
  text,
  links,
}: {
  text: string;
  links: ReadonlyMap<number, string>;
}) {
  const lines = text.split('\n').filter((line) => line.trim());
  const items = lines.filter((line) => line.startsWith('- '));
  if (items.length === lines.length) {
    return (
      <ul className="port-lines">
        {items.map((line) => (
          <li key={line}>
            <SheetLine line={line.slice(2)} links={links} />
          </li>
        ))}
      </ul>
    );
  }
  return lines.map((line) => (
    <p key={line} className="port-line">
      <SheetLine
        line={line.startsWith('- ') ? line.slice(2) : line}
        links={links}
      />
    </p>
  ));
}

/**
 * The state of a sheet of an AI (rule F18): « À vérifier » until the
 * sailor marks it checked.
 * @param props - The port.
 * @param props.port - The port.
 * @returns The line, or nothing without a sheet of an AI.
 */
export function SheetState({ port }: { port: HomePort }) {
  const tr = useTr();
  if (!port.ai) return null;
  return port.checked ? (
    <p className="port-ai" data-port-ai="ok">
      {`${tr('Fiche IA du')} ${day(port.ai)} · ${tr('vérifiée')}`}
    </p>
  ) : (
    <p className="port-ai" data-port-ai="todo">
      <span aria-hidden="true">🟠</span>{' '}
      <b className="bl-grav">{tr('À vérifier')}</b>
      {` · ${tr('fiche IA du')} ${day(port.ai)}`}
    </p>
  );
}

/**
 * The sheet of a port, read: « Où accoster » in sight, the rest in the
 * panel « Fiche d’escale ».
 * @param props - The port.
 * @param props.port - The port.
 * @returns The sheet, or nothing when empty.
 */
export function PortSheetView({ port }: { port: HomePort }) {
  const tr = useTr();
  const links = sourceLinks(port.fields.sources);
  const parts = ownParts(port.lake).filter(
    (part) => part.key !== 'accoster' && port.fields[part.key]?.trim(),
  );
  const notes = port.fields[NOTES_KEY]?.trim();
  const accoster = port.fields.accoster?.trim();
  const where = positionOf(port.fields.position);
  return (
    <>
      <SheetState port={port} />
      {accoster ? (
        <div className="port-part" data-port-part="accoster">
          <h3>{tr('Où accoster')}</h3>
          <SheetText text={accoster} links={links} />
        </div>
      ) : null}
      {parts.length > 0 || notes ? (
        <details className="port-sheet" data-port-sheet={port.id}>
          <summary>{tr('Fiche d’escale')}</summary>
          {parts.map((part) => (
            <div key={part.key} className="port-part" data-port-part={part.key}>
              <h3>{tr(part.label)}</h3>
              {part.key === 'position' && where ? (
                <p className="port-line">
                  <a
                    className="voy-link"
                    href={`https://www.openstreetmap.org/?mlat=${where.lat}&mlon=${where.lon}#map=17/${where.lat}/${where.lon}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {positionText(port.fields.position ?? '')}
                  </a>{' '}
                  <SheetLine
                    line={positionNote(port.fields.position ?? '').trim()}
                    links={links}
                  />
                </p>
              ) : (
                <SheetText text={port.fields[part.key] ?? ''} links={links} />
              )}
            </div>
          ))}
          {notes ? (
            <div className="port-part" data-port-part={NOTES_KEY}>
              <h3>{tr('Remarques')}</h3>
              <SheetText text={notes} links={links} />
            </div>
          ) : null}
        </details>
      ) : null}
    </>
  );
}

/**
 * The boat and the home port of the active cruise, for the request: never
 * the boat's name nor the crew.
 * @returns What the request takes from it.
 */
function activeCruise(): {
  boat: { length: number | null; draft: number | null } | null;
  from: string | null;
} {
  const store = state.data.voyageStore.value;
  const voyage = store.list.find((item) => item.id === store.active);
  if (!voyage) return { boat: null, from: null };
  const info = boatById(voyage.boat)?.info;
  const given = info?.draft;
  const draft = Number.parseFloat(
    typeof given === 'string' || typeof given === 'number'
      ? String(given).replace(',', '.')
      : '',
  );
  return {
    boat: info
      ? {
          length: boatLength(info),
          draft: Number.isFinite(draft) && draft > 0 ? draft : null,
        }
      : null,
    from: voyage.info.ports?.trim() || null,
  };
}

const folded = (text: string): string =>
  text.normalize('NFD').replaceAll(/[̀-ͯ]/gu, '').toLowerCase();

/**
 * Where a port is, for the request: its sheet's position, else the place of
 * the cruising areas of the same name.
 * @param port - The port.
 * @returns About where, or null.
 */
function nearOf(port: HomePort): { lat: number; lon: number } | null {
  const own = positionOf(port.fields.position);
  if (own) return own;
  const name = folded(port.name);
  const place = CRUISE_PLACES.find(
    (item) => item.kind !== 'plan d’eau' && name.includes(folded(item.name)),
  );
  return place ? { lat: place.lat, lon: place.lon } : null;
}

/**
 * The request of the port's sheet and the box where its answer is pasted
 * (Corban, 11/12/2026, « Copier la demande, coller la réponse »): pasted,
 * the block fills the port and is saved at once (E7).
 * @param props - The port.
 * @param props.port - The port.
 * @returns The block.
 */
export function PortAsk({ port }: { port: HomePort }) {
  const tr = useTr();
  const [answer, setAnswer] = useState('');
  const [wrong, setWrong] = useState(false);
  const cruise = activeCruise();
  const text = portRequest({
    name: port.name,
    lake: port.lake,
    near: nearOf(port),
    boat: port.lake ? null : cruise.boat,
    from: port.lake ? null : cruise.from,
    date: fmtShortDate(new Date()),
  });
  return (
    <div className="port-ask" data-port-ask={port.id}>
      <div className="gng-actions">
        <AiPrompt
          choices={[
            {
              key: `port-${port.id}`,
              label: 'Demander la fiche à une IA',
              text,
            },
          ]}
          how="Copiée. Ouvrez une IA (la demande y est déjà, sauf Gemini où elle se colle), copiez son bloc FICHE NAVIN, puis collez-le ci-dessous."
        />
      </div>
      <div className="cf wide">
        <label htmlFor={`pt-${port.id}-ai`}>{tr('Réponse de l’IA')}</label>
        <textarea
          id={`pt-${port.id}-ai`}
          className="text"
          rows={3}
          value={answer}
          placeholder={tr('Collez ici le bloc FICHE NAVIN')}
          onChange={(event) => {
            const value = event.target.value;
            const sheet = parsePortSheet(value);
            if (sheet) {
              fillHomePort(port.id, sheet);
              setAnswer('');
              setWrong(false);
              toast(`${port.name} rempli : à vérifier`);
              return;
            }
            setAnswer(value);
            setWrong(value.trim().length > 0);
          }}
        />
      </div>
      {wrong ? (
        <p className="keep-help" data-port-wrong>
          {tr(
            'Ce n’est pas une fiche entière : copiez tout le bloc, de FICHE NAVIN à FIN FICHE NAVIN.',
          )}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The parts of the sheet while the port is changed, each in its box, and
 * « Vérifiée » once an AI filled it (rule F18).
 * @param props - The port.
 * @param props.port - The port.
 * @returns The boxes.
 */
export function PortSheetEdit({ port }: { port: HomePort }) {
  const tr = useTr();
  const parts = [
    ...ownParts(port.lake),
    { key: NOTES_KEY, label: 'Remarques', ask: '' } as SheetPart,
  ];
  return (
    <>
      <SheetState port={port} />
      {port.ai ? (
        <Button
          className={port.checked ? 'btn on' : 'btn'}
          aria-pressed={port.checked === true}
          data-port-checked={port.id}
          onClick={() => patchHomePort(port.id, { checked: !port.checked })}
        >
          {tr('Vérifiée')}
        </Button>
      ) : null}
      {parts.map((part) => (
        <div key={part.key} className="cf wide">
          <label htmlFor={`pt-${port.id}-${part.key}`}>{tr(part.label)}</label>
          {part.line ? (
            <input
              id={`pt-${port.id}-${part.key}`}
              className="text"
              value={port.fields[part.key] ?? ''}
              autoComplete="off"
              onChange={(event) =>
                patchHomePort(port.id, {
                  fields: { [part.key]: event.target.value },
                })
              }
            />
          ) : (
            <textarea
              id={`pt-${port.id}-${part.key}`}
              className="text"
              rows={Math.min(
                8,
                Math.max(2, (port.fields[part.key] ?? '').split('\n').length),
              )}
              value={port.fields[part.key] ?? ''}
              onChange={(event) =>
                patchHomePort(port.id, {
                  fields: { [part.key]: event.target.value },
                })
              }
            />
          )}
        </div>
      ))}
    </>
  );
}
