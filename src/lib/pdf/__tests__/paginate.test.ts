import { describe, expect, it } from 'vitest';

import { paginate } from '../paginate.ts';

describe('paginate', () => {
  it('keeps one page when all fits', () => {
    expect(paginate([], 500, 1000)).toEqual([{ top: 0, bottom: 500 }]);
  });

  it('never cuts a line or a row in two', () => {
    const rows = Array.from({ length: 30 }, (_, index) => ({
      top: index * 40,
      bottom: index * 40 + 40,
      keep: true,
    }));
    const pages = paginate(rows, 1200, 500);
    expect(pages[0]).toEqual({ top: 0, bottom: 480 });
    for (const page of pages) {
      expect(
        rows.some((row) => row.top < page.bottom && row.bottom > page.bottom),
      ).toBe(false);
    }
  });

  it('keeps a title with what follows', () => {
    const boxes = [
      { top: 0, bottom: 400, keep: true },
      { top: 420, bottom: 450, keepNext: true },
      { top: 460, bottom: 600, keep: true },
    ];
    expect(paginate(boxes, 600, 500)[0]?.bottom).toBe(420);
  });

  it('ends a page where it is asked', () => {
    const boxes = [{ top: 0, bottom: 100, breakAfter: true }];
    expect(paginate(boxes, 300, 1000)).toEqual([
      { top: 0, bottom: 100 },
      { top: 100, bottom: 300 },
    ]);
  });

  it('leaves room for a repeated table head', () => {
    const pages = paginate([], 2000, 1000, (top) => (top > 0 ? 100 : 0));
    expect(pages[1]).toEqual({ top: 1000, bottom: 1900 });
  });
});
