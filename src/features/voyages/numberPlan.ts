import type { RankTops, ToNumber } from '../../model/numbering.ts';
import {
  codeOf,
  coded,
  freeOf,
  numbered,
  oldOutingRank,
  withoutOldNumber,
  yearOf,
} from '../../model/numbering.ts';
import { voyageCode, voyagePrefix } from '../../model/voyages.ts';

/*
 * What the numbering changes (rule F16): the code of every cruise, outing,
 * trace, route, routing and mark, at the head of its name. Pure: the state
 * applies it (numbering.ts). A new rank comes right after the highest one
 * still held, in the lists or in the Poubelle; none held anywhere, it starts
 * again at 1 (Corban, 13/12/2026).
 */

/** A cruise or outing, as numbered. */
export interface VoyageIn {
  id: string;
  name: string;
  code?: string | undefined;
  created: string;
  lake?: boolean | undefined;
  /** Its fields: `du`, the day it leaves, `AAAA-MM-JJ`. */
  info?: Readonly<Record<string, string>> | undefined;
}

/** A route, a routing or a mark, as numbered. */
export interface RecordIn {
  id: string;
  name: string;
  code?: string | undefined;
  /** When it was made, ISO. */
  at: string;
  /** Its cruise or outing id. */
  voyage?: string | undefined;
}

/** A routing: also the route it follows, and its name under the routing. */
export interface RoutingIn extends RecordIn {
  routeId?: string | undefined;
  route?: string | undefined;
}

/** A trace: its key `cruise@time` and the time of its first point. */
export interface TraceIn {
  key: string;
  time: number;
  voyage?: string | undefined;
}

/** A new code and the name it heads. */
export interface Coded {
  code: string;
  name: string;
}

/** What changes. */
export interface NumberPlan {
  voyages: Map<string, Coded>;
  routes: Map<string, Coded>;
  /** With the free name of its route, under the routing. */
  routings: Map<string, Coded & { route: string }>;
  marks: Map<string, Coded>;
  /** The codes of the traces, when one changes. */
  traceCodes: Record<string, string> | null;
}

/**
 * The highest rank held under each prefix by codes still kept (the
 * Poubelle): « C27-01 R4 » holds 4 under « C27-01 R », « C27-01 R4.1 » holds
 * 1 under « C27-01 R4. », « C27-01 » holds 1 under « C27- ».
 * @param codes - The codes.
 * @returns The ranks held.
 */
export function heldTops(codes: readonly string[]): RankTops {
  const held: RankTops = {};
  for (const code of codes) {
    const parts = /^(?<prefix>.*?)(?<rank>\d+)$/u.exec(code);
    if (!parts?.groups) continue;
    const { prefix = '', rank = '0' } = parts.groups;
    if (!prefix) continue;
    held[prefix] = Math.max(held[prefix] ?? 0, Number(rank));
  }
  return held;
}

const timeOf = (iso: string) => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
};

/**
 * When a cruise leaves: its day `du` (at noon), else when it was made.
 * @param voyage - The cruise.
 * @returns ISO time, maybe empty.
 */
function leaves(voyage: VoyageIn): string {
  const day = voyage.info?.du?.trim() ?? '';
  return /^\d{4}-\d\d-\d\d$/u.test(day) ? `${day}T12:00:00` : voyage.created;
}

/**
 * The codes of records of one letter, and their names.
 * @param items - The records.
 * @param prefixOf - The prefix of a record's code.
 * @param tops - The highest ranks, brought up to date.
 * @param kind - For the automatic names made before the codes.
 * @param pad - Digits of the rank.
 * @param renamed - A code under the new code of its cruise, when it changed.
 * @returns The code and name of each record by id.
 */
function codeRecords<Item extends RecordIn>(
  items: readonly Item[],
  prefixOf: (item: Item) => string | undefined,
  tops: RankTops,
  kind: 'route' | 'routing' | 'mark',
  pad: number,
  renamed: (code: string | undefined) => string | undefined,
): Map<string, Coded> {
  const asked: ToNumber[] = [];
  for (const item of items) {
    const prefix = prefixOf(item);
    if (!prefix) continue;
    asked.push({
      key: item.id,
      time: timeOf(item.at),
      prefix,
      current: renamed(item.code ?? codeOf(item.name)),
    });
  }
  const { codes, tops: next } = numbered(asked, tops, pad);
  Object.assign(tops, next);
  const out = new Map<string, Coded>();
  for (const item of items) {
    const code = codes.get(item.id);
    if (!code) continue;
    const had = item.code ?? codeOf(item.name);
    const free = had ? freeOf(item.name) : withoutOldNumber(item.name, kind);
    out.set(item.id, { code, name: coded(code, free) });
  }
  return out;
}

/**
 * What the numbering changes.
 * @param input - The records and the numbering kept.
 * @param input.voyages - Cruises and outings.
 * @param input.routes - Routes.
 * @param input.routings - Routings kept.
 * @param input.marks - Marks.
 * @param input.traces - Traces with their cruise or outing.
 * @param input.binned - Codes of the records in the Poubelle, still held.
 * @param input.traceCodes - Codes of the traces.
 * @returns The changes; empty when all is numbered.
 */
