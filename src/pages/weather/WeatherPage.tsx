import { useSignals } from '@preact/signals-react/runtime';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { ExitIcon } from '../../components/shared/ExitIcon.tsx';
import { HoldDeleteButton } from '../../components/shared/HoldDeleteButton.tsx';
import { MenuEntry } from '../../components/shared/MenuEntry.tsx';
import { MenuSortButton } from '../../components/shared/MenuSortButton.tsx';
import { SettingsIcon } from '../../components/shared/SettingsIcon.tsx';
import { TitleInNav } from '../../components/shared/TitleInNav.tsx';
import { bumpIn, inMenuOrder } from '../../features/data/dataOrder.ts';
import { inSwissArea } from '../../features/map/index.ts';
import { lastBoatSeen } from '../../features/map/trackerState.ts';
import { bubbleBack } from '../../features/onwater/index.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { useTabletSideways } from '../../lib/useWide.ts';
import type { WeatherCheck } from '../../model/weatherChecks.ts';
import { exitOrigin } from '../../shell/exitOrigin.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import type { PageProps } from '../../shell/pageTypes.ts';
import { go } from '../../shell/router.ts';
import {
  isLake,
  navZone,
  newWxCheck,
  setWxChecks,
  state,
  toast,
  toggleWxCheck,
  wxChecks,
  wxTicked,
} from '../../state/index.ts';
import { showLiveAround } from '../tracker/liveOnMap.ts';

import { AnalysisScreen } from './AnalysisScreen.tsx';
import { AnnotatedMaps } from './AnnotatedMaps.tsx';
import { Bulletin } from './Bulletin.tsx';
import { BulletinWhy } from './BulletinWhy.tsx';
import { FixedAlerts } from './FixedAlerts.tsx';
import { FixedGpsSort } from './FixedGpsSort.tsx';
import { GoNoGo } from './GoNoGo.tsx';
import { LakeWarnings } from './LakeWarnings.tsx';
import { LightningAlert } from './LightningAlert.tsx';
import { WindPlan } from './WindPlan.tsx';
import { ANALYSIS, MAPS, PLAN, WHY } from './whyLink.ts';

function toggle(id: string): void {
  buzz();
  toggleWxCheck(id);
}

function openForecast() {
  buzz();
  go('weather', FORECAST);
}

/** Argument of the screen for the forecast part. */
const FORECAST = 'forecast';

/** Argument of the screen for the weather briefing (the checks before leaving). */
const BRIEFING = 'briefing';

function openBriefing() {
  buzz();
  go('weather', BRIEFING);
}

/**
 * The Météo screen of the NavIn menu: an entry to its two menus, the
 * forecast (with the checks before leaving) and LiveMétéo.
 * @param props - Page props: `forecast` opens the forecast menu.
 * @returns The screen content.
 */
export function WeatherPage({ arg }: PageProps) {
  if (arg === FORECAST) return <ForecastPage part="forecast" />;
  if (arg === BRIEFING) return <ForecastPage part="briefing" />;
  if (arg === LIGHTNING) return <LightningPage />;
  if (arg === LAKE_LIGHTS) return <LakeLightsPage />;
  if (arg === FIXED) return <FixedAlertsPage />;
  if (arg === GONOGO) return <GoNoGoPage />;
  if (typeof arg === 'string' && arg.startsWith(ANALYSIS)) {
    return <AnalysisScreen path={arg.slice(ANALYSIS.length)} />;
  }
  if (typeof arg === 'string' && arg.startsWith(MAPS)) {
    return (
      <LayerBeside>
        <AnnotatedMaps arg={arg.slice(MAPS.length)} />
      </LayerBeside>
    );
  }
  if (typeof arg === 'string' && arg.startsWith(PLAN)) {
    return (
      <LayerBeside>
        <WindPlan arg={arg.slice(PLAN.length)} />
      </LayerBeside>
    );
  }
  if (typeof arg === 'string' && arg.startsWith(WHY)) {
    return (
      <LayerBeside>
        <BulletinWhy line={arg.slice(WHY.length)} />
      </LayerBeside>
    );
  }
  return <WeatherMenu />;
}

/**
 * A layer of the bulletin (« pourquoi », « Plan et coupe », « Cartes
 * annotées »): on X sideways (rule H5), it opens in the right column and the
 * bulletin stays in the left one, where a line opens its layer beside it;
 * elsewhere, the layer alone.
 * @param props - The layer.
 * @param props.children - It.
 * @returns The screen content.
 */
