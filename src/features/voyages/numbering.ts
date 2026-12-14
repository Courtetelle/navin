import { codeOf } from '../../model/numbering.ts';
import type { NavRoute } from '../../model/routes.ts';
import type { Mark } from '../../model/types.ts';
import {
  state,
  traceKey,
  updateMarks,
  updateRoutes,
  updateVoyageStore,
} from '../../state/index.ts';
import { codeRoutings, savedRoutings } from '../map/routingState.ts';
import { trashLines } from '../trash/trash.ts';

import { numberPlan } from './numberPlan.ts';
import { classedTraces, traceOrigin } from './voyageRecords.ts';

/*
 * Every cruise, outing, trace, route, routing and mark gets its code, at the
 * head of its name (rule F16): run after each change of them, it changes
 * nothing once all are numbered.
 */

const codeIn = (item: Record<string, unknown>) =>
  typeof item.code === 'string' ? item.code : undefined;
const voyageIn = (item: Record<string, unknown>) =>
  typeof item.voyage === 'string' ? item.voyage : undefined;

/**
 * The codes of what waits in the Poubelle: their ranks stay held until it
 * forgets them (Corban, 13/12).
 * @returns The codes.
 */
export function binnedCodes(): string[] {
  const codes: string[] = [];
  for (const line of trashLines.peek()) {
    const code = codeOf(line.label);
    if (code) codes.push(code);
  }
  return codes;
}

/** Number what is not yet, or no longer right (moved to another cruise). */
export function numberRecords(): void {
  const kept = state.data.voyageStore.peek();
  const routes = state.data.routes.peek();
  const marks = state.data.marks.peek();
  const plan = numberPlan({
    voyages: kept.list,
    routes: routes.map((route: NavRoute) => ({
      id: route.id,
      name: route.name,
      code: codeIn(route),
      at: route.at,
      voyage: voyageIn(route),
    })),
    routings: savedRoutings.peek().map((routing) => ({
      id: routing.id,
      name: routing.shown.name,
      code: routing.code,
      at: routing.at,
      voyage: routing.voyage,
      routeId: routing.shown.plan?.routeId,
      route: routing.route,
    })),
    marks: marks.map((mark: Mark) => ({
      id: mark.id,
      name: mark.name,
      code: codeIn(mark),
      at: mark.at,
      voyage: voyageIn(mark),
    })),
    traces: classedTraces().map(({ track, voyage }) => {
      const { cruise, first } = traceOrigin(track);
      return { key: traceKey(cruise, first), time: first, voyage };
    }),
    binned: binnedCodes(),
    traceCodes: kept.traceCodes,
  });
  const now = new Date().toISOString();
  if (plan.voyages.size > 0 || plan.traceCodes) {
    updateVoyageStore((draft) => {
      for (const voyage of draft.list) {
        const next = plan.voyages.get(voyage.id);
        if (!next) continue;
        voyage.code = next.code;
        voyage.name = next.name;
        voyage.mod = now;
      }
      if (plan.traceCodes) draft.traceCodes = plan.traceCodes;
    });
  }
  if (plan.routes.size > 0) {
    updateRoutes((draft) => {
      for (const route of draft) {
        const next = plan.routes.get(route.id);
        if (!next) continue;
        route.code = next.code;
        route.name = next.name;
        route.mod = now;
      }
    });
  }
  if (plan.marks.size > 0) {
    updateMarks((draft) => {
      for (const mark of draft) {
        const next = plan.marks.get(mark.id);
        if (!next) continue;
        mark.code = next.code;
        mark.name = next.name;
        mark.mod = now;
      }
    });
  }
  codeRoutings(plan.routings);
}
