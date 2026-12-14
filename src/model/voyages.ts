/*
 * data › Croisières: what a charter needs besides the logbook. The crew of
 * the cruise, the contracts (agency, renter, insurances…) with their
 * contacts, and the documents (PDF, photos) kept in the app. Kept in
 * `ldb.voyages`, the files in the photo database.
 */

import type { RankTops } from './numbering.ts';
import {
  cleanCodes,
  cleanTops,
  codeOf,
  coded,
  mergedCodes,
  mergedTops,
  numbered,
  yearOf,
} from './numbering.ts';

/** A person to reach about a contract (agent, base manager, assistance…). */
export interface VoyagePerson {
  id: string;
  /** First and last name. */
  nom: string;
  /** What the person does (« chef de base », « conseiller »…). */
  role: string;
  tel: string;
  mail: string;
}

/** One contract: an agency, a renter, an insurance… */
export interface VoyageCard {
  id: string;
  /** Its type, shown as its title (« Assurance annulation »). */
  title: string;
  /** Company or office. */
  org: string;
  /** Contract or policy number, shown above its documents. */
  ref: string;
  /** File reference (« Référence de dossier »). */
  dossier: string;
  /** Validity date of the contract (YYYY-MM-DD), above its documents. */
  valid: string;
  adresse: string;
  tel: string;
  mail: string;
  /** Web site. */
  web: string;
  /** Emergency number (assistance, 24 h / 24). */
  urgence: string;
  notes: string;
  persons: VoyagePerson[];
}

/** A question or an observation, and its answer. */
export interface VoyageQuestion {
  id: string;
  /** Where it was asked: `loueur`, `courtiers` or `boat`. */
  chapter: string;
  question: string;
  answer: string;
  /** When it was written (ISO), set on its own. */
  at: string;
}

/** An itinerary project. */
export interface VoyagePlan {
  id: string;
  name: string;
  /** Characteristics: start, end, stops, boat… */
  specs: string;
  /** Distance (NM), as typed. */
  distance: string;
  /** Duration, as typed. */
  duration: string;
  /** Day by day. */
  days: string;
  /** Comments and appreciations. */
  comments: string;
  /** Points of attention. */
  attention: string;
}

/** The text fields of an itinerary project, in their order. */
export const PLAN_FIELDS: ReadonlyArray<
  readonly [key: Exclude<keyof VoyagePlan, 'id'>, label: string, area: boolean]
> = [
  ['name', 'Nom du projet', false],
  ['distance', 'Distance (NM)', false],
  ['duration', 'Durée', false],
  ['specs', 'Spécifications : départ, arrivée, escales, bateau…', true],
  ['days', 'Planning des journées', true],
  ['comments', 'Commentaires, appréciations', true],
  ['attention', 'Points d’attention', true],
];

/** A category of the contracts (Agence, Loueur, Assurances…). */
export interface VoyageCategory {
  id: string;
  name: string;
  cards: VoyageCard[];
}

/** A crew line of the cruise: a card of data › Équipiers·ères and a role. */
export interface VoyageCrewLine {
  memberId: string;
  fonction: string;
}

/** A PDF or a photo kept in the app; its content is in the photo database. */
export interface VoyageDoc {
  /** Id in the photo database. */
  id: string;
  /** Category id, {@link CREW_CAT} or {@link OTHER_CAT}. */
  cat: string;
  title: string;
  /** File name when imported. */
  name: string;
  /** Media type. */
  type: string;
  /** ISO time of the import. */
  at: string;
  /** « Remarques / Observations », free text. */
  note: string;
}

/** Everything of data › Croisières. */
export interface Voyages {
  /** The cruise itself: ports, dates, VHF, weather (keys of {@link INFO_FIELDS}). */
  info: Record<string, string>;
  crew: VoyageCrewLine[];
  categories: VoyageCategory[];
  docs: VoyageDoc[];
  /**
   * Ids of the documents deleted, so that another device does not bring
   * them back (Corban, 29/11).
   * @default undefined
   */
  docsGone?: string[];
  /**
   * Tiles frozen with their box in the ✔ mode: out of the menu, their data
   * kept (Corban, 29/11).
   * @default undefined
   */
  frozen?: string[];
  /**
   * Questions and observations of this cruise to its charter company, its
   * boat or its broker, each with its answer (Corban, 29/11).
   * @default undefined
   */
  questions?: VoyageQuestion[];
  /**
   * Itinerary projects (Corban, 29/11).
   * @default undefined
   */
  plans?: VoyagePlan[];
  /** Photo id of the medallion of the cruise (base photos), if any. */
  photo?: string;
  /** The crew of the cruise: a saved crew of data › Équipages (its id). */
  crewSet?: string;
  /** The boat of the cruise: one of data › Bateaux (its id). */
  boat?: string;
  /**
   * Its home port, ticked in the list of the ports (Corban, 30/11).
   * @default undefined
   */
  homePort?: string;
  /** ISO time of the last change (the newer one wins in a restoration). */
  mod: string;
}

