/*
 * A small PDF writer, without any library: A4 pages, the standard fonts
 * Helvetica (regular, bold, oblique) in WinAnsi, text, rectangles and lines.
 * A file made here is printed or sent as it is: no browser adds its web
 * address, date or page number to it (Corban, 30/11).
 */

/** Widths of Helvetica, characters 32 to 126, in thousandths of the size. */
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584,
  584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500,
  500, 334, 260, 334, 584,
];

/** Widths of Helvetica-Bold, characters 32 to 126. */
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584,
  584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333,
  278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278,
  556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556,
  500, 389, 280, 389, 584,
];

/** Characters outside ASCII that WinAnsi holds, with their code. */
const WIN_ANSI: Readonly<Record<string, number>> = {
  '€': 128,
  '‚': 130,
  '„': 132,
  '…': 133,
  '‘': 145,
  '’': 146,
  '“': 147,
  '”': 148,
  '•': 149,
  '–': 150,
  '—': 151,
  '™': 153,
  œ: 156,
  Œ: 140,
  Ÿ: 159,
};

/** Signs WinAnsi does not hold, written another way. */
const TRANSLIT: ReadonlyArray<readonly [RegExp, string]> = [
  [/≈/gu, 'env. '],
  [/≥/gu, '>='],
  [/≤/gu, '<='],
  [/→/gu, '->'],
  [/[\u2000-\u200B\u202F\u205F]/gu, ' '],
];

/**
 * A text with only signs WinAnsi holds (or close to them).
 * @param text - The text.
 * @returns It, ready to write.
 */
function plain(text: string): string {
  let out = text;
  for (const [sign, by] of TRANSLIT) out = out.replaceAll(sign, by);
  return out;
}

function fixed(value: number): string {
  return value.toFixed(2);
}

/** A font of the document. */
export type PdfFont = 'regular' | 'bold' | 'italic' | 'boldItalic';

const FONT_NAME: Record<PdfFont, string> = {
  regular: 'F1',
  bold: 'F2',
  italic: 'F3',
  boldItalic: 'F4',
};

/** A colour, `#rrggbb`. */
export type PdfColor = string;

function rgb(color: PdfColor): string {
  const value = Number.parseInt(color.replace('#', ''), 16);
  const part = (shift: number) => (((value >> shift) & 255) / 255).toFixed(3);
  return `${part(16)} ${part(8)} ${part(0)}`;
}

/**
 * The WinAnsi code of a character, `?` when it has none.
 * @param char - One character.
 * @returns Its code.
 */
function codeOf(char: string): number {
  const code = char.codePointAt(0) ?? 63;
  if (code >= 32 && code <= 126) return code;
  if (code >= 160 && code <= 255) return code;
  return WIN_ANSI[char] ?? 63;
}

/** The plain letter under an accented one, for its width. */
function baseOf(char: string): string {
  return char.normalize('NFD').charAt(0);
}

/**
 * The width of a text, in points.
 * @param text - The text.
 * @param size - The size, in points.
 * @param font - The font.
 * @returns Its width.
 */
export function textWidth(text: string, size: number, font: PdfFont): number {
  const table = font === 'bold' || font === 'boldItalic' ? BOLD : REGULAR;
  let total = 0;
  for (const char of plain(text)) {
    const code = baseOf(char).codePointAt(0) ?? 63;
    total +=
      code >= 32 && code <= 126
        ? (table[code - 32] ?? 556)
        : '«»'.includes(char)
          ? 556
          : char === '·'
            ? 278
            : char === '—'
              ? 1000
              : 556;
  }
  return (total * size) / 1000;
}

/**
 * Cut a text in lines no wider than a width.
 * @param text - The text.
 * @param size - The size.
 * @param font - The font.
 * @param width - The widest line.
 * @returns The lines.
 */
export function wrapText(
  text: string,
  size: number,
  font: PdfFont,
  width: number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/u).filter(Boolean)) {
      const tried = line ? `${line} ${word}` : word;
      if (line && textWidth(tried, size, font) > width) {
        lines.push(line);
        line = word;
      } else {
        line = tried;
      }
    }
    lines.push(line);
  }
  return lines;
}

