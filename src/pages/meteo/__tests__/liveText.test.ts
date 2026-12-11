import { describe, expect, it } from 'vitest';

import {
  ageText,
  compassPoint,
  mfTallyText,
  scaleColors,
  stationBadgeHtml,
  windColors,
} from '../liveText.ts';

describe('live weather texts', () => {
  it('names the compass point of a wind', () => {
    expect(compassPoint(0)).toBe('N');
    expect(compassPoint(350)).toBe('N');
    expect(compassPoint(225)).toBe('SO');
    expect(compassPoint(270)).toBe('O');
    expect(compassPoint(-90)).toBe('O');
  });

  it('says how old a measurement is', () => {
    expect(ageText(1000, 20_000)).toBe('à l’instant');
    expect(ageText(0, 7 * 60_000)).toBe('il y a 7 min');
  });

  it('marks the badge of an airport with a small plane', () => {
    const station = {
      name: 'Jersey Arpt',
      km: 3,
      t: 0,
      avg: 14,
      gust: 22,
      dir: 250,
      id: 'EGJJ',
      lat: 49.208,
      lon: -2.196,
      net: 'METAR',
    };
    expect(stationBadgeHtml(station, 'avg')).toContain(
      '<em class="live-mk-air">\u2708\uFE0E</em>',
    );
    expect(
      stationBadgeHtml({ ...station, net: 'Météo-France' }, 'avg'),
    ).not.toContain('live-mk-air');
  });

  it('colours a calm wind apart from the alerts', () => {
    expect(windColors(5).color).toBe('#9ec9e8');
    expect(windColors(12).color).toBe('#7ed957');
  });
});

describe('mfTallyText', () => {
  it('explains what Météo-France answered', () => {
    expect(
      mfTallyText(
        { near: 0, read: 0, wind: 0, noWind: 0, refused: {}, failed: 0 },
        30,
      ),
    ).toBe('Météo-France : aucune station à moins de 16 NM');
    const text = mfTallyText(
      {
        near: 30,
        read: 25,
        wind: 4,
        noWind: 18,
        refused: { 429: 3 },
        failed: 0,
      },
      30,
    );
    expect(text).toContain('4 avec vent');
    expect(text).toContain('25 plus proches lues');
    expect(text).toContain('trop de demandes (429)');
  });
});

describe('scaleColors', () => {
  it('follows the usual Beaufort colours', () => {
    expect(scaleColors(2).color).toBe('#b9e3f7');
    expect(scaleColors(12).color).toBe('#7dcc3f');
    expect(scaleColors(25).color).toBe('#f5a524');
    expect(scaleColors(60).color).toBe('#6b1d9a');
  });
});
