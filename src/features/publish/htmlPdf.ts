/*
 * Every A4 document of NavIn as a real PDF file (Corban, 30/11): the
 * document is laid out by the browser in a hidden frame, with the print
 * rules, then its texts, colours, lines and pictures are copied into a PDF.
 * Safari adds nothing to a file: no web address, date nor page count; the
 * pages are numbered « 1/3 » at the bottom right.
 */
import type { ReactNode } from 'react';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';

import type { PageBox, PageCut } from '../../lib/pdf/paginate.ts';
import { paginate } from '../../lib/pdf/paginate.ts';
import type { PageSize, PdfFont } from '../../lib/pdf/pdfDoc.ts';
import {
  A4,
  A4_LANDSCAPE,
  PdfDoc,
  textWidth,
  writable,
} from '../../lib/pdf/pdfDoc.ts';

import { PrintDrawn } from './PrintDrawn.tsx';

/** Points in a CSS pixel. */
const PT = 0.75;
/** CSS pixels in a millimetre. */
const PX_MM = 96 / 25.4;

/** The page asked by a print stylesheet: size and margin. */
export interface PageLayout {
  size: PageSize;
  /** Margin, in millimetres. */
  margin: number;
}

/**
 * The page of a print stylesheet (`@page { size: A4 landscape; margin: 8mm }`).
 * @param css - The stylesheet.
 * @returns Size and margin, A4 standing with 10 mm by default.
 */
export function pageLayout(css: string): PageLayout {
  const page = /@page\s*\{([^}]*)\}/u.exec(css)?.[1] ?? '';
  const margin = /margin\s*:\s*([\d.]+)mm/u.exec(page)?.[1];
  return {
    size: page.includes('landscape') ? A4_LANDSCAPE : A4,
    margin: margin ? Number(margin) : 10,
  };
}

/**
 * The rules of a stylesheet as the printer sees them: print rules for
 * everyone, screen and dark rules left out.
 * @param rules - The rules.
 * @returns Their text.
 */
function printedRules(rules: CSSRuleList): string {
  let out = '';
  for (const rule of rules) {
    // Rules of the frame are not of this window: told by their kind.
    if (rule.constructor.name === 'CSSMediaRule') {
      const media = (rule as CSSMediaRule).media.mediaText;
      if (/\bprint\b/u.test(media) && !/not\s+print/u.test(media)) {
        out += printedRules((rule as CSSMediaRule).cssRules);
      } else if (
        /\bscreen\b|prefers-color-scheme:\s*dark|not\s+print/u.test(media)
      ) {
        continue;
      } else {
        out += `@media ${media}{${printedRules((rule as CSSMediaRule).cssRules)}}`;
      }
    } else if (rule.constructor.name !== 'CSSPageRule') {
      out += rule.cssText;
    }
  }
  return out;
}

function sheetRules(sheet: CSSStyleSheet): CSSRuleList | null {
  try {
    return sheet.cssRules;
  } catch {
    return null;
  }
}

/** A colour of CSS (`rgb(…)`), `#rrggbb` on white, or null when unseen. */
function colourOf(value: string): string | null {
  const parts = /rgba?\(([^)]+)\)/u.exec(value)?.[1]?.split(/[\s,/]+/u);
  if (!parts) return null;
  const [red = 0, green = 0, blue = 0] = parts.slice(0, 3).map(Number);
  const alphaText = parts[3];
  const alpha = alphaText
    ? alphaText.endsWith('%')
      ? Number.parseFloat(alphaText) / 100
      : Number(alphaText)
    : 1;
  if (alpha <= 0.02) return null;
  const mix = (part: number) =>
    Math.round(part * alpha + 255 * (1 - alpha))
      .toString(16)
      .padStart(2, '0');
  return `#${mix(red)}${mix(green)}${mix(blue)}`;
}

/** What is drawn, in CSS pixels from the top left of the document. */
type Drawn =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; color: string }
  | {
      kind: 'round';
      x: number;
      y: number;
      w: number;
      h: number;
      radius: number;
      fill: string | null;
      stroke: string | null;
      thick: number;
    }
  | {
      kind: 'text';
      x: number;
      y: number;
      w: number;
      h: number;
      text: string;
      size: number;
      font: PdfFont;
      color: string;
    }
  | { kind: 'image'; x: number; y: number; w: number; h: number; id: number };

