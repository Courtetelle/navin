import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { TitleInNav } from '../../components/shared/TitleInNav.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { utcMark } from '../../lib/clockMode.ts';
import { buzz } from '../../lib/dom.ts';
import { fmtWhen } from '../../lib/format.ts';
import type { MapScale } from '../../model/analysisMaps.ts';
import {
  MAP_SCALES,
  MAP_SCALE_NAMES,
  nearestDay,
  versionDir,
} from '../../model/analysisMaps.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { usePathTrail } from '../../shell/navbar/pathTrail.ts';

import { AnalysisMap } from './AnalysisMap.tsx';
import { KeptNote } from './KeptNote.tsx';
import { STALE_MS, useMapMarks, useMaps } from './useAnalysisMaps.ts';
import { useZoneBulletin } from './useZoneBulletin.ts';
import {
  layerTrail,
  mapsOfArg,
  openForecastAgain,
  openWhy,
  whyName,
  windOfLine,
} from './whyLink.ts';

/** What the annotations of each scale show (H2). */
const ANNOTATIONS: Readonly<Record<MapScale, string>> = {
  hemisphere:
    'Annotations : anticyclones (A), dépressions (D), thalwegs, dorsales et gouttes froides, détectés sur le run.',
  europe:
    'Annotations : anticyclones (A), dépressions (D), thalwegs, dorsales et gouttes froides, détectés sur le run.',
  region:
    'Annotations : A et D au sol, vent moyen de 18 et 25 nd, rafales de 35 nd, vent maximal.',
  zone: 'Annotations : vent maximal, vagues de 1 et 2 m en mer.',
};

/**
 * The viewer « Cartes annotées » (recadrage des bulletins, lot 3c, rules H2
 * and G3): the maps of the analysis nearest the point at the four scales,
 * day by day with ◀ ▶, with their annotations by default and the button
 * that hides them, the place of the zone and the boat on each map where
 * they fall. Its back button goes up one layer (H3): to the layer
 * « pourquoi » it was opened from, else to the bulletin.
 * @param props - The screen.
 * @param props.arg - `region`, `region:1765123200000:p0`… (scale, time and
 * line of the layer « pourquoi »).
 * @returns The screen content.
 */
export function AnnotatedMaps({ arg }: { arg: string }) {
  useSignals();
  const tr = useTr();
  const first = mapsOfArg(arg);
  const { point, read, bulletin, now } = useZoneBulletin();
  const [scale, setScale] = useState<MapScale>(first.scale);
  const [at, setAt] = useState<number>(first.t ?? now);
  const [annotated, setAnnotated] = useState(true);
  const analysis = read === 'reading' ? null : read.analysis;
  const found = analysis && now - analysis.at <= STALE_MS ? analysis : null;
  const dir = found
    ? versionDir(import.meta.env.BASE_URL, found.version.path)
    : null;
  const maps = useMaps(dir);
  const marks = useMapMarks(point, found?.km ?? Number.POSITIVE_INFINITY);
  const wind = first.line && bulletin ? windOfLine(bulletin, first.line) : null;
  const up = first.line && wind ? `◀ ${whyName(wind)}` : '◀ Prévisions';
  usePathTrail(
    layerTrail(
      first.line && wind
        ? { name: whyName(wind), line: first.line }
        : undefined,
    ),
  );
  const head = (
    <>
      <PageBack
        label={up}
        data-go={wind ? `why:${first.line}` : 'forecast'}
        onClick={() => {
          if (wind && first.line) openWhy(first.line);
          else openForecastAgain();
        }}
      >
        {tr(up)}
      </PageBack>
      <TitleInNav>
        <h1>{tr('Cartes annotées')}</h1>
      </TitleInNav>
    </>
  );
  let body;
  if (read === 'reading' || maps === 'reading') {
    body = <p className="keep-help">{tr('Lecture de l’analyse…')}</p>;
  } else if (!found) {
    body = (
      <p className="bl-missing" data-maps="none">
        {tr(
          '⚠ Aucune analyse de moins de 24 h à moins de 250 km du point : « Analyse complète » dans Prévisions › Situation pour en demander une.',
        )}
      </p>
    );
  } else if (!maps || !dir) {
    body = (
      <p className="bl-missing" data-maps="none">
        {tr(
          `⚠ L’analyse de ${found.place} n’a pas encore de cartes pour cette visionneuse : « Analyse complète » dans Prévisions › Situation.`,
        )}
      </p>
    );
  } else {
    const days = maps[scale];
    const index = nearestDay(days, at);
    const day = days[index];
    const step = (by: number) => {
      const next = days[index + by];
      if (!next) return;
      buzz();
      setAt(next.valid);
    };
    const when = day ? `${fmtWhen(day.valid, now)}${utcMark()}` : '';
    body = (
      <>
        <KeptNote near={found} now={now} />
        <div className="bl-maps-bar">
          <div className="bl-switch" role="group" aria-label={tr('Échelle')}>
            {MAP_SCALES.map((one) => (
              <Button
                key={one}
                className={one === scale ? 'btn on' : 'btn'}
                aria-pressed={one === scale}
                data-maps-scale={one}
                onClick={() => {
                  buzz();
                  setScale(one);
                }}
              >
                {tr(MAP_SCALE_NAMES[one])}
              </Button>
            ))}
          </div>
          {day ? (
            <div className="bl-maps-days">
              <Button
                className="btn"
                aria-label={tr('Jour précédent')}
                disabled={index <= 0}
                data-maps-step="-1"
                onClick={() => step(-1)}
              >
                ◀
              </Button>
              <b data-maps-day>{when}</b>
              <Button
                className="btn"
                aria-label={tr('Jour suivant')}
                disabled={index >= days.length - 1}
                data-maps-step="1"
                onClick={() => step(1)}
              >
                ▶
              </Button>
            </div>
          ) : null}
        </div>
        {day ? (
          <AnalysisMap
            dir={dir}
            day={day}
            marks={marks}
            alt={`Carte ${MAP_SCALE_NAMES[scale]} de l’analyse de ${found.place}, ${when}`}
            annotated={annotated}
            onAnnotated={setAnnotated}
            missing={`⚠ Carte ${MAP_SCALE_NAMES[scale]} absente de l’analyse de ${found.place} pour ${when} : « Analyse complète » dans Prévisions › Situation.`}
          >
            {tr(
              `Analyse de ${found.place}${found.km < 5 ? '' : `, à ${Math.round(found.km)} km du point`}. ${ANNOTATIONS[scale]} Fronts et courants-jets : « Analyse complète ».`,
            )}
          </AnalysisMap>
        ) : (
          <p className="bl-missing" data-maps="none">
            {tr(
              `⚠ Aucune carte ${MAP_SCALE_NAMES[scale]} dans l’analyse de ${found.place}.`,
            )}
          </p>
        )}
      </>
    );
  }
  return (
    <>
      {head}
      <div
        className="wx-page wx-one bl bl-maps-page"
        data-maps-scale-on={scale}
      >
        {body}
      </div>
    </>
  );
}
