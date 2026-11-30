import { marginVal, pairConv, pairManual } from '../lib/boatValues.ts';
import { frN, num } from '../lib/format.ts';

import { CE_CATEGORY_HELP } from './boatDataFields.ts';
import type { FieldDefinition } from './field.ts';
import { numField as n } from './field.ts';

/** Factor between kilowatts and metric horsepower. */
const CH_PER_KW = 1.359_62;

/**
 * A kW field and its horsepower twin, each computed from the other.
 * @param kwKey - Key of the kW field.
 * @param chKey - Key of the ch field.
 * @param label - Label of the kW field.
 * @param frame - Shared frame.
 * @param extra - Flags of both fields (gasOnly, elecOnly).
 * @returns The two field definitions.
 */
export function powerPair(
  kwKey: string,
  chKey: string,
  label: string,
  frame: string,
  extra: Partial<FieldDefinition>,
): FieldDefinition[] {
  return [
    n(kwKey, label, 'kW', {
      frame,
      ...extra,
      rule: () => 'calcul : ch ÷ 1,36',
      auto: (data) => pairConv(data[chKey], 1 / CH_PER_KW, 1),
      pair: chKey,
      manual: (data) => pairManual(data, kwKey, chKey, kwKey),
    }),
    n(chKey, '', 'ch', {
      unitOnly: true,
      frame,
      ...extra,
      rule: () => 'calcul : kW × 1,36',
      auto: (data) => pairConv(data[kwKey], CH_PER_KW, 1),
      pair: kwKey,
      manual: (data) => pairManual(data, chKey, kwKey, kwKey),
    }),
  ];
}

/** Technical sheet fields, at the top of the "Informations" section (legacy `TECH_FIELDS`). */
export const TECH_FIELDS: readonly FieldDefinition[] = [
  // The berth of the boat, first line (Corban, 29/11: from Port d’attache).
  {
    key: 'berth',
    label: 'Quai n°, estacade n°',
    type: 'line',
    grow: true,
    frame: 'berth',
  },
  { key: 'berthPlace', label: 'N° de place', type: 'line', frame: 'berth' },
  {
    key: 'builder',
    label: 'Constructeur',
    type: 'line',
    grow: true,
    wide: true,
  },
  {
    key: 'architect',
    label: 'Architecte',
    type: 'line',
    grow: true,
    wide: true,
  },
  { key: 'hin', label: 'N° CIN/HIN', type: 'line', grow: true, wide: true },
  n('category', 'Nombre maximal de personnes à bord', 'personnes', {
    wide: true,
  }),
  // Typed freely, A, B, C or D (Corban, 29/11).
  {
    key: 'ceCategory',
    label: 'Catégorie de conception CE',
    type: 'line',
    grow: true,
    wide: true,
    placeholder: 'A, B, C ou D',
    help: CE_CATEGORY_HELP,
  },
  {
    key: 'ceId',
    label: 'Identification CE',
    type: 'line',
    grow: true,
    wide: true,
  },
  { key: 'flag', label: 'Pavillon', type: 'line', grow: true },
  {
    key: 'homePort',
    label: 'Bureau de port d’attache',
    type: 'line',
    grow: true,
  },
  {
    key: 'flagNo',
    label: 'N° de francisation',
    type: 'line',
    grow: true,
    wide: true,
  },
  {
    key: 'reg',
    label: 'Numéro d’immatriculation',
    type: 'line',
    grow: true,
    wide: true,
  },
  n('lhull', 'Longueur de coque (LH)', 'm', {
    frame: 'lw',
    lock: true,
    rule: (settings) =>
      `calcul : longueur hors-tout − ${frN(marginVal(settings, 'coquePct'))} %`,
    auto: (data, settings) => {
      const length = num(data.loa) ?? num(pairConv(data.loaFt, 0.3048, 2));
      return length == null
        ? ''
        : frN(
            Math.round(
              length * (1 - marginVal(settings, 'coquePct') / 100) * 100,
            ) / 100,
          );
    },
  }),
  n('lwl', 'Longueur flottaison (LWL)', 'm', { lock: true, frame: 'lw' }),
  n('displ', 'Déplacement lège', 'kg', { frame: 'displ' }),
  n('keelWeight', 'dont quille', 'kg', { frame: 'displ' }),
  {
    key: 'keelType',
    label: 'Type de quille',
    type: 'line',
    grow: true,
    wide: true,
    placeholder: 'à bulbe, à aileron, bi-quille, etc.',
  },
  {
    key: 'anchor',
    label: 'Ancre (type, chaîne)',
    type: 'line',
    grow: true,
    frame: 'anc',
  },
  n('anchorKg', 'Poids de l’ancre', 'kg', { frame: 'anc' }),
  {
    key: 'rig',
    label: 'Type de bateau',
    type: 'line',
    grow: true,
    wide: true,
    frame: 'rig',
  },
  // « Type » moved here, under « Type de bateau » (Corban, 29/11).
  {
    key: 'hullType',
    label: 'Type',
    type: 'choice',
    options: [['Monocoque'], ['Multicoque'], ['Dériveur']],
    cycle: true,
    wide: true,
  },
  {
    key: 'rigging',
    label: 'Gréement',
    type: 'line',
    grow: true,
    wide: true,
    frame: 'rig',
    placeholder: 'ex. sloop en tête de mât, fractionné',
  },
  n('sails', 'Surface de voilure au près', 'm²', { wide: true, frame: 'rig' }),
];

/** Radio fields hidden in inland waters. */
export const WATERS_SEA_ONLY: readonly string[] = [
  // No Radio VHF for a lake boat (Corban, 29/11).
  'mmsi',
  'callsign',
  'vhfMarina',
  'coastStation',
  'desc',
];