interface Item {
  drawn: Drawn;
  /** The table head it belongs to, to repeat it. */
  head?: HTMLElement;
}

interface Walk {
  doc: PdfDoc;
  origin: DOMRect;
  items: Item[];
  boxes: PageBox[];
  heads: HTMLElement[];
  pending: Array<Promise<void>>;
  glyphs: Map<string, number>;
}

const segmenter = new Intl.Segmenter('fr', { granularity: 'grapheme' });

function fontOf(style: CSSStyleDeclaration): PdfFont {
  const bold = Number(style.fontWeight) >= 600 || style.fontWeight === 'bold';
  const italic = style.fontStyle === 'italic' || style.fontStyle === 'oblique';
  if (bold) return italic ? 'boldItalic' : 'bold';
  return italic ? 'italic' : 'regular';
}

function caseOf(text: string, style: CSSStyleDeclaration): string {
  if (style.textTransform === 'uppercase') return text.toUpperCase();
  if (style.textTransform === 'lowercase') return text.toLowerCase();
  return text;
}

/** A sign the fonts lack (emoji, ☑, ⚓…) as a picture of it. */
function glyph(walk: Walk, sign: string, style: CSSStyleDeclaration): number {
  const key = `${sign}|${style.color}`;
  const known = walk.glyphs.get(key);
  if (known) return known;
  const side = 64;
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext('2d');
  let id = 0;
  if (context) {
    context.font = `${side * 0.82}px ${style.fontFamily}, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    context.fillStyle = style.color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(sign, side / 2, side * 0.54);
    const pixels = context.getImageData(0, 0, side, side).data;
    id = walk.doc.addImage({ kind: 'rgba', width: side, height: side, pixels });
  }
  walk.glyphs.set(key, id);
  return id;
}

function addLine(
  walk: Walk,
  head: HTMLElement | undefined,
  drawn: Drawn,
): void {
  walk.items.push({ drawn, head });
  walk.boxes.push({ top: drawn.y, bottom: drawn.y + drawn.h, keep: true });
}

/** The lines of a text, cut where the browser cut them. */
function walkText(
  walk: Walk,
  node: Text,
  style: CSSStyleDeclaration,
  head: HTMLElement | undefined,
): void {
  const raw = node.data;
  if (!raw.trim()) return;
  const range = document.createRange();
  const { origin } = walk;
  const size = Number.parseFloat(style.fontSize) || 13;
  const font = fontOf(style);
  const color = colourOf(style.color) ?? '#000000';
  const text = (part: string, rect: DOMRect) => {
    const clean = caseOf(part.replaceAll(/\s+/gu, ' ').trim(), style);
    if (!clean || rect.width <= 0) return;
    addLine(walk, head, {
      kind: 'text',
      x: rect.left - origin.left,
      y: rect.top - origin.top,
      w: rect.width,
      h: rect.height,
      text: clean,
      size,
      font,
      color,
    });
  };
  range.selectNodeContents(node);
  const whole = range.getClientRects();
  if (whole.length === 1 && whole[0] && writable(raw)) {
    text(raw, whole[0]);
    return;
  }
  // Sign by sign: lines and pictures apart.
  let start = -1;
  let first: DOMRect | null = null;
  let last: DOMRect | null = null;
  const flush = () => {
    if (start >= 0 && first && last) {
      text(
        raw.slice(start, lastEnd),
        new DOMRect(
          first.left,
          first.top,
          last.right - first.left,
          first.height,
        ),
      );
    }
    start = -1;
    first = null;
    last = null;
  };
  let lastEnd = 0;
  for (const { segment, index } of segmenter.segment(raw)) {
    range.setStart(node, index);
    range.setEnd(node, index + segment.length);
    const rect = [...range.getClientRects()].find((one) => one.width > 0);
    if (!rect) continue;
    if (/^\s+$/u.test(segment)) {
      if (first && Math.abs(rect.top - first.top) < first.height / 2) {
        last = rect;
        lastEnd = index + segment.length;
      }
      continue;
    }
    if (!writable(segment)) {
      flush();
      const id = glyph(walk, segment, style);
      const side = Math.min(rect.height, Math.max(rect.width, size));
      addLine(walk, head, {
        kind: 'image',
        x: rect.left - origin.left + (rect.width - side) / 2,
        y: rect.top - origin.top + (rect.height - side) / 2,
        w: side,
        h: side,
        id,
      });
      continue;
    }
    if (first && Math.abs(rect.top - first.top) >= first.height / 2) flush();
    if (!first) {
      first = rect;
      start = index;
    }
    last = rect;
    lastEnd = index + segment.length;
  }
  flush();
}

/** A picture (photo, canvas, drawing) as a JPEG of the size it is shown. */
function picture(
  walk: Walk,
  element: Element,
  rect: DOMRect,
  style: CSSStyleDeclaration,
  head: HTMLElement | undefined,
): void {
  const width = Math.max(1, Math.round(Math.min(rect.width * 2, 2000)));
  const height = Math.max(
    1,
    Math.round((width * rect.height) / Math.max(rect.width, 1)),
  );
  const drawn: Drawn = {
    kind: 'image',
    x: rect.left - walk.origin.left,
    y: rect.top - walk.origin.top,
    w: rect.width,
    h: rect.height,
    id: 0,
  };
  walk.items.push({ drawn, head });
  walk.boxes.push({ top: drawn.y, bottom: drawn.y + drawn.h, keep: true });
  const paint = (
    source: CanvasImageSource,
    sourceW: number,
    sourceH: number,
  ) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context || sourceW <= 0 || sourceH <= 0) return;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    const fit = style.objectFit;
    let [dx, dy, dw, dh] = [0, 0, width, height];
    if (['cover', 'contain'].includes(fit)) {
      const ratio =
        fit === 'cover'
          ? Math.max(width / sourceW, height / sourceH)
          : Math.min(width / sourceW, height / sourceH);
      dw = sourceW * ratio;
      dh = sourceH * ratio;
      dx = (width - dw) / 2;
      dy = (height - dh) / 2;
    }
    context.drawImage(source, dx, dy, dw, dh);
    const url = canvas.toDataURL('image/jpeg', 0.86);
    drawn.id = walk.doc.addImage({
      kind: 'jpeg',
      width,
      height,
      data: atob(url.slice(url.indexOf(',') + 1)),
    });
  };
  try {
    if (element.tagName === 'IMG') {
      const image = element as HTMLImageElement;
      paint(image, image.naturalWidth, image.naturalHeight);
    } else if (element.tagName === 'CANVAS') {
      const canvas = element as HTMLCanvasElement;
      paint(canvas, canvas.width, canvas.height);
    } else {
      const svg = element.cloneNode(true) as SVGSVGElement;
      // eslint-disable-next-line unicorn/prefer-https -- the SVG namespace
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      svg.setAttribute('width', String(rect.width));
      svg.setAttribute('height', String(rect.height));
      if (!svg.style.color) svg.style.color = style.color;
      const image = new Image();
      walk.pending.push(
        new Promise<void>((done) => {
          image.addEventListener('load', () => {
            try {
              paint(image, rect.width, rect.height);
            } catch {
              // A picture that cannot be read is left out.
            }
            done();
          });
          image.addEventListener('error', () => done());
          image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
            new XMLSerializer().serializeToString(svg),
          )}`;
        }),
      );
    }
  } catch {
    // A picture that cannot be read (from another site) is left out.
  }
}

