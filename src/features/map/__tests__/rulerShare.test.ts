import { describe, expect, it } from 'vitest';

import { rulerPlanContent } from '../rulerShare.tsx';
import { directText, rulerText, totalText } from '../rulerText.ts';

describe('the plan of a measure', () => {
  const a = { lat: 48.65, lon: -2.83 };
  const b = { lat: 48.7, lon: -2.75 };
  const c = { lat: 48.6, lon: -2.7 };
  const points = [a, b, c];

  it('labels each segment and puts the total on the last point', () => {
    const plan = rulerPlanContent(points);
    expect(plan.tags?.map((tag) => tag.text)).toStrictEqual([
      `1. ${rulerText(a, b)}`,
      `2. ${rulerText(b, c)}`,
    ]);
    expect(plan.pins?.map((pin) => pin.label)).toStrictEqual([
      undefined,
      undefined,
      `${totalText(points)}\n${directText(points)}`,
    ]);
    expect(plan.line).toStrictEqual({ color: '#e6007e', dashed: true });
  });

  it('shows one segment alone, without a total', () => {
    const plan = rulerPlanContent(points.slice(0, 2));
    expect(plan.tags?.map((tag) => tag.text)).toStrictEqual([rulerText(a, b)]);
    expect(plan.pins?.some((pin) => pin.label)).toBe(false);
  });
});
