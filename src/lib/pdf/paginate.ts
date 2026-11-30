/*
 * Where the pages of a document end, as a printer would cut it: nothing
 * kept whole is cut (a line, a card, a table row, a picture), a title stays
 * with what follows it, and a page asked to end ends there.
 */

/** A box of the document, from its top, in any unit. */
export interface PageBox {
  top: number;
  bottom: number;
  /** Not to be cut. */
  keep?: boolean;
  /** Not to be left alone at the bottom of a page (a title). */
  keepNext?: boolean;
  /** The page ends before it. */
  breakBefore?: boolean;
  /** The page ends after it. */
  breakAfter?: boolean;
}

/** One page: what part of the document it shows. */
export interface PageCut {
  top: number;
  bottom: number;
}

const EPSILON = 0.5;

function lowerEnd(
  boxes: readonly PageBox[],
  top: number,
  end: number,
  height: number,
): number {
  let cut = end;
  for (let round = 0; round < 50; round += 1) {
    let moved = false;
    for (const box of boxes) {
      const tall = box.bottom - box.top;
      if (
        box.keep &&
        box.top > top + EPSILON &&
        box.top < cut - EPSILON &&
        box.bottom > cut + EPSILON &&
        tall <= height
      ) {
        cut = box.top;
        moved = true;
      }
    }
    for (const [index, box] of boxes.entries()) {
      if (!box.keepNext || box.top <= top + EPSILON || box.top >= cut) continue;
      // The next box starting below it: is it on the next page?
      const next = boxes
        .slice(index + 1)
        .find((other) => other.top >= box.bottom - EPSILON && !other.keepNext);
      if (next && next.top >= cut - EPSILON && box.bottom <= cut + EPSILON) {
        cut = box.top;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return cut > top + EPSILON ? cut : end;
}

/**
 * Cut a document in pages.
 * @param boxes - Its boxes, in the order of the document.
 * @param total - Its height.
 * @param height - The height of a page.
 * @param reserve - Height taken at the top of the page that starts at a
 *   place (a table head repeated), 0 by default.
 * @returns The pages.
 */
export function paginate(
  boxes: readonly PageBox[],
  total: number,
  height: number,
  reserve: (top: number) => number = () => 0,
): PageCut[] {
  const forced = boxes
    .flatMap((box) => [
      ...(box.breakBefore ? [box.top] : []),
      ...(box.breakAfter ? [box.bottom] : []),
    ])
    .filter((place) => place > EPSILON && place < total - EPSILON)
    .toSorted((one, two) => one - two);
  const pages: PageCut[] = [];
  let top = 0;
  while (top < total - EPSILON && pages.length < 2000) {
    const room = Math.max(height - reserve(top), height / 4);
    let end = top + room;
    const from = top + EPSILON;
    const asked = forced.find((place) => place > from);
    if (asked !== undefined && asked <= end) end = asked;
    else if (end < total) end = lowerEnd(boxes, top, end, room);
    end = Math.min(end, total);
    pages.push({ top, bottom: end });
    top = end;
  }
  if (pages.length === 0) pages.push({ top: 0, bottom: total });
  return pages;
}