function breaks(style: CSSStyleDeclaration, side: 'Before' | 'After'): boolean {
  const value = `${style[`break${side}`]} ${style[`pageBreak${side}`]}`;
  return /\b(page|always|left|right)\b/u.test(value);
}

function avoids(style: CSSStyleDeclaration, side: 'Inside' | 'After'): boolean {
  return `${style[`break${side}`]} ${style[`pageBreak${side}`]}`.includes(
    'avoid',
  );
}

function borders(walk: Walk, rect: DOMRect, style: CSSStyleDeclaration) {
  const x = rect.left - walk.origin.left;
  const y = rect.top - walk.origin.top;
  const sides = [
    ['Top', x, y, rect.width, 0],
    ['Bottom', x, y + rect.height, rect.width, 0],
    ['Left', x, y, 0, rect.height],
    ['Right', x + rect.width, y, 0, rect.height],
  ] as const;
  const out: Drawn[] = [];
  for (const [side, left, top, wide, tall] of sides) {
    const width = Number.parseFloat(style[`border${side}Width`]) || 0;
    const color = colourOf(style[`border${side}Color`]);
    if (width <= 0 || !color || style[`border${side}Style`] === 'none') {
      continue;
    }
    out.push({
      kind: 'rect',
      x: side === 'Right' ? left - width : left,
      y: side === 'Bottom' ? top - width : top,
      w: wide || width,
      h: tall || width,
      color,
    });
  }
  return out;
}