/** Document category of the crew (identity cards, licences…). */
export const CREW_CAT = 'crew';
/** Document category of everything else. */
export const OTHER_CAT = 'other';

/** Roles of the cruise crew. */
export const VOYAGE_ROLES: readonly string[] = [
  'Skipper',
  'Second',
  'Équipier',
];

/** The fields shown at the head of the documents of a contract (Corban, 29/11). */
export const DOC_HEAD_FIELDS: ReadonlySet<string> = new Set(['ref', 'valid']);

/** The fields of a contract, in the order shown: key, label, link kind. */
export const CARD_FIELDS: ReadonlyArray<
  readonly [
    key:
      | 'org'
      | 'dossier'
      | 'ref'
      | 'valid'
      | 'adresse'
      | 'tel'
      | 'urgence'
      | 'mail'
      | 'web'
      | 'notes',
    label: string,
    kind: 'text' | 'tel' | 'mail' | 'web' | 'area' | 'date',
  ]
> = [
  ['org', 'Société', 'text'],
  ['dossier', 'Référence de dossier', 'text'],
  ['ref', 'N° de contrat ou de police', 'text'],
  ['valid', 'Date de validité', 'date'],
  ['adresse', 'Adresse', 'text'],
  ['tel', 'Téléphone', 'tel'],
  ['urgence', 'Urgence, assistance 24 h / 24', 'tel'],
  ['mail', 'Courriel', 'mail'],
  ['web', 'Site internet', 'web'],
  ['notes', 'Notes : tarifs, règlement, garanties, franchise…', 'area'],
];

/**
 * The fields of the cruise itself, taken from « Bateau et croisière »: key,
 * label, kind. They go into the navigations of the cruise (VHF, SOS, CV).
 */
export const INFO_FIELDS: ReadonlyArray<
  readonly [
    key: string,
    label: string,
    kind: 'text' | 'date' | 'time' | 'tel' | 'url' | 'area',
  ]
> = [
  ['ports', 'Port de départ et d’arrivée', 'text'],
  ['quai', 'Quai / lieu d’amarrage', 'text'],
  ['du', 'Du', 'date'],
  ['duH', 'Heure de départ', 'time'],
  ['au', 'Au', 'date'],
  ['auH', 'Heure d’arrivée', 'time'],
  ['vhfMarina', 'Canal VHF de la capitainerie / marina', 'text'],
  ['telMarina', 'Téléphone de la capitainerie / marina', 'tel'],
  ['gardeNom', 'Prénom et Nom du Garde-port', 'text'],
  ['gardeTel', 'Téléphone du Garde-port', 'tel'],
  ['webMarina', 'Site internet', 'url'],
  ['coastStation', 'Station côtière radio', 'text'],
  ['meteo', 'Observations / Remarques', 'area'],
];

/** Shown at sea only: no VHF nor coast station on a lake (Corban, 29/11). */
const SEA_INFO = new Set(['vhfMarina', 'coastStation']);
/** Shown on a lake only. */
const LAKE_INFO = new Set(['gardeNom', 'gardeTel']);
/** Kept, no longer shown: the berth is on the boat sheet (Corban, 29/11). */
const HIDDEN_INFO = new Set(['quai']);

/**
 * The fields of « Port d’attache » shown for a cruise (sea) or an outing
 * (lake).
 * @param lake - A lake outing.
 * @returns Its fields.
 */
export function infoFieldsOf(lake: boolean | undefined): typeof INFO_FIELDS {
  return INFO_FIELDS.filter(
    ([key]) => !HIDDEN_INFO.has(key) && !(lake ? SEA_INFO : LAKE_INFO).has(key),
  );
}

/** Fields of the cruise kept to itself: not given to its navigations. */
const OWN_INFO = new Set(['meteo']);