export function numberPlan(input: {
  voyages: readonly VoyageIn[];
  routes: readonly RecordIn[];
  routings: readonly RoutingIn[];
  marks: readonly RecordIn[];
  traces: readonly TraceIn[];
  binned?: readonly string[] | undefined;
  traceCodes: Readonly<Record<string, string>> | undefined;
}): NumberPlan {
  // The ranks the lists hold are seen as they are numbered; those of the
  // Poubelle are held too, until it forgets them.
  const tops: RankTops = heldTops(input.binned ?? []);
  // Cruises and outings: « C27-01 », « S26-14 », the year they leave
  // (Corban, 11/12), else the year they were made.
  const { codes: voyageCodes, tops: afterVoyages } = numbered(
    input.voyages.map((voyage) => {
      const current = voyageCode(voyage);
      const when = leaves(voyage);
      return {
        key: voyage.id,
        time: timeOf(when),
        prefix: voyagePrefix(Boolean(voyage.lake), when || Date.now()),
        current,
        wish: !current && voyage.lake ? oldOutingRank(voyage.name) : undefined,
      };
    }),
    tops,
    2,
  );
  Object.assign(tops, afterVoyages);
  const voyages = new Map<string, Coded>();
  // A cruise whose year changed: its records keep their rank under its new
  // code (« C26-01 R2 » becomes « C27-01 R2 »).
  const moves = new Map<string, string>();
  for (const voyage of input.voyages) {
    const before = voyageCode(voyage);
    const after = voyageCodes.get(voyage.id);
    if (before && after && before !== after) moves.set(before, after);
  }
  const renamed = (code: string | undefined) => {
    if (!code || moves.size === 0) return code;
    const owner = code.split(' ', 1)[0] ?? '';
    const after = moves.get(owner);
    return after ? `${after}${code.slice(owner.length)}` : code;
  };
  for (const voyage of input.voyages) {
    const code = voyageCodes.get(voyage.id) ?? '';
    const free = voyageCode(voyage)
      ? freeOf(voyage.name)
      : withoutOldNumber(voyage.name, voyage.lake ? 'outing' : 'cruise');
    const name = coded(code, free);
    if (code !== voyage.code || name !== voyage.name) {
      voyages.set(voyage.id, { code, name });
    }
  }
  // What a record belongs to: its cruise, else « H26 » (the year made).
  const owner = (voyage: string | undefined, time: string | number) =>
    (voyage ? voyageCodes.get(voyage) : undefined) ?? `H${yearOf(time)}`;
  const routeCodes = codeRecords(
    input.routes,
    (route) => `${owner(route.voyage, route.at)} R`,
    tops,
    'route',
    1,
    renamed,
  );
  // A routing: the code of its route, then its rank (« C27-01 R2.1 »).
  const routingCodes = codeRecords(
    input.routings,
    (routing) => {
      const route = routing.routeId ? routeCodes.get(routing.routeId) : null;
      return route ? `${route.code}.` : undefined;
    },
    tops,
    'routing',
    1,
    renamed,
  );
  const markCodes = codeRecords(
    input.marks,
    (mark) => `${owner(mark.voyage, mark.at)} M`,
    tops,
    'mark',
    2,
    renamed,
  );
  const changed = (items: readonly RecordIn[], codes: Map<string, Coded>) => {
    const out = new Map<string, Coded>();
    for (const item of items) {
      const next = codes.get(item.id);
      if (next && (next.code !== item.code || next.name !== item.name)) {
        out.set(item.id, next);
      }
    }
    return out;
  };
  const routings = new Map<string, Coded & { route: string }>();
  for (const routing of input.routings) {
    const next = routingCodes.get(routing.id);
    const route = routing.routeId ? routeCodes.get(routing.routeId) : null;
    if (!next || !route) continue;
    // Under the routing, the free name of its route: its code says R2.
    const under = freeOf(route.name);
    if (
      next.code !== routing.code ||
      next.name !== routing.name ||
      under !== (routing.route ?? '')
    ) {
      routings.set(routing.id, { ...next, route: under });
    }
  }
  // Traces: « C27-01 T3 ».
  const { codes: traceRanks, tops: afterTraces } = numbered(
    input.traces.map((trace) => ({
      key: trace.key,
      time: trace.time,
      prefix: `${owner(trace.voyage, trace.time)} T`,
      current: renamed(input.traceCodes?.[trace.key]),
    })),
    tops,
    1,
  );
  Object.assign(tops, afterTraces);
  const traceCodes: Record<string, string> = { ...input.traceCodes };
  let tracesChanged = false;
  for (const [key, code] of traceRanks) {
    if (traceCodes[key] !== code) {
      traceCodes[key] = code;
      tracesChanged = true;
    }
  }
  return {
    voyages,
    routes: changed(input.routes, routeCodes),
    routings,
    marks: changed(input.marks, markCodes),
    traceCodes: tracesChanged ? traceCodes : null,
  };
}