/** The colours of a gradient, from its start to its end. */
function gradient(style: CSSStyleDeclaration): {
  colours: string[];
  across: boolean;
} | null {
  const image = style.backgroundImage;
  if (!image.includes('gradient(')) return null;
  const colours = (image.match(/rgba?\([^)]+\)/gu) ?? [])
    .map((one) => colourOf(one))
    .filter((one): one is string => one !== null);
  if (colours.length === 0) return null;
  const degrees = /(?<angle>-?[\d.]+)deg/u.exec(image)?.groups?.angle;
  const across =
    image.includes('to right') ||
    image.includes('to left') ||
    (degrees !== undefined &&
      Math.abs(Math.sin((Number(degrees) * Math.PI) / 180)) > 0.7);
  return { colours, across };
}

function channel(colour: string, shift: number): number {
  return (Number.parseInt(colour.slice(1), 16) >> shift) & 255;
}

function mixed(one: string, two: string, part: number): string {
  const value = channel;
  return `#${[16, 8, 0]
    .map((shift) =>
      Math.round(value(one, shift) * (1 - part) + value(two, shift) * part)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** The background and borders of a box. */
function paint(walk: Walk, rect: DOMRect, style: CSSStyleDeclaration): Drawn[] {
  const x = rect.left - walk.origin.left;
  const y = rect.top - walk.origin.top;
  const out: Drawn[] = [];
  const fill = colourOf(style.backgroundColor);
  const shade = gradient(style);
  const corner = style.borderTopLeftRadius;
  const radius = Math.min(
    corner.endsWith('%')
      ? (Number.parseFloat(corner) / 100) * Math.min(rect.width, rect.height)
      : Number.parseFloat(corner) || 0,
    Math.min(rect.width, rect.height) / 2,
  );
  const sides = ['Top', 'Right', 'Bottom', 'Left'] as const;
  const widths = sides.map(
    (side) => Number.parseFloat(style[`border${side}Width`]) || 0,
  );
  const colours = sides.map((side) =>
    style[`border${side}Style`] === 'none'
      ? null
      : colourOf(style[`border${side}Color`]),
  );
  const even =
    widths.every((one) => one === widths[0]) &&
    colours.every((one) => one === colours[0]);
  if (radius > 1 && even && !shade) {
    const stroke = (widths[0] ?? 0) > 0 ? (colours[0] ?? null) : null;
    if (fill || stroke) {
      out.push({
        kind: 'round',
        x,
        y,
        w: rect.width,
        h: rect.height,
        radius,
        fill,
        stroke,
        thick: widths[0] ?? 0,
      });
    }
    return out;
  }
  if (fill) {
    out.push({
      kind: 'rect',
      x,
      y,
      w: rect.width,
      h: rect.height,
      color: fill,
    });
  }
  if (shade) {
    const steps = 32;
    const [first = '#ffffff'] = shade.colours;
    const last = shade.colours.at(-1) ?? first;
    for (let step = 0; step < steps; step += 1) {
      const color = mixed(first, last, step / (steps - 1));
      out.push(
        shade.across
          ? {
              kind: 'rect',
              x: x + (rect.width * step) / steps,
              y,
              w: rect.width / steps + 0.5,
              h: rect.height,
              color,
            }
          : {
              kind: 'rect',
              x,
              y: y + (rect.height * step) / steps,
              w: rect.width,
              h: rect.height / steps + 0.5,
              color,
            },
      );
    }
  }
  out.push(...borders(walk, rect, style));
  return out;
}

/** A table head to repeat on each page: `<thead>`, or a first row of titles. */
function headOf(element: Element): HTMLElement | undefined {
  if (element.tagName === 'THEAD') return element as HTMLElement;
  if (element.tagName !== 'TR') return undefined;
  const table = element.closest('table');
  if (!table || table.querySelector('thead')) return undefined;
  const cells = [...element.children];
  return table.querySelector('tr') === element &&
    cells.length > 1 &&
    cells.every((cell) => cell.tagName === 'TH')
    ? (element as HTMLElement)
    : undefined;
}

function walkElement(
  walk: Walk,
  element: Element,
  inherited: HTMLElement | undefined,
): void {
  const view = element.ownerDocument.defaultView;
  if (!view) return;
  const style = view.getComputedStyle(element);
  if (style.display === 'none' || Number(style.opacity) === 0) return;
  const rect = element.getBoundingClientRect();
  const head = headOf(element) ?? inherited;
  if (head && head === element) walk.heads.push(head);
  const top = rect.top - walk.origin.top;
  walk.boxes.push({
    top,
    bottom: top + rect.height,
    keep: avoids(style, 'Inside') || element.tagName === 'TR',
    keepNext: avoids(style, 'After') || /^H[1-4]$/u.test(element.tagName),
    breakBefore: breaks(style, 'Before'),
    breakAfter: breaks(style, 'After'),
  });
  const shown = style.visibility !== 'hidden';
  if (shown && rect.width > 0 && rect.height > 0) {
    for (const drawn of paint(walk, rect, style)) {
      walk.items.push({ drawn, head });
    }
  }
  const tag = element.tagName.toUpperCase();
  if (['IMG', 'CANVAS', 'SVG'].includes(tag)) {
    if (shown && rect.width > 0 && rect.height > 0) {
      picture(walk, element, rect, style, head);
    }
    return;
  }
  for (const child of element.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      if (shown) walkText(walk, child as Text, style, head);
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      walkElement(walk, child as Element, head);
    }
  }
}

/** A frame out of sight, where the document is laid out for paper. */
function paperFrame(width: number, css: string): HTMLIFrameElement {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-30000px;top:0;width:${width}px;height:1200px;border:0;opacity:0;pointer-events:none`;
  document.body.append(frame);
  const paper = frame.contentDocument;
  if (!paper) throw new Error('no frame');
  let text = '';
  for (const sheet of document.styleSheets) {
    const rules = sheetRules(sheet);
    if (rules) text += printedRules(rules);
  }
  const extra = paper.createElement('style');
  extra.textContent = css;
  paper.head.append(extra);
  const added = extra.sheet ? printedRules(extra.sheet.cssRules) : '';
  extra.textContent = `${text}\n${added}\nhtml,body{margin:0!important;padding:0!important;background:#fff!important}`;
  return frame;
}