/** The fields of a person: key, label, link kind. */
export const PERSON_FIELDS: ReadonlyArray<
  readonly [
    key: 'nom' | 'role' | 'tel' | 'mail',
    label: string,
    kind: 'text' | 'tel' | 'mail',
  ]
> = [
  ['nom', 'Prénom nom', 'text'],
  ['role', 'Rôle', 'text'],
  ['tel', 'Téléphone', 'tel'],
  ['mail', 'Courriel', 'mail'],
];

/**
 * A new contract.
 * @param id - Its id.
 * @param title - Its type.
 * @returns The empty contract.
 */
export function emptyCard(id: string, title: string): VoyageCard {
  return {
    id,
    title,
    org: '',
    ref: '',
    dossier: '',
    valid: '',
    adresse: '',
    tel: '',
    mail: '',
    web: '',
    urgence: '',
    notes: '',
    persons: [],
  };
}

/**
 * A new person.
 * @param id - Its id.
 * @returns The empty person.
 */
export function emptyPerson(id: string): VoyagePerson {
  return { id, nom: '', role: '', tel: '', mail: '' };
}

/** One contract sheet: its id, icon and name. */
export interface ContractKind {
  id: string;
  icon: string;
  name: string;
}

/** The contracts of a sea cruise: one button each, opening its sheet. */
export const SEA_CONTRACT_KINDS: readonly ContractKind[] = [
  { id: 'courtiers', icon: '🤝', name: 'Courtier (broker)' },
  { id: 'loueur', icon: '⛵', name: 'Compagnie de location (charter)' },
  { id: 'annulation', icon: '🛡', name: 'Assurance annulation' },
  { id: 'caution', icon: '🔐', name: 'Assurance protection de caution' },
];

/** The owner of the boat, for a lake outing (instead of the companies). */
export const OWNER_KIND: ContractKind = {
  id: 'proprio',
  icon: '📑',
  name: 'Contrat',
};

/** Every contract sheet a cruise or an outing keeps. */
export const CONTRACT_KINDS: readonly ContractKind[] = [
  ...SEA_CONTRACT_KINDS,
  OWNER_KIND,
];

/**
 * The contracts shown for a cruise (sea) or an outing (lake).
 * @param voyage - The cruise or outing.
 * @param voyage.lake - A lake outing.
 * @returns Its kinds.
 */
export function contractKindsOf(voyage: {
  lake?: boolean;
}): readonly ContractKind[] {
  return voyage.lake ? [OWNER_KIND] : SEA_CONTRACT_KINDS;
}

/** Where the contracts kept apart before go: the other filled ones. */
export const OLD_CONTRACTS = 'anciens';

/**
 * A contract holds something: a field or a contact.
 * @param card - The contract.
 * @returns True when something is filled.
 */
export function contractFilled(card: VoyageCard): boolean {
  return (
    CARD_FIELDS.some(([key]) => card[key].trim() !== '') ||
    card.persons.some((person) =>
      [person.nom, person.role, person.tel, person.mail].some((part) =>
        part.trim(),
      ),
    )
  );
}

/**
 * The contracts as the four sheets: Courtier, Compagnie de location,
 * Assurance annulation, Protection de caution, one sheet each. Sheets kept
 * before (Agence, Loueur, Courtiers, Assurances…) go to theirs: the renter
 * to the charter company, the cancellation and deposit insurances to theirs;
 * other filled ones are kept apart (not shown, still in the backups).
 * @param categories - The categories read.
 * @param newId - Makes the id of a missing sheet.
 * @returns The four categories, then the one kept apart if any.
 */
export function contractCategories(
  categories: readonly VoyageCategory[],
  newId: (kind: string) => string = (kind) => `${kind}1`,
): VoyageCategory[] {
  const pool = categories.flatMap((cat) =>
    cat.cards.map((card) => ({ cat: cat.id, card })),
  );
  const taken = new Set<VoyageCard>();
  const kindOf = (cat: string, title: string): string | null => {
    if (CONTRACT_KINDS.some((kind) => kind.id === cat)) return cat;
    if (cat === 'assurances' || cat === OLD_CONTRACTS) {
      if (/annul/iu.test(title)) return 'annulation';
      if (/caution/iu.test(title)) return 'caution';
    }
    return null;
  };
  const out: VoyageCategory[] = CONTRACT_KINDS.map((kind) => {
    const mine = pool.filter(
      (item) => kindOf(item.cat, item.card.title) === kind.id,
    );
    const chosen =
      mine.find((item) => contractFilled(item.card)) ?? mine[0] ?? null;
    if (chosen) taken.add(chosen.card);
    const card = chosen
      ? { ...chosen.card, title: kind.name }
      : emptyCard(newId(kind.id), kind.name);
    return { id: kind.id, name: kind.name, cards: [card] };
  });
  const apart = pool
    .filter((item) => !taken.has(item.card) && contractFilled(item.card))
    .map((item) => item.card);
  if (apart.length > 0) {
    out.push({ id: OLD_CONTRACTS, name: 'Autres contrats', cards: apart });
  }
  return out;
}

