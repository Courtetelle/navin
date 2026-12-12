import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { PNG } from 'pngjs';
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

function maskables(file: string): Array<{ icon: ManifestIcon; png: PNG }> {
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as {
    icons: ManifestIcon[];
  };
  return manifest.icons
    .filter((icon) => (icon.purpose ?? '').split(' ').includes('maskable'))
    .map((icon) => ({
      icon,
      png: PNG.sync.read(readFileSync(join(dirname(file), icon.src))),
    }));
}

function pixel(png: PNG, x: number, y: number): number[] {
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