async function settled(paper: Document, delay: number): Promise<void> {
  await new Promise((done) => {
    setTimeout(done, delay);
  });
  await Promise.all(
    [...paper.images].map((image) =>
      image.complete ? Promise.resolve() : image.decode().catch(() => null),
    ),
  );
  await paper.fonts.ready;
}

function drawItem(
  doc: PdfDoc,
  drawn: Drawn,
  left: number,
  shift: number,
  unit: number,
) {
  const x = left + drawn.x * unit;
  const y = shift + drawn.y * unit;
  if (drawn.kind === 'rect') {
    doc.rect(x, y, drawn.w * unit, drawn.h * unit, drawn.color);
  } else if (drawn.kind === 'round') {
    const inset = drawn.stroke ? (drawn.thick * unit) / 2 : 0;
    doc.roundRect(
      x + inset,
      y + inset,
      drawn.w * unit - 2 * inset,
      drawn.h * unit - 2 * inset,
      drawn.radius * unit,
      { fill: drawn.fill, stroke: drawn.stroke, thick: drawn.thick * unit },
    );
  } else if (drawn.kind === 'image') {
    if (drawn.id) doc.image(drawn.id, x, y, drawn.w * unit, drawn.h * unit);
  } else {
    const size = drawn.size * unit;
    const natural = textWidth(drawn.text, size, drawn.font);
    const scale = natural > 0 ? (100 * drawn.w * unit) / natural : 100;
    // The baseline, in the middle of the line, as a sans serif sits.
    const baseline =
      drawn.y + (drawn.h - 1.117 * drawn.size) / 2 + 0.905 * drawn.size;
    doc.text(drawn.text, x, shift + baseline * unit, {
      size,
      font: drawn.font,
      color: drawn.color,
      scale: Math.min(160, Math.max(55, scale)),
    });
  }
}

/** The pages, with the table head to repeat at the top of each. */
function cutPages(
  walk: Walk,
  total: number,
  height: number,
): Array<
  PageCut & {
    head?: HTMLElement;
    headTop?: number;
    headHeight?: number;
  }
