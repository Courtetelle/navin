import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';

import { autoOptions, saveAutoOptions } from './autoRoute.ts';
import { RULES, routingRules, saveRoutingRules } from './routingRules.ts';
import {
  RANK_SPANS,
  SHIFT_STEPS,
  saveShiftPrefs,
  shiftPrefs,
} from './routingShift.ts';

/**
 * The grid of the rules that choose the best departure: each one on or off
 * (a big button), and the hours of the port when it counts.
 * @returns The grid.
 */
function RulesGrid() {
  useSignals();
  const tr = useTr();
  const rules = routingRules.value;
  const hourField = (
    key: 'exitFrom' | 'exitTo' | 'entryFrom' | 'entryTo',
    text: string,
  ) => (
    <label className="rtg-port-hour">
      {tr(text)}
      <input
        className="text"
        type="time"
        data-utc=""
        data-rule-hour={key}
        value={rules[key]}
        onChange={(event) => {
          const value = event.target.value;
          if (/^\d\d:\d\d$/u.test(value)) {
            saveRoutingRules({ ...routingRules.peek(), [key]: value });
          }
        }}
      />
    </label>
  );
  return (
    <div className="rtg-rules" id="rtgRules">
      <p className="keep-help nav-hint">
        {tr('Contraintes du meilleur départ (« + optimal » / « − optimal »)')}
      </p>
      <ButtonRow className="row c2 rtg-rule-btns">
        {RULES.map(({ key, text }) => (
          <Button
            key={key}
            type="button"
            className={rules.on[key] ? 'btn on' : 'btn'}
            aria-pressed={rules.on[key]}
            data-rule={key}
            onClick={() => {
              buzz();
              saveRoutingRules({
                ...rules,
                on: { ...rules.on, [key]: !rules.on[key] },
              });
            }}
          >
            {`${rules.on[key] ? '✓ ' : ''}${tr(text)}`}
          </Button>
        ))}
      </ButtonRow>
      {rules.on.ports ? (
        <div className="rtg-port-hours">
          {hourField('exitFrom', 'Sortie du port dès')}
          {hourField('exitTo', 'jusqu’à')}
          {hourField('entryFrom', 'Rentrée au port dès')}
          {hourField('entryTo', 'jusqu’à')}
        </div>
      ) : null}
      <HelpText>
        {tr(
          'Le classement des départs (appui long sur le bouton du milieu du routage) met d’abord les routages qui respectent toutes les contraintes allumées, du plus rapide au plus lent, le moteur comptant moitié plus (deux fois et demie quand la voile est favorisée) ; viennent ensuite ceux qui en enfreignent le moins. Orages : CAPE de 500 J/kg ou plus. Force 7 : vent moyen de 27 nd ou plus. Vagues : hauteur sur longueur (période) au-delà de 1/7. Courant : vitesse fond sous 4 nd quand le courant ralentit le bateau. Dans le classement, le bouton ⚖ « assouplir » admet comme risque la contrainte qui retarde le plus le meilleur départ, et dit laquelle ; l’étiquette du routage la rappelle, avec les contraintes non respectées.',
        )}
      </HelpText>
    </div>
  );
}

/** The margins to the shore offered, metres. */
const MARGINS: readonly number[] = [50, 100, 200, 500];

/**
 * Routes: ✓ Terminer rounds the land first, at a margin to the shore.
 * @returns The settings.
 */