function LayerBeside({ children }: { children: ReactNode }) {
  const sideways = useTabletSideways();
  if (!sideways) return children;
  return (
    <div className="bl-beside">
      <div className="bl-beside-bulletin" data-bl-beside="bulletin">
        <Bulletin />
      </div>
      <div className="bl-beside-layer" data-bl-beside="layer" data-page-root>
        {children}
      </div>
    </div>
  );
}

/**
 * The settings of the weather (wind alerts, lake lights, keys) are in
 * Paramétrages: the bubble says Météo is left; « Revenir » at the bottom of
 * Paramétrages comes back.
 */
function openSettings() {
  buzz();
  toast('Vous sortez du menu Météo : Paramétrages');
  exitOrigin.value = { view: 'weather' };
  go('settings');
}

/**
 * Back to the alert bubble this screen was opened from, taken once.
 * @returns The way back, or null.
 */
function useBubbleBack(): (() => void) | null {
  const [back] = useState(() => bubbleBack.peek());
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- the way back is taken once, when the screen opens
    if (back) bubbleBack.value = null;
  }, [back]);
  return back;
}

/**
 * ◀ Météo, or « Revenir » back to the bubble the screen was opened from.
 * @param props - The way back.
 * @param props.back - Back to the bubble, or null.
 * @returns The button.
 */
function MeteoBack({ back }: { back: (() => void) | null }) {
  const tr = useTr();
  if (back) {
    return (
      <PageBack
        label="◀ Revenir"
        data-revenir="1"
        onClick={() => {
          buzz();
          back();
        }}
      >
        {tr('◀ Revenir')}
      </PageBack>
    );
  }
  return (
    <PageBack
      label="◀ Météo"
      data-go="weather"
      onClick={() => {
        buzz();
        go('weather');
      }}
    >
      {tr('◀ Météo')}
    </PageBack>
  );
}

/** Argument of the screen for the warning lights of the lakes. */
const LAKE_LIGHTS = 'lakelights';

function openLakeLights() {
  buzz();
  go('weather', LAKE_LIGHTS);
}

/**
 * The warnings of MeteoSwiss for the lakes.
 * @returns The screen content.
 */
function LakeLightsPage() {
  const tr = useTr();
  const back = useBubbleBack();
  return (
    <>
      <MeteoBack back={back} />
      <TitleInNav>
        <h1>{tr('🚨 Feux d’avis des lacs')}</h1>
      </TitleInNav>
      <LakeWarnings />
    </>
  );
}

/** Argument of the screen for the GoNoGo. */
const GONOGO = 'gonogo';

/**
 * The GoNoGo of the next days, for the boat.
 * @returns The screen content.
 */
function GoNoGoPage() {
  const tr = useTr();
  const back = useBubbleBack();
  return (
    <>
      {back ? (
        <MeteoBack back={back} />
      ) : (
        <PageBack
          label="◀ Prévisions"
          data-go="forecast"
          onClick={openForecast}
        >
          {tr('◀ Prévisions')}
        </PageBack>
      )}
      <TitleInNav>
        <h1>{tr('🚦 GoNoGo')}</h1>
      </TitleInNav>
      <GoNoGo />
    </>
  );
}

/** Argument of the screen for the fixed alerts. */
const FIXED = 'fixed';

function openFixed() {
  buzz();
  go('weather', FIXED);
}

/**
 * The fixed alerts: the dangers always at the same place, sea by sea.
 * @returns The screen content.
 */
function FixedAlertsPage() {
  const tr = useTr();
  const back = useBubbleBack();
  return (
    <>
      <MeteoBack back={back} />
      <TitleInNav>
        <h1 className="menu-title">
          {tr('⚠ Alertes fixes')}
          <FixedGpsSort />
        </h1>
      </TitleInNav>
      <FixedAlerts />
    </>
  );
}

/** Argument of the screen for the lightning alert. */
const LIGHTNING = 'lightning';

function openLightning() {
  buzz();
  go('weather', LIGHTNING);
}

/**
 * The lightning alert of the Météo menu.
 * @returns The screen content.
 */
function LightningPage() {
  const tr = useTr();
  const back = useBubbleBack();
  return (
    <>
      <MeteoBack back={back} />
      <TitleInNav>
        <h1>{tr('⚡ Alerte orage')}</h1>
      </TitleInNav>
      <LightningAlert />
    </>
  );
}

/**
 * The GPS now: the track's last point, else the boat last shown on the map.
 * @returns The position, or null.
 */
