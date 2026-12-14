import { dayKey } from '../lib/format.ts';
import type { CrewMember, CruiseInfo, Day } from '../model/types.ts';
import { voyageNavInfo } from '../model/voyages.ts';

import { boatById } from './boats.ts';
import { data } from './data.ts';
import { crewFromMember } from './members.ts';

/*
 * What the messages say about the boat and the people on board (Corban,
 * 13/12/2026: « tous les messages utilisent immédiatement la croisière en
 * cours ou la sortie en cours, et toutes les informations des bateaux et
 * équipage concernés »). The active cruise or outing is the master: its
 * boat sheet (name, call sign, MMSI, sizes) and its values (ports, VHF,
 * renter's numbers) win over the open navigation, which only adds the day
 * (channel, ETA) and its own crew when it belongs to that cruise. Without
 * an active cruise, the open navigation as before.
 */

/** The boat, the crew and the day the messages speak of. */
export interface SailingNow {
  info: CruiseInfo;
  crew: readonly CrewMember[];
  day: Readonly<Day>;
}

/**
 * The boat and the crew of the active cruise or outing, else of the open
 * navigation; null when there is neither.
 * @returns What the VHF and SOS messages use.
 */
export function sailingNow(): SailingNow | null {
  const open = data.cruise.value;
  const { active, list } = data.voyageStore.value;
  const voyage = list.find((item) => item.id === active);
  const today = dayKey(new Date());
  if (!voyage) {
    return open
      ? { info: open.info, crew: open.crew, day: open.days[today] ?? {} }
      : null;
  }
  const own = open?.voyage === voyage.id ? open : null;
  const boat = voyage.boat ? boatById(voyage.boat) : undefined;
  const info: CruiseInfo = {
    ...own?.info,
    ...boat?.info,
    ...voyageNavInfo(voyage),
    name: own?.info.name ?? voyage.name,
  };
  return {
    info,
    crew: own?.crew.length ? own.crew : voyageCrew(voyage),
    day: own?.days[today] ?? {},
  };
}

/**
 * The crew of a cruise: its saved crew, else its own lines, as cards.
 * @param voyage - The cruise.
 * @param voyage.crewSet - Its saved crew, if any.
 * @param voyage.crew - Its own lines.
 * @returns The crew members found.
 */
function voyageCrew(voyage: {
  crewSet?: string;
  crew: ReadonlyArray<{ memberId: string; fonction?: string }>;
}): CrewMember[] {
  const set = voyage.crewSet
    ? data.crewSets.value.find((item) => item.id === voyage.crewSet)
    : undefined;
  const crew: CrewMember[] = [];
  for (const line of set?.crew ?? voyage.crew) {
    const member = data.members.value.find((item) => item.id === line.memberId);
    if (member) crew.push(crewFromMember(member, line.fonction));
  }
  return crew;
}
