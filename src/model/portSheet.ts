/*
 * The sheet of a port filled by an AI (Corban, 11/12/2026, « Fiche de port
 * NavIn : nouveau format à valider »): NavIn writes the request, the sailor
 * copies it into the AI of his choice (Claude, Gemini, ChatGPT, Le Chat:
 * « Copier la demande, coller la réponse »), the AI answers with one block
 * of text with fixed labels, « FICHE NAVIN 1 … FIN FICHE NAVIN », and the
 * block pasted back fills the port of Données › Liste des ports. Each line
 * ends with the number of its source, [1]; the sheet stays « À vérifier »
 * until the sailor marks it « Vérifiée » (rule F18 of docs/STYLE.md).
 * Text with labels, not JSON: every AI copies it unbroken, it reads in the
 * conversation, and NavIn also knows it pasted without the code block.
 */

import { fmtCoord } from '../lib/geo.ts';

/** One line of the sheet: its key in the port's fields and its label. */
export interface SheetPart {
  key: string;
  /** As the request and the screen write it. */
  label: string;
  /** Other labels an AI may write, lower case without accents. */
  also?: readonly string[];
  /** On one line (the fields of « Port d’attache », the position). */
  line?: boolean;
  /** Only at sea, only on a lake, or both. */
  waters?: 'sea' | 'lake';
  /** What the request asks under it. */
  ask: string;
}

/**
 * The words under the name of a port in the list (Corban, 13/12/2026): its
 * place when the name does not say it, its region and its country, from
 * « Lieu », « Bretagne Nord · France ».
 * @param name - The name of the port.
 * @param lieu - Its « Lieu », parts separated by commas.
 * @returns The words, or '' when « Lieu » is empty.
 */
export function portPlace(name: string, lieu: string | undefined): string {
  const own = plain(name);
  return (lieu ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => {
      const flat = plain(part);
      return flat !== '' && !own.includes(flat) && !flat.includes(own);
    })
    .join(' · ');
}

/**
 * The parts of the sheet, in their order (R1 to R12 of Corban's choices of
 * 11/12/2026). The four fields of « Port d’attache » keep their keys, so a
 * cruise that ticks the port still takes its VHF, phone, site and coast
 * station.
 */
export const SHEET_PARTS: readonly SheetPart[] = [
  {
    key: 'lieu',
    label: 'Lieu',
    line: true,
    ask: 'lieu (île, ville, baie) s’il n’est pas dans le nom du port, région de navigation (Bretagne Nord, Côte varoise, Péloponnèse…) et pays, séparés par des virgules',
  },
  {
    key: 'position',
    label: 'Position',
    line: true,
    ask: 'latitude, longitude en degrés décimaux du poste visiteurs qui convient au bateau (pas le centre du port) [n]',
  },
  {
    key: 'vhfMarina',
    label: 'Canal VHF de la marina',
    also: ['canal vhf de la capitainerie', 'canal vhf'],
    line: true,
    waters: 'sea',
    ask: 'le seul numéro du canal à appeler pour une place [n]',
  },
  {
    key: 'telMarina',
    label: 'Téléphone de la marina',
    also: ['telephone de la capitainerie', 'telephone'],
    line: true,
    ask: 'format international [n]',
  },
  {
    key: 'gardeNom',
    label: 'Garde-port',
    line: true,
    waters: 'lake',
    ask: 'prénom et nom [n]',
  },
  {
    key: 'gardeTel',
    label: 'Téléphone du garde-port',
    line: true,
    waters: 'lake',
    ask: 'format international [n]',
  },
  {
    key: 'webMarina',
    label: 'Site internet',
    also: ['site'],
    line: true,
    ask: 'adresse du site officiel du port',
  },
  {
    key: 'coastStation',
    label: 'Station côtière radio',
    also: ['station cotiere', 'centre de secours'],
    line: true,
    waters: 'sea',
    ask: 'centre de secours (CROSS, Coastguard, MRCC) et son canal VHF [n]',
  },
  {
    key: 'accoster',
    label: 'Où accoster',
    ask: 'une phrase : où va ce bateau en escale [n]',
  },
  {
    key: 'bassins',
    label: 'Bassins et zones',
    also: ['bassins', 'zones'],
    ask: '- STATUT · Nom : description, et si le bateau y entre [n]\n  (STATUT = VISITEURS, SUR RÉSERVATION, ATTENTE, BOUÉES, MOUILLAGE ou INTERDIT)',
  },
  {
    key: 'acces',
    label: 'Accès et marée',
    also: ['acces', 'acces et maree', 'acces et marees'],
    ask: '- seuil ou porte, fenêtre autour de la pleine mer, tirant d’eau maximal, signaux d’entrée, où attendre [n]',
  },
  {
    key: 'vhf',
    label: 'VHF',
    also: ['canaux vhf'],
    waters: 'sea',
    ask: '- Rôle, indicatif : canal, quand appeler [n]',
  },
  {
    key: 'contacts',
    label: 'Contacts',
    ask: '- Rôle : téléphone, courriel, horaires [n]',
  },
  {
    key: 'formalites',
    label: 'Formalités',
    waters: 'sea',
    ask: '- En arrivant : … [n]\n- Au retour : … [n]',
  },
  {
    key: 'regles',
    label: 'Règles et restrictions',
    also: ['regles', 'restrictions'],
    ask: '- vitesses, animaux, zones et mouillages interdits [n]',
  },
  {
    key: 'tarifs',
    label: 'Tarifs',
    ask: '- prix d’une nuit pour ce bateau (année du tarif) [n]',
  },
  {
    key: 'services',
    label: 'Services',
    ask: '- carburant, eau, électricité, douches, avitaillement, navette [n]',
  },
  {
    key: 'liens',
    label: 'Liens officiels',
    also: ['liens'],
    ask: '- Titre : https://…',
  },
  {
    key: 'sources',
    label: 'Sources',
    ask: '[1] Titre — https://… — mise à jour : date, ou « sans date »',
  },
  {
    key: 'verifier',
    label: 'À vérifier',
    ask: '- sources en désaccord, anciennes ou absentes',
  },
];