> {
  const heads = walk.heads.map((head) => {
    const table = head.closest('table');
    const box = table?.getBoundingClientRect();
    const own = head.getBoundingClientRect();
    return {
      head,
      top: (box?.top ?? 0) - walk.origin.top,
      bottom: (box?.bottom ?? 0) - walk.origin.top,
      headTop: own.top - walk.origin.top,
      headHeight: own.height,
    };
  });
  const headAt = (place: number) =>
    heads.find(
      (one) =>
        one.headTop + one.headHeight < place - 1 &&
        one.bottom > place + 1 &&
        one.headHeight < height / 4,
    );
  return paginate(walk.boxes, total, height, (place) =>
    place > 0 ? (headAt(place)?.headHeight ?? 0) : 0,
  ).map((page) => {
    const head = page.top > 0 ? headAt(page.top) : undefined;
    return head
      ? {
          ...page,
          head: head.head,
          headTop: head.headTop,
          headHeight: head.headHeight,
        }
      : page;
  });
}

/**
 * Lay out a document for paper and write it as a PDF.
 * @param content - The document.
 * @param options - Its class, stylesheet, title and delay.
 * @param options.className - Class of the holder.
 * @param options.css - Its print stylesheet.
 * @param options.title - Title of the file.
 * @param options.delay - Milliseconds to wait once drawn (pictures, maps).
 * @returns The bytes of the PDF.
 */
export async function htmlPdf(
  content: ReactNode,
  options: {
    className: string;
    css: string;
    title: string;
    delay: number;
    /** Rules added to the stylesheet, not read for the page. */
    rules?: string;
  },
): Promise<Uint8Array<ArrayBuffer>> {
  const layout = pageLayout(options.css);
  const marginPx = layout.margin * PX_MM;
  const widthPx = layout.size.width / PT - 2 * marginPx;
  const frame = paperFrame(widthPx, `${options.css}\n${options.rules ?? ''}`);
  const paper = frame.contentDocument as Document;
  const holder = paper.createElement('div');
  holder.className = options.className;
  holder.style.setProperty('display', 'block', 'important');
  paper.body.append(holder);
  const root = createRoot(holder);
  try {
    await new Promise<void>((done) => {
      root.render(createElement(PrintDrawn, { onDrawn: done }, content));
    });
    await settled(paper, options.delay);
    const doc = new PdfDoc(layout.size);
    const walk: Walk = {
      doc,
      origin: holder.getBoundingClientRect(),
      items: [],
      boxes: [],
      heads: [],
      pending: [],
      glyphs: new Map(),
    };
    walkElement(walk, holder, undefined);
    await Promise.all(walk.pending);
    const margin = layout.margin * PX_MM * PT;
    // A document wider than the paper is made smaller to fit.
    const pageHeightPx = (layout.size.height - 2 * margin) / PT;
    const pages = cutPages(walk, walk.origin.height, pageHeightPx);
    for (const [index, page] of pages.entries()) {
      if (index > 0) doc.addPage();
      // A page wider than the paper is made smaller to fit.
      const widest = Math.max(
        widthPx,
        ...walk.items
          .filter(
            ({ drawn }) =>
              drawn.y < page.bottom && drawn.y + drawn.h > page.top,
          )
          .map(({ drawn }) => drawn.x + drawn.w),
      );
      const unit = PT * Math.min(1, widthPx / widest);
      let shift = margin;
      if (page.head && page.headTop !== undefined && page.headHeight) {
        const top = page.headTop;
        doc.clip(0, margin, layout.size.width, page.headHeight * unit);
        for (const item of walk.items) {
          if (item.head === page.head) {
            drawItem(doc, item.drawn, margin, margin - top * unit, unit);
          }
        }
        doc.unclip();
        shift += page.headHeight * unit;
      }
      const tall = (page.bottom - page.top) * unit;
      doc.clip(0, shift - 0.5, layout.size.width, tall + 1);
      for (const item of walk.items) {
        const { drawn } = item;
        if (drawn.y + drawn.h <= page.top || drawn.y >= page.bottom) continue;
        // A line or a sign goes on the page where it starts.
        if (drawn.kind === 'text' && drawn.y < page.top - 0.5) continue;
        drawItem(doc, drawn, margin, shift - page.top * unit, unit);
      }
      doc.unclip();
    }
    doc.numberPages(
      layout.size.width - margin,
      layout.size.height - Math.max(margin / 2.2, 9),
    );
    return doc.bytes(options.title) as Uint8Array<ArrayBuffer>;
  } finally {
    root.unmount();
    frame.remove();
  }
}
