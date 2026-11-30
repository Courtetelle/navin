/** Channels and their use (legacy `VHF_CHANNELS`). */
export const VHF_CHANNELS: ReadonlyArray<readonly [string, string]> = [
  [
    '16',
    'Appel et détresse, veille permanente. Pas de conversation : on s’y appelle puis on dégage.',
  ],
  [
    '72 · 77',
    'Bateau à bateau entre plaisanciers : les plus utilisés en Europe.',
  ],
  [
    '06 · 08',
    'Bateau à bateau aussi (le 06 peut servir aux secours avec les aéronefs : le libérer à la demande).',
  ],
  ['09', 'Ports de plaisance et capitaineries (souvent, en France notamment).'],
  ['12 · 14', 'Ports de commerce, services portuaires.'],
  [
    '13',
    'Passerelle à passerelle entre navires de commerce (sécurité de la navigation).',
  ],
  ['70', 'ASN (appel numérique) seulement, jamais en phonie.'],
];

/** What the example dialogue says of the calling boat. */
export interface DialogBoat {
  /** Boat name, in capitals. */
  boat: string;
  /** Call sign as said, figures in brackets, or `''`. */
  callsignSaid: string;
  /** MMSI as said, figures in brackets, or `''`. */
  mmsiSaid: string;
  /** People on board, or a placeholder. */
  pob: string | number;
  /** Radio description (hull, sails), in English. */
  desc: string;
  /** Radio description, in French. */
  descFr: string;
}

/**
 * Example dialogue: speaker, channel, English, French (legacy `VHF_DIALOG`).
 * The calling boat is the one of the active cruise: name, call sign, MMSI,
 * hull and sails, people on board (Corban, 29/11).
 * @param me - Boat calling.
 * @param other - Boat called.
 * @returns The turns; a `—` speaker marks a stage direction.
 */
export function vhfDialog(
  me: Readonly<DialogBoat>,
  other: string,
): ReadonlyArray<readonly [string, string, string, string]> {
  const { boat, callsignSaid, mmsiSaid, pob, desc, descFr } = me;
  const sign = callsignSaid ? `, call sign ${callsignSaid}` : '';
  const signFr = callsignSaid ? `, indicatif ${callsignSaid}` : '';
  return [
    [
      'A',
      '16',
      `${other}, ${other}, ${other}, this is ${boat}, ${boat}, ${boat}${sign}. Over.`,
      `${other} ×3, ici ${boat} ×3${signFr}. À vous.`,
    ],
    [
      'B',
      '16',
      `${boat}, this is ${other}. Over.`,
      `${boat}, ici ${other}. À vous.`,
    ],
    [
      'A',
      '16',
      `${other}, this is ${boat}. Channel 72. Over.`,
      `${other}, ici ${boat}. Canal 72. À vous.`,
    ],
    [
      'B',
      '16',
      `${boat}, this is ${other}. Channel 72, going up.`,
      `${boat}, ici ${other}. Canal 72, je commute.`,
    ],
    ['—', '', 'Les deux passent sur le 72.', ''],
    [
      'A',
      '72',
      `${other}, this is ${boat}. Over.`,
      `${other}, ici ${boat}. À vous.`,
    ],
    [
      'B',
      '72',
      `${boat}, this is ${other}. Go ahead.`,
      `${boat}, ici ${other}. Je vous écoute.`,
    ],
    [
      'A',
      '72',
      `We are coming into the bay: ${desc}, ${pob} people on board. We plan to anchor tonight. Is there enough room near you? Over.`,
      `Nous arrivons dans la baie : ${descFr}, ${pob} personnes à bord. Nous voulons mouiller ce soir. Y a-t-il de la place près de vous ? À vous.`,
    ],
    [
      'B',
      '72',
      'Yes, I can see you. Plenty of room, five metres of water, good holding. Over.',
      'Oui, je vous vois. Beaucoup de place, 5 m d’eau, bonne tenue. À vous.',
    ],
    [
      'A',
      '72',
      `Thank you.${mmsiSaid ? ` Our MMSI is ${mmsiSaid}, for a DSC call.` : ''} ${boat} back to channel 16. Out.`,
      `Merci.${mmsiSaid ? ` Notre MMSI est ${mmsiSaid}, pour un appel ASN.` : ''} ${boat} retourne sur le 16. Terminé.`,
    ],
  ];
}
