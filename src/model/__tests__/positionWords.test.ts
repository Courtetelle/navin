import { expect, test } from 'vitest';

import {
  gpsWords,
  kmRounded,
  landmark,
  ofPosition,
  positionOnce,
  positionWords,
  towardWords,
} from '../positionWords.ts';

test('the coordinates, like the analysis', () => {
  expect(gpsWords(48.652, -2.83)).toBe("48°39,1' N 002°49,8' W");
  expect(gpsWords(46.4999, 6.3)).toBe("46°30,0' N 006°18,0' E");
});

test('the position: the place within 5 km and the GPS, else the GPS alone (Corban, 13/12)', () => {
  expect(
    positionWords({ lat: 48.6, lon: -2.82, mine: true, near: 'Binic' }),
  ).toBe("ta position (Binic, 48°36,0' N 002°49,2' W)");
  expect(positionWords({ lat: 48, lon: -5.5, mine: true, near: null })).toBe(
    "ta position (48°00,0' N 005°30,0' W)",
  );
  expect(
    positionWords({ lat: 48.652, lon: -2.83, mine: false, near: 'Saint-Quay' }),
  ).toBe("Saint-Quay (48°39,1' N 002°49,8' W)");
});

test('« de » before the position', () => {
  expect(ofPosition('ta position (Binic, 1)')).toBe(
    'de ta position (Binic, 1)',
  );
  expect(ofPosition('Le Lavandou (1)')).toBe('du Lavandou (1)');
  expect(ofPosition('Erquy (1)')).toBe('d’Erquy (1)');
  expect(ofPosition("48°00,0' N 005°30,0' W")).toBe(
    "de la position 48°00,0' N 005°30,0' W",
  );
});

test('triangulated by two places, placed by one, over one', () => {
  expect(
    landmark(
      'à 700 km à l’ouest de Lisbonne et à 800 km à l’ouest de Porto',
      false,
    ),
  ).toBe(
    'triangulé à 700 km à l’ouest de Lisbonne et à 800 km à l’ouest de Porto',
  );
  expect(
    landmark(
      'à 700 km à l’ouest de Lisbonne, soit 800 km à l’ouest de Porto',
      true,
    ),
  ).toBe(
    'triangulée à 700 km à l’ouest de Lisbonne et à 800 km à l’ouest de Porto',
  );
  expect(landmark('à 300 km au nord de Bergen', false)).toBe(
    'situé à 300 km au nord de Bergen',
  );
  expect(landmark('au-dessus de Tolède', true)).toBe('au-dessus de Tolède');
});

test('sixteen directions and the rounding of the analysis (Corban, 20/12)', () => {
  expect(towardWords(340)).toBe('au nord-nord-ouest');
  expect(towardWords(349)).toBe('au nord');
  expect(towardWords(249)).toBe('à l’ouest-sud-ouest');
  expect(towardWords(-10)).toBe('au nord');
  expect(kmRounded(129)).toBe(130);
  expect(kmRounded(103)).toBe(100);
  expect(kmRounded(511)).toBe(500);
  expect(kmRounded(2662)).toBe(2700);
});

test('the position said once: its coordinates with the first line only (F25)', () => {
  const morges = "ta position (Morges, 46°30,6' N 006°29,9' E)";
  expect(
    positionOnce([
      `Dépression 991 hPa à 500 km au nord-ouest de ${morges}, triangulée à 100 km au sud-ouest de Lille.`,
      'Zurich − Genève : −0,4 hPa.',
      `Anticyclone 1036 hPa à 2 700 km à l’ouest-sud-ouest de ${morges}, situé à 300 km à l’est-sud-est des Açores.`,
      `Un talweg passe à 250 km à l'ouest-sud-ouest de ${morges}.`,
    ]),
  ).toStrictEqual([
    `Dépression 991 hPa à 500 km au nord-ouest de ${morges}, triangulée à 100 km au sud-ouest de Lille.`,
    'Zurich − Genève : −0,4 hPa.',
    'Anticyclone 1036 hPa à 2 700 km à l’ouest-sud-ouest de ta position, situé à 300 km à l’est-sud-est des Açores.',
    "Un talweg passe à 250 km à l'ouest-sud-ouest de ta position.",
  ]);
  // A zone keeps its name; another position keeps its coordinates.
  expect(
    positionOnce([
      "à 300 km de Saint-Quay (48°39,1' N 002°49,8' W)",
      "à 400 km de Saint-Quay (48°39,1' N 002°49,8' W)",
      "à 10 km de ta position (48°00,0' N 005°30,0' W)",
    ]),
  ).toStrictEqual([
    "à 300 km de Saint-Quay (48°39,1' N 002°49,8' W)",
    'à 400 km de Saint-Quay',
    "à 10 km de ta position (48°00,0' N 005°30,0' W)",
  ]);
});
