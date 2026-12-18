/**
 * What each named wind of the bulletin is (Corban, 11/12/2026): beside each
 * wind that a line names, a ⓘ tells its direction, strength, season,
 * conditions and water, then when NavIn gives the name. The Léman winds say
 * the same words as the screen Règles du Léman, which reads them here.
 */

/** A named wind: how a line names it, what it is, when NavIn names it. */
export interface NamedWind {
  /** Its key. */
  key: string;
  /** Its name, as the lines write it (case aside). */
  name: string;
  /** What it is: direction, strength, season, conditions, water. */
  what: string;
  /** When NavIn gives the name (`lemanWind`, `provenceWind`). */
  navin: string;
}

/** The winds the bulletin can name, the Léman then Provence. */
export const NAMED_WINDS: readonly NamedWind[] = [
  {
    key: 'bise',
    name: 'bise',
    what: 'Bise (nord-est) : vent de beau temps, froid et sec. Une fois établie, elle souffle en rafales sans interruption.',
    navin: 'vent de 20 à 80°, de 5 nœuds et plus.',
  },
  {
    key: 'joran',
    name: 'joran',
    what: 'Joran (nord-ouest, depuis le Jura) : vent de chute qui dévale le Jura vers le lac, derrière un front froid toute l’année, sous un orage du Jura en été. Imprévisible, avec de fortes rafales dès le début. Il est souvent annoncé par de gros cumulus noirs sur le Jura et une baisse rapide de la température.',
    navin:
      'l’air à 850 hPa (≈ 1 500 m) au-dessus du Jura vaudois refroidit de 3 °C ou plus en 6 h, ou un front froid des cartes du DWD atteint le Jura, la pression à Besançon dépasse celle de Genève d’au moins 1 hPa et le vent à 850 hPa y souffle de 290 à 360°, 15 nœuds ou plus ; quand l’analyse du Léman a ses scénarios, au moins 30 % d’entre eux doivent tout réunir, et NavIn écrit leur part ; joran d’orage : de juin à août, orage prévu sur le Jura vaudois (CAPE d’au moins 500 J/kg, CIN au-dessus de −50) avec un vent à 700 hPa (≈ 3 000 m) de 250 à 340°.',
  },
  {
    key: 'vaudaire',
    name: 'vaudaire',
    what: 'Vaudaire (sud-est, Haut-Lac) : soudaine et violente, souvent liée aux orages en été.',
    navin: 'vent de 100 à 165°, de 5 nœuds et plus.',
  },
  {
    key: 'vent',
    name: 'vent (SO à O)',
    what: 'Vent (sud-ouest à ouest) : il annonce les dépressions.',
    navin:
      'vent de 200 à 285°, hors du vent blanc ; la ligne ne dit que sa direction.',
  },
  {
    key: 'vent-blanc',
    name: 'vent blanc',
    what: 'Vent blanc (sud-ouest, l’été) : la forme d’été du vent, thermique et de beau temps, par ciel dégagé ou peu nuageux, sans pluie. Il se lève l’après-midi, surtout sur le Petit-Lac, parfois sur le Grand-Lac. Faible à modéré, force 3 à 4 (15 à 25 km/h).',
    navin:
      'de juin à août, de 12 h à 18 h, vent de 200 à 285°, force 3 à 4, au plus 25 % de nuages, sans pluie ni orage.',
  },
  {
    key: 'sechard',
    name: 'séchard',
    what: 'Séchard (nord-est, 40 à 60°, Petit-Lac seulement) : brise thermique de jour, en été par beau temps anticyclonique, de 10 h à 16 h. Faible, force 1 à 3 (au plus 10 nœuds, 19 km/h).',
    navin:
      'sur le Petit-Lac, de juin à août, de 10 h à 16 h, vent de 40 à 60°, force 1 à 3, au plus 25 % de nuages, pression au-dessus de 1 020 hPa.',
  },
  {
    key: 'bornan',
    name: 'bornan',
    what: 'Bornan (sud à sud-est, par la vallée de la Dranse, entre la Dent d’Oche et la pointe d’Ireuse) : vent d’orage violent sur le Grand-Lac, surtout entre Rolle et Lutry, jusqu’au Haut-Lac. En été, quand les orages débordent des reliefs, souvent en fin de journée chaude ou avant un front froid. Rafales soudaines de 30 à 40 nœuds (55 à 75 km/h).',
    navin:
      'hors du Petit-Lac, de juin à août, orage prévu par le modèle, vent de 135 à 180°.',
  },
  {
    key: 'molan',
    name: 'môlan',
    what: 'Môlan (sud à sud-est, depuis le Môle et la vallée de l’Arve) : vent d’orage sur le Petit-Lac. En été, quand les orages se forment sur les Préalpes savoyardes, souvent en fin de journée chaude ou avant un front froid. Modéré, 8 à 15 nœuds (15 à 28 km/h) selon MétéoSuisse, parfois tempétueux.',
    navin:
      'sur le Petit-Lac, de juin à août, orage prévu par le modèle, vent de 135 à 180°.',
  },
  {
    key: 'rebat',
    name: 'rebat',
    what: 'Rebat : brise thermique faible de jour et de beau temps, qui souffle du large vers la rive.',
    navin:
      'vent de moins de 7 nœuds, de 12 h à 18 h, avec au moins 4 km d’eau devant le point.',
  },
  {
    key: 'morget',
    name: 'morget',
    what: 'Morget : brise nocturne de terre, faible et de beau temps, qui descend vers le lac tout le long de la côte nord (côte vaudoise), dont Morges, quand le lac est plus chaud que la terre. Souvent au crépuscule : il démarre 1 h à 1 h 30 avant le coucher du soleil et s’arrête peu après (observations de Corban). Plus régulier d’avril à octobre.',
    navin:
      'côte vaudoise, de Coppet à Villeneuve, du coucher du soleil moins 2 h au lever plus 2 h, lac (modèle Alplakes, sinon ICON-CH2) plus chaud d’au moins 3 °C que l’air de la pente à 5 km dans les terres, nuages sur 60 % du ciel au plus, vent de moins de 7 nœuds de 280 à 40°, moins de 2 hPa de Zurich à Genève, moins de 2 km d’eau devant le point.',
  },
  {
    key: 'brise-jour',
    name: 'brise thermique de jour',
    what: 'Brise thermique de jour : vent faible né du soleil sur les rives.',
    navin:
      'vent de moins de 5 nœuds, de 10 h à 18 h, quand aucun autre nom ne convient.',
  },
  {
    key: 'brise-nuit',
    name: 'brise de terre de nuit',
    what: 'Brise de terre de nuit : vent faible qui descend des rives vers le lac.',
    navin:
      'vent de moins de 5 nœuds, hors de 10 h à 18 h, quand aucun autre nom ne convient.',
  },
  {
    key: 'mistral',
    name: 'mistral',
    what: 'Mistral (nord-ouest) : vent de terre fort sous un ciel clair, mer courte et creuse au large. Il descend la vallée du Rhône, entre le Massif central et les Alpes, et s’étale en éventail sur la mer.',
    navin: 'vent de 270 à 350°, de 12 nœuds et plus.',
  },
  {
    key: 'labe',
    name: 'labé',
    what: 'Labé (sud-ouest) : nom provençal du vent de sud-ouest, qui vient de la mer.',
    navin: 'vent de 200 à 250°, de 12 nœuds et plus.',
  },
  {
    key: 'vent-est',
    name: 'vent d’est',
    what: 'Vent d’est : air humide de la mer Ligure, poussé par les hautes pressions de l’Italie ou de l’Europe centrale vers une dépression d’Espagne ou du golfe du Lion ; il longe la côte au pied des Alpes du Sud et des Maures.',
    navin: 'vent de 40 à 140°, de 10 nœuds et plus.',
  },
  {
    key: 'brise-mer',
    name: 'brise de mer',
    what: 'Brise de mer : vent faible de beau temps, qui souffle de la mer vers la terre le jour.',
    navin: 'vent de moins de 8 nœuds, de 10 h à 18 h, de 120 à 250°.',
  },
];

/**
 * A wind by its key.
 * @param key - Its key.
 * @returns What it is, for the screen of the rules.
 */
export function windWhat(key: string): string {
  return NAMED_WINDS.find((one) => one.key === key)?.what ?? '';
}

/**
 * The words of the ⓘ of a wind: what it is, then when NavIn names it.
 * @param wind - The wind.
 * @returns The words.
 */
export function windInfoText(wind: NamedWind): string {
  return `${wind.what} NavIn le nomme : ${wind.navin}`;
}

/** Its name as a word of its own, any case, either apostrophe. */
const pattern = (name: string): RegExp =>
  new RegExp(
    String.raw`(?<!\p{L})${name.replaceAll('’', "[’']")}(?!\p{L})`,
    'iu',
  );

/**
 * The winds a line names, in the order they come (the « vent » of the
 * Léman is never written as a name: its line says only its direction).
 * @param text - The line, in French.
 * @returns The winds.
 */
export function windsIn(text: string): NamedWind[] {
  return NAMED_WINDS.filter((one) => one.key !== 'vent')
    .map((one) => ({ one, at: text.search(pattern(one.name)) }))
    .filter(({ at }) => at >= 0)
    .toSorted((a, b) => a.at - b.at)
    .map(({ one }) => one);
}
