import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { createMemoryStorage } from '../../../storage/memoryStorage.ts';

const where = vi.hoisted(() => ({
  point: {
    lat: 48.9,
    lon: -2.75,
    kind: 'gps',
    name: "48°54,0' N 002°45,0' W",
  },
  key: 'k',
}));

vi.mock('../pointSea.ts', () => ({ scalePoint: () => where.point }));
vi.mock('../githubKey.ts', () => ({ githubKey: () => where.key }));

const { askedAt, checkBoatAnalysis, markAsked } =
  await import('../analysisFollow.ts');

const index = {
  zones: {
    'gps-48p720_m2p750': {
      nom: 'Position GPS',
      court: 'Point GPS',
      lat: 48.72,
      lon: -2.75,
      versions: [
        {
          id: '1',
          label: '1',
          at: new Date().toISOString(),
          path: 'gps/1/index.html',
          auto: true,
        },
      ],
    },
  },
};

let asked: Array<{ url: string; body: string }> = [];

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
  vi.stubGlobal('navigator', { onLine: true });
  asked = [];
  where.key = 'k';
  where.point = { ...where.point, kind: 'gps', lat: 48.9 };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('index.json')) return Response.json(index);
      asked.push({
        url,
        body: typeof init?.body === 'string' ? init.body : '',
      });
      return new Response(null, { status: 204 });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('the boat 20 km from its last analysis: NavIn asks GitHub by itself, named « Position GPS »', async () => {
  await checkBoatAnalysis('/');
  expect(asked).toHaveLength(1);
  expect(asked[0]?.url).toContain('/actions/workflows/analyse.yml/dispatches');
  expect(JSON.parse(asked[0]?.body ?? '{}')).toEqual({
    ref: 'main',
    inputs: {
      zone: '',
      lat: '48.9000',
      lon: '-2.7500',
      nom: "Position GPS 48°54,0' N 002°45,0' W",
    },
  });
  expect(askedAt(where.point)).toBeGreaterThan(0);
  // Moved on again within the hour: it waits.
  where.point = { ...where.point, lat: 49.1 };
  await checkBoatAnalysis('/');
  expect(asked).toHaveLength(1);
});

test('nothing asked near a recent analysis, without key, or when the forecasts use a zone', async () => {
  where.point = { ...where.point, lat: 48.75 };
  await checkBoatAnalysis('/');
  where.point = { ...where.point, lat: 48.9, kind: 'zone-sea' };
  await checkBoatAnalysis('/');
  where.point = { ...where.point, kind: 'gps' };
  where.key = '';
  await checkBoatAnalysis('/');
  expect(asked).toHaveLength(0);
});

test('a place asked from the page counts for the boat too', () => {
  markAsked({ ...where.point, kind: 'gps' }, 1234);
  expect(askedAt(where.point)).toBe(1234);
  expect(
    JSON.parse(localStorage.getItem('navin-analyse-asked') ?? '{}'),
  ).toMatchObject({ boat: 1234 });
});