/**
 * The sheet of one contract of a cruise.
 * @param voyages - The content.
 * @param kind - Its id in {@link CONTRACT_KINDS}.
 * @returns The sheet.
 */
export function contractCard(
  voyages: Pick<Voyages, 'categories'>,
  kind: string,
): VoyageCard | undefined {
  return voyages.categories.find((cat) => cat.id === kind)?.cards[0];
}

/**
 * What data › Croisières holds before any change: the four contracts, empty.
 * @returns The default content.
 */
export function defaultVoyages(): Voyages {
  return {
    info: {},
    crew: [],
    categories: contractCategories([]),
    docs: [],
    mod: '',
  };
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function list(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? value.map(record).filter((item) => item !== null)
    : [];
}

function cleanPerson(raw: Record<string, unknown>): VoyagePerson | null {
  const id = text(raw.id);
  if (!id) return null;
  return {
    id,
    nom: text(raw.nom),
    role: text(raw.role),
    tel: text(raw.tel),
    mail: text(raw.mail),
  };
}

function cleanCard(raw: Record<string, unknown>): VoyageCard | null {
  const id = text(raw.id);
  if (!id) return null;
  const card = emptyCard(id, text(raw.title));
  for (const [key] of CARD_FIELDS) card[key] = text(raw[key]);
  card.persons = list(raw.persons)
    .map(cleanPerson)
    .filter((item) => item !== null);
  return card;
}

function texts(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is string => typeof item === 'string' && item !== '',
      )
    : [];
}

/**
 * Read stored or received content; anything malformed is dropped.
 * @param raw - Untrusted value.
 * @returns The content, or null when it is not one.
 */
export function cleanVoyages(raw: unknown): Voyages | null {
  const value = record(raw);
  if (!value || !Array.isArray(value.categories)) return null;
  const categories: VoyageCategory[] = [];
  for (const item of list(value.categories)) {
    const id = text(item.id);
    if (!id) continue;
    categories.push({
      id,
      name: text(item.name),
      cards: list(item.cards)
        .map(cleanCard)
        .filter((card) => card !== null),
    });
  }
  const crew: VoyageCrewLine[] = [];
  for (const item of list(value.crew)) {
    const memberId = text(item.memberId);
    if (memberId && !crew.some((line) => line.memberId === memberId)) {
      crew.push({ memberId, fonction: text(item.fonction) || 'Équipier' });
    }
  }
  const docs: VoyageDoc[] = [];
  for (const item of list(value.docs)) {
    const id = text(item.id);
    if (!id) continue;
    docs.push({
      id,
      cat: text(item.cat) || OTHER_CAT,
      title: text(item.title),
      name: text(item.name),
      type: text(item.type),
      at: text(item.at),
      note: text(item.note),
    });
  }
  const info: Record<string, string> = {};
  const rawInfo = record(value.info);
  for (const [key] of INFO_FIELDS) {
    const kept = text(rawInfo?.[key]);
    if (kept) info[key] = kept;
  }
  const out: Voyages = {
    info,
    crew,
    categories: contractCategories(categories),
    docs,
    mod: text(value.mod),
  };
  for (const key of ['photo', 'crewSet', 'boat', 'homePort'] as const) {
    const kept = text(value[key]);
    if (kept) out[key] = kept;
  }
  const gone = texts(value.docsGone);
  if (gone.length > 0) {
    out.docsGone = gone;
    out.docs = out.docs.filter((doc) => !gone.includes(doc.id));
  }
  const frozen = texts(value.frozen);
  if (frozen.length > 0) out.frozen = frozen;
  const questions = list(value.questions)
    .map((item) => ({
      id: text(item.id),
      chapter: text(item.chapter),
      question: text(item.question),
      answer: text(item.answer),
      at: text(item.at),
    }))
    .filter((item) => item.id && item.chapter);
  if (questions.length > 0) out.questions = questions;
  const plans = list(value.plans)
    .map((item) => {
      const plan: VoyagePlan = {
        id: text(item.id),
        name: '',
        specs: '',
        distance: '',
        duration: '',
        days: '',
        comments: '',
        attention: '',
      };
      for (const [key] of PLAN_FIELDS) plan[key] = text(item[key]);
      return plan;
    })
    .filter((plan) => plan.id);
  if (plans.length > 0) out.plans = plans;
  return out;
}

