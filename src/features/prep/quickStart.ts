import { buzz } from '../../lib/dom.ts';
import { dayKey, textOf } from '../../lib/format.ts';
import { modeOf } from '../../model/modes.ts';
import type { Boat, Cruise } from '../../model/types.ts';
import { go } from '../../shell/router.ts';
import {
  boatById,
  extendableTrip,
  herePos,
  lastTripKey,
  openCruise,
  state,
  toast,
  updateCruise,
} from '../../state/index.ts';
import { store } from '../../storage/store.ts';
import { inSwissArea, trkChooseStart } from '../map/index.ts';
import { startTracking } from '../tracking/index.ts';
import { voyageBoat } from '../voyages/voyageBoat.ts';

import { navPageRefresh } from './navPage.ts';
import { newNavCruise } from './prepCruise.ts';

/**
 * Start a track at once (legacy `quickStart`): the outing of the day is
 * resumed; else the most recent navigation goes on (cruise) or gives its boat
 * and crew to a new outing; the PréP can complete it later. The cruise or
 * outing active is the master (Corban, 13/12): a navigation of another one,
 * or of none, is never resumed while it is active; a new navigation of the
 * active one starts, with its boat and its crew, and the trace takes its
 * code.
 */
export function quickStart(): void {
  buzz();
  if (state.view.tracking.value) {
    toast('Trace déjà en cours');
    go('tracker');
    return;
  }
  const open = state.data.cruise.value;
  let message: string;
  if (usedToday(open) && ofActive(open)) {
    go('tracker');
    if (extendableTrip()) {
      toast('Sortie du jour reprise : prolonger ou nouvelle trace ?');
      setTimeout(trkChooseStart, 60);
      return;
    }
    message = '⏺ Trace démarrée';
  } else {
    message = openNavigation(open);
    go('tracker');
  }
  store.del(lastTripKey());
  startTracking(false);
  navPageRefresh();
  toast(message);
}

/**
 * A touch on START unrolls « Prolonger » and « Nouvelle trace » beside it:
 * the outing of the day already has a track (its small arrow, rule G7).
 * @returns `true` when it does.
 */
export function startUnrolls(): boolean {
  const open = state.data.cruise.value;
  return usedToday(open) && ofActive(open) && extendableTrip() !== null;
}

/**
 * The navigation belongs to the cruise or outing active, or none is active.
 * @param cruise - The navigation, or null.
 * @returns Whether it may go on.
 */
function ofActive(cruise: Cruise | null): boolean {
  const { active } = state.data.voyageStore.peek();
  return !active || cruise?.voyage === active;
}

/**
 * A new navigation of the cruise or outing active: its boat (Données ›
 * Bateaux) and its crew; null when none is active.
 * @returns The message, or null.
 */
function activeNavigation(): string | null {
  const { active, list } = state.data.voyageStore.peek();
  const voyage = list.find((item) => item.id === active);
  if (!voyage) return null;
  const boat = voyageBoat(voyage) ?? null;
  if (voyage.lake) {
    newNavCruise('lacj', boat ?? lastLakeBoat(), '', true);
  } else {
    newNavCruise('mer', null, boat?.info.boat ?? '', true);
  }
  return `⏺ Trace démarrée · ${voyage.name}`;
}

function usedToday(cruise: Cruise | null): boolean {
  if (!cruise) return false;
  const today = dayKey(new Date());
  if (dayKey(new Date(cruise.created)) === today) return true;
  return (cruise.entries || []).some(
    (entry) => dayKey(new Date(entry.t)) === today,
  );
}

function openNavigation(open: Cruise | null): string {
  const last = open ?? latestCruise();
  if (!ofActive(last)) return activeNavigation() ?? '';
  const mode = last ? modeOf(last) : null;
  if (last && (mode === 'mer' || mode === 'lacc')) {
    if (open?.id !== last.id) openCruise(last.id);
    return `⏺ Trace du jour démarrée · ${state.data.cruise.value?.info.name}`;
  }
  if (last && mode === 'lacj') {
    const boat = boatById(last.boatId) ?? lastLakeBoat();
    const crew = structuredClone(last.crew || []);
    const { purpose } = last;
    state.view.newPurpose.value = purpose || state.view.newPurpose.value;
    newNavCruise('lacj', boat, '', true);
    updateCruise((cruise) => {
      cruise.crew = crew;
      if (purpose) cruise.purpose = purpose;
    });
    return '⏺ Trace démarrée · même bateau et même équipage que la dernière sortie';
  }
  const position = herePos();
  const lake = position ? inSwissArea(position) : true;
  newNavCruise(lake ? 'lacj' : 'mer', lake ? lastLakeBoat() : null, '', true);
  return '⏺ Trace démarrée · complétez bateau et équipage plus tard avec PréP';
}

function latestCruise(): Cruise | null {
  const [latest] = state.data.index.value.toSorted((first, second) =>
    textOf(second.updated || second.created).localeCompare(
      textOf(first.updated || first.created),
    ),
  );
  return latest
    ? store.get<Cruise | null>(`ldb.cruise.${latest.id}`, null)
    : null;
}

function lastLakeBoat(): Boat | null {
  const [latest] = state.data.index.value
    .filter((meta) => meta.type === 'lac')
    .toSorted((first, second) => second.created.localeCompare(first.created));
  const cruise = latest
    ? store.get<Cruise | null>(`ldb.cruise.${latest.id}`, null)
    : null;
  return (
    (cruise ? boatById(cruise.boatId) : undefined) ??
    state.data.boats.value[0] ??
    null
  );
}