/** The sailor's notes: never written by the AI. */
export const NOTES_KEY = 'notes';

/** Every key of the sheet, with the notes. */
export const SHEET_KEYS: readonly string[] = [
  ...SHEET_PARTS.map((part) => part.key),
  NOTES_KEY,
];

/** The parts of a port by its waters. */
export function sheetPartsOf(lake: boolean): readonly SheetPart[] {
  return SHEET_PARTS.filter(
    (part) => !part.waters || part.waters === (lake ? 'lake' : 'sea'),
  );
}

/** First and last lines of the block. */
const HEAD = 'FICHE NAVIN 1';
const FOOT = 'FIN FICHE NAVIN';

/** Lower case, without accents, spaces nor markdown around. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/[̀-ͯ]/gu, '')
    .replaceAll(/[*_#`]/gu, '')
    .replaceAll('’', "'")
    .toLowerCase()
    .replaceAll(/\s+/gu, ' ')
    .trim();
}

const BY_LABEL = new Map<string, string>();
for (const part of SHEET_PARTS) {
  BY_LABEL.set(plain(part.label), part.key);
  for (const other of part.also ?? []) BY_LABEL.set(other, part.key);
}
BY_LABEL.set('nom', 'nom');

/** What a pasted answer gives. */
export interface ParsedSheet {
  /** The name the AI read. */
  name: string;
  /** The parts found, by key, without empty ones. */
  fields: Record<string, string>;
}

/** A line of a list: « - », « • », « * » or « – » first, said « - ». */
function listLine(line: string): string {
  return line.replace(/^\s*(?:[-•*–]\s+)/u, '- ').trimEnd();
}

/**
 * Read the block an AI answered, pasted whole or in part, with or without
 * its code block: the labels it knows fill the parts, the lines under a
 * label go with it.
 * @param text - The text pasted.
 * @returns The sheet, or null when it is not one (neither its first and
 * last lines nor three labels).
 */
