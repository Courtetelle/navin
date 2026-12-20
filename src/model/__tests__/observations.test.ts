import { expect, test } from 'vitest';

import type { Observed } from '../observations.ts';
import { observedLine } from '../observations.ts';

const at = (t: number) =>
  `${String(new Date(t).getUTCHours()).padStart(2, '0')}:00`;

const ploumanach: Observed = {
  name: 'Ploumanac’h',
  net: 'Météo-France',
  km: 51,
  bearing: 293,
  t: Date.UTC(2026, 11, 20, 6),
  windKn: 17,
  gustKn: 27,
  dir: 290,
  baro: 992,
  baro3h: 3.8,
  visibilityM: null,
  weather: null,
  airC: 10,
  dewC: 8.2,
};

test('one line per station, as the BMS gives them, with the air and the felt temperature (K9, C9)', () => {
  expect(observedLine(ploumanach, at)).toBe(
    'Ploumanac’h (Météo-France, à 51 km à l’ouest-nord-ouest), 06:00 : Ouest-Nord-Ouest 5 (17 nd), rafales 27 nd ; 992 hPa en hausse rapide ; air 10 °C, ressenti 10 °C.',
  );
  // An airport: its visibility in nautical miles, its weather; the wind
  // chill under 10 °C.
  expect(
    observedLine(
      {
        ...ploumanach,
        name: 'Lanvéoc',
        net: 'METAR',
        km: 126,
        bearing: 245,
        windKn: 21,
        gustKn: 33,
        dir: 340,
        baro: 995,
        baro3h: 0.05,
        visibilityM: 3541,
        weather: 'pluie (faible)',
        airC: 9,
        dewC: 7,
      },
      at,
    ),
  ).toBe(
    'Lanvéoc (METAR, à 126 km à l’ouest-sud-ouest), 06:00 : Nord-Nord-Ouest 5 (21 nd), rafales 33 nd ; 995 hPa, stationnaire ; pluie (faible), visibilité 1,9 mille ; air 9 °C, ressenti 5 °C.',
  );
  // A beacon: wind only, gusts said from 5 knots above the wind.
  expect(
    observedLine(
      {
        ...ploumanach,
        net: 'OpenWindMap',
        gustKn: 19,
        baro: null,
        baro3h: null,
        airC: null,
      },
      at,
    ),
  ).toBe(
    'Ploumanac’h (OpenWindMap, à 51 km à l’ouest-nord-ouest), 06:00 : Ouest-Nord-Ouest 5 (17 nd).',
  );
});
