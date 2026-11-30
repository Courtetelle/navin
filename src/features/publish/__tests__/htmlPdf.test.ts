import { expect, test } from 'vitest';

import { A4, A4_LANDSCAPE } from '../../../lib/pdf/pdfDoc.ts';
import { pageLayout } from '../htmlPdf.ts';

test('the page of a print stylesheet: size and margin', () => {
  expect(
    pageLayout('@media print { @page { size: A4 portrait; margin: 10mm } }'),
  ).toEqual({ size: A4, margin: 10 });
  expect(
    pageLayout(
      '@media print { main { display:none } @page { size: A4 landscape; margin: 8mm } }',
    ),
  ).toEqual({ size: A4_LANDSCAPE, margin: 8 });
  expect(pageLayout('')).toEqual({ size: A4, margin: 10 });
});
