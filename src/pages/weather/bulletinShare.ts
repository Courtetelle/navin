/*
 * « 📤 Partager » the bulletin (rule G5 of the bulletins, lot 7): its short
 * text, ready for WhatsApp or to be read at the VHF: the warnings with their
 * gravity in words, the light of the day, the periods, the tendency and the
 * source. The situation, the foot and the layers stay in NavIn. Shared as
 * an image or a PDF, like every « Partager » of the app.
 */

import type { ShareFormat } from '../../components/shared/shareFormat.ts';
import type { BriefingData } from '../../features/onwater/briefing.ts';
import { LIGHTS } from '../../features/onwater/briefing.ts';
import type { CardsDocument, CardsRow } from '../../features/publish/index.ts';
import { shareCards } from '../../features/publish/index.ts';
import { fmtWhen } from '../../lib/format.ts';
import type { Bulletin } from '../../model/bulletin.ts';
import { GRAVITY_WORDS } from '../../model/bulletin.ts';

/**
 * The short bulletin as a document of the layout of Paramétrages.
 * @param bulletin - The bulletin.
 * @param place - The name of its point.
 * @param data - The forecast it was written from.
 * @param now - Now, epoch ms.
 * @returns The document.
 */
export function bulletinDocument(
  bulletin: Bulletin,
  place: string,
  data: BriefingData,
  now: number,
): CardsDocument {
  const {
    official,
    avis: ours,
    moreAvis,
    today,
    profile,
    periods,
    days,
    navigation,
  } = bulletin;
  const avis: CardsRow[] = [
    ...(official ?? []).map((line): CardsRow => [
      GRAVITY_WORDS[line.gravity],
      line.text,
    ]),
    ...ours.map((line): CardsRow => [GRAVITY_WORDS[line.gravity], line.text]),
  ];
  if (ours.length === 0) avis.push(['', 'Aucun avis de NavIn.']);
  if (moreAvis > 0) {
    avis.push(['', `et ${moreAvis} de plus, moins graves.`]);
  }
  if (today) {
    avis.push([
      'GoNoGo',
      `${today.label} : ${LIGHTS[today.light].word}${today.reasons.length > 0 ? `, ${today.reasons.join(', ')}` : ''}.`,
    ]);
  }
  const read = fmtWhen(data.at, now, data.offset);
  return {
    title: `Bulletin ${place}`,
    kicker: 'Météo',
    sub: profile.title,
    sections: [
      { title: 'Avis', rows: avis },
      {
        title: 'Prévision',
        rows: periods.map((period): CardsRow => [
          `${period.span}, ${period.label}`,
          `${period.light ? `${LIGHTS[period.light].word} · ` : ''}${period.lines.join(' ')}${period.uncertain ? ` (${period.uncertain})` : ''}`,
        ]),
      },
      ...(days.length > 0
        ? [
            {
              title: 'Tendance, de 08:00 à 18:00',
              rows: days.map((day): CardsRow => [
                day.label,
                `${LIGHTS[day.light].word} · ${day.text}${day.uncertain ? ` (${day.uncertain})` : ''}`,
              ]),
            },
          ]
        : []),
      ...(navigation.length > 0
        ? [
            {
              title: 'Navigation',
              rows: navigation.map((line): CardsRow => [line.label, line.text]),
            },
          ]
        : []),
      {
        title: '',
        rows: [
          [
            'Source',
            `${data.src}, lue ${read} ; écrit par les règles de NavIn, sans IA.`,
          ],
        ],
      },
    ],
  };
}

/**
 * Share the short bulletin as an image or a PDF.
 * @param bulletin - The bulletin.
 * @param place - The name of its point.
 * @param data - The forecast it was written from.
 * @param format - Image or PDF.
 */
export function shareBulletin(
  bulletin: Bulletin,
  place: string,
  data: BriefingData,
  format: ShareFormat,
): void {
  const now = Date.now();
  const at = new Date(now).toISOString().slice(0, 16).replaceAll(/[:T]/gu, '-');
  void shareCards(
    bulletinDocument(bulletin, place, data, now),
    `bulletin-meteo-${at}`,
    format,
  );
}
