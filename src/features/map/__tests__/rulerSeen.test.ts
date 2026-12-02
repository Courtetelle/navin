import { describe, expect, it } from 'vitest';

import { multiText, rulerLongSign, seenMiddle } from '../rulerTool.ts';

describe('seenMiddle', () => {
  it('is the middle of a line all seen', () => {
    expect(
      seenMiddle(
        [
          { x: 100, y: 100 },
          { x: 300, y: 100 },
        ],
        400,
        300,
      ),
    ).toStrictEqual({
      x: 200,
      y: 100,
    });
  });

  it('is the middle of the part seen when the line goes off the screen', () => {
    // From x = 100 to x = 900 on a screen 400 wide: seen from 100 to 400.
    expect(
      seenMiddle(
        [
          { x: 100, y: 50 },
          { x: 900, y: 50 },
        ],
        400,
        300,
      ),
    ).toStrictEqual({
      x: 250,
      y: 50,
    });
  });

  it('follows several segments, and gives nothing when none is seen', () => {
    const middle = seenMiddle(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
      ],
      400,
      300,
    );
    expect(middle).toStrictEqual({ x: 100, y: 0 });
    expect(
      seenMiddle(
        [
          { x: -50, y: -50 },
          { x: -10, y: -90 },
        ],
        400,
        300,
      ),
    ).toBeNull();
  });
});

describe('multiText', () => {
  it('gives each segment, the total, then the couple straight from start to end', () => {
    const lines = multiText([
      { lat: 48, lon: -3 },
      { lat: 48.1, lon: -3 },
      { lat: 48.1, lon: -2.85 },
    ]);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe('1. 6,00 NM · cap 000°');
    expect(lines[1]?.startsWith('2. 6,0')).toBe(true);
    expect(lines[2]).toBe('Total 12,0 NM (somme des segments)');
    expect(lines[3]).toMatch(
      /^Direct 8,\d\d NM · cap 04\d° du départ à l’arrivée$/u,
    );
  });
});

describe('rulerLongSign', () => {
  it('shows a broken line while the label measures two points', () => {
    const sign = rulerLongSign(false);
    expect(sign).toContain('lp-mark ruler-lp');
    expect(sign).toContain('data-ruler-sign="multi"');
    expect(sign.match(/<circle/g)).toHaveLength(4);
  });

  it('shows one straight segment while it measures several', () => {
    const sign = rulerLongSign(true);
    expect(sign).toContain('data-ruler-sign="two"');
    expect(sign.match(/<circle/g)).toHaveLength(2);
  });
});
