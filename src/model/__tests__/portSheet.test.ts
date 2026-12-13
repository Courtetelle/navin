import { describe, expect, it } from 'vitest';

import {
  BASIN_STATUS,
  linePieces,
  parsePortSheet,
  portPlace,
  portRequest,
  positionOf,
  positionText,
  sheetPartsOf,
  sourceLinks,
} from '../portSheet.ts';

const ANSWER = `FICHE NAVIN 1
Nom : St Peter Port
Lieu : Guernesey, îles Anglo-Normandes
Position : 49.45521, -2.52750 [1]
Canal VHF de la marina : 80 [2]
Où accoster :
Victoria Marina si le seuil le permet, sinon pontons Swan [1]
Bassins et zones :
- VISITEURS · Victoria Marina : 12,8 m au plus [1]
- ATTENTE · Pontons d’attente : hors de l’eau à basse mer [2]
Sources :
[1] Noonsite — https://www.noonsite.com/place/guernsey — mise à jour : 2025
[2] Bloc Marine — https://www.figaronautisme.com/st-peter-port. — sans date
À vérifier :
- tirant d’eau de Victoria : 1,8 m [1] ou 2,1 m
FIN FICHE NAVIN
Une phrase de l'IA après le bloc.`;

describe('the sheet an AI answers', () => {
  it('reads every label and the lines under it', () => {
    const sheet = parsePortSheet(ANSWER);

    expect(sheet?.name).toBe('St Peter Port');
    expect(sheet?.fields.lieu).toBe('Guernesey, îles Anglo-Normandes');
    expect(sheet?.fields.vhfMarina).toBe('80 [2]');
    // The position is rounded to 4 decimals and keeps its source.
    expect(sheet?.fields.position).toBe('49.4552, -2.5275 [1]');
    expect(sheet?.fields.bassins?.split('\n')).toStrictEqual([
      '- VISITEURS · Victoria Marina : 12,8 m au plus [1]',
      '- ATTENTE · Pontons d’attente : hors de l’eau à basse mer [2]',
    ]);
    expect(sheet?.fields.verifier).toBe(
      '- tirant d’eau de Victoria : 1,8 m [1] ou 2,1 m',
    );
    // Nothing after the last line, and never the name in the fields.
    expect(JSON.stringify(sheet?.fields)).not.toContain('après le bloc');
    expect(sheet?.fields.nom).toBeUndefined();
  });

  it('reads it in a code block, in markdown, with other bullets (Gemini, ChatGPT)', () => {
    const marked = `Voici la fiche :\n\`\`\`text\n${ANSWER.replace(
      'Bassins et zones :',
      '**Bassins et zones :**',
    )
      .replace('- VISITEURS', '• VISITEURS')
      .replace('Lieu :', '## Lieu :')}\n\`\`\``;
    const sheet = parsePortSheet(marked);

    expect(sheet?.fields.lieu).toBe('Guernesey, îles Anglo-Normandes');
    expect(sheet?.fields.bassins?.split('\n', 1)[0]).toBe(
      '- VISITEURS · Victoria Marina : 12,8 m au plus [1]',
    );
  });

  it('takes a block without its first and last lines when three labels are there', () => {
    const sheet = parsePortSheet(
      'Nom : Binic\nLieu : Côtes-d’Armor, France\nTarifs :\n- 35 € (2026) [1]\nSources :\n[1] Port — https://example.org',
    );

    expect(sheet?.name).toBe('Binic');
    expect(sheet?.fields.tarifs).toBe('- 35 € (2026) [1]');
  });

  it('refuses what is not a sheet', () => {
    expect(parsePortSheet('Bonjour, je ne peux pas chercher sur le web.')).toBe(
      null,
    );
    expect(parsePortSheet('Lieu : France\nTarifs : 30 €')).toBe(null);
    expect(parsePortSheet('FICHE NAVIN 1\nNom : X\nFIN FICHE NAVIN')).toBe(
      null,
    );
  });
});

