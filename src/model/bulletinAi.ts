/*
 * The request of the « Complément IA » of the bulletin (recadrage des
 * bulletins, lot 5, rules F2 to F6 and Q6 a): an outside look, on demand
 * only, that never changes the bulletin nor the GoNoGo. NavIn writes the
 * request; it is copied and opened in an AI chosen by the sailor, where the
 * answer stays. What leaves NavIn (F5): the figures of the bulletin, the
 * zone and the date; never the crew, the cruise, the boat's name nor its
 * exact position (rounded to 0.1°, about 10 km).
 */

import { utcClock } from '../lib/clockMode.ts';

import { MAP_SCALE_NAMES } from './analysisMaps.ts';
import type { Bulletin } from './bulletin.ts';
import { GRAVITY_WORDS } from './bulletin.ts';
import type { Light, Thresholds } from './goNoGo.ts';

/** The light of a day's period, in the words of the GoNoGo. */
const LIGHT_WORDS: Readonly<Record<Light, string>> = {
  go: 'go',
  prudence: 'prudence',
  nogo: 'no-go',
};

/** The two uses of the button (F3). */
export type AiUse = 'relire' | 'exceptionnel';

/** The uses, in their order, with the words of their buttons. */
export const AI_USES: ReadonlyArray<{ use: AiUse; label: string }> = [
  { use: 'relire', label: 'Relire' },
  { use: 'exceptionnel', label: 'Chercher l’exceptionnel' },
];

/** What the request is made from. */
export interface AiInput {
  use: AiUse;
  bulletin: Bulletin;
  /** The name of the zone chosen in Paramétrages, null for any other point. */
  zone: string | null;
  lat: number;
  lon: number;
  /** The hour of the bulletin, epoch ms. */
  now: number;
  /** The offset of the local hour of the place, seconds. */
  offset: number;
  /** The model of the forecast. */
  src: string;
  /** The thresholds of the boat, without its name. */
  limits: Thresholds;
  /** The official sources of the zone, with their address. */
  sources: ReadonlyArray<{ label: string; url: string }>;
}

const fr = (value: number, digits = 0): string =>
  (Math.round(value * 10 ** digits) / 10 ** digits)
    .toString()
    .replace('.', ',')
    .replace('-', '−');

const tenth = (value: number): string =>
  Math.abs(value).toFixed(1).replace('.', ',');

/**
 * A position rounded to 0.1°, never the exact one (F5).
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @returns « 46,5° N, 6,3° E ».
 */
export function roundedPlace(lat: number, lon: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'O';
  return `${tenth(lat)}° ${ns}, ${tenth(lon)}° ${ew}`;
}

function hourOf(now: number): string {
  const utc = new Date(now).toISOString();
  return `${utc.slice(0, 10)} à ${utc.slice(11, 16)} UTC`;
}

/**
 * For an AI, the offset of the times written without « UTC » (rule F23: a
 * local time never names its zone; the AI still needs it once).
 * @param offset - Offset of the place's local time (s).
 * @returns The sentence, or nothing when the clock shows UTC (every time
 * then says « UTC »).
 */
export function offsetNote(offset: number): string {
  if (utcClock.peek()) return '';
  const sign = offset >= 0 ? '+' : '−';
  const hours = Math.floor(Math.abs(offset) / 3600);
  const minutes = Math.round((Math.abs(offset) % 3600) / 60);
  return ` Heures sans « UTC » : UTC${sign}${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}.`;
}

const pair = ([low, high]: readonly [number, number], digits = 0): string =>
  `${fr(low, digits)} et ${fr(high, digits)}`;

function limitsLine(limits: Thresholds, lake: boolean): string {
  const parts = [
    `vent moyen ${pair(limits.wind.pres)} nd au près, ${pair(limits.wind.travers)} au travers, ${pair(limits.wind.portant)} au portant`,
    `rafales ${pair(limits.gust.pres)} nd au près, ${pair(limits.gust.travers)} au travers, ${pair(limits.gust.portant)} au portant`,
  ];
  if (!lake) {
    parts.push(
      `mer ${pair(limits.hs, 1)} m, mer courte ${pair(limits.shortHs, 1)} m`,
    );
  }
  parts.push(
    `CAPE ${pair(limits.cape)} J/kg`,
    `baisse de pression ${pair(limits.fall)} hPa en 3 h`,
  );
  return `Seuils du bateau, prudence puis no-go : ${parts.join(' ; ')}.`;
}

