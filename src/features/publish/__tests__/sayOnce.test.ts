import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { CardsPen } from '../cardsPen.ts';
import { layOutCard } from '../cardsPng.ts';
import type { LoadedSection } from '../cardsTypes.ts';
import { documentOf } from '../listDocument.ts';
import { frameOnce, onceAfter, printFrame, sectionOnce } from '../sayOnce.ts';
import type { LxTheme, PublishItem } from '../types.ts';

/*
 * Rule F25 of docs/STYLE.md (Corban, 18/12/2026): what NavIn produces says
 * each piece once; the crew sheet had its date in the header and again in the
 * footer.
 */

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 18, 21, 12));
});

afterEach(() => {
  vi.useRealTimers();
});

const QUENTIN: PublishItem = {
  id: 'p1',
  name: 'Quentin Lauper',
  sections: [
    {
      title: 'Quentin Lauper',
      rows: [
        ['Date de naissance', '28.01.2003'],
        ['Nationalité', 'Suisse'],
      ],
    },
  ],
};

test('a piece already said higher up is left out', () => {
  expect(onceAfter('Fiche équipier·ère · 18.12.26', ['⛵ NavIn'])).toBe(
    'Fiche équipier·ère · 18.12.26',
  );
  expect(onceAfter('NavIn · 18.12.26', ['⛵ NavIn', 'Fiche · 18.12.26'])).toBe(
    '',
  );
  expect(onceAfter('LiveMétéo · Pully', ['NavIn · LIVEMÉTÉO'])).toBe('Pully');
});

test('the footer of the crew sheet goes: the header says NavIn and the date', () => {
  const sheet = documentOf([QUENTIN], 'Équipiers·ères', 'people');
  expect(
    frameOnce(
      { top: '⛵ NavIn', title: sheet.title, sub: sheet.sub },
      '18.12.26',
    ),
  ).toStrictEqual({
    top: '⛵ NavIn',
    title: 'Quentin Lauper',
    sub: 'Fiche équipier·ère · 18.12.26',
    foot: '',
  });
});

test('the footer keeps what the header does not say', () => {
  expect(
    frameOnce({ top: '', title: 'Croisières · Contrats' }, '18.12.26').foot,
  ).toBe('NavIn · 18.12.26');
  expect(
    frameOnce(
      { top: '⛵ NavIn', title: 'Mistral', sub: 'vent 12 nd' },
      '18.12.26',
    ).foot,
  ).toBe('18.12.26');
});

test('the title is kept whole when the line above already says it all', () => {
  const frame = frameOnce({ top: 'NavIn · Trace', title: 'Trace' }, '18.12.26');
  expect(frame.title).toBe('Trace');
  expect(
    frameOnce({ top: '⛵ NavIn', title: 'NavIn · Mistral' }, '').title,
  ).toBe('Mistral');
});

test('a section title that only repeats the header is left out', () => {
  const frame = frameOnce(
    { top: 'NavIn · Alerte fixe', title: 'Raz Blanchard', sub: 'Manche' },
    '18.12.26',
  );
  expect(sectionOnce('Alerte fixe', frame)).toBe('');
  expect(sectionOnce('À vérifier', frame)).toBe('À vérifier');
});

test('the printed page says the kicker once, and NavIn in carnet', () => {
  const sheet = documentOf([QUENTIN], 'Équipiers·ères', 'people');
  expect(printFrame('cards', sheet)).toStrictEqual({
    top: '⛵ NavIn · Fiche équipier·ère',
    title: 'Quentin Lauper',
    sub: '18.12.26',
    foot: '',
  });
  expect(printFrame('carnet', sheet)).toStrictEqual({
    top: '',
    title: 'Quentin Lauper',
    sub: 'Fiche équipier·ère · 18.12.26',
    foot: 'NavIn',
  });
});

/**
 * Every text the image of the crew sheet writes, in a layout.
 * @param theme - Layout.
 * @returns The texts.
 */
function imageTexts(theme: LxTheme): string[] {
  const written: string[] = [];
  const context = {
    font: '',
    fillStyle: '',
    textAlign: 'left',
    measureText: (text: string) => ({ width: text.length * 10 }),
    fillText(text: string) {
      written.push(text);
    },
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    fillRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    arcTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
  const sheet = documentOf([QUENTIN], 'Équipiers·ères', 'people');
  const sections: LoadedSection[] = (sheet.sections ?? []).map((section) => ({
    title: section.title ?? '',
    rows: section.rows.map(([label, value]) => ({
      label,
      value,
      photos: [],
    })),
  }));
  const pen = new CardsPen(context, theme, null);
  pen.drawing = true;
  layOutCard(pen, sheet, sections, []);
  // `mini` spaces the letters of its small line one by one.
  return theme === 'mini'
    ? [written.slice(0, written.indexOf('Quentin Lauper')).join(''), ...written]
    : written;
}

describe.each<LxTheme>(['cards', 'carnet', 'mini'])(
  'the image of the crew sheet in %s',
  (theme) => {
    test('says the date and NavIn once', () => {
      const texts = imageTexts(theme);
      const count = (pattern: RegExp) =>
        texts.filter((text) => pattern.test(text)).length;
      expect(count(/18\.12\.26/)).toBe(1);
      expect(count(/navin/i)).toBe(1);
      expect(count(/fiche équipier·ère/i)).toBe(1);
    });
  },
);