function gpsHere(): { lat: number; lon: number } | null {
  return state.view.lastFix.value ?? lastBoatSeen();
}

/** One entry of the Météo menu. */
interface WeatherEntry {
  key: string;
  ico: string;
  title: string;
  sub: string;
  open: () => void;
}

/**
 * The menu of Météo, opened by its button straight from the map (no ◀):
 * the weather check-list, the forecast here, the LiveMétéo stations on the
 * map (also a long press on the button), and LiveMétéo itself.
 * @returns The menu.
 */
function WeatherMenu() {
  useSignals();
  const tr = useTr();
  // The warning lights of the Swiss lakes.
  // NavIn forced to a sea (Atlantique, Méditerranée): never; forced to the
  // lakes: always; on the GPS: on a lake or in Switzerland.
  const forced = state.view.zoneSimV.value;
  const lakeLights =
    forced === 'mer'
      ? false
      : forced === 'lac' ||
        isLake() ||
        navZone() === 'lac' ||
        inSwissArea(gpsHere());
  // Alphabetical, or by use (the entries opened most move up): the button at
  // the right of the title chooses. Paramétrages, the way out, stays last.
  const all: WeatherEntry[] = [
    {
      key: 'forecast',
      ico: '📈',
      title: 'Prévisions',
      sub: 'le bulletin de la zone : avis, prévision par périodes ou en frise, tendance jusqu’à J+4, situation et sources',
      open: openForecast,
    },
    {
      key: 'live',
      ico: '🌬',
      title: 'LiveMétéo',
      sub: 'le vent mesuré par les stations de la zone, et par-dessus la carte le vent prévu, les vagues, les courants et la pluie du radar (zones Météo-France : appui long sur le bouton de zone)',
      open: showLiveAround,
    },
    {
      key: 'lightning',
      ico: '⚡',
      title: 'Alerte orage',
      sub: 'les éclairs vus par satellite dans le rayon choisi',
      open: openLightning,
    },
    ...(lakeLights
      ? [
          {
            key: 'lakelights',
            ico: '🚨',
            title: 'Feux d’avis des lacs',
            sub: 'les avis de vent fort et de tempête de MétéoSuisse',
            open: openLakeLights,
          },
        ]
      : []),
    {
      key: 'fixed',
      ico: '⚠',
      title: 'Alertes fixes',
      sub: 'raz, courants, plateaux, passes et vents locaux : ce qui s’y passe et comment s’y conduire',
      open: openFixed,
    },
    {
      key: 'check',
      ico: '✅',
      title: 'Briefing météo',
      sub: 'les points à vérifier avant le départ',
      open: openBriefing,
    },
  ];
  const entries = inMenuOrder(
    'weather',
    all,
    (entry) => entry.key,
    (entry) => tr(entry.title),
  );
  const shown = entries.map((entry) => entry.key);
  return (
    <>
      <TitleInNav>
        <h1 className="menu-title">
          {tr('🌤 Météorologie')}
          <MenuSortButton menu="weather" />
        </h1>
      </TitleInNav>
      <div className="wx-menu">
        {entries.map((entry) => (
          <MenuEntry
            key={entry.key}
            className="wx-entry"
            title={entry.title}
            sub={entry.sub}
            icon={entry.ico}
            data-wx={entry.key}
            onClick={() => {
              bumpIn('weather', shown, entry.key);
              entry.open();
            }}
          />
        ))}
        <Button
          className="btn big wx-entry wx-keys-link"
          data-wx="settings"
          data-settings-exit
          aria-label={tr('Paramétrages : sortir du menu Météo')}
          onClick={openSettings}
        >
          <ExitIcon />
          <span>
            <b className="wx-settings-title">
              <SettingsIcon className="wx-settings-ico" />
              {tr('Paramétrages')}
            </b>
            <small>
              {tr(
                'alertes vent, feux des lacs, clés météo : sortir du menu Météo, vers Paramétrages',
              )}
            </small>
          </span>
        </Button>
      </div>
    </>
  );
}

/**
 * Prévisions: the bulletin of the zone (recadrage des bulletins, lot 1);
 * Briefing météo: the weather checks before leaving, ticked for the day.
 * @param props - Which part.
 * @param props.part - The forecast or the briefing.
 * @returns The screen content.
 */