/**
 * The photos of a cruise kept in the photo base: its documents and its
 * medallion.
 * @param voyages - The content.
 * @returns Their ids.
 */
export function voyagePhotoIds(
  voyages: Pick<Voyages, 'docs' | 'photo'>,
): string[] {
  return [
    ...voyages.docs.map((doc) => doc.id),
    ...(voyages.photo ? [voyages.photo] : []),
  ];
}

/**
 * The document categories, in the order shown: those of the contracts, then
 * Équipage and Autres.
 * @param voyages - The content.
 * @returns Id and name of each.
 */
export function docCategories(
  voyages: Pick<Voyages, 'categories'>,
): Array<{ id: string; name: string }> {
  const kinds = contractKindsOf(voyages as { lake?: boolean });
  return [
    ...voyages.categories
      .filter((cat) => kinds.some((kind) => kind.id === cat.id))
      .map(({ id, name }) => ({ id, name: name || 'Sans nom' })),
    { id: CREW_CAT, name: 'Équipage' },
    { id: OTHER_CAT, name: 'Autres' },
  ];
}

/**
 * The category a document is shown in: its own, or Autres when its category
 * was deleted.
 * @param voyages - The content.
 * @param doc - The document.
 * @returns The category id.
 */
export function docCategoryOf(
  voyages: Pick<Voyages, 'categories'>,
  doc: Pick<VoyageDoc, 'cat'>,
): string {
  return docCategories(voyages).some((cat) => cat.id === doc.cat)
    ? doc.cat
    : OTHER_CAT;
}

/** A titled table, as the shared image and PDF draw it. */
export interface VoyageSection {
  title: string;
  rows: Array<readonly [string, string]>;
}

/**
 * The contracts of some categories as tables, empty lines left out.
 * @param categories - The categories to share.
 * @returns One table per contract.
 */
export function contractSections(
  categories: readonly VoyageCategory[],
): VoyageSection[] {
  const sections: VoyageSection[] = [];
  for (const category of categories) {
    for (const card of category.cards) {
      const rows: Array<readonly [string, string]> = [];
      for (const [key, label] of CARD_FIELDS) {
        const value = card[key].trim();
        if (value) rows.push([label, value]);
      }
      for (const person of card.persons) {
        const parts = [person.role, person.tel, person.mail]
          .map((part) => part.trim())
          .filter(Boolean);
        if (person.nom.trim() || parts.length > 0) {
          rows.push([person.nom.trim() || 'Contact', parts.join(' · ')]);
        }
      }
      const name = category.name || 'Sans nom';
      const title = card.title.trim();
      sections.push({
        title: title && title !== name ? `${name} · ${title}` : name,
        rows: rows.length > 0 ? rows : [['', 'à compléter']],
      });
    }
  }
  return sections;
}

/**
 * The lines that are filled in a contract, for its band.
 * @param card - The contract.
 * @returns How many fields and persons are filled.
 */
export function filledCount(card: VoyageCard): number {
  return (
    CARD_FIELDS.filter(([key]) => card[key].trim()).length + card.persons.length
  );
}

/**
 * Which content wins when a backup brings one: the newer change.
 * @param kept - Content of this device.
 * @param received - Content of the file.
 * @returns The content to keep, with the documents of both.
 */
export function mergedVoyages<Content extends Voyages>(
  kept: Content,
  received: Content,
): Content {
  const newer = (received.mod || '') > (kept.mod || '') ? received : kept;
  const older = newer === received ? kept : received;
  // A document deleted on either side stays deleted.
  const gone = [
    ...new Set([...(kept.docsGone ?? []), ...(received.docsGone ?? [])]),
  ];
  const docs = newer.docs.filter((doc) => !gone.includes(doc.id));
  for (const doc of older.docs) {
    if (gone.includes(doc.id)) continue;
    if (!docs.some((item) => item.id === doc.id)) docs.push(doc);
  }
  return gone.length > 0
    ? { ...newer, docs, docsGone: gone }
    : { ...newer, docs };
}

