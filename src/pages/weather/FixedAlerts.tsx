import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import type { ShareFormat } from '../../components/shared/shareFormat.ts';
import { bumpIn, inMenuOrder } from '../../features/data/dataOrder.ts';
import { fixedOnMap, fixedOpened } from '../../features/map/fixedZone.ts';
import { askMapArea } from '../../features/map/pendingArea.ts';
import { SwipeRow } from '../../features/prep/index.ts';
import { shareCards } from '../../features/publish/index.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { nmText } from '../../lib/geo.ts';
import type { FixedAlert } from '../../model/fixedAlerts.ts';
import {
  FIXED_ALERTS,
  FIXED_SEAS,
  fixedBand,
} from '../../model/fixedAlerts.ts';
import { go } from '../../shell/router.ts';
import { toast } from '../../state/index.ts';
import { store } from '../../storage/store.ts';

import { byDistance, fixedDistance, fixedNear } from './fixedSort.ts';

/** The alerts hidden by the sailor (swiped, 🗑). */
const HIDDEN_KEY = 'navin.fixedHidden';

function readHidden(): string[] {
  const hidden = store.get<unknown>(HIDDEN_KEY, []);
  return Array.isArray(hidden)
    ? hidden.filter((id): id is string => typeof id === 'string')
    : [];
}

/**
 * Show the zone of an alert on the map.
 * @param alert - The alert.
 */
function showZone(alert: FixedAlert): void {
  if (!alert.zone) return;
  buzz();
  fixedOnMap.value = alert.id;
  askMapArea(alert.zone);
  go('tracker');
}

/**
 * The lines of a card, as it is shown and shared.
 * @param alert - The alert.
 * @returns `[label, text]` pairs.
 */
function cardRows(alert: FixedAlert): Array<[string, string]> {
  const rows: Array<[string, string]> = [
    ['Où', alert.where],
    ['Ce qui se passe', alert.what],
    ['Quand', alert.when],
    ['Conduite', alert.conduct],
  ];
  if (alert.check) rows.push(['À vérifier avant de partir', alert.check]);
  return rows;
}

/**
 * Share a card: an image or a PDF, in the layout of NavIn.
 * @param alert - The alert.
 * @param format - Image or PDF.
 */
async function shareCard(alert: FixedAlert, format: ShareFormat) {
  const sea = FIXED_SEAS.find(([one]) => one === alert.sea)?.[1] ?? '';
  await shareCards(
    {
      title: alert.name,
      kicker: 'Alerte fixe',
      sub: sea,
      sections: [
        { title: 'Alerte fixe', rows: cardRows(alert) },
        {
          title: 'À vérifier',
          rows: [
            [
              'Texte de travail',
              'à vérifier avec les Instructions nautiques, un almanach et les cartes',
            ],
          ],
        },
      ],
      photos: [],
      photosTitle: '',
    },
    `NavIn-alerte-${alert.id}`,
    format,
  );
}

/**
 * The fixed alerts, a list as the marks and the traces: a band per alert,
 * sea by sea; a touch opens its card, 🗺 shows its zone on the map; swiped,
 * 🗺 Sur la carte, 📤 Partager and 🗑 Masquer. A touch on the zone on the map
 * comes back here, the band blinking and its card open.
 * @returns The list.
 */
