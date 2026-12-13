import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { TitleInNav } from '../../components/shared/TitleInNav.tsx';
import type { ScalePoint } from '../../features/onwater/pointSea.ts';
import { pointPosition } from '../../features/onwater/pointSea.ts';
import { useTr } from '../../i18n/useTr.ts';
import { fmtWhen } from '../../lib/format.ts';
import type { NearAnalysis } from '../../model/analysis.ts';
import { nearestDay, plansFor, versionDir } from '../../model/analysisMaps.ts';
import type { Why, WhyWind } from '../../model/bulletinWhy.ts';
import { whyWind } from '../../model/bulletinWhy.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { usePathTrail } from '../../shell/navbar/pathTrail.ts';

import { AnalysisMap } from './AnalysisMap.tsx';
import { KeptNote } from './KeptNote.tsx';
import { STALE_MS, useMapMarks, useMaps } from './useAnalysisMaps.ts';
import { useZoneBulletin } from './useZoneBulletin.ts';
import {
  layerTrail,
  openForecastAgain,
  openMaps,
  openPlan,
  whyName,
  windOfLine,
} from './whyLink.ts';

/** A map further than this from the wind is of another day. */
const DAY_MS = 18 * 3_600_000;

/**
 * The regional map of the analysis for the day of the wind (H, couche 2),
 * with the place of the zone and the boat (G3), and the way to the viewer
 * « Cartes annotées » at that day (couche 3).
 * @param props - The map.
 * @param props.near - The analysis.
 * @param props.point - The point of the bulletin.
 * @param props.wind - The wind of the line.
 * @param props.line - The line, `p0`, `a1`, `d2`…
 * @param props.now - The hour of the bulletin.
 * @returns The map, or what is missing.
 */
function WhyMap({
  near,
  point,
  wind,
  line,
  now,
}: {
  near: NearAnalysis;
  point: ScalePoint;
  wind: WhyWind;
  line: string;
  now: number;
}) {
  useSignals();
  const tr = useTr();
  const dir = versionDir(import.meta.env.BASE_URL, near.version.path);
  const maps = useMaps(dir);
  const marks = useMapMarks(point, near.km);
  const [annotated, setAnnotated] = useState(true);
  if (maps === 'reading') {
    return <p className="keep-help">{tr('Lecture des cartes…')}</p>;
  }
  const days = maps?.region ?? [];
  const day = days[nearestDay(days, wind.t)];
  if (!day || Math.abs(day.valid - wind.t) > DAY_MS) {
    return (
      <p className="bl-missing" data-why-map="none">
        {tr(
          `⚠ Carte régionale de l’analyse de ${near.place} absente pour ce jour : « Analyse complète » dans Prévisions › Situation.`,
        )}
      </p>
    );
  }
  const when = fmtWhen(day.valid, now);
  return (
    <>
      <AnalysisMap
        dir={dir}
        day={day}
        marks={marks}
        alt={`Carte régionale de l’analyse de ${near.place}, pression au sol et vent, ${when}`}
        annotated={annotated}
        onAnnotated={setAnnotated}
        missing={`⚠ Carte régionale de l’analyse de ${near.place} absente pour ce jour : « Analyse complète » dans Prévisions › Situation.`}
      >
        {tr(
          `Analyse de ${near.place}, ${when}, la carte la plus proche du vent.`,
        )}
      </AnalysisMap>
      <button
        type="button"
        className="bl-why bl-line"
        data-why-maps
        onClick={() => openMaps('region', { t: wind.t, line })}
      >
        {tr('Cartes annotées : toutes les échelles, jour par jour')}
        <span className="bl-why-go" aria-hidden="true">
          {' ›'}
        </span>
      </button>
    </>
  );
}

/**
 * The way to the plan and the section of the regional winds of the line
 * (couche 3, H4): of each regional wind whose sector holds the line's
 * direction, the plan of the analysis nearest its time; when the line names
 * a regional wind without a plan that day, why.
 * @param props - The links.
 * @param props.near - The analysis.
 * @param props.wind - The wind of the line.
 * @param props.line - The line, `p0`, `a1`, `d2`…
 * @param props.now - The hour of the bulletin.
 * @returns The section, or nothing.
 */
function WhyPlans({
  near,
  wind,
  line,
  now,
}: {
  near: NearAnalysis;
  wind: WhyWind;
  line: string;
  now: number;
}) {
  useSignals();
  const tr = useTr();
  const maps = useMaps(versionDir(import.meta.env.BASE_URL, near.version.path));
  if (!maps || maps === 'reading') return null;
  const { plans, quiet } = plansFor(maps, wind);
  if (plans.length === 0 && !quiet?.none) return null;
  return (
    <section className="bl-block" data-why="plans">
      <h2>{tr('Plan et coupe')}</h2>
      {plans.map((plan) => (
        <button
          key={plan.id}
          type="button"
          className="bl-why bl-line"
          data-why-plan={plan.id}
          onClick={() => openPlan(plan.id, plan.valid, line)}
        >
          {tr(`${plan.name} : plan et coupe`)}
          <span className="bl-why-go" aria-hidden="true">
            {' ›'}
          </span>
          <small className="bl-plan-when">
            {tr(`${plan.title}, ${fmtWhen(plan.valid, now)}`)}
          </small>
        </button>
      ))}
      {quiet?.none ? (
        <p className="keep-help" data-why="no-plan">
          {tr(quiet.none)}
        </p>
      ) : null}
    </section>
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
 * the region, and the regional map of the analysis for that day, with the
 * way to the viewer « Cartes annotées ». Written by rules, without AI (H7).
 * @param props - The layer.
 * @param props.line - The line of the bulletin, `p0`, `a1`, `d2`…
 * @returns The screen content.
 */
export function BulletinWhy({ line }: { line: string }) {
  useSignals();
  const tr = useTr();
  const { point, read, data, bulletin, now } = useZoneBulletin();
  const wind = bulletin ? windOfLine(bulletin, line) : null;
  usePathTrail(layerTrail());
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
    position: pointPosition(point),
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
        {near ? <KeptNote near={near} now={now} /> : null}
        <WhyLines why={why} />
        {near ? (
          <WhyPlans near={near} wind={wind} line={line} now={now} />
        ) : null}
        {near ? (
          <section className="bl-block" data-why="map">
            <h2>{tr('Carte de la région')}</h2>
            <WhyMap
              near={near}
              point={point}
              wind={wind}
              line={line}
              now={now}
            />
          </section>
        ) : null}
      </div>
    </>
  );
}