/** The sections a cruise can hold; more will come. */
export type VoyageSectionKey = 'info' | 'boat' | 'crew' | 'contracts' | 'docs';

/** Each section: key, view opened, title and text of its tile. */
export const VOYAGE_SECTIONS: ReadonlyArray<{
  key: VoyageSectionKey;
  view: string;
  title: string;
  sub: string;
}> = [
  {
    key: 'info',
    view: 'vinfo',
    title: '🧭 Port d’attache',
    sub: 'ports, dates et heures, VHF, téléphone, station côtière, remarques',
  },
  {
    key: 'boat',
    view: 'vboat',
    title: '🚤 Bateau',
    sub: 'choisi dans Données › Bateaux',
  },
  {
    key: 'crew',
    view: 'vcrew',
    title: '👥 Équipage',
    sub: 'choisi dans Données › Équipages',
  },
  {
    key: 'contracts',
    view: 'vcontracts',
    title: '📑 Contrats',
    sub: 'courtier, compagnie de location, assurance annulation, protection de caution',
  },
  {
    key: 'docs',
    view: 'vdocs',
    title: '📎 Documents',
    sub: 'contrats, conditions générales et particulières, photos',
  },
];

/** One cruise of data › Croisières: its number, name, sections and content. */
export interface Voyage extends Voyages {
  id: string;
  /** Automatic number, from the last one kept. */
  num: number;
  name: string;
  /** ISO creation time. */
  created: string;
  /** Sections chosen for this cruise, in the order of {@link VOYAGE_SECTIONS}. */
  sections: VoyageSectionKey[];
  /**
   * A lake outing (data › Sorties lacustres), not a sea cruise.
   * @default undefined
   */
  lake?: boolean;
  /**
   * Its code, also at the head of its name: « C27-01 », « S26-14 » (F16).
   * @default undefined
   */
  code?: string;
}

/** All the cruises, and the active one. */
export interface VoyageStore {
  list: Voyage[];
  /** The active cruise: new navigations, routes and routings go into it. */
  active: string | null;
  /** ISO time of the last change of the list or of the active cruise. */
  mod: string;
  /**
   * Version of the content: 2 since the section Croisière and the
   * category Courtiers, 3 since the section Bateau.
   * @default undefined
   */
  v?: number;
  /**
   * Highest rank given under each prefix of code (« C27- », « C27-01 R »),
   * written by the versions before 13/12/2026, kept for them; a new rank
   * now comes after the highest one still held (F16).
   * @default undefined
   */
  tops?: RankTops;
  /**
   * The code of each trace (`cruise@time`), « C27-01 T3 » (F16).
   * @default undefined
   */
  traceCodes?: Record<string, string>;
}

/** Version of {@link VoyageStore} written now. */
export const VOYAGE_STORE_V = 3;

/**
 * A cruise kept before version 3 gets the sections Croisière and Bateau
 * and the category Courtiers.
 * @param voyage - The cruise read.
 * @returns The cruise brought up to date.
 */
function upgraded(voyage: Voyage): Voyage {
  const sections = ALL_SECTIONS.filter(
    (key) => key === 'info' || key === 'boat' || voyage.sections.includes(key),
  );
  return { ...voyage, sections };
}

/** The sections every new cruise proposes, ticked. */
export const ALL_SECTIONS: readonly VoyageSectionKey[] = VOYAGE_SECTIONS.map(
  (section) => section.key,
);

function cleanSections(raw: unknown): VoyageSectionKey[] {
  if (!Array.isArray(raw)) return [...ALL_SECTIONS];
  return ALL_SECTIONS.filter((key) => raw.includes(key));
}

/**
 * Read one stored or received cruise.
 * @param raw - Untrusted value.
 * @returns The cruise, or null.
 */
export function cleanVoyage(raw: unknown): Voyage | null {
  const value = record(raw);
  const content = cleanVoyages(raw);
  const id = text(value?.id);
  if (!value || !content || !id) return null;
  const num = typeof value.num === 'number' && value.num > 0 ? value.num : 0;
  return {
    ...content,
    id,
    num,
    name: text(value.name) || `${num || ''} Croisière`.trim(),
    created: text(value.created),
    sections: cleanSections(value.sections),
    ...(value.lake === true ? { lake: true } : {}),
    ...(text(value.code) && codeOf(text(value.code)) === text(value.code)
      ? { code: text(value.code) }
      : {}),
  };
}

