import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { ANALYSIS_BACK, isAnalysisPage } from '../whyLink.ts';

/*
 * Rule F21 of docs/STYLE.md (Corban, 12/12/2026): the full analysis opens
 * inside NavIn, over the whole screen; on a screen lying down, a fixed left
 * column holds « Prévisions » and the buttons of the map on screen, and the
 * maps all have the same height. The page follows the text size and the
 * night of NavIn, with no A− / A+ and no version list of its own.
 */

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('isAnalysisPage', () => {
  it('takes a page of a zone or of a GPS position', () => {
    expect(isAnalysisPage('saint-quay/202612120922/index.html')).toBe(true);
    expect(isAnalysisPage('gps-48p650_m2p831/202612120922/index.html')).toBe(
      true,
    );
  });

  it('refuses anything else', () => {
    for (const path of [
      '',
      '../index.html',
      'saint-quay/../../index.html',
      'https://example.org/x/202612120922/index.html',
      'saint-quay//202612120922/index.html',
      'saint-quay/2026121209/index.html',
      'saint-quay/202612120922/fig/nh.png',
    ]) {
      expect(isAnalysisPage(path)).toBe(false);
    }
  });
});

describe('page of the analysis (F21)', () => {
  const css = read('analyse/style.css');
  const js = read('analyse/page.js');
  const py = read('analyse/texte.py');

  it('has a fixed left column on a screen lying down', () => {
    const wide = css.indexOf(
      '@media (orientation: landscape) and (min-width: 760px) and (min-height: 480px)',
    );
    expect(wide).toBeGreaterThan(-1);
    const after = css.slice(wide);
    expect(css).toContain('--side: 208px');
    expect(after).toMatch(/\.side\s*\{[^}]*position:\s*fixed/);
    expect(after).toMatch(/\.fig\.on \.ctl\s*\{[^}]*position:\s*fixed/);
    expect(after).toMatch(/--map-h:\s*calc\(100dvh/);
  });

  it('keeps every button at 48 px at least (F2)', () => {
    expect(css).toMatch(/button[^{]*\{[^}]*min-height:\s*48px/);
  });

  it('follows the text size and the night of NavIn, and comes back by message', () => {
    expect(js).toContain('ldb.textScale');
    expect(js).toContain('ldb.settings');
    expect(js).toContain(`navin: '${ANALYSIS_BACK}'`);
  });

  it('has no A− / A+ nor version list of its own (Concision)', () => {
    expect(py).not.toMatch(/A−|A\+/);
    expect(py).not.toContain('<select');
  });

  it('turns the days of a map shown big by a swipe, with its date over it (Corban, 18/12)', () => {
    const zoom = js.slice(js.indexOf('// Plein écran'));
    // a horizontal swipe presses the next or previous day button of the map, then shows it again
    expect(zoom).toMatch(/addEventListener\(\s*'touchend'/);
    expect(zoom).toContain('step(dx < 0 ? 1 : -1)');
    expect(zoom).toContain('to.click()');
    expect(zoom).toContain("all('button[data-v]', fig)");
    // a map enlarged with two fingers moves, the day stays
    expect(zoom).toContain('visualViewport');
    // the date of the map and its place, « 2 / 5 », written over it
    expect(zoom).toContain("when.className = 'when'");
    expect(zoom).toContain("' / ' + list.length");
    expect(css).toMatch(/#zoom \.when\s*\{[^}]*position:\s*absolute/);
    expect(css).toMatch(
      /\[data-theme='night'\] #zoom \.when\s*\{[^}]*color:\s*var\(--fg\)/,
    );
    // the help says the gestures in the order of F12: touch, then swipe
    expect(py).toMatch(/Touchez une carte[^<]*puis glissez/);
    // no ◀ ▶ over the big map (Concision)
    expect(zoom).not.toMatch(/◀|▶/);
  });

  it('gives the jet streams their own section under the hemisphere, with no toggle (Corban, 20/12)', () => {
    const nh = py.indexOf('<h2 id="h-nh">');
    const jet = py.indexOf('<h2 id="h-jet">');
    const eu = py.indexOf('<h2 id="h-eu">');
    expect(nh).toBeGreaterThan(-1);
    expect(jet).toBeGreaterThan(nh);
    expect(eu).toBeGreaterThan(jet);
    // the jets section has its title, its text and its map, with its own days
    const section = py.slice(jet, eu);
    expect(section).toContain('Courants-jets');
    expect(section).toContain("' '.join(jet_long)");
    expect(section).toContain('data-fig="jet" data-kind="set"');
    // the hemisphere map no longer switches to the jets: no « Courants-jets » button, no jets text in it
    const hemisphere = py.slice(nh, py.indexOf('</section>', nh));
    expect(hemisphere).not.toContain('Courants-jets');
    expect(hemisphere).not.toContain('jet_long');
    expect(py).not.toContain('data-alt');
    expect(js).not.toContain('data-alt');
    // the scales are numbered in a row, with no gap when one is missing
    expect(py).toContain('{next(NUM)}. Hémisphère Nord');
    expect(py).toContain('{next(NUM)}. Courants-jets');
    expect(py).not.toMatch(/<h2 id="h-\w+">\d\./);
  });

  it('puts the two DWD maps, 500 hPa and sea pressure, one under the other over the whole width (Corban, 24/12)', () => {
    // one map per half of the row, in the same figure, so the same buttons
    expect(py).toMatch(/class="map rows"[^>]*--ar:\{ar\}[^>]*--col:\{col\}/);
    expect(py).toContain('* rows / 2, 4)');
    expect(py).toMatch(/en haut et pression mer \(hPa\) dessous/);
    expect(py).not.toMatch(/dam, à gauche/);
    // the image is twice as wide as its map, moved by one map for the second half
    const half = /\.map\.rows img\s*\{[^}]*\}/.exec(css)?.[0] ?? '';
    expect(half).toContain('left: calc(var(--col, 0) * -100%)');
    expect(half).toContain('width: 200%');
    // the forecast time and the layers change both maps together
    expect(js).toMatch(/maps\.forEach\([^}]*setProperty\('--row', st\.v\)/);
    expect(js).toContain(`all('img[data-in="' + b.dataset.layer + '"]')`);
    // lying down, the buttons stay in the left column while either map is on screen
    expect(js).toContain("all('.fig .map').forEach");
  });

  it('writes its hours « sam. 14:00 » (F3)', () => {
    expect(py).toContain('f"{t.hour:02d}:{t.minute:02d}"');
  });
});