function pdfString(text: string): string {
  let out = '';
  for (const char of plain(text)) {
    const code = codeOf(char);
    if (['(', ')', '\\'].includes(char)) out += `\\${char}`;
    else if (code < 128) out += String.fromCodePoint(code);
    else out += `\\${code.toString(8).padStart(3, '0')}`;
  }
  return `(${out})`;
}

/** The size of an A4 page, in points. */
export const A4 = { width: 595.28, height: 841.89 } as const;

/**
 * Whether a character can be written in the fonts of the document; the
 * others (emoji, signs) are drawn as pictures.
 * @param char - One character, or a cluster of them.
 * @returns True when every sign of it has its code.
 */
export function writable(char: string): boolean {
  for (const sign of plain(char)) {
    if (sign !== '?' && codeOf(sign) === 63) return false;
  }
  return true;
}

/** Options of a text. */
export interface TextOptions {
  size: number;
  font?: PdfFont;
  color?: PdfColor;
  /** Space added between letters, in points. */
  spacing?: number;
  /** Width of the letters, in percent (100: as drawn). */
  scale?: number;
}

/** A picture of the document. */
export type PdfImage =
  | { kind: 'jpeg'; width: number; height: number; data: string }
  | {
      kind: 'rgba';
      width: number;
      height: number;
      /** Red, green, blue then alpha of each pixel. */
      pixels: Uint8ClampedArray;
    };

/** The size of a page, in points. */
export interface PageSize {
  width: number;
  height: number;
}

/** A4 lying, in points. */
export const A4_LANDSCAPE: PageSize = { width: 841.89, height: 595.28 };

function binary(bytes: Uint8ClampedArray, from: number, step: number): string {
  let out = '';
  const chunk: number[] = [];
  for (let index = from; index < bytes.length; index += 4) {
    for (let part = 0; part < step; part += 1) {
      chunk.push(bytes[index + part] ?? 0);
    }
    if (chunk.length >= 8192) {
      out += String.fromCodePoint(...chunk);
      chunk.length = 0;
    }
  }
  return out + String.fromCodePoint(...chunk);
}

/**
 * A PDF being drawn: coordinates from the top left corner of the page, in
 * points, like a screen.
 */
export class PdfDoc {
  private readonly pages: string[][] = [];

  private readonly images: PdfImage[] = [];

  private current = 0;

  /** The size of its pages. */
  readonly size: PageSize;

  /**
   * Start with one page.
   * @param size - The size of the pages: A4 standing by default.
   */
  constructor(size: PageSize = A4) {
    this.size = size;
    this.addPage();
  }

  /** Begin a new page; what is drawn next goes on it. */
  addPage(): void {
    this.pages.push([]);
    this.current = this.pages.length - 1;
  }

  /**
   * Draw again on a page already begun.
   * @param index - The page, from 0.
   */
  toPage(index: number): void {
    this.current = Math.max(0, Math.min(index, this.pages.length - 1));
  }

  /** How many pages there are. */
  get pageCount(): number {
    return this.pages.length;
  }

  private draw(op: string): void {
    this.pages[this.current]?.push(op);
  }

  private top(y: number): number {
    return this.size.height - y;
  }

  /**
   * Keep what is drawn next inside a rectangle, until {@link unclip}.
   * @param x - Left.
   * @param y - Top.
   * @param width - Width.
   * @param height - Height.
   */
  clip(x: number, y: number, width: number, height: number): void {
    this.draw(
      `q ${x.toFixed(2)} ${this.top(y + height).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re W n`,
    );
  }

  /** End the last {@link clip}. */
  unclip(): void {
    this.draw('Q');
  }

  /**
   * Add a picture, to draw with {@link image}.
   * @param picture - JPEG bytes or pixels.
   * @returns Its number.
   */
  addImage(picture: PdfImage): number {
    this.images.push(picture);
    return this.images.length;
  }

