import { expect, test } from 'vitest';

import type { Bulletin } from '../bulletin.ts';
import { AI_USES, aiRequest, roundedPlace } from '../bulletinAi.ts';
import { PROFILES } from '../bulletinProfiles.ts';
import { thresholdsOf } from '../goNoGo.ts';

// Monday 7/12/2026, 17:25 UTC (18:25 at Rolle).
const NOW = Date.UTC(2026, 11, 7, 17, 25);

const bulletin: Bulletin = {
  kind: 'lac',
  profile: PROFILES.lac,
  avis: [
    {
      gravity: 'prudence',
      theme: 'vent',
      t: NOW,
      text: 'Vent, maintenant : NE 5 (18 nd), rafales 28 nd (52 km/h).',
      wind: null,
    },
  ],
  moreAvis: 0,
  official: [],
  today: null,
  periods: [
    {
      span: 'Nuit de lun. 7 à mar. 8',
      label: '18:00 → dem. 06:00',
      lines: ['VENT : Bise, Nord-Est 4 à 5 (14 à 18 nd).'],
      steps: [],
      wind: null,
      date: null,
      light: null,
      uncertain: null,
    },
  ],
  frise: [],
  days: [],
  navigation: [],
  situation: [
    { scale: 'region', text: 'Zurich − Genève : +3 hPa, bise probable.' },
  ],
  analysisNote: null,
  agreement: null,
  lemanSource: null,
  missing: ['Mesure de la station la plus proche non lue.'],
  old: false,
};

const limits = thresholdsOf({
  loa: 13.6,
  ce: '',
  kind: 'monocoque',
  smallCrew: false,
});

const request = (use: 'relire' | 'exceptionnel', zone: string | null) =>
  aiRequest({
    use,
    bulletin,
    zone,
    lat: 46.460_15,
    lon: 6.338_05,
    now: NOW,
    offset: 3600,
    src: 'MeteoSwiss ICON-CH2 (via Open-Meteo)',
    limits,
    sources: [{ label: 'MétéoSuisse', url: 'https://www.meteoswiss.admin.ch' }],
  });

test('the two uses, in their order (F3)', () => {
  expect(AI_USES.map((one) => one.label)).toStrictEqual([
    'Relire',
    'Chercher l’exceptionnel',
  ]);
  expect(request('relire', 'Rolle')).toContain('Relis ce bulletin');
  const rare = request('exceptionnel', 'Rolle');
  expect(rare).toContain('Jamais un BMS ancien');
  expect(rare).toContain('MétéoSuisse : https://www.meteoswiss.admin.ch');
});

test('what leaves NavIn: the bulletin, the zone and the hour, never the exact position (F5)', () => {
  const text = request('relire', 'Rolle');
  expect(text).toContain('Zone : Rolle (Léman et lacs), vers 46,5° N, 6,3° E');
  // The hour in UTC, the offset of the other times said once (F23).
  expect(text).toContain(
    '2026-12-07 à 17:25 UTC. Heures sans « UTC » : UTC+01:00.',
  );
  expect(text).not.toContain('heure locale');
  expect(text).toContain('Vent, maintenant : NE 5 (18 nd)');
  expect(text).toContain('VENT : Bise, Nord-Est 4 à 5');
  expect(text).toContain('Région : Zurich − Genève');
  expect(text).toContain('non lu : Mesure de la station');
  expect(text).not.toMatch(/46[.,]46|6[.,]338/u);
  // A point that is not a zone keeps no name (a GPS name is a position).
  expect(request('relire', null)).toContain(
    'Zone : Léman et lacs, vers 46,5° N',
  );
  // On a lake, the thresholds of the boat without the sea.
  expect(text).toMatch(/Seuils du bateau, prudence puis no-go : vent moyen/u);
  expect(text).not.toMatch(/\bmer\b/u);
});

test('the position rounded to 0.1°, west and south said', () => {
  expect(roundedPlace(48.652, -2.831)).toBe('48,7° N, 2,8° O');
  expect(roundedPlace(-33.86, 151.21)).toBe('33,9° S, 151,2° E');
  expect(roundedPlace(48.64, -2.02)).toBe('48,6° N, 2,0° O');
});
