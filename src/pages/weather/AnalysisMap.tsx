import type { ReactNode } from 'react';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import type { MapDay } from '../../model/analysisMaps.ts';
import { mapPixel, northOnMap } from '../../model/analysisMaps.ts';

import type { MapMark } from './useAnalysisMaps.ts';

/** The boat seen from above, bow up: the sign of the boat on the chart. */
function BoatSign({ turn }: { turn: number }) {
  return (
    <svg
      viewBox="0 0 34 34"
      width="28"
      height="28"
      aria-hidden="true"
      style={{ transform: `rotate(${Math.round(turn)}deg)` }}
    >
      <path d="M17 1.5C23.5 9 25.5 17.5 23.5 27Q22.5 32 17 32T10.5 27C8.5 17.5 10.5 9 17 1.5Z" />
      <path className="bl-mark-sheer" d="M17 10Q25 17 19.5 27" />
    </svg>
  );
}

/**
 * A map of the analysis with NavIn's signs on it (G3): the place of the
 * zone consulted and the boat, wherever they fall in the frame; with its
 * annotations by default and the button « Annotations » that hides them.
 * @param props - The map.
 * @param props.dir - The folder of the version of the analysis.
 * @param props.day - The map of the day.
 * @param props.marks - NavIn's signs.
 * @param props.alt - What the image shows.
 * @param props.annotated - With the annotations.
 * @param props.onAnnotated - Shows or hides them.
 * @param props.missing - Said when the image cannot be read.
 * @param props.extra - Another button of the map, after « Annotations ».
 * @param props.children - The caption.
 * @returns The figure.
 */
export function AnalysisMap({
  dir,
  day,
  marks,
  alt,
  annotated,
  onAnnotated,
  missing,
  extra,
  children,
}: {
  dir: string;
  day: MapDay;
  marks: readonly MapMark[];
  alt: string;
  annotated: boolean;
  onAnnotated: (annotated: boolean) => void;
  missing: string;
  extra?: ReactNode;
  children?: ReactNode;
}) {
  const tr = useTr();
  const both = day.annot !== null && day.base !== null;
  const file = (annotated ? day.annot : day.base) ?? day.annot ?? day.base;
  const src = `${dir}${file ?? ''}`;
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) {
    return (
      <p className="bl-missing" data-map="none">
        {tr(missing)}
      </p>
    );
  }
  const { geo } = day;
  return (
    <figure className="bl-map" data-map={annotated || !both ? 'annot' : 'base'}>
      <div className="bl-map-frame">
        <img src={src} alt={tr(alt)} onError={() => setFailed(src)} />
        {geo
          ? marks.map((mark) => {
              const at = mapPixel(geo, mark.lat, mark.lon);
              if (!at) return null;
              const north = northOnMap(geo, mark.lat, mark.lon);
              return (
                <span
                  key={mark.kind}
                  className={`bl-mark bl-mark-${mark.kind}`}
                  data-map-mark={mark.kind}
                  style={{
                    left: `${((at.x / geo.w) * 100).toFixed(2)}%`,
                    top: `${((at.y / geo.h) * 100).toFixed(2)}%`,
                  }}
                >
                  {mark.kind === 'boat' ? (
                    <BoatSign turn={(mark.course ?? 0) + north} />
                  ) : (
                    <>
                      <i aria-hidden="true" />
                      <b>{mark.name}</b>
                    </>
                  )}
                </span>
              );
            })
          : null}
      </div>
      <figcaption>
        {both ? (
          <Button
            className={annotated ? 'btn on' : 'btn'}
            aria-pressed={annotated}
            data-map-annot
            onClick={() => {
              buzz();
              onAnnotated(!annotated);
            }}
          >
            {tr('Annotations')}
          </Button>
        ) : null}
        {extra}
        {children ? <small>{children}</small> : null}
      </figcaption>
    </figure>
  );
}
