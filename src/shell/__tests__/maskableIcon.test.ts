import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { inflateSync } from 'node:zlib';

import { expect, test } from 'vitest';

const PUBLIC = join(import.meta.dirname, '../../../public');

interface ManifestIcon {
  src: string;
  sizes?: string;
  type?: string;
  purpose?: string;
}

function manifests(): string[] {
  const icons = readdirSync(join(PUBLIC, 'icons'))
    .filter((name) => name.endsWith('.webmanifest'))
    .map((name) => join(PUBLIC, 'icons', name));
  return [join(PUBLIC, 'manifest.webmanifest'), ...icons];
}

function maskables(file: string): Array<{ icon: ManifestIcon; png: Buffer }> {
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as {
    icons: ManifestIcon[];
  };
  return manifest.icons
    .filter((icon) => (icon.purpose ?? '').split(' ').includes('maskable'))
    .map((icon) => ({
      icon,
      png: readFileSync(join(dirname(file), icon.src)),
    }));
}

// PNG read by hand: `PNG.sync.read` of pngjs fails on Node 27
// (`zlib.Inflate` called without `new`).
function chunks(png: Buffer): Array<{ type: string; data: Buffer }> {
  const found: Array<{ type: string; data: Buffer }> = [];
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    found.push({
      type: png.toString('latin1', at + 4, at + 8),
      data: png.subarray(at + 8, at + 8 + length),
    });
    at += length + 12;
  }
  return found;
}

function header(png: Buffer) {
  const all = chunks(png);
  const ihdr = all.find((chunk) => chunk.type === 'IHDR')?.data;
  if (!ihdr) throw new Error('PNG without IHDR');
  return {
    width: ihdr.readUInt32BE(0),
    height: ihdr.readUInt32BE(4),
    depth: ihdr.readUInt8(8),
    colour: ihdr.readUInt8(9),
    interlace: ihdr.readUInt8(12),
    transparency: all.some((chunk) => chunk.type === 'tRNS'),
  };
}

/** The pixels of an 8-bit, non-interlaced RGB PNG, three bytes a pixel. */
function readRgb(png: Buffer): { width: number; rgb: Uint8Array } {
  const { width, height, depth, colour, interlace } = header(png);
  if (depth !== 8 || colour !== 2 || interlace !== 0) {
    throw new Error('PNG: 8-bit RGB, non-interlaced only');
  }
  const raw = inflateSync(
    Buffer.concat(
      chunks(png)
        .filter((chunk) => chunk.type === 'IDAT')
        .map((chunk) => chunk.data),
    ),
  );
  const stride = width * 3;
  const rgb = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const at = y * stride + x;
      const a = x >= 3 ? (rgb[at - 3] ?? 0) : 0;
      const b = y > 0 ? (rgb[at - stride] ?? 0) : 0;
      const c = x >= 3 && y > 0 ? (rgb[at - stride - 3] ?? 0) : 0;
      let predicted = 0;
      if (filter === 1) {
        predicted = a;
      } else if (filter === 2) {
        predicted = b;
      } else if (filter === 3) {
        predicted = (a + b) >> 1;
      } else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      rgb[at] = ((raw[y * (stride + 1) + 1 + x] ?? 0) + predicted) & 0xff;
    }
  }
  return { width, rgb };
}

test('every manifest gives Android a maskable icon that fills the launcher shape', () => {
  // Without one, Android draws the icon small on a white square (Corban,
  // 12/12/2026, NavIn installed from Chrome on X).
  for (const file of manifests()) {
    const icons = maskables(file);
    expect({ file, sizes: icons.map(({ icon }) => icon.sizes) }).toEqual({
      file,
      sizes: ['192x192', '512x512'],
    });
    for (const { icon, png } of icons) {
      const { width, height, colour, transparency } = header(png);
      // Full surface: RGB without any transparency, the background runs to
      // the edges.
      expect({
        src: icon.src,
        type: icon.type,
        sizes: `${width}x${height}`,
        colour,
        transparency,
      }).toEqual({
        src: icon.src,
        type: 'image/png',
        sizes: icon.sizes,
        colour: 2,
        transparency: false,
      });
    }
  }
});

test('the NavIn logo stays inside the safe zone of the maskable icon', () => {
  // The maskable safe zone is a circle of 40 % of the width around the
  // centre: every launcher mask keeps it. Outside, only the navy background.
  const navy = [10, 42, 92];
  for (const { icon, png } of maskables(
    join(PUBLIC, 'icons', 'manifest-navin1.webmanifest'),
  )) {
    const { width, rgb } = readRgb(png);
    const centre = width / 2;
    let outside = 0;
    for (let at = 0; at < rgb.length; at += 3) {
      const x = (at / 3) % width;
      const y = Math.floor(at / 3 / width);
      if (Math.hypot(x + 0.5 - centre, y + 0.5 - centre) <= 0.4 * width) {
        continue;
      }
      if (navy.some((value, i) => Math.abs((rgb[at + i] ?? 0) - value) > 6)) {
        outside++;
      }
    }
    expect({ src: icon.src, outside }).toEqual({ src: icon.src, outside: 0 });
  }
});

test('the page names the manifest of the app from its first byte (Corban, 13/12)', () => {
  // Chrome updates the icon of the installed app only when the address of the
  // manifest stays the same: the script of the icon must not change it.
  const page = readFileSync(join(PUBLIC, '../index.html'), 'utf8');
  expect(page).toContain(
    '<link rel="manifest" href="icons/manifest-navin1.webmanifest" />',
  );
  const script = readFileSync(
    join(PUBLIC, '../src/features/data/appIcon.ts'),
    'utf8',
  );
  expect(script).toContain("const ICON_ID = 'navin1';");
});