  /**
   * Draw a picture added before.
   * @param id - Its number.
   * @param x - Left.
   * @param y - Top.
   * @param width - Width.
   * @param height - Height.
   */
  image(id: number, x: number, y: number, width: number, height: number) {
    this.draw(
      `q ${width.toFixed(2)} 0 0 ${height.toFixed(2)} ${x.toFixed(2)} ${this.top(y + height).toFixed(2)} cm /Im${id} Do Q`,
    );
  }

  /**
   * Number the pages « 1/3 » at the bottom right, when there are several.
   * @param right - Right end of the number, from the left of the page.
   * @param baseline - Its baseline, from the top of the page.
   */
  numberPages(right: number, baseline: number): void {
    const count = this.pages.length;
    if (count < 2) return;
    for (let index = 0; index < count; index += 1) {
      const label = `${index + 1}/${count}`;
      this.toPage(index);
      this.text(label, right - textWidth(label, 9, 'regular'), baseline, {
        size: 9,
        color: '#4a5a75',
      });
    }
  }

  /**
   * Write a text, its baseline at `y`.
   * @param text - The text.
   * @param x - Left, from the left of the page.
   * @param y - Baseline, from the top of the page.
   * @param options - Size, font, colour, spacing.
   */
  text(text: string, x: number, y: number, options: TextOptions): void {
    const font = FONT_NAME[options.font ?? 'regular'];
    // Set each time: the spacing of a text would stay for the next ones.
    const spacing = `${(options.spacing ?? 0).toFixed(2)} Tc ${(options.scale ?? 100).toFixed(1)} Tz `;
    this.draw(
      `BT ${rgb(options.color ?? '#000000')} rg /${font} ${options.size.toFixed(2)} Tf ${spacing}${x.toFixed(2)} ${this.top(y).toFixed(2)} Td ${pdfString(text)} Tj ET`,
    );
  }

  /**
   * Fill a rectangle.
   * @param x - Left.
   * @param y - Top.
   * @param width - Width.
   * @param height - Height.
   * @param color - Its colour.
   */
  rect(x: number, y: number, width: number, height: number, color: PdfColor) {
    this.draw(
      `${rgb(color)} rg ${x.toFixed(2)} ${this.top(y + height).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`,
    );
  }

  /**
   * A rectangle with round corners, filled, outlined or both.
   * @param x - Left.
   * @param y - Top.
   * @param width - Width.
   * @param height - Height.
   * @param radius - Radius of the corners.
   * @param look - Its fill, outline and thickness.
   * @param look.fill - Colour inside, or null.
   * @param look.stroke - Colour of the outline, or null.
   * @param look.thick - Thickness of the outline.
   */
  roundRect(
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    look: { fill: PdfColor | null; stroke: PdfColor | null; thick: number },
  ): void {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
    const k = r * 0.5523;
    const [left, right] = [x, x + width];
    const [top, bottom] = [this.top(y), this.top(y + height)];
    const n = fixed;
    const path = [
      `${n(left + r)} ${n(top)} m`,
      `${n(right - r)} ${n(top)} l`,
      `${n(right - r + k)} ${n(top)} ${n(right)} ${n(top - r + k)} ${n(right)} ${n(top - r)} c`,
      `${n(right)} ${n(bottom + r)} l`,
      `${n(right)} ${n(bottom + r - k)} ${n(right - r + k)} ${n(bottom)} ${n(right - r)} ${n(bottom)} c`,
      `${n(left + r)} ${n(bottom)} l`,
      `${n(left + r - k)} ${n(bottom)} ${n(left)} ${n(bottom + r - k)} ${n(left)} ${n(bottom + r)} c`,
      `${n(left)} ${n(top - r)} l`,
      `${n(left)} ${n(top - r + k)} ${n(left + r - k)} ${n(top)} ${n(left + r)} ${n(top)} c`,
    ].join(' ');
    const paint = look.fill && look.stroke ? 'B' : look.fill ? 'f' : 'S';
    const colours = `${look.fill ? `${rgb(look.fill)} rg ` : ''}${look.stroke ? `${rgb(look.stroke)} RG ${look.thick.toFixed(2)} w ` : ''}`;
    this.draw(`${colours}${path} h ${paint}`);
  }

