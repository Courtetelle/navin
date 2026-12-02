import { describe, expect, it } from 'vitest';

import type { SosLog } from '../../../model/types.ts';
import { sosLogToShare } from '../sosShare.ts';

const log = (id: string, start: string, end?: string): SosLog => ({
  id,
  start,
  zone: 'mer',
  nav: '',
  boat: '',
  events: [],
  ...(end ? { end } : {}),
});

describe('the SOS log shared from the SOS pages (Corban 2/12/2026)', () => {
  const now = Date.parse('2026-12-02T23:00:00Z');

  it('shares the SOS running', () => {
    const running = log('b', '2026-12-02T22:40:00Z');
    expect(
      sosLogToShare(
        [log('a', '2026-12-02T20:00:00Z', '2026-12-02T22:30:00Z'), running],
        now,
      ),
    ).toBe(running);
  });

  it('then the one ended within the hour, the latest', () => {
    const earlier = log('a', '2026-12-02T21:00:00Z', '2026-12-02T22:10:00Z');
    const later = log('b', '2026-12-02T22:15:00Z', '2026-12-02T22:30:00Z');
    expect(sosLogToShare([later, earlier], now)).toBe(later);
  });

  it('and nothing once the last one ended more than an hour ago', () => {
    expect(
      sosLogToShare(
        [log('a', '2026-12-02T20:00:00Z', '2026-12-02T21:30:00Z')],
        now,
      ),
    ).toBeNull();
    expect(sosLogToShare([], now)).toBeNull();
  });
});