export function parsePortSheet(text: string): ParsedSheet | null {
  const lines = text.replaceAll('\r', '').split('\n');
  const values = new Map<string, string[]>();
  let current: string | null = null;
  let head = false;
  let foot = false;
  let labels = 0;
  for (const raw of lines) {
    const line = raw.replaceAll('**', '').replace(/^#+\s*/u, '');
    if (line.trim().startsWith('```')) continue;
    const bare = plain(line);
    if (bare === plain(HEAD) || bare.startsWith('fiche navin')) {
      head = true;
      continue;
    }
    if (bare.startsWith(plain(FOOT))) {
      foot = true;
      break;
    }
    const match = /^\s*([^:\n]{2,40}?)\s*:\s*(.*)$/u.exec(line);
    const key =
      match && !/^\s*[-•*–[]/u.test(line)
        ? BY_LABEL.get(plain(match[1] ?? ''))
        : undefined;
    if (match && key) {
      current = key;
      labels += 1;
      const first = (match[2] ?? '').trim();
      values.set(key, first ? [first] : []);
      continue;
    }
    if (current && line.trim()) {
      values.get(current)?.push(listLine(line).trim());
    }
  }
  // Whole (its last line), or at least three parts: never a block cut short.
  if (!(head && foot) && labels < 3) return null;
  const fields: Record<string, string> = {};
  for (const [key, list] of values) {
    if (key === 'nom') continue;
    const value = list.join('\n').trim();
    if (value) fields[key] = key === 'position' ? cleanPosition(value) : value;
  }
  const name = (values.get('nom') ?? []).join(' ').trim();
  return Object.keys(fields).length > 0 ? { name, fields } : null;
}

const POSITION = /(-?\d{1,2}(?:[.,]\d+)?)\s*[,;]\s*(-?\d{1,3}(?:[.,]\d+)?)/u;

/**
 * A position written « 49.45612, -2.53011 [1] »: rounded to 4 decimals,
 * what follows it kept (its source, a note).
 * @param value - The text of the AI.
 * @returns The position, or the text as it was.
 */
function cleanPosition(value: string): string {
  const found = positionOf(value);
  return found
    ? `${found.lat.toFixed(4)}, ${found.lon.toFixed(4)}${positionNote(value)}`
    : value;
}

/**
 * What follows the position: its source, a note.
 * @param value - The text of the position.
 * @returns « [1] », « (lieu contrôlé …) », or the whole text without a
 * position.
 */
export function positionNote(value: string): string {
  const match = POSITION.exec(value);
  return match ? value.slice(match.index + match[0].length) : value;
}

/**
 * The position of a sheet.
 * @param value - Its text (« 49.4561, -2.5301 [1] »).
 * @returns Latitude and longitude, or null.
 */
export function positionOf(
  value: string | undefined,
): { lat: number; lon: number } | null {
  const match = POSITION.exec(value ?? '');
  if (!match) return null;
  const lat = Number.parseFloat((match[1] ?? '').replace(',', '.'));
  const lon = Number.parseFloat((match[2] ?? '').replace(',', '.'));
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

/**
 * A position as the sailor reads it.
 * @param value - Its text.
 * @returns « 49°27,360' N  002°31,800' W », or the text.
 */
export function positionText(value: string): string {
  const found = positionOf(value);
  return found
    ? `${fmtCoord(found.lat, true)}  ${fmtCoord(found.lon, false)}`
    : value;
}

/**
 * The addresses of the sources, by their number.
 * @param sources - The part « Sources ».
 * @returns Number → address.
 */
export function sourceLinks(sources: string | undefined): Map<number, string> {
  const links = new Map<number, string>();
  for (const line of (sources ?? '').split('\n')) {
    const number = /^\s*(?:-\s*)?\[?(\d+)[\].)]/u.exec(line);
    const url = /https?:\/\/[^\s<>()]+/u.exec(line);
    if (number && url) {
      links.set(Number(number[1]), url[0].replace(/[.,;—–-]+$/u, ''));
    }
  }
  return links;
}

/**
 * A value without the numbers of its sources, as « Port d’attache » takes
 * it: a phone to call, a channel the radio messages say.
 * @param value - « +33 2 96 70 81 30 [1] ».
 * @returns « +33 2 96 70 81 30 ».
 */
export function withoutCites(value: string): string {
  return value
    .replaceAll(/\s*\[\d+\]/gu, '')
    .replaceAll(/[ \t]+$/gmu, '')
    .trim();
}

/** A piece of a line: text, an address, or the number of a source. */
export type LinePiece =
  | { kind: 'text'; text: string }
  | { kind: 'url'; text: string }
  | { kind: 'cite'; n: number };

/**
 * Cut a line in pieces: the addresses and the [n] of the sources apart.
 * @param line - The line.
 * @returns Its pieces.
 */
export function linePieces(line: string): LinePiece[] {
  const pieces: LinePiece[] = [];
  const pattern = /(https?:\/\/[^\s<>()]+)|\[(\d+)\]/gu;
  let last = 0;
  for (const match of line.matchAll(pattern)) {
    const at = match.index;
    if (at > last) pieces.push({ kind: 'text', text: line.slice(last, at) });
    if (match[1]) {
      const url = match[1].replace(/[.,;]+$/u, '');
      pieces.push({ kind: 'url', text: url });
      last = at + url.length;
      continue;
    }
    pieces.push({ kind: 'cite', n: Number(match[2]) });
    last = at + match[0].length;
  }
  if (last < line.length) pieces.push({ kind: 'text', text: line.slice(last) });
  return pieces;
}

/** The status words of a basin (R3), in small capitals on the screen. */
export const BASIN_STATUS =
  /^(VISITEURS|SUR RÉSERVATION|ATTENTE|BOUÉES|MOUILLAGE|INTERDIT)\s*·\s*/u;

/** What the request is made of; never the boat's name nor the crew. */
export interface PortAsk {
  /** The name of the port. */
  name: string;
  lake: boolean;
  /** About where it is, when NavIn knows. */
  near?: { lat: number; lon: number } | null;
  /** Length and draught of the boat of the active cruise, metres. */
  boat?: { length: number | null; draft: number | null } | null;
  /** The home port of the active cruise: the formalities follow its country. */
  from?: string | null;
  /** The date of the request, « 11.12.26 ». */
  date: string;
}

const dec = (value: number): string => value.toFixed(2).replace('.', ',');

function boatLine(boat: PortAsk['boat'], lake: boolean): string {
  const kind = lake ? 'voilier' : 'voilier de croisière';
  const length = boat?.length ? ` de ${dec(boat.length)} m` : '';
  const draft = boat?.draft ? `, tirant d’eau ${dec(boat.draft)} m` : '';
  return `Bateau : ${kind}${length}${draft}, en escale.`;
}

/**
 * The request of a port's sheet, for any AI (Claude, Gemini, ChatGPT, Le
 * Chat): its rules, then the block to fill.
 * @param ask - The port, the boat, the cruise.
 * @returns The text copied.
 */
export function portRequest(ask: PortAsk): string {
  const where = ask.near
    ? `, vers ${ask.near.lat.toFixed(3)}, ${ask.near.lon.toFixed(3)} : https://www.openstreetmap.org/?mlat=${ask.near.lat.toFixed(4)}&mlon=${ask.near.lon.toFixed(4)}#map=15/${ask.near.lat.toFixed(4)}/${ask.near.lon.toFixed(4)}`
    : '';
  const from = ask.from?.trim();
  const trip = ask.lake
    ? ''
    : from
      ? `Croisière partie de ${from} : les formalités sont celles d’un bateau qui arrive du pays de ce port, puis qui y retourne ; s’il n’y a aucune frontière à passer, écris-le.\n`
      : 'Formalités : selon le pays d’où l’on arrive ; s’il n’y a aucune frontière à passer, écris-le.\n';
  const block = [
    HEAD,
    'Nom :',
    ...sheetPartsOf(ask.lake).map((part) =>
      part.line
        ? `${part.label} : ${part.ask}`
        : `${part.label} :\n${part.ask}`,
    ),
    FOOT,
  ].join('\n');
  return [
    `Tu prépares la fiche d’escale d’un port ${ask.lake ? 'de lac' : ''} pour l’application de navigation NavIn.`.replace(
      '  ',
      ' ',
    ),
    '',
    `Port : ${ask.name}${where}`,
    boatLine(ask.boat, ask.lake),
    `${trip}Date : ${ask.date}.`,
    '',
    'Règles :',
    '1. Cherche sur le web, d’abord les sites officiels (port, marina, capitainerie, autorités, douanes), puis les guides nautiques reconnus. Ouvre chaque page que tu cites.',
    '2. N’invente rien. Chaque ligne finit par le numéro de sa source entre crochets, par exemple [1]. Une information sans source n’est pas écrite.',
    '3. Si deux sources se contredisent, ou si une source est ancienne ou sans date, écris-le dans « À vérifier ».',
    '4. Téléphones au format international (+33 …), heures sur 24 h (6:00–22:00), hauteurs en mètres au-dessus du zéro des cartes, prix avec leur année.',
    '5. Dis si le bateau ci-dessus peut entrer dans chaque bassin (longueur, tirant d’eau, seuil) ; la position est celle du poste visiteurs qui lui convient.',
    ask.lake
      ? '6. C’est un lac : rien sur la marée.'
      : '6. Là où la marée est négligeable (Méditerranée), n’écris rien sur la marée.',
    '7. En français, phrases courtes.',
    '8. Réponds UNIQUEMENT par un seul bloc de code, rien avant ni après, exactement dans ce format ; laisse vide une rubrique sans information sourcée.',
    '',
    block,
  ].join('\n');
}