describe('the pieces of a sheet', () => {
  it('reads a position and writes it as the sailor reads it', () => {
    expect(positionOf('49.4552, -2.5275 [1]')).toStrictEqual({
      lat: 49.4552,
      lon: -2.5275,
    });
    expect(positionOf('48,6465 ; -2,8184')).toStrictEqual({
      lat: 48.6465,
      lon: -2.8184,
    });
    expect(positionOf('au fond du port')).toBe(null);
    expect(positionText('49.4552, -2.5275 [1]')).toMatch(/N .*W$/u);
  });

  it('finds the address of each source and cuts the lines in pieces', () => {
    const links = sourceLinks(
      '[1] Noonsite — https://www.noonsite.com/place/guernsey — 2025\n[2] Bloc Marine — https://www.figaronautisme.com/st-peter-port. — sans date\nsans numéro https://x.org',
    );

    expect([...links]).toStrictEqual([
      [1, 'https://www.noonsite.com/place/guernsey'],
      [2, 'https://www.figaronautisme.com/st-peter-port'],
    ]);
    expect(linePieces('Voir https://a.org/b. puis [2] fin')).toStrictEqual([
      { kind: 'text', text: 'Voir ' },
      { kind: 'url', text: 'https://a.org/b' },
      { kind: 'text', text: '. puis ' },
      { kind: 'cite', n: 2 },
      { kind: 'text', text: ' fin' },
    ]);
    expect(BASIN_STATUS.exec('SUR RÉSERVATION · Albert Marina')?.[1]).toBe(
      'SUR RÉSERVATION',
    );
  });
});

describe('the request of a sheet', () => {
  it('gives the boat, the departure of the cruise and the rules', () => {
    const text = portRequest({
      name: 'St Peter Port',
      lake: false,
      near: { lat: 49.4552, lon: -2.5275 },
      boat: { length: 13.7, draft: 2.2 },
      from: 'Saint-Quay-Portrieux',
      date: '11.12.26',
    });

    expect(text).toContain('Port : St Peter Port, vers 49.455, -2.527');
    expect(text).toContain('de 13,70 m, tirant d’eau 2,20 m');
    expect(text).toContain('Croisière partie de Saint-Quay-Portrieux');
    expect(text).toContain('(Méditerranée), n’écris rien sur la marée');
    expect(text).toContain('Formalités :');
    expect(text).toContain('Canal VHF de la marina :');
    expect(text).not.toContain('Garde-port');
    expect(text.split('\n', 1)[0]).toBe(
      'Tu prépares la fiche d’escale d’un port pour l’application de navigation NavIn.',
    );
    expect(text.trimEnd().endsWith('FIN FICHE NAVIN')).toBe(true);
    // Never the name of the boat nor the crew: only what the ask gives.
    expect(text).not.toMatch(/équipage|skipper/iu);
  });

  it('asks a lake port without tide, VHF nor formalities', () => {
    const text = portRequest({ name: 'Morges', lake: true, date: '11.12.26' });

    expect(text).toContain('C’est un lac : rien sur la marée.');
    expect(text).toContain('Garde-port :');
    expect(text).not.toContain('Formalités :');
    expect(text).not.toContain('Canal VHF de la marina');
    expect(text.split('\n', 1)[0]).toBe(
      'Tu prépares la fiche d’escale d’un port de lac pour l’application de navigation NavIn.',
    );
    expect(sheetPartsOf(true).some((part) => part.key === 'vhf')).toBe(false);
  });

  it('reads back the block it asks for', () => {
    const text = portRequest({ name: 'Binic', lake: false, date: '11.12.26' });
    const block = text.slice(text.indexOf('FICHE NAVIN 1'));

    // The template alone is not a sheet: only its labels, no value… but
    // every label it writes is one NavIn knows.
    const filled = block.replaceAll(/ : .*$/gmu, ' : x [1]');
    const sheet = parsePortSheet(filled);

    expect(Object.keys(sheet?.fields ?? {}).toSorted()).toStrictEqual(
      sheetPartsOf(false)
        .map((part) => part.key)
        .toSorted(),
    );
  });
});

describe('portPlace', () => {
  it('gives the place, the region and the country of a label (Corban, 13/12)', () => {
    expect(portPlace('Binic', 'Bretagne Nord, France')).toBe(
      'Bretagne Nord · France',
    );
    expect(
      portPlace('Porquerolles', 'îles d’Hyères, Côte varoise, France'),
    ).toBe('îles d’Hyères · Côte varoise · France');
  });
  it('leaves out a place the name already says', () => {
    expect(portPlace('Bréhat', 'île de Bréhat, Bretagne Nord, France')).toBe(
      'Bretagne Nord · France',
    );
    expect(portPlace('Port', undefined)).toBe('');
  });
});
