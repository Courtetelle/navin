/*
 * The sailing CV as a real PDF file, drawn like its A4 page: a file has no
 * web address, date nor page number added by the browser (Corban, 30/11).
 */
import type { PdfFont } from '../../lib/pdf/pdfDoc.ts';
import { A4, PdfDoc, textWidth, wrapText } from '../../lib/pdf/pdfDoc.ts';
import type { CvTrip, MemberCv } from '../../model/memberCv.ts';
import {
  cvBoatName,
  cvCharterText,
  cvFacts,
  cvMiles,
  cvNmText,
  cvTrips,
} from '../../model/memberCv.ts';
import type { Member } from '../../model/types.ts';
import { memberName } from '../../state/index.ts';

import { WATERS_TITLE, footLine, identity, nmShown, tiles } from './cvParts.ts';

const BLUE = '#0b3a6e';
const INK = '#14213d';
const GREY = '#4a5a75';
const RULE = '#e1e8f2';
const STRIPE = '#f7f9fc';
const MM = 72 / 25.4;
const SIDE = 12 * MM;
const TOP = 12 * MM;
const BOTTOM = A4.height - 12 * MM;
const WIDTH = A4.width - 2 * SIDE;

/** A piece of text placed in a cell: its lines and look. */
interface Block {
  lines: string[];
  size: number;
  font: PdfFont;
  color: string;
}

function block(
  text: string,
  size: number,
  font: PdfFont,
  color: string,
  width: number,
): Block | null {
  if (!text.trim()) return null;
  return { lines: wrapText(text, size, font, width), size, font, color };
}

function blockHeight(blocks: ReadonlyArray<Block | null>): number {
  return blocks.reduce(
    (sum, item) => sum + (item ? item.lines.length * item.size * 1.3 : 0),
    0,
  );
}

/** The CV drawn page after page. */
class CvDrawer {
  readonly doc = new PdfDoc();
  y = TOP;

  /**
   * Go to the next page when the height asked does not fit.
   * @param height - The height needed.
   */
  room(height: number): void {
    if (this.y + height <= BOTTOM) return;
    this.doc.addPage();
    this.y = TOP;
  }

  blocks(items: ReadonlyArray<Block | null>, x: number, top: number): void {
    let y = top;
    for (const item of items) {
      if (!item) continue;
      for (const line of item.lines) {
        y += item.size * 1.3;
        this.doc.text(line, x, y - item.size * 0.3, {
          size: item.size,
          font: item.font,
          color: item.color,
        });
      }
    }
  }

  heading(title: string): void {
    // A chapter starts with a fine space, and keeps its first lines with it.
    this.room(26 + 13 + 40);
    this.y += 22;
    this.doc.text(title, SIDE, this.y + 12, {
      size: 13,
      font: 'bold',
      color: BLUE,
    });
    this.y += 17;
    this.doc.line(SIDE, this.y, SIDE + WIDTH, this.y, BLUE, 1.5);
    this.y += 5;
  }
}

function band(draw: CvDrawer, member: Member): void {
  const lines = identity(member).map((line) => line.join('  ·  '));
  const height = 72 + lines.length * 12;
  draw.doc.rect(0, 0, A4.width, height, BLUE);
  draw.doc.text('CV NAUTIQUE', SIDE, 28, {
    size: 9,
    color: '#c9d6e8',
    spacing: 2.2,
  });
  draw.doc.text(memberName(member), SIDE, 56, {
    size: 24,
    font: 'bold',
    color: '#ffffff',
  });
  for (const [index, line] of lines.entries()) {
    draw.doc.text(line, SIDE, 74 + index * 12, {
      size: 9,
      color: '#ffffff',
    });
  }
  draw.y = height + 14;
}

function tileRow(draw: CvDrawer, cv: MemberCv): void {
  const all = tiles(cv);
  if (all.length === 0) return;
  const gap = 8;
  const width = (WIDTH - gap * (all.length - 1)) / all.length;
  for (const [index, [value, label]] of all.entries()) {
    const x = SIDE + index * (width + gap);
    draw.doc.rect(x, draw.y, width, 44, '#f2f6fb');
    draw.doc.frame(x, draw.y, width, 44, '#c9d6e8');
    const valueWidth = textWidth(value, 16, 'bold');
    draw.doc.text(value, x + (width - valueWidth) / 2, draw.y + 22, {
      size: 16,
      font: 'bold',
      color: BLUE,
    });
    const labelWidth = textWidth(label, 8, 'regular');
    draw.doc.text(label, x + (width - labelWidth) / 2, draw.y + 36, {
      size: 8,
      color: GREY,
    });
  }
  draw.y += 44;
}

function facts(draw: CvDrawer, cv: MemberCv, now: number): void {
  const list = cvFacts(cv, now);
  if (list.length === 0) return;
  draw.heading('En bref');
  const column = (WIDTH - 16) / 2;
  for (let index = 0; index < list.length; index += 2) {
    const pair = list.slice(index, index + 2);
    const cells = pair.map(([question, answer]) => [
      block(`${question} :`, 10, 'regular', INK, column),
      block(answer, 10, 'bold', BLUE, column),
    ]);
    const height = Math.max(...cells.map((cell) => blockHeight(cell))) + 4;
    draw.room(height);
    for (const [cellIndex, cell] of cells.entries()) {
      draw.blocks(cell, SIDE + cellIndex * (column + 16), draw.y);
    }
    draw.y += height;
  }
}