const TASK: Readonly<Record<AiUse, readonly string[]>> = {
  relire: [
    'Relis ce bulletin et signale seulement :',
    '1. les incohérences entre ses lignes (avis, prévision, tendance, situation) ;',
    '2. un oubli important pour un voilier dans cette zone ;',
    '3. une valeur proche d’un seuil du bateau, ou qui le franchit sans être dans les avis.',
    'Si tout est cohérent, dis-le en une ligne.',
  ],
  exceptionnel: [
    'Cherche dans les sources officielles à jour ce qui concerne cette zone dans les 48 prochaines heures et que ce bulletin ne dit pas : vigilances, avis urgents aux navigateurs, bulletin météo spécial (BMS) en cours, tempête nommée, épisode méditerranéen, avis et feux des lacs, zone fermée à la navigation.',
    'Pour chaque point : la source, son lien et son heure de publication.',
    'Une source qui n’est pas à jour ou pas accessible : dis-le et donne son lien. Jamais un BMS ancien.',
    'Si rien d’exceptionnel, dis-le en une ligne.',
  ],
};

/**
 * The request for an AI (F3 to F5).
 * @param input - What it is made from.
 * @returns The text to copy.
 */
export function aiRequest(input: AiInput): string {
  const { use, bulletin, zone, lat, lon, now, offset, src, limits, sources } =
    input;
  const lake = bulletin.kind === 'lac';
  const where = zone
    ? `${zone} (${bulletin.profile.title}), vers ${roundedPlace(lat, lon)}`
    : `${bulletin.profile.title}, vers ${roundedPlace(lat, lon)}`;
  const lines: string[] = [
    'Tu es un prévisionniste marine expérimenté. Voici le bulletin de NavIn, écrit par des règles, sans IA. Réponds en français, sans inventer de données.',
    `Zone : ${where} (à 0,1° près).`,
    `Bulletin du ${hourOf(now)}.${offsetNote(offset)} Prévision : ${src}.`,
    '',
    'Avis officiels lus par NavIn :',
  ];
  if (bulletin.official == null) {
    lines.push('- non lus (réseau ou source indisponible)');
  } else if (bulletin.official.length === 0) {
    lines.push('- aucun');
  } else {
    for (const one of bulletin.official) lines.push(`- ${one.text}`);
  }
  lines.push('', 'Avis de NavIn :');
  if (bulletin.avis.length === 0) lines.push('- aucun');
  for (const one of bulletin.avis) {
    lines.push(`- ${GRAVITY_WORDS[one.gravity].toLowerCase()} : ${one.text}`);
  }
  if (bulletin.moreAvis > 0) {
    lines.push(`- et ${bulletin.moreAvis} de plus, moins graves`);
  }
  lines.push('', 'Prévision :');
  for (const period of bulletin.periods) {
    lines.push(
      `${period.span} (${period.label})${period.light ? `, ${LIGHT_WORDS[period.light]}` : ''}${period.uncertain ? `, ${period.uncertain}` : ''} :`,
    );
    for (const line of period.lines) lines.push(`- ${line}`);
  }
  if (bulletin.days.length > 0) {
    lines.push('', 'Tendance, de 08:00 à 18:00 :');
    for (const day of bulletin.days) {
      lines.push(
        `- ${day.label} : ${day.text}${day.uncertain ? ` (${day.uncertain})` : ''}`,
      );
    }
  }
  if (bulletin.situation.length > 0) {
    lines.push('', 'Situation :');
    for (const one of bulletin.situation) {
      lines.push(`- ${MAP_SCALE_NAMES[one.scale]} : ${one.text}`);
    }
  }
  lines.push('', 'Fiabilité :');
  if (bulletin.agreement) lines.push(`- ${bulletin.agreement}`);
  for (const one of bulletin.missing) lines.push(`- non lu : ${one}`);
  lines.push(`- ${limitsLine(limits, lake)}`);
  if (sources.length > 0) {
    lines.push('', 'Sources officielles de la zone :');
    for (const one of sources) lines.push(`- ${one.label} : ${one.url}`);
  }
  lines.push(
    '',
    ...TASK[use],
    'Réponds en 10 lignes au plus. Dis ce qui vient d’une source et ce qui vient de toi ; date chaque source.',
  );
  return lines.join('\n');
}
