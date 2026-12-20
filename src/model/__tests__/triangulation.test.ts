import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { angDiff, distNM, rhumbBearing } from '../../lib/geo.ts';

/*
 * Corban, 20/12/2026 (a photo of « Au sol » and a review of it): « triangulée
 * à 100 km au sud-ouest de Lille et à 150 km au nord de Paris » did not
 * meet, and an anticyclone east of the Azores was said west of Morges. The
 * analysis (analyse/bin/geo.py) now places every structure by the rhumb
 * line, in sixteen directions, its distances to 10 km under 250 km, 50 km
 * under 1 000 km, 100 km beyond. This guard runs geo.py over Europe and the
 * Atlantic and checks each landmark it writes against the geometry of
 * NavIn (rule A9 of docs/METEO.md).
 */

const bin = fileURLToPath(new URL('../../../analyse/bin', import.meta.url));

const DIRS = [
  'au nord',
  'au nord-nord-est',
  'au nord-est',
  "à l'est-nord-est",
  "à l'est",
  "à l'est-sud-est",
  'au sud-est',
  'au sud-sud-est',
  'au sud',
  'au sud-sud-ouest',
  'au sud-ouest',
  "à l'ouest-sud-ouest",
  "à l'ouest",
  "à l'ouest-nord-ouest",
  'au nord-ouest',
  'au nord-nord-ouest',
];

/** The phrases of geo.py for a grid, each landmark with its coordinates. */
const SCRIPT = String.raw`
import json, re, sys
sys.path.insert(0, sys.argv[1])
import geo
M = (46.5093, 6.4983)
POS = geo.position(*M)
NAMES = {geo.de(n): (la, lo) for n, la, lo in geo.P}
ONE = re.compile(r"à ([\d\u202f]+) km (.+?) (d'.+|de .+|du .+|des .+)$")
def parts(text):
    out = []
    for piece in text.split(' et à '):
        m = ONE.match(piece if piece.startswith('à ') else 'à ' + piece)
        if not m: return None
        out.append(dict(km=int(m.group(1).replace('\u202f', '')), dir=m.group(2), ref=m.group(3)))
    return out
grid = []
for i in range(31):
    for j in range(36):
        lat, lon = 32 + i * 1.23, -40 + j * 2.11
        text = geo.situer(lat, lon)
        if text.startswith('au-dessus'): continue
        refs = parts(text)
        grid.append(dict(lat=lat, lon=lon, text=text, refs=[dict(r, at=NAMES.get(r['ref'])) for r in refs] if refs else None))
print(json.dumps(dict(
    grid=grid,
    low=geo.reperer(50.0, 2.0, *M, POS, True),
    high=geo.reperer(38.0, -24.0, *M, POS, False),
    head=geo.reperer(38.0, -24.0, *M, POS, False).split(', ')[0],
)))
`;

interface Landmark {
  km: number;
  dir: string;
  ref: string;
  at: [number, number] | null;
}

function geoPy(): {
  grid: Array<{
    lat: number;
    lon: number;
    text: string;
    refs: Landmark[] | null;
  }>;
  low: string;
  high: string;
} {
  return JSON.parse(
    execFileSync('python3', ['-I', '-c', SCRIPT, bin], { encoding: 'utf8' }),
  );
}

const step = (km: number): number => (km < 250 ? 10 : km < 1000 ? 50 : 100);

describe('the landmarks of the analysis meet (Corban, 20/12/2026)', () => {
  const out = geoPy();

  it('the photo of « Au sol »: Lille and Paris meet, the Azores west-south-west', () => {
    expect(out.low).toBe(
      "à 500 km au nord-ouest de ta position (Morges, 46°30,6' N 006°29,9' E), triangulée à 100 km au sud-ouest de Lille et à 130 km au nord-nord-ouest de Paris",
    );
    expect(out.high).toBe(
      "à 2\u202F700 km à l'ouest-sud-ouest de ta position (Morges, 46°30,6' N 006°29,9' E), situé à 300 km à l'est-sud-est des Açores",
    );
  });

  it('each landmark is where its words put it: distance within its rounding, direction within its sixteenth', () => {
    expect(out.grid.length).toBeGreaterThan(800);
    const wrong: string[] = [];
    for (const point of out.grid) {
      if (!point.refs) {
        wrong.push(`${point.text}: not read`);
        continue;
      }
      for (const landmark of point.refs) {
        if (!landmark.at) {
          wrong.push(`${point.text}: ${landmark.ref} unknown`);
          continue;
        }
        const from = { lat: landmark.at[0], lon: landmark.at[1] };
        const to = { lat: point.lat, lon: point.lon };
        const km = distNM(from, to) * 1.852;
        const dir = rhumbBearing(from, to);
        const index = DIRS.indexOf(landmark.dir);
        if (Math.abs(km - landmark.km) > step(km) / 2 + 0.5) {
          wrong.push(`${point.text}: ${Math.round(km)} km`);
        }
        if (index === -1 || angDiff(dir, index * 22.5) > 11.26) {
          wrong.push(`${point.text}: ${Math.round(dir)}°`);
        }
      }
    }
    expect(wrong).toStrictEqual([]);
  });
});

describe('the position said once (Corban, 20/12/2026; F25)', () => {
  it('the analysis page says it in its header, « ta position » in its text', () => {
    const texte = readFileSync(
      fileURLToPath(new URL('../../../analyse/texte.py', import.meta.url)),
      'utf8',
    );
    expect(texte).toContain(
      'parts = parts[:1] + [p.replace(POS, ICI).replace(E(POS), E(ICI)) for p in parts[1:]]',
    );
  });
});