export function FixedAlerts() {
  useSignals();
  const tr = useTr();
  const [hidden, setHidden] = useState(readHidden);
  const [open, setOpen] = useState<string | null>(() => {
    const opened = fixedOpened.peek();
    fixedOpened.value = null;
    return opened;
  });
  const hide = (id: string) => {
    const next = [...hidden.filter((one) => one !== id), id];
    store.set(HIDDEN_KEY, next);
    setHidden(next);
    toast('Alerte masquée : « Réafficher » en bas de la liste');
    return true;
  };
  const shown = FIXED_ALERTS.filter(
    (alert) => !hidden.includes(alert.id) || alert.id === open,
  );
  const near = fixedNear.value;
  const toggle = (alert: FixedAlert, keys: string[]) => {
    buzz();
    if (open !== alert.id) bumpIn('fixed', keys, alert.id);
    setOpen(open === alert.id ? null : alert.id);
  };
  return (
    <div className="fixed-alerts">
      <p className="fx-draft" role="note">
        {tr(
          '⚠ Textes de travail, à vérifier avec les Instructions nautiques du SHOM, un almanach et les cartes.',
        )}
      </p>
      {near ? (
        <section className="fx-sea" data-fixed-sea="gps">
          <h2 className="fx-sea-title">
            {tr('Du plus proche au plus éloigné de votre position')}
          </h2>
          {byDistance(shown, near).map((alert, _index, all) => (
            <FixedRow
              key={alert.id}
              alert={alert}
              open={open === alert.id}
              distance={fixedDistance(alert, near)}
              onToggle={() =>
                toggle(
                  alert,
                  all.map((one) => one.id),
                )
              }
              onHide={hide}
            />
          ))}
        </section>
      ) : null}
      {(near ? [] : FIXED_SEAS).map(([sea, title]) => {
        // Alphabetical, or by use (the alerts opened most move up): the
        // button at the right of the title chooses.
        const alerts = inMenuOrder(
          'fixed',
          shown.filter((alert) => alert.sea === sea),
          (alert) => alert.id,
          (alert) => tr(alert.name),
        );
        const keys = alerts.map((alert) => alert.id);
        if (alerts.length === 0) return null;
        return (
          <section key={sea} className="fx-sea" data-fixed-sea={sea}>
            <h2 className="fx-sea-title">{tr(title)}</h2>
            {alerts.map((alert) => (
              <FixedRow
                key={alert.id}
                alert={alert}
                open={open === alert.id}
                onToggle={() => toggle(alert, keys)}
                onHide={hide}
              />
            ))}
          </section>
        );
      })}
      {hidden.length > 0 ? (
        // Same button, same place, same words as the sites (rule D9).
        <ButtonRow>
          <Button
            className="btn"
            data-fixed="unhide"
            onClick={() => {
              buzz();
              store.set(HIDDEN_KEY, []);
              setHidden([]);
              toast(
                hidden.length > 1 ? 'Alertes réaffichées' : 'Alerte réaffichée',
              );
            }}
          >
            {tr(
              `↺ Réafficher ${hidden.length === 1 ? 'l’alerte masquée' : `les ${hidden.length} alertes masquées`}`,
            )}
          </Button>
        </ButtonRow>
      ) : null}
      <HelpText>
        Les alertes fixes sont les dangers qui reviennent toujours au même
        endroit : courant de marée, plateau de roches, passe étroite, rail de
        navigation, vent local. Elles se lisent sans réseau. Toucher une bande
        ouvre sa fiche, qui commence par l’endroit. Le bouton à droite du titre
        trie la liste (alphabétique ou selon l’usage) ; le bouton GPS la trie
        toute entière, de la zone la plus proche de votre position à la plus
        éloignée. Glissée vers la gauche, une bande offre 🗺 Sur la carte
        (toucher la zone revient ici), 📤 Partager (image ou PDF) et 🗑 Masquer
        (réaffichable en bas de la liste). Les heures et les forces du jour
        (marée, coefficient, courant) restent à lire dans l’annuaire des marées
        et l’almanach.
      </HelpText>
    </div>
  );
}

/**
 * One fixed alert: its band, swiped for its menu, and its card when open.
 * @param props - The alert.
 * @param props.alert - The alert.
 * @param props.open - Its card is open.
 * @param props.distance - Its distance to the GPS position (km), when sorted by it.
 * @param props.onToggle - Open or close its card.
 * @param props.onHide - Hide it.
 * @returns The band.
 */
function FixedRow({
  alert,
  open,
  distance,
  onToggle,
  onHide,
}: {
  alert: FixedAlert;
  open: boolean;
  distance?: number;
  onToggle: () => void;
  onHide: (id: string) => boolean;
}) {
  const tr = useTr();
  const { id, name, zone, sources } = alert;
  return (
    <SwipeRow
      id={fixedBand(id)}
      name={name}
      silent
      onDelete={() => onHide(id)}
      onView={zone ? () => showZone(alert) : null}
      viewAs={{ icon: '🗺', label: 'Sur la carte' }}
      onShare={(format) => {
        void shareCard(alert, format);
      }}
    >
      <div
        className={
          open ? 'section mark-item fx-row open' : 'section mark-item fx-row'
        }
        data-fixed={id}
      >
        <div className="fx-band">
          <button
            type="button"
            className="mark-head"
            aria-expanded={open}
            aria-label={tr(`${name} · toucher : la fiche`)}
            onClick={onToggle}
          >
            <span className="mk-text">
              <b className="b-nm">{tr(name)}</b>
            </span>
            {distance !== undefined && Number.isFinite(distance) ? (
              <span className="fx-dist">
                {distance === 0 ? tr('ici') : nmText(distance)}
              </span>
            ) : null}
            <span className="fx-open" aria-hidden="true">
              {open ? '▾' : '▸'}
            </span>
          </button>
        </div>
        {open ? (
          <div className="fx-card" data-fixed-card={id}>
            {cardRows(alert).map(([label, text]) => (
              <p key={label}>
                <b>{tr(`${label} : `)}</b>
                {tr(text)}
              </p>
            ))}
            {sources?.length ? (
              <small className="fx-sources">
                {tr('Sources : ')}
                {sources.map(([label, url], index) => (
                  <span key={url}>
                    {index > 0 ? ' · ' : ''}
                    <a href={url} target="_blank" rel="noreferrer">
                      {tr(label)}
                    </a>
                  </span>
                ))}
              </small>
            ) : null}
          </div>
        ) : null}
      </div>
    </SwipeRow>
  );
}