  /**
   * Draw the outline of a rectangle.
   * @param x - Left.
   * @param y - Top.
   * @param width - Width.
   * @param height - Height.
   * @param color - Its colour.
   * @param thick - Its thickness.
   */
  frame(
    x: number,
    y: number,
    width: number,
    height: number,
    color: PdfColor,
    thick = 0.75,
  ) {
    this.draw(
      `${rgb(color)} RG ${thick} w ${x.toFixed(2)} ${this.top(y + height).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re S`,
    );
  }

  /**
   * Draw a straight line.
   * @param x1 - Start, left.
   * @param y1 - Start, top.
   * @param x2 - End, left.
   * @param y2 - End, top.
   * @param color - Its colour.
   * @param thick - Its thickness.
   */
  line(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: PdfColor,
    thick = 0.75,
  ) {
    this.draw(
      `${rgb(color)} RG ${thick} w ${x1.toFixed(2)} ${this.top(y1).toFixed(2)} m ${x2.toFixed(2)} ${this.top(y2).toFixed(2)} l S`,
    );
  }

  /**
   * The finished file.
   * @param title - Its title.
   * @returns The bytes of the PDF.
   */
  bytes(title: string): Uint8Array {
    const objects: string[] = [];
    const add = (body: string) => {
      objects.push(body);
      return objects.length;
    };
    const catalog = add('');
    const pagesId = add('');
    const fonts = (
      [
        'Helvetica',
        'Helvetica-Bold',
        'Helvetica-Oblique',
        'Helvetica-BoldOblique',
      ] as const
    ).map((base) =>
      add(
        `<< /Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding >>`,
      ),
    );
    const pictures = this.images.map((picture, index) => {
      const head = `/Type /XObject /Subtype /Image /Width ${picture.width} /Height ${picture.height} /BitsPerComponent 8`;
      if (picture.kind === 'jpeg') {
        return `/Im${index + 1} ${add(
          `<< ${head} /ColorSpace /DeviceRGB /Filter /DCTDecode /Length ${picture.data.length} >>\nstream\n${picture.data}\nendstream`,
        )} 0 R`;
      }
      const alpha = binary(picture.pixels, 3, 1);
      const mask = add(
        `<< ${head} /ColorSpace /DeviceGray /Length ${alpha.length} >>\nstream\n${alpha}\nendstream`,
      );
      const colours = binary(picture.pixels, 0, 3);
      return `/Im${index + 1} ${add(
        `<< ${head} /ColorSpace /DeviceRGB /SMask ${mask} 0 R /Length ${colours.length} >>\nstream\n${colours}\nendstream`,
      )} 0 R`;
    });
    const resources = `<< /Font << /F1 ${fonts[0]} 0 R /F2 ${fonts[1]} 0 R /F3 ${fonts[2]} 0 R /F4 ${fonts[3]} 0 R >> /XObject << ${pictures.join(' ')} >> >>`;
    const kids: number[] = [];
    for (const page of this.pages) {
      const content = page.join('\n');
      const stream = add(
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      );
      kids.push(
        add(
          `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${this.size.width} ${this.size.height}] /Resources ${resources} /Contents ${stream} 0 R >>`,
        ),
      );
    }
    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] =
      `<< /Type /Pages /Kids [${kids.map((id) => `${id} 0 R`).join(' ')}] /Count ${kids.length} >>`;
    const info = add(`<< /Title ${pdfString(title)} /Producer (NavIn) >>`);
    let out = '%PDF-1.4\n%âãÏÓ\n';
    const offsets: number[] = [];
    for (const [index, body] of objects.entries()) {
      offsets.push(out.length);
      out += `${index + 1} 0 obj\n${body}\nendobj\n`;
    }
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets) {
      out += `${String(offset).padStart(10, '0')} 00000 n \n`;
    }
    out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    // Every character is one byte: the strings hold only codes below 256.
    return Uint8Array.from(out, (char) => char.codePointAt(0) ?? 63);
  }
}
