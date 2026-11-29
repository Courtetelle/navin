import { signal } from '@preact/signals-react';

import { fmtTime } from '../../lib/format.ts';
import type { LatLon } from '../../lib/geo.ts';
import { sunTimes } from '../../lib/sun.ts';
import { REFERENCE } from '../../model/goNoGo.ts';
import type { RoutingResult } from '../../model/sailRouting.ts';
import { store } from '../../storage/store.ts';

import type { ShownRouting } from './routingState.ts';

type Done = Extract<RoutingResult, { kind: 'done' }>;

/** The rules that choose the best departure (Corban 26/11). */
export type RuleKey =
  | 'sunset'
  | 'sunrise'
  | 'sail'
  | 'storms'
  | 'steep'
  | 'current'
  | 'force7'
  | 'ports';

/** The grid of the rules, in the order shown. */
export const RULES: ReadonlyArray<{ key: RuleKey; text: string }> = [
  {
    key: 'sunset',
    text: 'Arriver au plus tard 30 minutes après le coucher du soleil',
  },
  { key: 'sail', text: 'Favoriser les routages sous voile' },
  { key: 'sunrise', text: 'Partir au plus tôt 1 h avant le lever du soleil' },
  { key: 'storms', text: 'Éviter les orages' },
  { key: 'steep', text: 'Éviter les vagues plus cambrées que 1/7' },
  {
    key: 'current',
    text: 'Éviter les courants qui réduisent la vitesse fond sous 4 nd',
  },
  { key: 'force7', text: 'Naviguer sous force 7' },
  { key: 'ports', text: 'Heures de sortie et de rentrée au port (marées)' },
];

/** The rules set, and the hours the ports can be left and entered. */
export interface RoutingRules {
  on: Record<RuleKey, boolean>;
  /** `HH:MM`, in the time the clock shows. */
  exitFrom: string;
  exitTo: string;
  entryFrom: string;
  entryTo: string;
}

/** By default every rule but the ports, whose hours are to be set. */
export const DEFAULT_RULES: RoutingRules = {
  on: {
    sunset: true,
    sail: true,
    sunrise: true,
    storms: true,
    steep: true,
    current: true,
    force7: true,
    ports: false,
  },
  exitFrom: '06:00',
  exitTo: '22:00',
  entryFrom: '06:00',
  entryTo: '22:00',
};

const RULES_KEY = 'ldb.routingRules';

const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;

function hour(value: unknown, fallback: string): string {
  return typeof value === 'string' && HHMM.test(value) ? value : fallback;
}

function readRules(): RoutingRules {
  const kept = store.get<Partial<RoutingRules> | null>(RULES_KEY, null);
  const on = { ...DEFAULT_RULES.on };
  for (const { key } of RULES) {
    const value = kept?.on?.[key];
    if (typeof value === 'boolean') on[key] = value;
  }
  return {
    on,
    exitFrom: hour(kept?.exitFrom, DEFAULT_RULES.exitFrom),
    exitTo: hour(kept?.exitTo, DEFAULT_RULES.exitTo),
    entryFrom: hour(kept?.entryFrom, DEFAULT_RULES.entryFrom),
    entryTo: hour(kept?.entryTo, DEFAULT_RULES.entryTo),
  };
}

/** The rules as set (Paramétrages › Routages). */
export const routingRules = signal<RoutingRules>(readRules());

/**
 * Keep the rules.
 * @param rules - The rules.
 */
export function saveRoutingRules(rules: RoutingRules): void {
  routingRules.value = rules;
  store.set(RULES_KEY, rules);
}

/** What a routing gives to check the rules. */
export interface RoutingFacts {
  departMs: number;
  arriveMs: number;
  start: LatLon;
  end: LatLon;
  motorMin: number;
  maxTws: number;
  maxCape: number;
  /** Places along: waves, and the speeds through the water and over the ground. */
  along: ReadonlyArray<{
    waveM: number | null;
    wavePeriod: number | null;
    kn: number;
    sog: number;
  }>;
}

