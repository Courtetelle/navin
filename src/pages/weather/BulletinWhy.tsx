import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { TitleInNav } from '../../components/shared/TitleInNav.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { VERSIONS_DIR } from '../../model/analysis.ts';
import type { Why, WhyWind } from '../../model/bulletinWhy.ts';
import { whyWind } from '../../model/bulletinWhy.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';

import { useZoneBulletin } from './useZoneBulletin.ts';
import { openForecastAgain, whyName, windOfLine } from './whyLink.ts';

/** The centres of an analysis older than this are not read any more. */
const STALE_MS = 24 * 3_600_000;

/**
 * The regional map of the analysis for the day of a wind: the version's
 * `fig/reg_AAAAMMJJ15_annot.webp` (15 h, Paris), annotated or not.
 * @param path - The page of the version, relative to `analyse/v/`.
 * @param t - The time of the wind, epoch ms.
 * @param annotated - With its annotations.
 * @returns The address of the image.
 */
function regionalMap(path: string, t: number, annotated: boolean): string {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(new Date(t))
    .replaceAll('-', '');
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  return `${import.meta.env.BASE_URL}${VERSIONS_DIR}${dir}fig/reg_${day}15_${annotated ? 'annot' : 'base'}.webp`;
}

/**
 * The regional map of the day, with its annotations by default and a
 * button that hides them (G3).
 * @param props - The map.
 * @param props.path - The page of the version of the analysis.
 * @param props.place - The zone of the analysis.
 * @param props.wind - The wind of the line.
 * @returns The map, or what is missing.
 */
function RegionalMap({
  path,
  place,
  wind,
}: {
  path: string;
  place: string;
  wind: WhyWind;
}) {
  const tr = useTr();
  const [annotated, setAnnotated] = useState(true);
  const [missing, setMissing] = useState(false);
  if (missing) {
    return (
      <p className="bl-missing" data-why-map="none">
        {tr(
          `⚠ Carte régionale de l’analyse de ${place} absente pour ce jour : « Analyse complète » dans Prévisions › Situation.`,
        )}
      </p>
    );
  }
  return (
    <figure className="bl-why-map" data-why-map={annotated ? 'annot' : 'base'}>
      <img
        src={regionalMap(path, wind.t, annotated)}
        alt={tr(
          `Carte régionale de l’analyse de ${place}, pression au sol et vent${annotated ? ', annotée' : ''}`,
        )}
        loading="lazy"
        onError={() => setMissing(true)}
      />
      <figcaption>
        <Button
          className={annotated ? 'btn on' : 'btn'}
          aria-pressed={annotated}
          data-why-annot
          onClick={() => {
            buzz();
            setAnnotated(!annotated);
          }}
        >
          {tr('Annotations')}
        </Button>
        <small>
          {tr(
            `Analyse de ${place}, 15 h (heure de Paris) du jour du vent ; le lieu de la zone est marqué.`,
          )}
        </small>
      </figcaption>
    </figure>
  );
}

/**
 * The content of the layer, once written.
 * @param props - The layer.
 * @param props.why - It.
 * @returns The lines.
 */
function WhyLines({ why }: { why: Why }) {
  const tr = useTr();
  return (
    <>
      <p className="bl-why-title" data-why="title">
        <b>{tr(why.title)}</b>
      </p>
      <section className="bl-block" data-why="centres">
        <h2>{tr('Ce qui fait ce vent')}</h2>
        <ul className="bl-lines">
          {why.high ? <li data-why="high">{tr(why.high)}</li> : null}
          {why.low ? <li data-why="low">{tr(why.low)}</li> : null}
          {why.gap ? <li data-why="gap">{tr(why.gap)}</li> : null}
          {why.region.map((line) => (
            <li key={line} data-why="region">
              {tr(line)}
            </li>
          ))}
        </ul>
        <p className="keep-help">{tr(why.rule)}</p>
        {why.notes.map((line) => (
          <p key={line} className="bl-foot-line" data-why="note">
            {tr(line)}
          </p>
        ))}
      </section>
    </>
  );
}

/**
 * The layer « pourquoi » of a line of wind (recadrage des bulletins, lot 3,
 * rule H): the high and the low that make the wind, placed by known places
 * and from the point, the gap of pressure between them, the gradients of
 * the region, and the regional map of the analysis for that day. Written by
 * rules, without AI (H7).
 * @param props - The layer.
 * @param props.line - The line of the bulletin, `p0`, `a1`, `d2`…
 * @returns The screen content.
 */
export function BulletinWhy({ line }: { line: string }) {
  useSignals();
  const tr = useTr();
  const { point, read, data, bulletin, now } = useZoneBulletin();
  const wind = bulletin ? windOfLine(bulletin, line) : null;
  const head = (
    <>
      <PageBack
        label="◀ Prévisions"
        data-go="forecast"
        onClick={openForecastAgain}
      >
        {tr('◀ Prévisions')}
      </PageBack>
      <TitleInNav>
        <h1>{tr(wind ? whyName(wind) : 'Pourquoi')}</h1>
      </TitleInNav>
    </>
  );
  if (read === 'reading') {
    return (
      <>
        {head}
        <div className="wx-page wx-one bl">
          <p className="keep-help">{tr('Lecture de la prévision…')}</p>
        </div>
      </>
    );
  }
  if (!bulletin || !data || !wind) {
    return (
      <>
        {head}
        <div className="wx-page wx-one bl">
          <p className="bl-missing" data-why="gone">
            {tr(
              '⚠ Cette ligne n’est plus dans le bulletin (nouvelle prévision) : revenez à Prévisions.',
            )}
          </p>
        </div>
      </>
    );
  }
  const near =
    read.analysis && now - read.analysis.at <= STALE_MS ? read.analysis : null;
  const large = near?.version.situation ?? null;
  const why = whyWind({
    wind,
    lat: point.lat,
    lon: point.lon,
    centres: large?.centres ?? [],
    valid: large?.valid ?? null,
    place: near && large ? near.place : null,
    region: bulletin.situation
      .filter((one) => one.scale === 'region')
      .map((one) => one.text),
    now,
    offset: data.offset,
  });
  return (
    <>
      {head}
      <div className="wx-page wx-one bl bl-why-page" data-why-line={line}>
        <WhyLines why={why} />
        {near ? (
          <section className="bl-block" data-why="map">
            <h2>{tr('Carte de la région')}</h2>
            <RegionalMap
              path={near.version.path}
              place={near.place}
              wind={wind}
            />
          </section>
        ) : null}
      </div>
    </>
  );
}
