import {
  VOYAGE_SECTIONS,
  contractFilled,
  contractKindsOf,
} from '../../model/voyages.ts';
import { state } from '../../state/index.ts';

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
 * The tiles of the cruise opened: its sections, then what was recorded
 * while it was active.
 * @returns The tiles in their order.
 */
export function voyageTiles(): VoyageTile[] {
  const voyage = state.data.voyages.value;
  const { categories, docs, sections, id, lake, info } = voyage;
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
  // The 4 contracts sit at the level of the other chapters (Corban, 26/11).
  const tiles: VoyageTile[] = VOYAGE_SECTIONS.filter((section) =>
    sections.includes(section.key),
  ).flatMap((section): VoyageTile[] =>
    section.key === 'contracts'
      ? contractKindsOf(voyage).map((kind) => {
          const card = categories.find((cat) => cat.id === kind.id)?.cards[0];
          const org = card?.org.trim() ?? '';
          return {
            key: `contract-${kind.id}`,
            view: 'vcontracts',
            arg: kind.id,
            title: `${kind.icon} ${kind.name}`,
            sub:
              org ||
              (card && contractFilled(card) ? 'renseigné' : 'à renseigner'),
          };
        })
      : [
          {
            key: section.view,
            title: section.title,
            sub: subs[section.key] ?? section.sub,
            ...(section.key === 'info' ? { when: datesLine(info) } : {}),
          },
        ],
  );
  // The safety briefing, no longer in PréP (Corban, 29/11).
  tiles.push({
    key: 'brief',
    view: 'checklist',
    title: '🦺 Briefing sécurité',
    sub: 'à faire avec l’équipage',
  });
  const records = voyageRecords(id);
  const total =
    records.traces.length +
    records.routes.length +
    records.routings.length +
    records.marks.length;
  tiles.push({
    key: 'vrecords',
    title: '🛰 Enregistrements',
    sub:
      total > 0
        ? `${plural(records.traces.length, 'trace')} · ${plural(records.routes.length, 'route')} · ${plural(records.routings.length, 'routage')} · ${plural(records.marks.length, 'marque')}`
        : `traces, routes, routages et marques de la ${lake ? 'sortie' : 'croisière'}`,
  });
  // The day sheet of the navigation under way lives in its cruise or outing.
  const cruise = state.data.cruise.value;
  if (cruise?.voyage === id && cruise) {
    tiles.push({
      key: 'day',
      title: '📅 Journée et fiche du jour',
      sub: `fiche du jour de « ${cruise.info.name || 'la navigation'} »`,
    });
  }
  return tiles;
}
