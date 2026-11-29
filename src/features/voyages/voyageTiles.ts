import type { VoyageSectionKey } from '../../model/voyages.ts';
import {
  VOYAGE_SECTIONS,
  contractFilled,
  contractKindsOf,
} from '../../model/voyages.ts';
import { alertLog, patchVoyage, state } from '../../state/index.ts';

import { RECORD_KINDS } from './recordKinds.ts';
import { voyageBoat } from './voyageBoat.ts';
import { voyageCrewLines, voyageCrewSet } from './voyageCrew.ts';
import { dayText } from './voyageDates.ts';
import { voyageRecords } from './voyageRecords.ts';

/** One tile of a cruise menu. */
export interface VoyageTile {
  /** Unique key (also the view when no {@link VoyageTile.view}). */
  key: string;
  title: string;
  sub: string;
  /** The view opened, when not the key. */
  view?: string;
  /** Its argument (a contract kind). */
  arg?: string;
  /** A line just under its title (the dates of Port d’attache). */
  when?: string;
  /** Its section, when it belongs to one. */
  section?: string;
  /** Shown in the menu (ticked in the ✔ mode). */
  on: boolean;
}

function datesLine(info: Readonly<Record<string, string>>): string {
  const from = info.du?.trim()
    ? dayText(info.du.trim(), info.duH?.trim() ?? '')
    : '';
  const to = info.au?.trim()
    ? dayText(info.au.trim(), info.auH?.trim() ?? '')
    : '';
  if (from && to) return `Du ${from} au ${to}`;
  if (from) return `Dès ${from}`;
  return to ? `Jusqu’au ${to}` : '';
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count > 1 ? 's' : ''}`;
}

/**
 * Whether a tile stays in the menu: its section chosen and its box not
 * unticked (Corban, 29/11).
 * @param voyage - The cruise.
 * @param voyage.sections - Its sections.
 * @param voyage.frozen - Its frozen tiles.
 * @param key - The tile.
 * @param section - Its section, when it has one.
 * @returns True when shown.
 */
function tileOn(
  voyage: { sections: readonly string[]; frozen?: readonly string[] },
  key: string,
  section?: string,
): boolean {
  if (section && !voyage.sections.includes(section)) return false;
  return !(voyage.frozen ?? []).includes(key);
}

function sectionTiles(): VoyageTile[] {
  const voyage = state.data.voyages.value;
  const { categories, docs, lake, info } = voyage;
  const crew = voyageCrewLines(voyage);
  const crewSet = voyageCrewSet(voyage);
  const boat = voyageBoat(voyage);
  const subs: Record<string, string> = {
    crew:
      crew.length > 0
        ? `${crewSet?.name ? `${crewSet.name} · ` : ''}${plural(crew.length, 'personne')}`
        : 'choisi dans data › Équipages',
    // The dates stand on their own line (Corban, 29/11).
    info: lake
      ? 'ports, téléphones, garde-port, remarques'
      : 'ports, VHF, téléphone, station côtière, remarques',
    boat: boat
      ? boat.info.boat || 'bateau sans nom'
      : 'choisi dans data › Bateaux',
    docs:
      docs.length > 0
        ? `${plural(docs.length, 'document')} PDF et photos`
        : 'contrats, conditions générales et particulières, photos',
  };
  // The contracts sit at the level of the other chapters (Corban, 26/11).
  return VOYAGE_SECTIONS.flatMap((section): VoyageTile[] =>
    section.key === 'contracts'
      ? contractKindsOf(voyage).map((kind) => {
          const card = categories.find((cat) => cat.id === kind.id)?.cards[0];
          const org = card?.org.trim() ?? '';
          const key = `contract-${kind.id}`;
          return {
            key,
            view: 'vcontracts',
            arg: kind.id,
            section: 'contracts',
            on: tileOn(voyage, key, 'contracts'),
            title: `${kind.icon} ${kind.name}`,
            sub:
              org ||
              (card && contractFilled(card) ? 'renseigné' : 'à renseigner'),
          };
        })
      : [
          {
            key: section.view,
            section: section.key,
            on: tileOn(voyage, section.view, section.key),
            title: section.title,
            sub: subs[section.key] ?? section.sub,
            ...(section.key === 'info' ? { when: datesLine(info) } : {}),
          },
        ],
  );
}

/**
 * Every tile of the cruise opened, the frozen ones too (`on` false): its
 * sections, the briefing, what was recorded while it was active, its
 * itinerary projects and its journals.
 * @returns The tiles in their order.
 */
export function allVoyageTiles(): VoyageTile[] {
  const voyage = state.data.voyages.value;
  const { id, lake } = voyage;
  const word = lake ? 'sortie' : 'croisière';
  const tiles = sectionTiles();
  const extra = (tile: Omit<VoyageTile, 'on'>): void => {
    tiles.push({ ...tile, on: tileOn(voyage, tile.key) });
  };
  // The safety briefing, no longer in PréP (Corban, 29/11).
  extra({
    key: 'brief',
    view: 'checklist',
    title: '🦺 Briefing sécurité',
    sub: 'à faire avec l’équipage',
  });
  // The four kinds of records, one level up (Corban, 29/11).
  const records = voyageRecords(id);
  for (const info of RECORD_KINDS) {
    const count = records[info.list].length;
    extra({
      key: `rec-${info.kind}`,
      view: 'vrecs',
      arg: info.kind,
      title: `${info.icon} ${info.title}`,
      sub:
        count > 0
          ? plural(count, info.one)
          : `de la ${word}, rien pour l’instant`,
    });
  }
  const plans = voyage.plans?.length ?? 0;
  extra({
    key: 'vplans',
    title: '🗺 Projets d’itinéraires',
    sub:
      plans > 0
        ? plural(plans, 'projet')
        : 'distances, durées, jours, appréciations, points d’attention',
  });
  const sos = state.data.sosLogs.value.filter(
    (log) => log.voyage === id,
  ).length;
  const alerts = alertLog.value.filter((alert) => alert.voyage === id).length;
  extra({
    key: 'vrecords',
    title: '📓 Journaux',
    sub:
      sos + alerts > 0
        ? `${plural(sos, 'log')} SOS · ${plural(alerts, 'alerte')}`
        : `journal SOS et journal des alertes de la ${word}`,
  });
  // The day sheet of the navigation under way lives in its cruise or outing.
  const cruise = state.data.cruise.value;
  if (cruise?.voyage === id && cruise) {
    extra({
      key: 'day',
      title: '📅 Journée et fiche du jour',
      sub: `fiche du jour de « ${cruise.info.name || 'la navigation'} »`,
    });
  }
  return tiles;
}

/**
 * The tiles shown in the menu of the cruise opened.
 * @returns The tiles in their order.
 */
export function voyageTiles(): VoyageTile[] {
  return allVoyageTiles().filter((tile) => tile.on);
}

/**
 * Tick or untick a tile in the ✔ mode: a section is added or taken away,
 * another tile frozen or freed; its data stay (Corban, 29/11).
 * @param tile - The tile.
 * @param tile.key - Its key.
 * @param tile.section - Its section.
 * @param tile.on - Whether it is shown now.
 */
export function toggleVoyageTile(tile: {
  key: string;
  section?: string;
  on: boolean;
}): void {
  const { id } = state.data.voyages.peek();
  patchVoyage(id, (draft) => {
    const frozen = (draft.frozen ?? []).filter((key) => key !== tile.key);
    const own = tile.section && tile.section !== 'contracts';
    if (tile.on) {
      if (own) {
        draft.sections = draft.sections.filter((key) => key !== tile.section);
      } else {
        frozen.push(tile.key);
      }
    } else if (
      tile.section &&
      !draft.sections.includes(tile.section as VoyageSectionKey)
    ) {
      const wanted = tile.section;
      draft.sections = VOYAGE_SECTIONS.map((item) => item.key).filter(
        (key) => key === wanted || draft.sections.includes(key),
      );
    }
    if (frozen.length > 0) draft.frozen = frozen;
    else delete draft.frozen;
  });
}
