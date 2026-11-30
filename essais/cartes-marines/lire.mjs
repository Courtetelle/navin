// Lit chaque cellule S-57 d'un dossier (avec ses mises à jour .001, .002…) et note ce qu'elle contient.
// Usage : node lire.mjs <dossier des cellules> <rapport.json>
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyUpdate, parseS57, toGeoJSON } from '@s57-parser/s57';
import { OBJL } from '@s57-parser/s52-render';

const [dir, out] = process.argv.slice(2);
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
})(dir);
const buf = (p) => {
  const b = readFileSync(p);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const NAMES = Object.fromEntries(
  Object.entries(OBJL).map(([acronym, code]) => [code, acronym]),
);
const KEY = [
  'DEPARE',
  'DEPCNT',
  'SOUNDG',
  'LIGHTS',
  'BOYLAT',
  'BOYCAR',
  'BCNLAT',
  'BCNCAR',
  'WRECKS',
  'UWTROC',
  'OBSTRN',
  'RESARE',
  'ACHARE',
  'LNDARE',
  'COALNE',
];
const cells = [];
for (const base of files.filter((p) => p.endsWith('.000')).sort()) {
  const t0 = performance.now();
  try {
    const ds = parseS57(buf(base));
    const t1 = performance.now();
    const updates = files
      .filter(
        (p) =>
          p.startsWith(base.slice(0, -4)) &&
          /\.\d{3}$/.test(p) &&
          !p.endsWith('.000'),
      )
      .sort();
    for (const u of updates) applyUpdate(ds, buf(u));
    const t2 = performance.now();
    const gj = toGeoJSON(ds);
    const t3 = performance.now();
    const classes = {};
    for (const f of gj.features) {
      const n = NAMES[f.properties.OBJL] ?? String(f.properties.OBJL);
      classes[n] = (classes[n] ?? 0) + 1;
    }
    cells.push({
      cell: base.split('/').pop(),
      octets: statSync(base).size,
      echelle: ds.cscl,
      majs: updates.length,
      objets: gj.features.length,
      lecture_ms: Math.round(t1 - t0),
      majs_ms: Math.round(t2 - t1),
      geojson_ms: Math.round(t3 - t2),
      essentiels: Object.fromEntries(KEY.map((k) => [k, classes[k] ?? 0])),
      classes: Object.keys(classes).length,
    });
  } catch (error) {
    cells.push({ cell: base.split('/').pop(), erreur: String(error) });
  }
}
writeFileSync(
  out,
  JSON.stringify(
    {
      date: new Date().toISOString(),
      cellules: cells.length,
      erreurs: cells.filter((c) => c.erreur).length,
      cells,
    },
    null,
    1,
  ),
);
console.log(
  `${cells.length} cellules lues, ${cells.filter((c) => c.erreur).length} en erreur`,
);
