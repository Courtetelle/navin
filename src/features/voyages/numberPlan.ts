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
 * applies it (numbering.ts).
 */

/** A cruise or outing, as numbered. */
export interface VoyageIn {
  id: string;
  name: string;
  code?: string | undefined;
  created: string;
  lake?: boolean | undefined;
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
  /** The highest ranks, when one changes. */
  tops: RankTops | null;
}

const timeOf = (iso: string) => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
};

const sameTops = (a: RankTops, b: RankTops) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([key, rank]) => b[key] === rank);

/**
 * The codes of records of one letter, and their names.
 * @param items - The records.
 * @param prefixOf - The prefix of a record's code.
 * @param tops - The highest ranks, brought up to date.
 * @param kind - For the automatic names made before the codes.
 * @param pad - Digits of the rank.
 * @returns The code and name of each record by id.
 */
function codeRecords<Item extends RecordIn>(
  items: readonly Item[],
  prefixOf: (item: Item) => string | undefined,
  tops: RankTops,
  kind: 'route' | 'routing' | 'mark',
  pad: number,
): Map<string, Coded> {
  const asked: ToNumber[] = [];
  for (const item of items) {
    const prefix = prefixOf(item);
    if (!prefix) continue;
    asked.push({
      key: item.id,
      time: timeOf(item.at),
      prefix,
      current: item.code ?? codeOf(item.name),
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
 * @param input.tops - Highest ranks given.
 * @param input.traceCodes - Codes of the traces.
 * @returns The changes; empty when all is numbered.
 */
export function numberPlan(input: {
  voyages: readonly VoyageIn[];
  routes: readonly RecordIn[];
  routings: readonly RoutingIn[];
  marks: readonly RecordIn[];
  traces: readonly TraceIn[];
  tops: Readonly<RankTops> | undefined;
  traceCodes: Readonly<Record<string, string>> | undefined;
}): NumberPlan {
  const tops: RankTops = { ...input.tops };
  // Cruises and outings: « C27-01 », « S26-14 ».
  const { codes: voyageCodes, tops: afterVoyages } = numbered(
    input.voyages.map((voyage) => {
      const current = voyageCode(voyage);
      return {
        key: voyage.id,
        time: timeOf(voyage.created),
        prefix: voyagePrefix(
          Boolean(voyage.lake),
          voyage.created || Date.now(),
        ),
        current,
        wish: !current && voyage.lake ? oldOutingRank(voyage.name) : undefined,
      };
    }),
    tops,
    2,
  );
  Object.assign(tops, afterVoyages);
  const voyages = new Map<string, Coded>();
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
  );
  const markCodes = codeRecords(
    input.marks,
    (mark) => `${owner(mark.voyage, mark.at)} M`,
    tops,
    'mark',
    2,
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
      current: input.traceCodes?.[trace.key],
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
    tops: sameTops(tops, { ...input.tops }) ? null : tops,
  };
}
