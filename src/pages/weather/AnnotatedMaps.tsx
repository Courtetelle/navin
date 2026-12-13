import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { TitleInNav } from '../../components/shared/TitleInNav.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { fmtWhen } from '../../lib/format.ts';
import type { MapDay, MapLayer, MapScale } from '../../model/analysisMaps.ts';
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

/** The title of the other map of each kind, a section of its own (H2). */
const LAYER_NAMES: Readonly<Record<MapLayer['kind'], string>> = {
  jets: 'Courants-jets',
  fronts: 'Fronts (DWD)',
};

/** What the other map shows, and why a day has none (H2, 11/12). */
const LAYER_WORDS: Readonly<
  Record<MapLayer['kind'], { what: string; none: string }>
> = {
  jets: {
    what: 'Courants-jets : vent à 250 hPa (≈ 10 400 m) en couleurs (kn), flèches au-delà de 70 kn, géopotentiel à 500 hPa (≈ 5 600 m) en traits (dam) ; ECMWF IFS',
    none: 'Pas de carte des courants-jets pour ce jour dans l’analyse.',
  },
  fronts: {
    what: 'Carte officielle du DWD, non modifiée : fronts (froids en bleu, chauds en rouge, occlusions en violet), anticyclones (H) et dépressions (T) prévus par ICON',
    none: 'Pas de carte des fronts pour ce jour : le DWD publie ses cartes prévues de +36 à +108 h après son run.',
  },
};

/**
 * The viewer « Cartes annotées » (recadrage des bulletins, lot 3c, rules H2
 * and G3): the maps of the analysis nearest the point at the four scales,
 * day by day with ◀ ▶, with their annotations by default and the button
 * that hides them, the place of the zone and the boat on each map where
 * they fall; at the scales Hémisphère and Europe, their other map, the jet
 * streams and the DWD chart with its fronts, in a section of its own under
 * the map of the analysis (H2: Corban 13/12/2026, a button that swapped the
 * maps before). Its back button goes up one layer (H3): to the layer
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
  // The DWD chart does not have the place of the analysis: NavIn puts it.
  const allMarks = useMapMarks(point, Number.POSITIVE_INFINITY);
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
          '⚠ Aucune analyse de moins de 24 h à moins de 250 km de la position : « Analyse complète » dans Prévisions › Situation pour en demander une.',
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
    const when = day ? fmtWhen(day.valid, now) : '';
    const kind = days.find((one) => one.layer)?.layer?.kind;
    const layer = day?.layer;
    const layerDay: MapDay | undefined = layer
      ? { valid: layer.valid, annot: layer.img, base: null, geo: layer.geo }
      : undefined;
    const timeOf = (t: number) => fmtWhen(t, now);
    const caption = `Analyse de ${found.place}${found.km < 5 ? '' : `, à ${Math.round(found.km)} km de la position`}. ${ANNOTATIONS[scale]}`;
    const other = kind ? (
      <section className="bl-block" data-maps-layer={kind}>
        <h2>{tr(LAYER_NAMES[kind])}</h2>
        {layer && layerDay ? (
          <AnalysisMap
            dir={dir}
            day={layerDay}
            marks={layer.kind === 'fronts' ? allMarks : marks}
            alt={`${LAYER_NAMES[layer.kind]}, ${timeOf(layer.valid)}`}
            annotated={annotated}
            onAnnotated={setAnnotated}
            missing={`⚠ Carte ${LAYER_NAMES[layer.kind]} absente de l’analyse de ${found.place} pour ${when} : « Analyse complète » dans Prévisions › Situation.`}
          >
            {tr(
              `${LAYER_WORDS[layer.kind].what}${layer.run === null ? '' : `, run de ${timeOf(layer.run)}`}, valable ${timeOf(layer.valid)}.`,
            )}
          </AnalysisMap>
        ) : (
          <p className="keep-help" data-maps-layer-none>
            {tr(LAYER_WORDS[kind].none)}
          </p>
        )}
      </section>
    ) : null;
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
            {tr(caption)}
          </AnalysisMap>
        ) : (
          <p className="bl-missing" data-maps="none">
            {tr(
              `⚠ Aucune carte ${MAP_SCALE_NAMES[scale]} dans l’analyse de ${found.place}.`,
            )}
          </p>
        )}
        {other}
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