/**
 * The facts of a routing computed.
 * @param result - The routing.
 * @param end - The last point of the route.
 * @returns The facts.
 */
export function factsOfDone(result: Done, end: LatLon): RoutingFacts {
  const first = result.steps[0];
  let maxTws = 0;
  let maxCape = 0;
  for (const step of result.steps) {
    maxTws = Math.max(maxTws, step.tws);
    if (step.cape !== undefined) maxCape = Math.max(maxCape, step.cape);
  }
  return {
    departMs: first?.ms ?? result.arriveMs,
    arriveMs: result.arriveMs,
    start: first ?? end,
    end,
    motorMin: result.motorMin,
    maxTws,
    maxCape,
    along: result.steps.map((step) => ({
      waveM: step.waveM,
      wavePeriod: step.wavePeriod,
      kn: step.kn,
      sog: step.sog,
    })),
  };
}

/**
 * The facts of a routing shown (its marks along).
 * @param shown - The routing.
 * @returns The facts, `null` without its hours.
 */
export function factsOfShown(shown: ShownRouting): RoutingFacts | null {
  const { departMs, arriveMs, marks, track, stats } = shown;
  const first = track[0];
  const last = track.at(-1);
  if (departMs === undefined || arriveMs === undefined || !first || !last) {
    return null;
  }
  return {
    departMs,
    arriveMs,
    start: { lat: first[0], lon: first[1] },
    end: { lat: last[0], lon: last[1] },
    motorMin: stats?.motorMin ?? 0,
    maxTws: stats?.maxTws ?? Math.max(0, ...marks.map((mark) => mark.tws)),
    maxCape: stats?.maxCape ?? 0,
    along: marks.map((mark) => ({
      waveM: mark.waveM ?? null,
      wavePeriod: mark.wavePeriod ?? null,
      kn: mark.kn ?? 0,
      sog: mark.sog ?? mark.kn ?? 0,
    })),
  };
}

/** Force 7 starts at this mean wind, knots (go/no-go of Corban). */
const FORCE7_KN = 27;
/** Waves steeper than this break. */
const STEEPEST = 1 / 7;
/** Under this speed over the ground, a current against is too strong, knots. */
const SLOWEST_SOG = 4;

/**
 * How steep the waves are: their height over their length in deep water
 * (L = g T² / 2π).
 * @param waveM - Height, metres.
 * @param periodS - Period, seconds.
 * @returns The steepness, `null` unknown.
 */
export function steepness(
  waveM: number | null,
  periodS: number | null,
): number | null {
  if (
    waveM === null ||
    periodS === null ||
    !Number.isFinite(waveM) ||
    !Number.isFinite(periodS) ||
    periodS <= 0
  ) {
    return null;
  }
  return waveM / ((9.81 * periodS * periodS) / (2 * Math.PI));
}

function inWindow(ms: number, from: string, to: string): boolean {
  const at = fmtTime(new Date(ms));
  return from <= to ? at >= from && at <= to : at >= from || at <= to;
}

/**
 * The rules a routing breaks.
 * @param facts - The routing.
 * @param rules - The rules set.
 * @returns The rules broken, in the order of the grid.
 */
