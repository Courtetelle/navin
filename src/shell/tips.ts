import { signal } from '@preact/signals-react';

import { railsScreen } from '../lib/useWide.ts';
import { state, toast } from '../state/index.ts';
import { store } from '../storage/store.ts';

/** Element highlighted by the boot tip: a tab key, `gear` or `clock`. */
export const tipFocus = signal<string | null>(null);

const TIPS: ReadonlyArray<readonly [string | null, string]> = [
  [
    'tracker',
    'NavIn : touchez plusieurs fois pour faire défiler ses choix (Météo, Téléphone ou VHF ; la trace a son propre bouton START) · appui long sur un choix : il se lance · toucher ailleurs : retour à NavIn · appui long sur le logo : change la zone de navigation',
  ],
  [
    'more',
    'Données : toutes vos fiches · bateaux, équipiers·ères, équipages, check-lists, traces, cartes et documents',
  ],
  [
    'sos',
    'SOS : un toucher ouvre les outils de secours de la zone · homme à la mer, alphabet, téléphone ou VHF',
  ],
  ['gear', 'Curseurs : les Paramétrages · appui long : mode nuit ou mode jour'],
  [
    'clock',
    'L’heure : en mer en UTC, sur un lac en heure légale · un toucher passe de l’une à l’autre et le choix reste · appui long : lever et coucher du soleil en heure légale',
  ],
  [
    null,
    'Les bulles se déplacent au doigt · un toucher les ferme · les pastilles d’aide « i » se masquent dans les Paramétrages (Zone de carte, Langue, Préférences d’affichage)',
  ],
];

/** The same buttons on the landscape tablet, where they work otherwise. */
const WIDE_TIPS: Readonly<Record<string, string>> = {
  tracker:
    'NavIn : un toucher ramène la carte (Téléphone ou VHF : sous Météo sur la tablette couchée, sinon NavIn le déroule ; Données et Paramétrages : sous Météo en paysage, sinon en fin de rangée) · son logo montre la zone · appui long : Atlantique, Méditerranée ou Lacs',
  gear: 'Curseurs : les Paramétrages de l’écran, en haut · appui long : mode nuit ou mode jour',
};

function wide(): boolean {
  return railsScreen();
}

/**
 * 1.5 s after the start, one tip presents a button of the top bar, the next
 * one at the next start, each once (prep.js:234-251, index in `ldb.tipIdx`).
 * @returns Cancels the pending tip.
 */
export function scheduleBootTip(): () => void {
  const timer = setTimeout(showBootTip, 1500);
  return () => clearTimeout(timer);
}

function showBootTip(): void {
  if (state.view.tracking.value || state.preferences.settings.value.noHelpI) {
    return;
  }
  const index = Number(store.raw('ldb.tipIdx') || 0) || 0;
  const tip = TIPS[index];
  if (!tip) return;
  store.setRaw('ldb.tipIdx', String(index + 1));
  const [target, text] = tip;
  const message = (wide() && WIDE_TIPS[target ?? '']) || text;
  toast(message);
  if (!target) return;
  tipFocus.value = target;
  setTimeout(() => {
    if (tipFocus.value === target) tipFocus.value = null;
  }, 6000);
}
