import { describe, expect, it } from 'vitest';

import { sunTimes } from '../../../lib/sun.ts';
import type { RoutingFacts } from '../routingRules.ts';
import {
  DEFAULT_RULES,
  breaches,
  mostBinding,
  rankByRules,
  ruleCost,
  steepness,
} from '../routingRules.ts';

const PLACE = { lat: 48.65, lon: -2.83 };
const DAY = Date.UTC(2027, 5, 12, 12);
const sun = sunTimes(DAY, PLACE.lat, PLACE.lon) as {
  rise: number;
  set: number;
};

function facts(extra: Partial<RoutingFacts> = {}): RoutingFacts {
  return {
    departMs: sun.rise + 3_600_000,
    arriveMs: sun.rise + 6 * 3_600_000,
    start: PLACE,
    end: PLACE,
    motorMin: 0,
    maxTws: 15,
    maxCape: 0,
    along: [{ waveM: 1, wavePeriod: 7, kn: 6, sog: 6 }],
    ...extra,
  };
}

describe('breaches', () => {
  it('finds nothing in a fair day passage', () => {
    expect(breaches(facts(), DEFAULT_RULES)).toStrictEqual([]);
  });

  it('finds each rule broken, in the order of the grid', () => {
    const broken = breaches(
      facts({
        departMs: sun.rise - 2 * 3_600_000,
        arriveMs: sun.set + 3_600_000,
        maxTws: 28,
        maxCape: 800,
        along: [
          { waveM: 3, wavePeriod: 3, kn: 6, sog: 6 },
          { waveM: 1, wavePeriod: 7, kn: 6, sog: 3 },
        ],
      }),
      DEFAULT_RULES,
    );
    expect(broken).toStrictEqual([
      'sunset',
      'sunrise',
      'storms',
      'steep',
      'current',
      'force7',
    ]);
  });

  it('checks the hours of the port when asked', () => {
    const rules = {
      ...DEFAULT_RULES,
      on: { ...DEFAULT_RULES.on, ports: true },
      exitFrom: '00:00',
      exitTo: '00:01',
    };
    expect(breaches(facts(), rules)).toContain('ports');
  });

  it('reads the steepness of the waves from their period', () => {
    expect(steepness(1, 7)).toBeCloseTo(0.013, 3);
    expect(steepness(null, 7)).toBeNull();
  });
});

describe('ranking', () => {
  it('puts the routings that keep the rules first, then the fastest', () => {
    const slowFair = { item: 'fair', facts: facts() };
    const fastStormy = {
      item: 'stormy',
      facts: facts({ arriveMs: sun.rise + 3 * 3_600_000, maxCape: 900 }),
    };
    expect(
      rankByRules([fastStormy, slowFair], DEFAULT_RULES).map(
        ({ item }) => item,
      ),
    ).toStrictEqual(['fair', 'stormy']);
    // The storms taken as a risk: the fast one, and that rule named.
    expect(mostBinding([fastStormy, slowFair], DEFAULT_RULES)).toStrictEqual({
      key: 'storms',
      gainMin: 180,
    });
  });

  it('counts the motor more when the sails are favoured', () => {
    const motor = facts({ motorMin: 60 });
    const eased = {
      ...DEFAULT_RULES,
      on: { ...DEFAULT_RULES.on, sail: false },
    };
    expect(ruleCost(motor, DEFAULT_RULES)).toBe(300 + 90);
    expect(ruleCost(motor, eased)).toBe(300 + 30);
  });
});
