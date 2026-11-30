import { useSignals } from '@preact/signals-react/runtime';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { go } from '../../shell/router.ts';
import { patchVoyage, state, toast } from '../../state/index.ts';

import {
  addHomePort,
  chooseHomePort,
  homePorts,
  portFieldsOf,
} from './homePorts.ts';
import { voyageWord } from './voyageWords.ts';

/**
 * The list of the ports in « Port d’attache » (✔ mode): a tick marks the
 * home port of the cruise or outing and fills its fields; the port typed
 * here can join the list (Corban, 30/11).
 * @returns The block.
 */
export function HomePortPicker() {
  useSignals();
  const tr = useTr();
  const voyage = state.data.voyages.value;
  const lake = voyage.lake === true;
  const ports = homePorts.value.list.filter((port) => port.lake === lake);
  const typed = voyage.info.ports?.trim() ?? '';
  const known = homePorts.value.list.some(
    (port) => port.name.toLowerCase() === typed.toLowerCase(),
  );
  return (
    <section className="field voy-ports" data-voyports>
      <h3>{tr('⚓ Liste des ports')}</h3>
      {ports.length === 0 ? (
        <HelpText>
          {`Aucun port ${lake ? 'lacustre' : 'maritime'} dans la liste : remplissez les champs ci-dessous puis « Ajouter à la liste des ports ».`}
        </HelpText>
      ) : (
        <>
          <HelpText>
            {`Cocher le port d’attache de la ${voyageWord()} : son nom, sa VHF, ses téléphones et son site remplissent les champs.`}
          </HelpText>
          <ButtonRow className="row c2">
            {ports.map((port) => {
              const on = voyage.homePort === port.id;
              return (
                <Button
                  key={port.id}
                  className={`btn big ${on ? 'on' : ''}`}
                  data-voyport={port.id}
                  onClick={() => {
                    buzz();
                    if (on) {
                      patchVoyage(voyage.id, (draft) => {
                        delete draft.homePort;
                      });
                    } else {
                      chooseHomePort(voyage.id, port);
                      toast(`« ${port.name} » : port d’attache`);
                    }
                  }}
                >
                  {on ? '☑ ' : '☐ '}
                  {port.name}
                </Button>
              );
            })}
          </ButtonRow>
        </>
      )}
      <ButtonRow className="row c2">
        {typed && !known ? (
          <Button
            className="btn act-add"
            data-voyportadd
            onClick={() => {
              buzz();
              const port = addHomePort(typed, lake, portFieldsOf(voyage.info));
              patchVoyage(voyage.id, (draft) => {
                draft.homePort = port.id;
              });
              toast(`« ${port.name} » ajouté à la liste des ports`);
            }}
          >
            {tr('＋ Ajouter à la liste des ports')}
          </Button>
        ) : null}
        <Button
          className="btn"
          data-go="ports"
          onClick={() => {
            buzz();
            go('ports');
          }}
        >
          {tr('⚓ Ouvrir la liste des ports')}
        </Button>
      </ButtonRow>
    </section>
  );
}