function tripCells(
  trip: CvTrip,
  widths: { when: number; boat: number; route: number; nm: number },
): Array<Array<Block | null>> {
  const route = [
    block(trip.route ?? '', 10, 'regular', INK, widths.route),
    block(
      [cvCharterText(trip), trip.duration ?? '']
        .filter((part) => part.trim())
        .join(' · '),
      8.5,
      'regular',
      GREY,
      widths.route,
    ),
  ];
  return [
    [block(trip.when ?? '', 10, 'bold', BLUE, widths.when)],
    [
      block(trip.boat ?? '', 10, 'regular', INK, widths.boat),
      block(trip.boatType ?? '', 8.5, 'regular', GREY, widths.boat),
      block(cvBoatName(trip), 8.5, 'regular', GREY, widths.boat),
    ],
    route,
    [block(nmShown(trip.nm), 10, 'bold', INK, widths.nm)],
  ];
}

function trips(draw: CvDrawer, cv: MemberCv, now: number): void {
  for (const waters of ['mer', 'lac'] as const) {
    const list = cvTrips(cv, waters, now);
    if (list.length === 0) continue;
    draw.heading(WATERS_TITLE[waters]);
    const pad = 5;
    const widths = { when: 52, boat: 120, nm: 62, route: 0 };
    widths.route = WIDTH - widths.when - widths.boat - widths.nm - 4 * pad * 2;
    const left = {
      when: SIDE + pad,
      boat: SIDE + widths.when + 3 * pad,
      route: SIDE + widths.when + widths.boat + 5 * pad,
    };
    for (const [index, trip] of list.entries()) {
      const cells = tripCells(trip, widths);
      const role = trip.role?.trim() ?? '';
      const roleHeight = role ? 14 : 0;
      const height =
        Math.max(
          blockHeight(cells[0] ?? []),
          blockHeight(cells[1] ?? []),
          blockHeight(cells[2] ?? []) + roleHeight,
          blockHeight(cells[3] ?? []),
        ) +
        2 * pad;
      draw.room(height);
      if (index % 2 === 1) draw.doc.rect(SIDE, draw.y, WIDTH, height, STRIPE);
      draw.blocks(cells[0] ?? [], left.when, draw.y + pad);
      draw.blocks(cells[1] ?? [], left.boat, draw.y + pad);
      if (role) {
        const roleWidth = textWidth(role, 8, 'bold') + 10;
        draw.doc.rect(left.route, draw.y + pad + 1, roleWidth, 11, '#e3ecf8');
        draw.doc.text(role, left.route + 5, draw.y + pad + 9.5, {
          size: 8,
          font: 'bold',
          color: BLUE,
        });
      }
      draw.blocks(cells[2] ?? [], left.route, draw.y + pad + roleHeight);
      const nm = nmShown(trip.nm);
      if (nm) {
        draw.doc.text(
          nm,
          SIDE + WIDTH - pad - textWidth(nm, 10, 'bold'),
          draw.y + pad + 10,
          { size: 10, font: 'bold', color: INK },
        );
      }
      draw.y += height;
      draw.doc.line(SIDE, draw.y, SIDE + WIDTH, draw.y, RULE);
    }
    const total = list.reduce((sum, trip) => sum + cvMiles(trip.nm), 0);
    if (total) {
      draw.room(22);
      draw.doc.text('Total', left.route, draw.y + 15, {
        size: 10,
        font: 'bold',
        color: INK,
      });
      const sum = `${cvNmText(total)} NM`;
      draw.doc.text(
        sum,
        SIDE + WIDTH - pad - textWidth(sum, 10, 'bold'),
        draw.y + 15,
        { size: 10, font: 'bold', color: INK },
      );
      draw.y += 22;
      draw.doc.line(SIDE, draw.y, SIDE + WIDTH, draw.y, RULE);
    }
  }
}

function certs(draw: CvDrawer, cv: MemberCv): void {
  const list = (cv.certs ?? []).filter((cert) => cert.label?.trim());
  if (list.length === 0) return;
  draw.heading('Brevets, certificats et formations');
  const column = (WIDTH - 18) / 2;
  for (let index = 0; index < list.length; index += 2) {
    const pair = list.slice(index, index + 2);
    const cells = pair.map((cert) => [
      block(cert.label ?? '', 10, 'regular', INK, column - 10),
      cert.when
        ? block(`Délivré le : ${cert.when}`, 10, 'bold', BLUE, column - 10)
        : null,
    ]);
    const height = Math.max(...cells.map((cell) => blockHeight(cell)));
    draw.room(height + 8);
    for (const [cellIndex, cell] of cells.entries()) {
      const x = SIDE + cellIndex * (column + 18);
      draw.doc.rect(x, draw.y + 2, 2.2, height, BLUE);
      draw.blocks(cell, x + 9, draw.y);
    }
    draw.y += height + 8;
  }
}

/**
 * The sailing CV of a member as a PDF file.
 * @param member - The card.
 * @param cv - Its CV.
 * @param title - The title of the file.
 * @returns The bytes of the PDF.
 */
export function cvPdf(member: Member, cv: MemberCv, title: string): Uint8Array {
  const now = new Date().getFullYear();
  const draw = new CvDrawer();
  band(draw, member);
  if (cv.intro?.trim()) {
    const intro = block(cv.intro, 10.5, 'italic', INK, WIDTH);
    draw.blocks([intro], SIDE, draw.y);
    draw.y += blockHeight([intro]) + 10;
  }
  tileRow(draw, cv);
  facts(draw, cv, now);
  trips(draw, cv, now);
  certs(draw, cv);
  draw.room(30);
  draw.doc.text(footLine(cv), SIDE, draw.y + 24, { size: 9, color: GREY });
  draw.doc.numberPages(SIDE + WIDTH, A4.height - 5 * MM);
  return draw.doc.bytes(title);
}
