import { expect, it } from 'vitest';

import { inBand } from '../bandsStill.ts';

it('knows the bands of buttons at the left and at the right', () => {
  const bands = { left: 116, right: 116 };
  expect(inBand(50, 1280, bands)).toBe(true);
  expect(inBand(1250, 1280, bands)).toBe(true);
  expect(inBand(640, 1280, bands)).toBe(false);
  expect(inBand(120, 1280, bands)).toBe(false);
});
