import { useSignals } from '@preact/signals-react/runtime';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { HelpPill } from '../../components/shared/HelpText.tsx';
import { PageLink } from '../../components/shared/PageLink.tsx';
import { ShareButton } from '../../components/shared/ShareButton.tsx';
import { SiteLink } from '../../components/shared/SiteLink.tsx';
import type { BriefingData } from '../../features/onwater/briefing.ts';
import { LIGHTS } from '../../features/onwater/briefing.ts';
import type { Measured } from '../../features/onwater/bulletinFoot.ts';
import {
  MEASURED_KM,
  modelOfSource,
  readModelRun,
} from '../../features/onwater/bulletinFoot.ts';
import { BOAT_WHY, boatName } from '../../features/onwater/forecastBoat.ts';
import type { ScalePoint } from '../../features/onwater/pointSea.ts';
import { meteoZones, zonesAt } from '../../features/zones/meteoZones.ts';
import { useTr } from '../../i18n/useTr.ts';
import { showsUtc } from '../../lib/clockMode.ts';
import { buzz } from '../../lib/dom.ts';
import { fmtWhen } from '../../lib/format.ts';
import type {
  Bulletin as BulletinText,
  Gravity,
} from '../../model/bulletin.ts';
import {
  GRAVITY_WORDS,
  SITUATION_NAMES,
  SITUATION_ORDER,
} from '../../model/bulletin.ts';
import { AI_USES, aiRequest } from '../../model/bulletinAi.ts';
import type { ModelRun } from '../../model/bulletinFoot.ts';
import { measuredLine, runLine } from '../../model/bulletinFoot.ts';
import type { BulletinProfile } from '../../model/bulletinProfiles.ts';
import {
  FRISE_LABELS,
  PROFILES,
  headAt,
} from '../../model/bulletinProfiles.ts';
import { cruiseAreaAt } from '../../model/cruiseAreas.ts';
import { FELT_HOW } from '../../model/feelsLike.ts';
import type { Observed } from '../../model/observations.ts';
import { OBS_KM, observedLine } from '../../model/observations.ts';
import { windInfoText, windsIn } from '../../model/windInfo.ts';
import { go } from '../../shell/router.ts';
import { siteShown } from '../../state/siteLinks.ts';
import { store } from '../../storage/store.ts';

import { AiPrompt } from './AiPrompt.tsx';
import { AnalysisLinks } from './AnalysisLinks.tsx';
import { NowTemp } from './NowTemp.tsx';
import { shareBulletin } from './bulletinShare.ts';
import { useMeasured } from './useMeasured.ts';
import { useZoneBulletin } from './useZoneBulletin.ts';
import { openMaps, openWhy } from './whyLink.ts';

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

function openGoNoGo() {
  buzz();
  go('weather', 'gonogo');
}

/**
 * The forecast of the zone (recadrage des bulletins, lot 1), façon BMS
 * (Corban, 20/12/2026, K1): one bulletin in five fixed blocks, Avis,
 * Situation générale et évolution, Observations, Prévision, Fiabilité et
 * sources, for the place of
 * the zone chosen in Paramétrages (sea or lake), else the GPS. Written by
 * the rules of NavIn, without AI, with the thresholds of the boat of rule B5.
 * @returns The screen content.
 */