function ForecastPage({ part }: { part: 'forecast' | 'briefing' }) {
  useSignals();
  const tr = useTr();
  const lake = isLake() || navZone() === 'lac';
  const tracking = state.view.tracking.value;
  const [editing, setEditing] = useState(false);
  const ticked = wxTicked();
  const checks = wxChecks(lake);
  const done = checks.filter((check) => ticked.includes(check.id)).length;
  return (
    <>
      <PageBack
        label="◀ Météo"
        data-go="weather"
        onClick={() => {
          buzz();
          go('weather');
        }}
      >
        {tr('◀ Météo')}
      </PageBack>
      <TitleInNav>
        <h1>
          {tr(part === 'forecast' ? '📈 Prévisions' : '✅ Briefing météo')}
        </h1>
      </TitleInNav>
      {part === 'forecast' ? (
        <Bulletin />
      ) : (
        <div className="wx-page wx-one">
          <section className="wx-checks">
            <div className="wx-checks-head">
              <h2>
                {tr(
                  tracking
                    ? `Procédure météo · ${done}/${checks.length}`
                    : `Avant le départ · ${done}/${checks.length}`,
                )}
              </h2>
              <Button
                className={editing ? 'btn wx-edit on' : 'btn wx-edit'}
                id="wxEdit"
                aria-label={tr(editing ? 'Terminer' : 'Modifier la liste')}
                onClick={() => {
                  buzz();
                  setEditing(!editing);
                }}
              >
                {editing ? '✔' : '✎'}
              </Button>
            </div>
            {editing ? <WxChecksEditor lake={lake} /> : null}
            <ul className="wx-list" hidden={editing}>
              {checks.map((check) => {
                const on = ticked.includes(check.id);
                return (
                  <li key={check.id}>
                    <Button
                      className={on ? 'btn wx-check on' : 'btn wx-check'}
                      aria-pressed={on}
                      onClick={() => toggle(check.id)}
                    >
                      <span className="wx-box">{on ? '✔' : ''}</span>
                      <span>{tr(check.text)}</span>
                    </Button>
                  </li>
                );
              })}
            </ul>
            {done === checks.length && checks.length > 0 ? (
              <p className="wx-done">
                {tr('✅ Météo vérifiée pour aujourd’hui')}
              </p>
            ) : null}
            <p className="keep-help">
              {tr(
                'Les coches valent pour la journée et repartent à zéro demain.',
              )}
            </p>
          </section>
        </div>
      )}
    </>
  );
}

/**
 * The pencil of the weather checks: each check can be reworded or deleted,
 * new ones added, and the list put back as it came.
 * @param props - Lake or sea list.
 * @returns The editor.
 */
function WxChecksEditor({ lake }: { lake: boolean }) {
  useSignals();
  const tr = useTr();
  const checks = wxChecks(lake);
  const [text, setText] = useState('');
  const save = (next: WeatherCheck[]) => setWxChecks(lake, next);
  return (
    <div className="wx-editor">
      {checks.map((check, index) => (
        <div className="wx-edit-row" key={check.id}>
          <textarea
            className="text"
            rows={2}
            data-wxedit={check.id}
            defaultValue={check.text}
            onBlur={(event) => {
              const value = event.target.value.trim();
              if (value && value !== check.text) {
                save(
                  checks.map((one) =>
                    one.id === check.id ? { ...one, text: value } : one,
                  ),
                );
              }
            }}
          />
          <Button
            className="btn"
            aria-label={tr('Monter')}
            disabled={index === 0}
            onClick={() => {
              buzz();
              const next = [...checks];
              const [moved] = next.splice(index, 1);
              if (moved) next.splice(index - 1, 0, moved);
              save(next);
            }}
          >
            ▲
          </Button>
          <HoldDeleteButton
            className="btn danger"
            aria-label={tr('Supprimer')}
            compact
            onClick={buzz}
            onDelete={() => save(checks.filter((one) => one.id !== check.id))}
          >
            🗑
          </HoldDeleteButton>
        </div>
      ))}
      <div className="wx-edit-row">
        <input
          className="text"
          id="wxNew"
          placeholder={tr.placeholder('Nouveau point à vérifier…')}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button
          className="btn primary"
          id="wxAdd"
          disabled={!text.trim()}
          onClick={() => {
            buzz();
            save([...checks, newWxCheck(text.trim())]);
            setText('');
          }}
        >
          {tr('＋ Ajouter')}
        </Button>
      </div>
      <ButtonRow>
        <Button
          className="btn"
          id="wxReset"
          onClick={() => {
            buzz();
            setWxChecks(lake, null);
          }}
        >
          {tr('Revenir à la liste d’origine')}
        </Button>
      </ButtonRow>
    </div>
  );
}