function AroundLand() {
  const tr = useTr();
  const [options, setOptions] = useState(autoOptions);
  const keep = (next: typeof options) => {
    buzz();
    saveAutoOptions(next);
    setOptions(next);
  };
  return (
    <>
      <p className="keep-help nav-hint">
        {tr('⛵ Routes : contourner la terre à « ✓ Terminer »')}
      </p>
      <ButtonRow className="row c2 rtg-around">
        {[true, false].map((on) => (
          <Button
            key={String(on)}
            type="button"
            className={options.aroundOnDone === on ? 'btn on' : 'btn'}
            aria-pressed={options.aroundOnDone === on}
            data-around={on ? 'on' : 'off'}
            onClick={() => keep({ ...options, aroundOnDone: on })}
          >
            {tr(on ? 'Oui' : 'Non')}
          </Button>
        ))}
      </ButtonRow>
      <p className="keep-help nav-hint">{tr('Marge à la côte')}</p>
      <ButtonRow className="row c4 rtg-margins">
        {MARGINS.map((metres) => (
          <Button
            key={metres}
            type="button"
            className={options.marginM === metres ? 'btn on' : 'btn'}
            aria-pressed={options.marginM === metres}
            data-margin={metres}
            onClick={() => keep({ ...options, marginM: metres })}
          >
            {`${metres} m`}
          </Button>
        ))}
      </ButtonRow>
      <HelpText>
        {tr(
          'Avec une carte hors ligne (Fonds de cartes) qui couvre la route, « ✓ Terminer » déplace d’abord les segments qui coupent la terre, à la marge choisie, et laisse la route ouverte pour la voir ; un second « ✓ Terminer » la ferme. Roches et hauts-fonds ne sont pas évités : vérifiez sur la carte marine.',
        )}
      </HelpText>
    </>
  );
}

function stepName(minutes: number): string {
  return minutes >= 60 ? `${minutes / 60} h` : `${minutes} min`;
}

/**
 * Paramétrages › Routages: how the ▲ ▼ arrows beside a routing shown on the
 * map move its ETD, by how many minutes, and over how many next hours the
 * routings are sorted by efficiency. Big buttons, easy
 * to touch on a boat that pitches and heels.
 * @returns The section.
 */
export function RoutingShiftSection() {
  useSignals();
  const tr = useTr();
  const prefs = shiftPrefs.value;
  return (
    <div className="field" id="rtgShiftPrefs">
      <p className="keep-help nav-hint">{tr('Incrément des flèches ▲ ▼')}</p>
      <ButtonRow className="row c3 rtg-steps">
        {SHIFT_STEPS.map((minutes) => (
          <Button
            key={minutes}
            type="button"
            className={minutes === prefs.stepMin ? 'btn on' : 'btn'}
            aria-pressed={minutes === prefs.stepMin}
            data-step={minutes}
            onClick={() => {
              buzz();
              saveShiftPrefs({ ...prefs, stepMin: minutes });
            }}
          >
            {stepName(minutes)}
          </Button>
        ))}
      </ButtonRow>
      <p className="keep-help nav-hint">
        {tr('Plage du classement des routages les plus optimaux')}
      </p>
      <ButtonRow className="row c3 rtg-spans">
        {RANK_SPANS.map((hours) => (
          <Button
            key={hours}
            type="button"
            className={hours === prefs.rankHours ? 'btn on' : 'btn'}
            aria-pressed={hours === prefs.rankHours}
            data-span={hours}
            onClick={() => {
              buzz();
              saveShiftPrefs({ ...prefs, rankHours: hours });
            }}
          >
            {tr(`${hours} prochaines heures`)}
          </Button>
        ))}
      </ButtonRow>
      <HelpText>
        {tr(
          'Un routage affiché sur la carte a ses boutons à droite. Le bouton du milieu donne le routage « Départ imminent » : en partant maintenant, refait toutes les 10 minutes ; ▼ est alors grisé. ▲ décale le départ de l’incrément choisi et refait le routage avec la météo des nouvelles heures ; le bouton devient « Départ à 21h30 », le toucher revient à « Départ imminent ». ▼ avance le départ, jamais avant maintenant. Un appui long sur le bouton du milieu le met en vert : les routages de la plage choisie (6, 12 ou 24 prochaines heures) sont classés du plus optimal au moins optimal selon les contraintes ci-dessous, « − optimal » et « + optimal » passent de l’un à l’autre, un toucher revient au plus optimal, un nouvel appui long en sort. En départ imminent, le bouton 🌬⚡ affiche par-dessus le vent mesuré (LiveMétéo) et les orages détectés. Les chiffres du routage sont sur une étiquette à déplacer du doigt. Un appui long sur une flèche ouvre ces réglages.',
        )}
      </HelpText>
      <RulesGrid />
      <AroundLand />
    </div>
  );
}
