import { useSignals } from '@preact/signals-react/runtime';
import { useEffect, useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { PageLink } from '../../components/shared/PageLink.tsx';
import { SiteLink } from '../../components/shared/SiteLink.tsx';
import type { BriefingData } from '../../features/onwater/briefing.ts';
import {
  LIGHTS,
  hoursOf,
  keptMeasure,
  keptPackets,
  readBriefing,
} from '../../features/onwater/briefing.ts';
import type { Measured } from '../../features/onwater/bulletinFoot.ts';
import {
  MEASURED_KM,
  modelOfSource,
  readMeasured,
  readModelRun,
} from '../../features/onwater/bulletinFoot.ts';
import {
  BOAT_WHY,
  boatName,
  boatSettings,
  forecastBoat,
  limitsOf,
  plannedCourse,
} from '../../features/onwater/forecastBoat.ts';
import {
  lakeWarnState,
  readLakeWarnings,
} from '../../features/onwater/lakeWarnWatch.ts';
import type { LakeWarning } from '../../features/onwater/lakeWarnings.ts';
import { lakeSpot, warningsNear } from '../../features/onwater/lakeWarnings.ts';
import type { ScalePoint } from '../../features/onwater/pointSea.ts';
import { scalePoint } from '../../features/onwater/pointSea.ts';
import { farFromShore, shoreGrid } from '../../features/onwater/shoreFar.ts';
import { windConfig } from '../../features/onwater/windWatch.ts';
import { readGradient } from '../../features/onwater/zoneGradient.ts';
import { useTr } from '../../i18n/useTr.ts';
import { showsUtc } from '../../lib/clockMode.ts';
import { buzz } from '../../lib/dom.ts';
import { distKm } from '../../lib/geo.ts';
import type { NearAnalysis } from '../../model/analysis.ts';
import { analysisNear, readIndex } from '../../model/analysis.ts';
import type {
  Bulletin as BulletinText,
  Gravity,
} from '../../model/bulletin.ts';
import { buildBulletin } from '../../model/bulletin.ts';
import type { ModelRun } from '../../model/bulletinFoot.ts';
import { measuredLine, runLine } from '../../model/bulletinFoot.ts';
import type { BulletinProfile } from '../../model/bulletinProfiles.ts';
import { FRISE_LABELS, PROFILES } from '../../model/bulletinProfiles.ts';
import { inInland } from '../../model/contacts.ts';
import { fetchOf } from '../../model/fetchWaves.ts';
import type { Gradient, Scale } from '../../model/zoneBulletin.ts';
import { onLeman, zoneKindOf } from '../../model/zoneBulletin.ts';
import { go } from '../../shell/router.ts';
import { store } from '../../storage/store.ts';

import { AnalysisLinks } from './AnalysisLinks.tsx';

/** What was read for the bulletin. */
interface Read {
  data: BriefingData | null;
  /** Read now; false: the packet kept on the device. */
  live: boolean;
  gradient: Gradient | null;
  fetchKm: ((from: number) => number | null) | null;
  /** The newest analysis near the point (large scales), or null. */
  analysis: NearAnalysis | null;
}

/** The names of the scales of the Situation block (A4). */
const SCALES: ReadonlyArray<[Scale, string]> = [
  ['hemisphere', 'Hémisphère'],
  ['europe', 'Europe'],
  ['region', 'Région'],
  ['zone', 'Zone'],
];

/** Text or frieze, kept on the device. */
type View = 'texte' | 'frise';
const VIEW_KEY = 'navin.bulletinView';

/** The sign of a gravity: the lights of the go / no-go, yellow for attention. */
const SIGN: Readonly<Record<Gravity, string>> = {
  attention: '🟡',
  prudence: LIGHTS.prudence.sign,
  nogo: LIGHTS.nogo.sign,
};

const KIND_TEXT: Readonly<Record<ScalePoint['kind'], string>> = {
  'zone-sea': 'lieu de la zone mer choisie dans Paramétrages',
  'zone-lake': 'lieu de la zone lac choisie dans Paramétrages',
  gps: 'position GPS',
  map: 'lieu de la carte',
  cross: 'point de la croix',
};

/**
 * The lit and coming warnings of MeteoSwiss on the lake of the point.
 * @param warnings - All warnings read.
 * @param point - The point.
 * @returns Those of its lake.
 */
function lakeAlertsAt(
  warnings: readonly LakeWarning[],
  point: ScalePoint,
): LakeWarning[] {
  if (onLeman(point)) return warningsNear(warnings, point);
  return warnings.filter((warning) => {
    const spot = lakeSpot(warning.name);
    return (
      spot != null && distKm(spot.lat, spot.lon, point.lat, point.lon) < 25
    );
  });
}

function openGoNoGo() {
  buzz();
  go('weather', 'gonogo');
}

/**
 * Read the forecast of the point (the same as the go / no-go, kept 30
 * minutes), the pressures of the regional winds and, on a lake, the shores
 * for the chop; offline, the packet kept on the device.
 * @param point - The point.
 * @param lake - On a lake.
 * @returns What was read, or 'reading'.
 */
function useRead(point: ScalePoint, lake: boolean): Read | 'reading' {
  const kind = zoneKindOf(point, lake);
  const [read, setRead] = useState<Read | 'reading'>('reading');
  useEffect(() => {
    let closed = false;
    if (kind === 'lac' && lakeWarnState.peek().at === 0) {
      void readLakeWarnings();
    }
    void Promise.all([
      readBriefing(point, lake).catch(() => null),
      readGradient(kind),
      lake ? shoreGrid().catch(() => null) : Promise.resolve(null),
      readIndex(import.meta.env.BASE_URL),
    ]).then(([data, gradient, grid, index]) => {
      if (closed) return;
      const analysis = index ? analysisNear(index, point.lat, point.lon) : null;
      const fetchKm = grid
        ? (from: number) =>
            fetchOf(
              (lat, lon) => farFromShore(grid, lat, lon),
              point.lat,
              point.lon,
              from,
            )?.km ?? null
        : null;
      if (data) {
        setRead({ data, live: true, gradient, fetchKm, analysis });
        return;
      }
      const kept = keptPackets();
      const packet = kept.full ?? kept.light;
      const near =
        packet && distKm(packet.lat, packet.lon, point.lat, point.lon) < 30
          ? packet
          : null;
      setRead({ data: near, live: false, gradient, fetchKm, analysis });
    });
    return () => {
      closed = true;
    };
  }, [point, lake, kind]);
  return read;
}

/**
 * The forecast of the zone (recadrage des bulletins, lot 1): one bulletin in
 * four fixed blocks, Avis, Prévision, Situation, Fiabilité et sources (lot
 * 3: the scales of the situation and the foot), for the place of
 * the zone chosen in Paramétrages (sea or lake), else the GPS. Written by
 * the rules of NavIn, without AI, with the thresholds of the boat of rule B5.
 * @returns The screen content.
 */
export function Bulletin() {
  useSignals();
  const tr = useTr();
  const [point] = useState<ScalePoint>(() => scalePoint(null));
  const lake = point.kind === 'zone-lake' || inInland(point);
  const kind = zoneKindOf(point, lake);
  const read = useRead(point, lake);
  // The hour of the bulletin: when the screen opened.
  const [now] = useState(() => Date.now());
  const [view, setView] = useState<View>(() =>
    store.get<View>(VIEW_KEY, 'texte') === 'frise' ? 'frise' : 'texte',
  );
  // The boats and the cruise are read through signals: a change redraws.
  const { boat, why } = forecastBoat(point, kind);
  const { warnings, trouble } = lakeWarnState.value;
  const data = read === 'reading' ? null : read.data;
  const bulletin: BulletinText | null = data
    ? buildBulletin({
        kind,
        lat: point.lat,
        lon: point.lon,
        data,
        hours: hoursOf(data, keptMeasure()),
        limits: limitsOf(boat, boatSettings(boat), kind),
        course: plannedCourse(),
        now,
        gradient: read === 'reading' ? null : read.gradient,
        lakeAlerts: trouble ? null : lakeAlertsAt(warnings, point),
        fetchKm: read === 'reading' ? null : read.fetchKm,
        analysis: read === 'reading' ? null : read.analysis,
      })
    : null;
  const choose = (next: View) => {
    buzz();
    store.set(VIEW_KEY, next);
    setView(next);
  };
  const profile = bulletin?.profile ?? PROFILES[kind];
  return (
    <div className="wx-page wx-one bl" data-bl-kind={kind}>
      <p className="bl-point" data-bl-point={point.kind}>
        <b>{tr(`📍 ${point.name}`)}</b>
        <small>{tr(KIND_TEXT[point.kind])}</small>
      </p>
      {read === 'reading' ? (
        <p className="keep-help">{tr('Lecture de la prévision…')}</p>
      ) : null}
      {read !== 'reading' && data && !read.live ? (
        <p className="bl-missing" data-bl-offline>
          {tr(
            '⚠ Hors réseau : bulletin écrit depuis le paquet gardé sur l’appareil.',
          )}
        </p>
      ) : null}
      {bulletin?.old ? (
        <p className="bl-missing" data-bl-old>
          {tr(
            '⚠ Prévision de plus de 6 h : ancienne, à relire dès que le réseau revient.',
          )}
        </p>
      ) : null}
      <AvisBlock
        bulletin={bulletin}
        profile={profile}
        none={read !== 'reading' && !bulletin}
      />
      {bulletin ? (
        <section className="bl-block" data-bl="prevision">
          <div className="bl-title-row">
            <h2>{tr('Prévision')}</h2>
            <div className="bl-switch" role="group" aria-label={tr('Vue')}>
              <Button
                className={view === 'texte' ? 'btn on' : 'btn'}
                aria-pressed={view === 'texte'}
                data-bl-view="texte"
                onClick={() => choose('texte')}
              >
                {tr('Texte')}
              </Button>
              <Button
                className={view === 'frise' ? 'btn on' : 'btn'}
                aria-pressed={view === 'frise'}
                data-bl-view="frise"
                onClick={() => choose('frise')}
              >
                {tr('Frise')}
              </Button>
            </div>
          </div>
          {view === 'texte' ? (
            <Periods bulletin={bulletin} />
          ) : (
            <Frise bulletin={bulletin} />
          )}
          {bulletin.days.length > 0 ? (
            <>
              <h3>{tr('Tendance, de 08:00 à 18:00')}</h3>
              <ul className="bl-days" data-bl="days">
                {bulletin.days.map((day) => (
                  <li key={day.date} data-bl-light={day.light}>
                    <span className="bl-sign" aria-hidden="true">
                      {LIGHTS[day.light].sign}
                    </span>
                    <span>
                      <b>{tr(day.label)}</b> {tr(day.text)}
                      {day.uncertain ? (
                        <em className="bl-uncertain" data-bl-uncertain>
                          {tr(` · ${day.uncertain}`)}
                        </em>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}
      <section className="bl-block" data-bl="situation">
        <h2>{tr('Situation')}</h2>
        {bulletin && bulletin.situation.length > 0 ? (
          <ul className="bl-lines bl-scales">
            {SCALES.map(([scale, name]) => {
              const lines = bulletin.situation.filter(
                (line) => line.scale === scale,
              );
              return lines.length > 0 ? (
                <li key={scale} data-bl-scale={scale}>
                  <b>{tr(name)}</b>{' '}
                  {lines.map((line) => tr(line.text)).join(' ')}
                </li>
              ) : null;
            })}
          </ul>
        ) : null}
        {bulletin?.analysisNote ? (
          <p className="keep-help" data-bl-analysis>
            {tr(bulletin.analysisNote)}
          </p>
        ) : null}
        <details className="bl-more" data-bl="analysis">
          <summary>
            {tr('🗺 Analyse complète, de l’hémisphère à la zone')}
          </summary>
          <AnalysisLinks nested />
        </details>
      </section>
      <section className="bl-block" data-bl="pied">
        <h2>{tr('Fiabilité et sources')}</h2>
        {bulletin?.agreement ? (
          <p className="bl-foot-line" data-bl-agreement>
            {tr(bulletin.agreement)}
          </p>
        ) : null}
        {data ? <FootReads point={point} lake={lake} data={data} /> : null}
        <p className="bl-boat" data-bl-boat={why}>
          <b>{tr(`⛵ Seuils : ${boatName(boat)}`)}</b>
          <small>{tr(BOAT_WHY[why])}</small>
        </p>
        {data ? (
          <p className="keep-help" data-bl-source>
            {tr(
              `PRÉVISION, pas une mesure : ${data.src}, écrite par les règles de NavIn, sans IA. Heures ${showsUtc() ? 'en UTC' : 'locales du lieu'}. Unités : vent en nœuds (nd) et force Beaufort${profile.kmh ? ', rafales aussi en km/h' : ''}, ${kind === 'lac' ? 'clapot en centimètres' : 'mer et houle en mètres, périodes en secondes'}${kind === 'manche' ? ', courant en nœuds' : ''}, pluie en millimètres.`,
            )}
          </p>
        ) : null}
        {bulletin?.missing.map((line) => (
          <p key={line} className="bl-missing" data-bl-missing>
            {tr(`⚠ ${line}`)}
          </p>
        ))}
        <div className="bl-links">
          {profile.links.map((id) => (
            <SiteLink key={id} id={id} />
          ))}
        </div>
        <div className="page-links">
          <PageLink
            view="beaufort"
            icon="🌬🌊"
            label="Beaufort et Douglas"
            sub="le vent et la mer lus ensemble, avec l’outil de lecture combinée"
          />
        </div>
      </section>
    </div>
  );
}

/**
 * The foot read over the network (A7): forecast against measured at the
 * nearest station on the water, and the hour of the run of the model.
 * @param props - The foot.
 * @param props.point - The point of the bulletin.
 * @param props.lake - On a lake.
 * @param props.data - The forecast.
 * @returns The lines.
 */
function FootReads({
  point,
  lake,
  data,
}: {
  point: ScalePoint;
  lake: boolean;
  data: BriefingData;
}) {
  const tr = useTr();
  const [measured, setMeasured] = useState<Measured | null | 'reading'>(
    'reading',
  );
  const [run, setRun] = useState<ModelRun | null | 'reading'>('reading');
  const [now] = useState(() => Date.now());
  useEffect(() => {
    let closed = false;
    void readMeasured(point, lake, windConfig().mfKey, now).then((found) => {
      if (!closed) setMeasured(found);
    });
    void readModelRun(modelOfSource(data.src), now).then((found) => {
      if (!closed) setRun(found);
    });
    return () => {
      closed = true;
    };
  }, [point, lake, data.src, now]);
  return (
    <>
      <p className="bl-foot-line" data-bl-measured>
        {tr(
          measured === 'reading'
            ? 'Prévu contre mesuré : lecture des stations…'
            : measured
              ? measuredLine(measured.station, measured.points, data, now)
              : `Prévu contre mesuré : aucune station sur l’eau à moins de ${MEASURED_KM} km, comparaison impossible.`,
        )}
      </p>
      {run === 'reading' ? null : (
        <p className="bl-foot-line" data-bl-run>
          {tr(runLine(data.src, run, data.at, now, data.offset))}
        </p>
      )}
    </>
  );
}

/**
 * Block 1: at its head, what is official (B6, E3): the lights of MeteoSwiss
 * read on the lakes, the BMS in force and the vigilance one tap away at
 * sea, the warnings of MeteoSwiss on the lakes; then our warnings by
 * gravity then delay, and the light of the day for the boat (touched, the
 * go / no-go). Without a forecast, it says so and the official links stay.
 * @param props - The block.
 * @param props.bulletin - The bulletin, or null (none to write).
 * @param props.profile - The profile of the water.
 * @param props.none - No forecast could be read.
 * @returns The block.
 */
function AvisBlock({
  bulletin,
  profile,
  none,
}: {
  bulletin: BulletinText | null;
  profile: BulletinProfile;
  none: boolean;
}) {
  const tr = useTr();
  const today = bulletin?.today;
  const official = bulletin?.official ?? [];
  const avis = bulletin?.avis ?? [];
  const moreAvis = bulletin?.moreAvis ?? 0;
  return (
    <section className="bl-block" data-bl="avis">
      <h2>{tr('Avis')}</h2>
      {none ? (
        <p className="bl-missing" data-bl-none>
          {tr(
            '⚠ Prévision indisponible (pas de réseau, ou Open-Meteo en pause après trop de demandes) et aucun paquet gardé pour ce lieu : ouvrez le bulletin officiel.',
          )}
        </p>
      ) : null}
      {official.length > 0 ? (
        <ul className="bl-avis" data-bl="official">
          {official.map((line) => (
            <li key={line.text} data-bl-gravity={line.gravity}>
              <span className="bl-sign" aria-hidden="true">
                {SIGN[line.gravity]}
              </span>
              <span>{tr(line.text)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="bl-links" data-bl="head">
        {profile.head.map((id) => (
          <SiteLink key={id} id={id} />
        ))}
      </div>
      {bulletin && avis.length === 0 ? (
        <p className="bl-none" data-bl="none">
          {tr('Aucun avis')}
        </p>
      ) : null}
      {avis.length > 0 ? (
        <ul className="bl-avis" data-bl="list">
          {avis.map((line) => (
            <li key={line.theme} data-bl-gravity={line.gravity}>
              <span className="bl-sign" aria-hidden="true">
                {SIGN[line.gravity]}
              </span>
              <span>{tr(line.text)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {moreAvis > 0 ? (
        <p className="keep-help">
          {tr(
            `${moreAvis} autre${moreAvis > 1 ? 's' : ''} seuil${moreAvis > 1 ? 's' : ''} passé${moreAvis > 1 ? 's' : ''} : voir le GoNoGo.`,
          )}
        </p>
      ) : null}
      <div className="page-links">
        <Button
          type="button"
          className="btn page-link"
          data-page-link="gonogo"
          onClick={openGoNoGo}
        >
          <span className="page-link-ico" aria-hidden="true">
            🚦
          </span>
          <span className="page-link-txt">
            <b>{tr('GoNoGo')}</b>
            <small>
              {tr(
                today
                  ? `${today.label} : ${LIGHTS[today.light].sign} ${LIGHTS[today.light].word}${today.reasons.length > 0 ? ` · ${today.reasons.join(', ')}` : ''}`
                  : 'les feux des jours suivants, pour le bateau',
              )}
            </small>
          </span>
          <span className="page-link-go" aria-hidden="true">
            ›
          </span>
        </Button>
      </div>
    </section>
  );
}

/**
 * The periods of the text, each unrolled in steps of 2 h when touched.
 * @param props - The bulletin.
 * @param props.bulletin - It.
 * @returns The periods.
 */
function Periods({ bulletin }: { bulletin: BulletinText }) {
  const tr = useTr();
  return (
    <div className="bl-periods" data-bl="texte">
      {bulletin.periods.map((period) => (
        <details
          key={period.span}
          className="bl-period"
          data-bl-period={period.span}
        >
          <summary>
            <b className="bl-span">{tr(`${period.span} · ${period.label}`)}</b>
            {period.lines.map((line) => (
              <span key={line} className="bl-line">
                {tr(line)}
              </span>
            ))}
            <small className="bl-unroll">{tr('par pas de 2 h')}</small>
          </summary>
          <ul className="bl-steps">
            {period.steps.map((step) => (
              <li key={step}>{tr(step)}</li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

/**
 * The frieze of 24 h: one column per hour, coloured by the light of the hour
 * for the boat; the name and unit of each row stay at its left (C6). On the
 * phone it comes in from the right margin.
 * @param props - The bulletin.
 * @param props.bulletin - It.
 * @returns The frieze.
 */
function Frise({ bulletin }: { bulletin: BulletinText }) {
  const tr = useTr();
  const rows = bulletin.profile.frise;
  return (
    <div className="bl-frise-scroll" data-bl="frise">
      <table className="bl-frise">
        <thead>
          <tr>
            <th className="bl-fr-name" scope="col">
              {tr(showsUtc() ? 'Heure UTC' : 'Heure locale')}
            </th>
            {bulletin.frise.map((column) => (
              <th
                key={column.t}
                scope="col"
                className={`bl-lt-${column.light}`}
              >
                {column.day ? <small>{tr(column.day)}</small> : null}
                {column.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row} data-bl-row={row}>
              <th className="bl-fr-name" scope="row">
                {tr(FRISE_LABELS[row])}
              </th>
              {bulletin.frise.map((column) => {
                const arrow =
                  row === 'vent'
                    ? column.windFrom
                    : row === 'courant' && column.currentToward != null
                      ? (column.currentToward + 180) % 360
                      : null;
                return (
                  <td key={column.t} className={`bl-lt-${column.light}`}>
                    {arrow == null ? null : (
                      <i
                        className="bl-arrow"
                        aria-hidden="true"
                        style={{ transform: `rotate(${Math.round(arrow)}deg)` }}
                      >
                        ↓
                      </i>
                    )}
                    {column.cells[row]}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
