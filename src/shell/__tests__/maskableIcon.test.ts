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

interface Png {
  width: number;
  height: number;
  /** RGBA, four bytes a pixel. */
  data: Uint8Array;
}

/**
 * Read an 8-bit, non-interlaced RGB or RGBA PNG (those of the icons).
 * `PNG.sync.read` of pngjs fails on Node 27 (`zlib.Inflate` without `new`).
 */
function readPng(file: Buffer): Png {
  let width = 0;
  let height = 0;
  let channels = 0;
  const idat: Buffer[] = [];
  for (let at = 8; at < file.length;) {
    const length = file.readUInt32BE(at);
    const type = file.toString('latin1', at + 4, at + 8);
    const chunk = file.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      const [depth, colour, , , interlace] = chunk.subarray(8, 13);
      channels = colour === 2 ? 3 : colour === 6 ? 4 : 0;
      if (depth !== 8 || channels === 0 || interlace !== 0) {
        throw new Error('PNG: 8-bit RGB or RGBA, non-interlaced only');
      }
    }
    if (type === 'IDAT') idat.push(chunk);
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const rows = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x] ?? 0;
      const left = x >= channels ? (rows[y * stride + x - channels] ?? 0) : 0;
      const up = y > 0 ? (rows[(y - 1) * stride + x] ?? 0) : 0;
      const corner =
        x >= channels && y > 0
          ? (rows[(y - 1) * stride + x - channels] ?? 0)
          : 0;
      const guess = left + up - corner;
      const near = [left, up, corner].map((v) => Math.abs(guess - v));
      const paeth =
        (near[0] ?? 0) <= (near[1] ?? 0) && (near[0] ?? 0) <= (near[2] ?? 0)
          ? left
          : (near[1] ?? 0) <= (near[2] ?? 0)
            ? up
            : corner;
      const predicted = [0, left, up, (left + up) >> 1, paeth][filter ?? 0];
      if (predicted === undefined) throw new Error(`PNG: filter ${filter}`);
      rows[y * stride + x] = (value + predicted) & 0xff;
    }
  }
  const data = new Uint8Array(width * height * 4).fill(255);
  for (let i = 0; i < width * height; i++) {
    data.set(rows.subarray(i * channels, (i + 1) * channels), i * 4);
  }
  return { width, height, data };
}

function maskables(file: string): Array<{ icon: ManifestIcon; png: Png }> {
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as {
    icons: ManifestIcon[];
  };
  return manifest.icons
    .filter((icon) => (icon.purpose ?? '').split(' ').includes('maskable'))
    .map((icon) => ({
      icon,
      png: readPng(readFileSync(join(dirname(file), icon.src))),
    }));
}

function pixel(png: Png, x: number, y: number): number[] {
  const at = (y * png.width + x) * 4;
  return [...png.data.subarray(at, at + 4)];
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
      expect(icon.type).toBe('image/png');
      expect(`${png.width}x${png.height}`).toBe(icon.sizes);
      // Full surface: no transparent pixel, the background runs to the edges.
      for (let at = 3; at < png.data.length; at += 4) {
        if (png.data[at] !== 255) {
          throw new Error(`${icon.src}: transparent pixel`);
        }
      }
    }
  }
});

test('the NavIn logo stays inside the safe zone of the maskable icon', () => {
  // The maskable safe zone is a circle of 40 % of the width around the
  // centre: every launcher mask keeps it. Outside, only the navy background.
  const navy = [10, 42, 92, 255];
  for (const { icon, png } of maskables(
    join(PUBLIC, 'icons', 'manifest-navin1.webmanifest'),
  )) {
    const centre = png.width / 2;
    let outside = 0;
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        const r = Math.hypot(x + 0.5 - centre, y + 0.5 - centre);
        if (r <= 0.4 * png.width) continue;
        const differs = pixel(png, x, y).some(
          (value, i) => Math.abs(value - (navy[i] ?? 0)) > 6,
        );
        if (differs) outside++;
      }
    }
    expect({ src: icon.src, outside }).toEqual({ src: icon.src, outside: 0 });
  }
});
