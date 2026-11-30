import { writeFileSync } from 'node:fs';

import { expect, test } from 'vitest';

import type { MemberCv } from '../../../model/memberCv.ts';
import type { Member } from '../../../model/types.ts';
import { cvPdf } from '../cvPdf.ts';

const member = {
  id: 'm1',
  prenom: 'Vincent',
  nom: 'Marin',
  nationalite: 'Suisse',
  tel: '+41 79 000 00 00',
} as unknown as Member;

const trips = Array.from({ length: 30 }, (_, index) => ({
  id: `t${index}`,
  waters: index < 22 ? ('mer' as const) : ('lac' as const),
  when: String(1995 + index),
  boat: 'Dufour 412 GL',
  boatType: 'Monocoque',
  boatName: 'Iliana',
  role: index % 3 ? 'Second' : 'Skipper',
  route:
    'Athènes – Canal de Corinthe – Corfou (GR), une très longue route pour voir le retour à la ligne',
  duration: '7 jours',
  charter: 'Dream Yacht',
  nm: '310',
}));

const cv: MemberCv = {
  intro: 'Skipper en Méditerranée depuis 2019, régatier sur le Léman.',
  place: 'Denges',
  trips,
  certs: [
    { id: 'c1', label: 'Permis lac (voile et moteur)', when: '2015 et 2016' },
    { id: 'c2', label: 'Certificat d’opérateur VHF (SRC)', when: '14.05.2024' },
  ],
};

test('the sailing CV is a real PDF file, over several pages, with no web address', () => {
  const bytes = cvPdf(member, cv, 'CV nautique · Vincent Marin');
  const text = new TextDecoder('latin1').decode(bytes);
  if (process.env.CV_PDF_OUT) writeFileSync(process.env.CV_PDF_OUT, bytes);

  expect(text.startsWith('%PDF-1.4')).toBe(true);
  expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  expect(text).toMatch(/\/Count [2-9]/u);
  expect(text).toContain('(Navigations sur les lacs) Tj');
  // « Athènes » in WinAnsi: è is \350.
  expect(text).toContain(String.raw`Ath\350nes`);
  expect(text).not.toMatch(/https?:/u);
  expect(text).not.toContain('(? ');
});

test('a CV of several pages is numbered 1/n at the bottom right', () => {
  const text = new TextDecoder('latin1').decode(cvPdf(member, cv, 'CV'));
  const count = Number(/\/Count (?<n>\d+)/u.exec(text)?.groups?.n);
  expect(text).toContain(`(1/${count}) Tj`);
  expect(text).toContain(`(${count}/${count}) Tj`);
});