export function Bulletin() {
  useSignals();
  const tr = useTr();
  const { point, lake, kind, read, data, bulletin, boat, why, limits, now } =
    useZoneBulletin();
  const [view, setView] = useState<View>(() =>
    store.get<View>(VIEW_KEY, 'texte') === 'frise' ? 'frise' : 'texte',
  );
  const choose = (next: View) => {
    buzz();
    store.set(VIEW_KEY, next);
    setView(next);
  };
  const coast = useCoastZone(point, kind === 'lac');
  // One reading of the stations: the Observations, « Maintenant » and the
  // foot (K9, C9, A7).
  const station = useMeasured(point, lake, true);
  const own = bulletin?.profile ?? PROFILES[kind];
  const profile = { ...own, head: headAt(own, point, coast) };
  const french = cruiseAreaAt(point.lat, point.lon) === 'golfe-normand-breton';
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
      <section className="bl-block" data-bl="situation">
        <h2>{tr('Situation générale et évolution')}</h2>
        {bulletin && bulletin.situation.length > 0 ? (
          <ul className="bl-lines bl-scales">
            {SITUATION_ORDER.map((scale) => {
              const lines = bulletin.situation.filter(
                (line) => line.scale === scale,
              );
              // Each scale opens its annotated maps (H1, H2).
              return lines.length > 0 ? (
                <li key={scale} data-bl-scale={scale}>
                  <button
                    type="button"
                    className="bl-why"
                    data-bl-maps={scale}
                    onClick={() => openMaps(scale)}
                  >
                    <b>{tr(SITUATION_NAMES[scale])}</b>{' '}
                    {lines.map((line) => tr(line.text)).join(' ')}
                    <span className="bl-why-go" aria-hidden="true">
                      {' ›'}
                    </span>
                  </button>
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
          <AnalysisLinks />
        </details>
      </section>
      <ObservationsBlock
        observed={station.observed}
        measured={station.measured}
        data={data}
        now={station.now}
        far={OBS_KM[lake ? 'lake' : 'sea']}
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
                {bulletin.days.map((day, index) => {
                  const text = (
                    <>
                      <b className="bl-grav">{tr(LIGHTS[day.light].word)}</b>
                      {' · '}
                      <b>{tr(day.label)}</b> {tr(day.text)}
                      {day.uncertain ? (
                        <em className="bl-uncertain" data-bl-uncertain>
                          {tr(` · ${day.uncertain}`)}
                        </em>
                      ) : null}
                    </>
                  );
                  return (
                    <li key={day.date} data-bl-light={day.light}>
                      <span className="bl-sign" aria-hidden="true">
                        {LIGHTS[day.light].sign}
                      </span>
                      {day.wind ? (
                        <WhyLine line={`d${index}`}>{text}</WhyLine>
                      ) : (
                        <span>{text}</span>
                      )}
                      <WindPills text={day.text} />
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
          {bulletin.navigation.length > 0 ? (
            <>
              <h3>{tr('Navigation')}</h3>
              <ul className="bl-lines" data-bl="nav">
                {bulletin.navigation.map((line) => (
                  <li key={line.date}>
                    <b>{tr(line.label)}</b> {tr(line.text)}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}
      <section className="bl-block" data-bl="pied">
        <h2>{tr('Fiabilité et sources')}</h2>
        {bulletin?.agreement ? (
          <p className="bl-foot-line" data-bl-agreement>
            {tr(bulletin.agreement)}
          </p>
        ) : null}
        {bulletin?.lemanSource ? (
          <p className="bl-foot-line" data-bl-leman>
            {tr(bulletin.lemanSource)}
          </p>
        ) : null}
        {data ? (
          <FootReads
            data={data}
            measured={station.measured}
            now={station.now}
          />
        ) : null}
        <p className="bl-boat" data-bl-boat={why}>
          <b>{tr(`⛵ Seuils : ${boatName(boat)}`)}</b>
          <small>{tr(BOAT_WHY[why])}</small>
        </p>
        {data ? (
          <p className="keep-help" data-bl-source>
            {tr(
              `PRÉVISION, pas une mesure : ${data.src}, écrite par les règles de NavIn, sans IA.${!showsUtc() && french ? ' Aux îles Anglo-Normandes, l’heure légale a une heure de moins que celle du bulletin.' : ''} Unités : vent en nœuds (nd) et force Beaufort${profile.kmh ? ', rafales aussi en km/h' : ''}, ${kind === 'lac' ? 'clapot en centimètres' : 'mer et houle en mètres, périodes en secondes'}${kind === 'manche' ? ', courant en nœuds' : ''}, pluie en millimètres, températures en degrés Celsius. ${FELT_HOW}`,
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
        {bulletin && data ? (
          <details className="bl-more" data-bl="ia">
            <summary>{tr('🤖 Complément IA')}</summary>
            <p className="keep-help">
              {tr(
                'Un regard extérieur, à la demande. NavIn copie la demande : les chiffres du bulletin, la zone à 10 km près et l’heure, sans équipage, croisière ni bateau. Vous l’ouvrez dans une IA, où la réponse reste : elle ne change ni ce bulletin ni le GoNoGo.',
              )}
            </p>
            <div className="gng-actions">
              <AiPrompt
                choices={AI_USES.map(({ use, label }) => ({
                  key: use,
                  label,
                  text: aiRequest({
                    use,
                    bulletin,
                    zone: point.kind.startsWith('zone') ? point.name : null,
                    lat: point.lat,
                    lon: point.lon,
                    now,
                    offset: data.offset,
                    src: data.src,
                    limits,
                    sources: sourcesOf(profile),
                  }),
                }))}
                how="Copiée. Ouvrez une IA (la demande y est déjà, sauf Gemini où elle se colle) :"
              />
            </div>
          </details>
        ) : null}
        {bulletin && data ? (
          <ShareButton
            data-bl="share"
            onShare={(format) =>
              shareBulletin(bulletin, point.name, data, format)
            }
          />
        ) : null}
      </section>
    </div>
  );
}

/**
 * The coast zone of Météo-France at the point (P3, 11/12/2026), read from
 * the zones of LiveMétéo once they are loaded.
 * @param point - The point.
 * @param point.lat - Latitude.
 * @param point.lon - Longitude.
 * @param lake - On a lake: none.
 * @returns Its id in `meteo-zones.json`, or null (not yet read, or none).
 */
function useCoastZone(
  point: { lat: number; lon: number },
  lake: boolean,
): string | null {
  const [coast, setCoast] = useState<string | null>(null);
  const { lat, lon } = point;
  useEffect(() => {
    if (lake) return;
    let closed = false;
    void meteoZones().then((zones) => {
      if (!closed) setCoast(zonesAt(zones, lat, lon)[0] ?? null);
    });
    return () => {
      closed = true;
    };
  }, [lat, lon, lake]);
  return lake ? null : coast;
}

/**
 * The official sources of a profile, as shown in NavIn (those taken away
 * in Données › Sites Internet are left out).
 * @param profile - The profile.
 * @returns Their text and address.
 */
function sourcesOf(
  profile: BulletinProfile,
): Array<{ label: string; url: string }> {
  return [...profile.head, ...profile.links].flatMap((id) => {
    const shown = siteShown(id);
    return shown && !shown.hidden
      ? [{ label: shown.label, url: shown.url }]
      : [];
  });
}

/**
 * The foot read over the network (A7): forecast against measured at the
 * nearest station on the water, and the hour of the run of the model.
 * @param props - The foot.
 * @param props.data - The forecast.
 * @param props.measured - The station read, null without, or 'reading'.
 * @param props.now - When it was read, epoch ms.
 * @returns The lines.
 */
function FootReads({
  data,
  measured,
  now,
}: {
  data: BriefingData;
  measured: Measured | null | 'reading';
  now: number;
}) {
  const tr = useTr();
  const [run, setRun] = useState<ModelRun | null | 'reading'>('reading');
  useEffect(() => {
    let closed = false;
    void readModelRun(modelOfSource(data.src), now).then((found) => {
      if (!closed) setRun(found);
    });
    return () => {
      closed = true;
    };
  }, [data.src, now]);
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
 * A line that opens its layer « pourquoi » (H1): underlined, with ›. In the
 * head of a period, the rest of the head still unrolls its steps.
 * @param props - The line.
 * @param props.line - `p0`, `a1`, `d2`…
 * @param props.block - On a line of its own.
 * @param props.children - Its text.
 * @returns The button.
 */
function WhyLine({
  line,
  block = false,
  children,
}: {
  line: string;
  block?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={block ? 'bl-why bl-line' : 'bl-why'}
      data-bl-why={line}
      onClick={(event) => {
        // Inside the head of a period: open the layer, not the steps.
        event.preventDefault();
        event.stopPropagation();
        openWhy(line);
      }}
    >
      {children}
      <span className="bl-why-go" aria-hidden="true">
        {' ›'}
      </span>
    </button>
  );
}

/**
 * The ⓘ of each wind a line names (Corban, 11/12/2026): touched, the bubble
 * says what the wind is, then when NavIn names it; the line around it does
 * not open.
 * @param props - The line.
 * @param props.text - Its words, in French.
 * @returns The ⓘ, one per wind, or nothing.
 */
function WindPills({ text }: { text: string }) {
  const tr = useTr();
  return windsIn(text).map((wind) => (
    <HelpPill
      key={wind.key}
      text={tr(windInfoText(wind), { help: true })}
      label={tr(`${wind.what.split(' :', 1)[0]} : ce qu’est ce vent`)}
      extraClass="bl-wind-i"
    />
  ));
}

/**
 * The word of a gravity before its line (G4): at night the three lights are
 * red, the word still tells them apart.
 * @param props - The gravity.
 * @param props.gravity - The gravity.
 * @returns The word and its separator.
 */
function GravityWord({ gravity }: { gravity: Gravity }) {
  const tr = useTr();
  return (
    <>
      <b className="bl-grav">{tr(GRAVITY_WORDS[gravity])}</b>
      {' · '}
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
              <span>
                <GravityWord gravity={line.gravity} />
                {tr(line.text)}
              </span>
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
          {avis.map((line, index) => (
            <li key={line.theme} data-bl-gravity={line.gravity}>
              <span className="bl-sign" aria-hidden="true">
                {SIGN[line.gravity]}
              </span>
              <span>
                <GravityWord gravity={line.gravity} />
                {line.wind ? (
                  <WhyLine line={`a${index}`}>{tr(line.text)}</WhyLine>
                ) : (
                  tr(line.text)
                )}
                <WindPills text={line.text} />
              </span>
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
 * The Observations (K9, façon BMS): one line per station on the water, the
 * nearest first, read once with the foot; without a temperature measured,
 * the line « Maintenant » says the forecast of the hour, « prévu » (C9).
 * @param props - The block.
 * @param props.observed - The stations, or 'reading'.
 * @param props.measured - The nearest station, for « Maintenant ».
 * @param props.data - The forecast, or null.
 * @param props.now - When the stations were read, epoch ms.
 * @param props.far - How far the stations are read, km.
 * @returns The block.
 */
function ObservationsBlock({
  observed,
  measured,
  data,
  now,
  far,
}: {
  observed: Observed[] | 'reading';
  measured: Measured | null | 'reading';
  data: BriefingData | null;
  now: number;
  far: number;
}) {
  const tr = useTr();
  const list = observed === 'reading' ? [] : observed;
  const warm = list.some((one) => one.airC != null);
  return (
    <section className="bl-block" data-bl="observations">
      <h2>{tr('Observations')}</h2>
      {observed === 'reading' ? (
        <p className="keep-help">{tr('Lecture des stations…')}</p>
      ) : null}
      {observed !== 'reading' && list.length === 0 ? (
        <p className="keep-help" data-bl-obs-none>
          {tr(`Aucune station sur l’eau à moins de ${far} km.`)}
        </p>
      ) : null}
      {list.length > 0 ? (
        <ul className="bl-lines" data-bl="obs">
          {list.map((one) => (
            <li key={`${one.net}:${one.name}`}>
              {tr(observedLine(one, (t) => fmtWhen(t, now, data?.offset)))}
            </li>
          ))}
        </ul>
      ) : null}
      {observed !== 'reading' && !warm ? (
        <NowTemp measured={measured} data={data} now={now} />
      ) : null}
    </section>
  );
}

/**
 * The rubric of a line in bold, as the BMS: « VENT : … ».
 * @param props - The line.
 * @param props.line - Its words.
 * @returns The line.
 */
function Rubric({ line }: { line: string }) {
  const tr = useTr();
  const [name, ...rest] = line.split(' : ');
  return rest.length === 0 ? (
    <>{tr(line)}</>
  ) : (
    <>
      <b className="bl-rubric">{tr(`${name ?? ''} :`)}</b>
      {tr(` ${rest.join(' : ')}`)}
    </>
  );
}

/**
 * The periods of the text, a day and a night as the BMS (K2), each unrolled
 * hour by hour when touched (Q7); a day after today carries its light and
 * the doubt of the models (E4).
 * @param props - The bulletin.
 * @param props.bulletin - It.
 * @returns The periods.
 */
function Periods({ bulletin }: { bulletin: BulletinText }) {
  const tr = useTr();
  return (
    <div className="bl-periods" data-bl="texte">
      {bulletin.periods.map((period, index) => (
        <details
          key={period.span}
          className="bl-period"
          data-bl-period={period.span}
        >
          <summary>
            <b className="bl-span">
              {period.light ? (
                <>
                  <span className="bl-sign" aria-hidden="true">
                    {LIGHTS[period.light].sign}
                  </span>{' '}
                  <span className="bl-grav" data-bl-light={period.light}>
                    {tr(LIGHTS[period.light].word)}
                  </span>
                  {' · '}
                </>
              ) : null}
              {tr(`${period.span} · ${period.label}`)}
              {period.uncertain ? (
                <em className="bl-uncertain" data-bl-uncertain>
                  {tr(` · ${period.uncertain}`)}
                </em>
              ) : null}
            </b>
            {period.lines.map((line, place) =>
              // The first line is the wind: it opens its « pourquoi » (H1).
              place === 0 && period.wind ? (
                <span key={line} className="bl-line bl-named">
                  <WhyLine line={`p${index}`} block>
                    <Rubric line={line} />
                  </WhyLine>
                  <WindPills text={line} />
                </span>
              ) : (
                <span key={line} className="bl-line">
                  <Rubric line={line} />
                  <WindPills text={line} />
                </span>
              ),
            )}
            <small className="bl-unroll">{tr('heure par heure')}</small>
          </summary>
          <ul className="bl-steps">
            {period.steps.map((step) => (
              <li key={step}>
                {tr(step)}
                <WindPills text={step} />
              </li>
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
              {tr(showsUtc() ? 'Heure UTC' : 'Heure')}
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