/**
 * The numbering of a store, read again.
 * @param value - Untrusted store.
 * @returns Its tops and trace codes, when any.
 */
function cleanNumbering(
  value: Record<string, unknown>,
): Pick<VoyageStore, 'tops' | 'traceCodes'> {
  const tops = cleanTops(value.tops);
  const traceCodes = cleanCodes(value.traceCodes);
  return { ...(tops ? { tops } : {}), ...(traceCodes ? { traceCodes } : {}) };
}

/**
 * Read the stored or received cruises. The first version kept one cruise
 * only (its content at the root): it becomes cruise 1.
 * @param raw - Untrusted value.
 * @returns The cruises, or null when it is none.
 */
export function cleanVoyageStore(raw: unknown): VoyageStore | null {
  const value = record(raw);
  if (!value) return null;
  if (Array.isArray(value.list)) {
    const list: Voyage[] = [];
    for (const item of value.list) {
      const voyage = cleanVoyage(item);
      if (voyage && !list.some((known) => known.id === voyage.id)) {
        list.push(voyage);
      }
    }
    const active = text(value.active);
    const old = typeof value.v !== 'number' || value.v < VOYAGE_STORE_V;
    return {
      list: old ? list.map(upgraded) : list,
      active: list.some((voyage) => voyage.id === active) ? active : null,
      mod: text(value.mod),
      v: VOYAGE_STORE_V,
      ...cleanNumbering(value),
    };
  }
  const single = cleanVoyages(raw);
  if (!single) return null;
  if (!single.mod) {
    return { list: [], active: null, mod: '', v: VOYAGE_STORE_V };
  }
  const year = (single.mod.slice(0, 4) || '').trim();
  const voyage: Voyage = {
    ...single,
    id: 'v1',
    num: 1,
    name: `1 Croisière ${year}`.trim(),
    created: single.mod,
    sections: [...ALL_SECTIONS],
  };
  return {
    list: [upgraded(voyage)],
    active: null,
    mod: single.mod,
    v: VOYAGE_STORE_V,
  };
}

/**
 * The number of a new cruise: one after the highest kept (its number, or
 * the number its name starts with).
 * @param list - The cruises.
 * @returns The number.
 */
export function nextVoyageNum(list: readonly Voyage[]): number {
  let highest = 0;
  for (const voyage of list) {
    const lead = /^\s*(?<n>\d+)/u.exec(voyage.name)?.groups?.n;
    highest = Math.max(highest, voyage.num, lead ? Number(lead) : 0);
  }
  return highest + 1;
}

/**
 * The prefix of the code of a cruise or outing made at a time (F16).
 * @param lake - A lake outing.
 * @param time - When it was made.
 * @returns « C27- » or « S26- ».
 */
export function voyagePrefix(lake: boolean, time: string | number): string {
  return `${lake ? 'S' : 'C'}${yearOf(time)}-`;
}

/**
 * The code of a cruise: the one it keeps, else the one at the head of its
 * name.
 * @param voyage - The cruise.
 * @returns « C27-01 », or undefined.
 */
export function voyageCode(
  voyage: Pick<Voyage, 'code' | 'name'>,
): string | undefined {
  const code = voyage.code ?? codeOf(voyage.name);
  return code && /^[CS]\d\d-\d+$/u.test(code) ? code : undefined;
}

/**
 * A new cruise: its code and automatic name (« C26-03 · Nouvelle
 * croisière », « S26-14 · Sortie »), the sections chosen, empty, with the
 * four contracts empty.
 * @param list - The cruises kept.
 * @param options - Id, sections chosen and time.
 * @param options.id - Its id.
 * @param options.sections - Sections ticked.
 * @param options.now - Creation time.
 * @param options.newId - Makes the ids of its contracts.
 * @param options.lake - A lake outing.
 * @param options.tops - Highest ranks still held in the Poubelle.
 * @returns The cruise.
 */