export function breaches(facts: RoutingFacts, rules: RoutingRules): RuleKey[] {
  const broken = new Set<RuleKey>();
  const { on, exitFrom, exitTo, entryFrom, entryTo } = rules;
  if (on.sunset) {
    const sun = sunTimes(facts.arriveMs, facts.end.lat, facts.end.lon);
    if (sun && facts.arriveMs > sun.set + 30 * 60_000) broken.add('sunset');
  }
  if (on.sunrise) {
    const sun = sunTimes(facts.departMs, facts.start.lat, facts.start.lon);
    if (sun && facts.departMs < sun.rise - 3_600_000) broken.add('sunrise');
  }
  if (on.storms && facts.maxCape >= REFERENCE.cape[0]) broken.add('storms');
  if (on.force7 && facts.maxTws >= FORCE7_KN) broken.add('force7');
  for (const place of facts.along) {
    if (
      on.steep &&
      (steepness(place.waveM, place.wavePeriod) ?? 0) > STEEPEST
    ) {
      broken.add('steep');
    }
    if (on.current && place.sog < SLOWEST_SOG && place.sog < place.kn - 0.2) {
      broken.add('current');
    }
  }
  if (
    on.ports &&
    (!inWindow(facts.departMs, exitFrom, exitTo) ||
      !inWindow(facts.arriveMs, entryFrom, entryTo))
  ) {
    broken.add('ports');
  }
  return RULES.map(({ key }) => key).filter((key) => broken.has(key));
}

/**
 * The worth of a routing: the shorter the better, the motor counting half
 * more, two and a half times when the sails are favoured.
 * @param facts - The routing.
 * @param rules - The rules set.
 * @returns Minutes, the less the better.
 */
export function ruleCost(facts: RoutingFacts, rules: RoutingRules): number {
  const length = (facts.arriveMs - facts.departMs) / 60_000;
  return length + facts.motorMin * (rules.on.sail ? 1.5 : 0.5);
}

/** A routing ranked: its facts and the rules it breaks. */
export interface Ranked<T> {
  item: T;
  facts: RoutingFacts;
  broken: RuleKey[];
  cost: number;
}

/**
 * Routings ranked from the most optimal: those that keep every rule first,
 * the shortest first; then those that break fewer rules.
 * @param items - The routings and their facts.
 * @param rules - The rules set.
 * @returns A sorted copy.
 */
export function rankByRules<T>(
  items: ReadonlyArray<{ item: T; facts: RoutingFacts }>,
  rules: RoutingRules,
): Array<Ranked<T>> {
  return items
    .map(({ item, facts }) => ({
      item,
      facts,
      broken: breaches(facts, rules),
      cost: ruleCost(facts, rules),
    }))
    .toSorted(
      (one, two) =>
        one.broken.length - two.broken.length || one.cost - two.cost,
    );
}

/**
 * The rule that costs the most: dropped (taken as a risk), the best routing
 * gains the most time.
 * @param items - The routings and their facts.
 * @param rules - The rules set.
 * @returns The rule and the minutes gained, `null` when none gains.
 */
export function mostBinding(
  items: ReadonlyArray<{ item: unknown; facts: RoutingFacts }>,
  rules: RoutingRules,
): { key: RuleKey; gainMin: number } | null {
  const now = rankByRules(items, rules)[0];
  if (!now) return null;
  let found: { key: RuleKey; gainMin: number } | null = null;
  for (const { key } of RULES) {
    if (!rules.on[key]) continue;
    const eased = { ...rules, on: { ...rules.on, [key]: false } };
    const best = rankByRules(items, eased)[0];
    if (!best) continue;
    // Fewer rules broken counts first, then the time.
    const gain =
      (now.broken.length - best.broken.length) * 10_000 +
      (now.cost - best.cost);
    if (gain > 0.5 && (!found || gain > found.gainMin)) {
      found = { key, gainMin: gain };
    }
  }
  if (!found) return null;
  const eased = { ...rules, on: { ...rules.on, [found.key]: false } };
  const best = rankByRules(items, eased)[0] as Ranked<unknown>;
  return { key: found.key, gainMin: Math.round(now.cost - best.cost) };
}

/**
 * The short name of a rule, for the label.
 * @param key - The rule.
 * @returns The words.
 */
export function ruleName(key: RuleKey): string {
  return {
    sunset: 'arrivée après le coucher + 30 min',
    sunrise: 'départ avant le lever − 1 h',
    sail: 'voile favorisée',
    storms: 'orages',
    steep: 'vagues cambrées',
    current: 'courant contraire',
    force7: 'force 7',
    ports: 'heures du port',
  }[key];
}
