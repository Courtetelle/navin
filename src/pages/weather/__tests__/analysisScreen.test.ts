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

  it('writes its hours « sam. 14:00 » (F3)', () => {
    expect(py).toContain('f"{t.hour:02d}:{t.minute:02d}"');
  });
});
