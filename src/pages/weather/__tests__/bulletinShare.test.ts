import { expect, test } from 'vitest';

import type { Bulletin } from '../../../model/bulletin.ts';
import { PROFILES } from '../../../model/bulletinProfiles.ts';
import { bulletinDocument } from '../bulletinShare.ts';

const NOW = Date.UTC(2026, 11, 7, 9);

const short: Bulletin = {
  kind: 'manche',
  profile: PROFILES.manche,
  avis: [
    {
      gravity: 'nogo',
      theme: 'vent',
      t: NOW + 3 * 3_600_000,
      text: 'Vent, imminent : SO 7 (30 nd), rafales 40 nd, 12:00–18:00.',
      wind: null,
    },
  ],
  moreAvis: 1,
  official: null,
  today: {
    label: 'aujourd’hui',
    date: '2026-12-07',
    light: 'nogo',
    reasons: ['vent 30 nd'],
  },
  periods: [
    {
      span: 'Journée de lun. 7',
      label: '09:00 → 18:00',
      lines: [
        'VENT : Sud-Ouest 5 à 7 (18 à 30 nd).',
        'MER : agitée (1,8 m).',
      ],
      steps: [],
      wind: null,
      date: '2026-12-07',
      light: null,
      uncertain: null,
    },
    {
      span: 'Journée de mar. 8',
      label: 'dem. 06:00 → dem. 18:00',
      lines: ['VENT : Ouest 5 (20 nd).'],
      steps: [],
      wind: null,
      date: '2026-12-08',
      light: 'prudence',
      uncertain: 'incertain : 16 à 26 nd',
    },
  ],
  frise: [],
  days: [
    {
      date: '2026-12-08',
      label: 'mar. 8',
      light: 'prudence',
      text: 'O 5 (20 nd).',
      uncertain: 'incertain : 16 à 26 nd',
      wind: null,
    },
  ],
  navigation: [
    {
      date: '2026-12-08',
      label: 'mar. 8',
      text: 'rade de Saint-Quay ; éviter l’approche de la Madeux.',
    },
  ],
  situation: [{ scale: 'europe', text: 'Dépression 990 hPa.' }],
  analysisNote: null,
  agreement: null,
  lemanSource: null,
  missing: [],
  old: false,
};

const data = {
  at: NOW,
  lat: 48.65,
  lon: -2.83,
  name: 'Saint-Quay',
  src: 'ECMWF IFS 0,25° (via Open-Meteo)',
  offset: 3600,
  t: [],
  v: {},
};

test('the short bulletin to share: warnings in words, periods, tendency, sailing, source (G5, D5)', () => {
  const document = bulletinDocument(short, 'Saint-Quay', data, NOW);
  expect(document.title).toBe('Bulletin Saint-Quay');
  expect(document.sub).toBe('Manche et Atlantique');
  const [avis, forecast, days, navigation, source] = document.sections ?? [];
  expect(avis?.title).toBe('Avis');
  expect(avis?.rows).toStrictEqual([
    ['No-go', 'Vent, imminent : SO 7 (30 nd), rafales 40 nd, 12:00–18:00.'],
    ['', 'et 1 de plus, moins graves.'],
    ['GoNoGo', 'aujourd’hui : No-go, vent 30 nd.'],
  ]);
  expect(forecast?.rows).toStrictEqual([
    [
      'Journée de lun. 7, 09:00 → 18:00',
      'VENT : Sud-Ouest 5 à 7 (18 à 30 nd). MER : agitée (1,8 m).',
    ],
    // A day after today: its light and the disagreement of the models (E4).
    [
      'Journée de mar. 8, dem. 06:00 → dem. 18:00',
      'Prudence · VENT : Ouest 5 (20 nd). (incertain : 16 à 26 nd)',
    ],
  ]);
  expect(days?.rows).toStrictEqual([
    ['mar. 8', 'Prudence · O 5 (20 nd). (incertain : 16 à 26 nd)'],
  ]);
  expect(navigation?.title).toBe('Navigation');
  expect(navigation?.rows).toStrictEqual([
    ['mar. 8', 'rade de Saint-Quay ; éviter l’approche de la Madeux.'],
  ]);
  expect(source?.rows[0]?.[1]).toBe(
    'ECMWF IFS 0,25° (via Open-Meteo), lue 10:00 ; écrit par les règles de NavIn, sans IA.',
  );
  // The situation stays in NavIn: the text is short.
  expect(JSON.stringify(document)).not.toContain('Dépression');
});

test('no warning of NavIn: said so', () => {
  const document = bulletinDocument(
    { ...short, avis: [], moreAvis: 0, today: null },
    'Rolle',
    data,
    NOW,
  );
  expect(document.sections?.[0]?.rows).toStrictEqual([
    ['', 'Aucun avis de NavIn.'],
  ]);
});