export function blankVoyage(
  list: readonly Voyage[],
  {
    id,
    sections,
    now,
    newId,
    lake = false,
    tops = {},
  }: {
    id: string;
    sections: readonly VoyageSectionKey[];
    now: Date;
    newId: () => string;
    lake?: boolean;
    tops?: Readonly<RankTops>;
  },
): Voyage {
  // Cruises and outings are numbered apart.
  const same = list.filter((item) => Boolean(item.lake) === lake);
  const num = nextVoyageNum(same);
  const prefix = voyagePrefix(lake, now.getTime());
  const { codes } = numbered(
    [
      ...same
        .filter((item) => voyageCode(item)?.startsWith(prefix))
        .map((item) => ({
          key: item.id,
          time: 0,
          prefix,
          current: voyageCode(item),
        })),
      { key: id, time: 1, prefix },
    ],
    tops,
    2,
  );
  const code = codes.get(id) ?? `${prefix}01`;
  const base = defaultVoyages();
  return {
    ...base,
    categories: contractCategories([], newId),
    id,
    num,
    code,
    name: coded(code, lake ? 'Sortie' : 'Nouvelle croisière'),
    created: now.toISOString(),
    sections: ALL_SECTIONS.filter((key) => sections.includes(key)),
    mod: now.toISOString(),
    ...(lake ? { lake: true } : {}),
  };
}

/**
 * The sections of all the cruises kept, proposed when one is created; all
 * of them when there is no cruise yet.
 * @param list - The cruises.
 * @returns The keys, in their order.
 */
export function knownSections(list: readonly Voyage[]): VoyageSectionKey[] {
  if (list.length === 0) return [...ALL_SECTIONS];
  return ALL_SECTIONS.filter((key) =>
    list.some((voyage) => voyage.sections.includes(key)),
  );
}

/**
 * Cruises from a backup or another device: unknown ones are added, a known
 * one keeps its newer change (with the documents of both); the active one
 * comes from the newer list.
 * @param kept - Cruises of this device.
 * @param received - Cruises of the file.
 * @returns The cruises to keep.
 */
export function mergedStores(
  kept: VoyageStore,
  received: VoyageStore,
): VoyageStore {
  const list = kept.list.map((voyage) => {
    const other = received.list.find((item) => item.id === voyage.id);
    return other ? mergedVoyages(voyage, other) : voyage;
  });
  for (const voyage of received.list) {
    if (!list.some((item) => item.id === voyage.id)) list.push(voyage);
  }
  const newer = (received.mod || '') > (kept.mod || '') ? received : kept;
  const active =
    newer.active && list.some((voyage) => voyage.id === newer.active)
      ? newer.active
      : null;
  // Numbering: the highest ranks of both, a trace keeps the lower code.
  const tops = mergedTops(kept.tops, received.tops);
  const traceCodes = mergedCodes(kept.traceCodes, received.traceCodes);
  return {
    list,
    active,
    mod: newer.mod,
    v: VOYAGE_STORE_V,
    ...(Object.keys(tops).length > 0 ? { tops } : {}),
    ...(Object.keys(traceCodes).length > 0 ? { traceCodes } : {}),
  };
}

/**
 * What a cruise gives to its navigations: its ports, dates, VHF, marina phone,
 * and the renter's numbers for the SOS book (`base`, « Nom : numéro »).
 * @param voyage - The cruise.
 * @returns The values of `cruise.info` to set, empty ones left out.
 */
export function voyageNavInfo(
  voyage: Pick<Voyages, 'info' | 'categories'>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key] of INFO_FIELDS) {
    if (OWN_INFO.has(key)) continue;
    const value = voyage.info[key]?.trim();
    if (value) out[key] = value;
  }
  const lines: string[] = [];
  const renter = voyage.categories.find((cat) => cat.id === 'loueur');
  for (const card of renter?.cards ?? []) {
    const who = card.org.trim() || card.title.trim() || 'Compagnie Charter';
    if (card.tel.trim()) lines.push(`${who} : ${card.tel.trim()}`);
    if (card.urgence.trim()) {
      lines.push(`${who} urgence : ${card.urgence.trim()}`);
    }
    for (const person of card.persons) {
      if (!person.tel.trim()) continue;
      const name = [person.nom.trim(), person.role.trim()]
        .filter(Boolean)
        .join(', ');
      lines.push(`${name || who} : ${person.tel.trim()}`);
    }
  }
  const keeper = voyage.info.gardeTel?.trim();
  if (keeper) {
    const name = voyage.info.gardeNom?.trim();
    lines.push(`Garde-port${name ? ` ${name}` : ''} : ${keeper}`);
  }
  if (lines.length > 0) out.base = lines.join('\n');
  return out;
}
