import { useSignals } from '@preact/signals-react/runtime';
import { useEffect, useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import {
  BoatArrowSign,
  BoatUpSign,
  LongPressMark,
  SegmentsSign,
  TurnSign,
  UnrollSign,
} from '../../components/shared/LongPressMark.tsx';
import { markupToReact } from '../../components/shared/markupToReact.ts';
import { useLongPress } from '../../components/shared/useLongPress.ts';
import { shownMap } from '../../features/map/mapFull.ts';
import { mapOrientation } from '../../features/map/mapOrientation.ts';
import {
  boatArrowTap,
  boatOrientPress,
  boatTouch,
} from '../../features/map/navinScale.ts';
import {
  DIVIDERS_ICON,
  flipRuler,
  rulerMulti,
  rulerOn,
} from '../../features/map/rulerTool.ts';
import {
  chooseExtend,
  chooseNew,
  startChoice,
  startChoiceFading,
} from '../../features/map/trackerButtons.ts';
import { trkPointNow } from '../../features/map/trackerPoint.ts';
import { tracker } from '../../features/map/trackerState.ts';
import {
  hideZoom,
  showZoom,
  zoomFading,
  zoomShown,
} from '../../features/map/zoomShown.ts';
import { takePhoto } from '../../features/onwater/index.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { useRails, useTabletSideways } from '../../lib/useWide.ts';
import { railFace, touchFace } from '../../shell/gpsNavin.ts';
import { inMenu, menuButtonPress } from '../../shell/menuOwner.ts';
import { navBack } from '../../shell/navbar/navActions.ts';
import { navinRowChosen, navinRowOpen } from '../../shell/navinRow.ts';
import { go } from '../../shell/router.ts';
import type { FunctionEntry } from '../../shell/search/searchIndex.ts';
import { functionEntries } from '../../shell/search/searchIndex.ts';
import { GpsNavinSign } from '../../shell/topbar/GpsNavinSign.tsx';
import {
  RoutesButton,
  RoutesUnroll,
} from '../../shell/topbar/RoutesButton.tsx';
import { domainActions } from '../../shell/topbar/tabDisplays.ts';
import { MOOR_SVG } from '../../shell/topbar/tabIcons.ts';
import { navinRailTap } from '../../shell/topbar/topTabGestures.ts';
import {
  addMark,
  isLake,
  navZone,
  state,
  toast,
  wxCheckState,
} from '../../state/index.ts';

import { ListSign } from './ListSign.tsx';
import { StartButton } from './StartButton.tsx';
import { TrackDoneButton, TrackRailButton } from './TrackRailButton.tsx';
import { showLiveAround } from './liveOnMap.ts';
import { RailIcon } from './railIcons.tsx';
import { useRailSwipe } from './railPages.ts';
import { MAP_ACTIONS, splitTitle } from './sideRails.ts';
import { trackDone } from './trackDone.ts';

/** A GPS position older than this is read again. */
const FRESH_FIX_MS = 30_000;

/** The pin has its fixed place in the left column. */
const PIN_KEY = 'act:point';
/** Time for the map to open before it comes back on the boat. */
const MAP_BACK_MS = 500;
/** How long the pin stays pressed in after a touch. */
const PRESSED_MS = 1500;

function choices(): FunctionEntry[] {
  return [...MAP_ACTIONS, ...functionEntries()].filter(
    (entry) => entry.key !== PIN_KEY,
  );
}

/**
 * A pin where the boat is now: a point of the journal during a recording,
 * otherwise a mark of « Mes repères ».
 */
function pinHere(): void {
  if (state.view.tracking.value) {
    void trkPointNow();
    return;
  }
  const fix = state.view.lastFix.value;
  if (fix?.at && Date.now() - Date.parse(fix.at) < FRESH_FIX_MS) {
    markAt(fix.lat, fix.lon);
    return;
  }
  toast('Lecture de la position GPS…');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => markAt(coords.latitude, coords.longitude),
    () => toast('Pas de position GPS : la marque n’est pas enregistrée.'),
    { enableHighAccuracy: true, timeout: 15_000, maximumAge: 10_000 },
  );
}

function markAt(lat: number, lon: number): void {
  const mark = addMark(lat, lon);
  toast(`${mark.name} enregistrée à la position du bateau`);
}

function run(key: string): void {
  buzz();
  const map = tracker.current?.map ?? shownMap();
  if (key === 'act:zoomin') {
    map?.zoomIn();
    return;
  }
  if (key === 'act:zoomout') {
    map?.zoomOut();
    return;
  }
  if (key === 'act:point') {
    pinHere();
    return;
  }
  if (key === 'act:photo') {
    if (state.data.cruise.value) takePhoto('nav', undefined, undefined, true);
    else toast('Photo : ouvrez d’abord une sortie (PréP), elle y sera rangée.');
    return;
  }
  if (key === 'act:locate') {
    document.querySelector<HTMLElement>('.map-locate-btn')?.click();
    return;
  }
  go(key);
}

/**
 * The buttons around the map, all of them on every screen (rule H1).
 * Upright, one row of five at a time: a swipe left shows the five that
 * follow, right the five before. On the phone sideways, one column on the
 * left that a swipe up or down turns as many as fit at a time, SOS fixed at
 * its foot. On X sideways, all of them in one column.
 *
 * The column of the landscape tablet, on the left of the map, top to bottom:
 * the clock, the arrow of the boat with ＋ and − at its right (3 s after
 * the arrow), NavIn, START (and Amarrage at its right during a track),
 * Routes (Nouvelle route and Routage météo unrolled at its right), the mark,
 * the dividers, the photo, Météo, data, Paramétrages, and SOS at the very
 * bottom. NavIn unrolls at its right PréP and the phone or the VHF.
 * @returns The column, or nothing on a phone held upright.
 */
export function SideRails() {
  const rails = useRails();
  // The tablet sideways: the phone under Météo, NavIn unrolls nothing.
  const column = useTabletSideways();
  useRailSwipe();
  if (!rails) return null;
  return (
    <>
      <div className="side-rail side-rail-left">
        <div className="rail-line rail-arrow-line">
          <BoatButton />
          <ZoomPair />
        </div>
        <div className="rail-navin-place" aria-hidden="true" />
        <StartLine />
        {/* Routes under START, its two buttons at its right (under it
            upright), on every screen (rule H1). */}
        <div className="rail-line rail-routes-line">
          <RoutesButton rail />
          <RoutesUnroll />
        </div>
        <PinButton />
        <RulerButton />
        <PhotoButton />
        <WeatherButton />
        {/* Under Météo on the tablet sideways, data and Paramétrages
            pushed lower (Corban, 29/11); elsewhere NavIn unrolls it. */}
        {column ? <CommButton /> : null}
      </div>
      {column ? null : <NavinRow />}
    </>
  );
}

/**
 * Météo, between the photo and SOS: a touch opens its menu (the checks,
 * the forecast here, LiveMétéo), a long press lays at once the LiveMétéo
 * stations of the map shown on the map.
 * @returns The button.
 */
function WeatherButton() {
  const weather = choices().find((entry) => entry.key === 'weather');
  if (!weather) return null;
  return (
    <RailButton
      entry={weather}
      onPick={showLiveAround}
      className="rail-weather"
      label="Météo · appui long : LiveMétéo"
    />
  );
}

/**
 * The row NavIn unrolls at its right: the phone or the VHF
 * (data and Paramétrages stand with the other buttons). Leaving one of their menus
 * rolls it back. Météo has its own button.
 * @returns The row, or nothing while rolled.
 */
function NavinRow() {
  useSignals();
  if (!navinRowOpen.value) return null;
  return (
    <div className="navin-row" onClickCapture={navinRowChosen}>
      <div className="navin-row-comm">
        <CommButton />
      </div>
    </div>
  );
}

/**
 * ＋ and − at the right of the arrow (under it on T upright): zoom the map
 * shown one level. They light for 3 s after a touch on the arrow, each touch
 * on them gives 3 s more; on a map only.
 * @returns The two buttons, or nothing.
 */
function ZoomPair() {
  useSignals();
  const tr = useTr();
  const map = state.view.currentView.value === 'tracker' || shownMap();
  if (!map || !zoomShown.value) return null;
  return (
    <>
      {/* Dézoomer d'abord, zoomer ensuite (Corban, 23/11). */}
      <Button
        type="button"
        noUiEdit
        className={`rail-btn rail-zoom-out${zoomFading.value ? ' fading' : ''}`}
        aria-label={tr('Dézoomer')}
        onClick={() => {
          showZoom();
          zoom(-1);
        }}
      >
        <span className="rail-icon">
          <ZoomSign plus={false} />
        </span>
      </Button>
      <Button
        type="button"
        noUiEdit
        className={`rail-btn rail-zoom-in${zoomFading.value ? ' fading' : ''}`}
        aria-label={tr('Zoomer')}
        onClick={() => {
          showZoom();
          zoom(1);
        }}
      >
        <span className="rail-icon">
          <ZoomSign plus />
        </span>
      </Button>
    </>
  );
}

/**
 * The photo, at its fixed place under the dividers.
 * @returns The button.
 */
function PhotoButton() {
  const tr = useTr();
  return (
    <Button
      type="button"
      noUiEdit
      className="rail-btn rail-bare rail-photo"
      aria-label={tr('Photo')}
      onClick={() => run('act:photo')}
    >
      <span className="rail-icon">
        <RailIcon name="act:photo" />
      </span>
    </Button>
  );
}

/**
 * Zoom the map shown one level. Away from a map, the map opens.
 * @param step - In or out.
 */
function zoom(step: 1 | -1): void {
  buzz();
  const map = tracker.current?.map ?? shownMap();
  if (!map || !document.contains(map.getContainer())) {
    go('tracker');
    return;
  }
  if (step > 0) map.zoomIn();
  else map.zoomOut();
}

function ZoomSign({ plus }: { plus: boolean }) {
  return (
    <svg className="rail-zoom-sign" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={plus ? 'M12 4v16M4 12h16' : 'M4 12h16'}
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Functions shown with a drawing rather than their emoji. */
const DRAWN = new Set(['act:point', 'act:photo', 'weather']);

/** The arrow of the boat button. */
/** Course up: the arrow straight up, in the middle of the button. */
const BOAT_UP_SVG =
  '<svg class="rail-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 19.5 21 12 17 4.5 21z" fill="currentColor"/></svg>';
const BOAT_SVG =
  '<svg class="rail-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3 3 10.5l7.5 3 3 7.5z" fill="currentColor"/></svg>';

/**
 * Under the clock: the arrow of the boat. A touch brings the map back on the
 * boat, always at the same zoom, close to it, and lights ＋ and − for a
 * moment; a long press turns the map to the course of the boat, the arrow
 * red, and back to north up, blue: its bottom right corner says what the
 * long press does, the red arrow upright north up, the blue arrow leaning
 * course up (Corban 2/12 and 12/12/2026); its top right corner, the small
 * arrow of the buttons it unrolls (rule G7). On X sideways it shares its
 * place with NavIn: two touches within 2 s turn it into NavIn, the N of
 * NavIn (its mast and sail) at its top left (rule G13).
 * @returns The button.
 */
function BoatButton() {
  useSignals();
  const tr = useTr();
  const shared = useTabletSideways();
  const [courseUp, setCourseUp] = useState(() => mapOrientation() === 'course');
  const press = useLongPress(() => setCourseUp(boatOrientPress()));
  const classes = ['rail-btn', 'rail-bare', 'rail-boat'];
  if (courseUp) classes.push('course-up');
  if (press.hit) classes.push('lp-hit');
  const twice = shared ? ' · deux touchers : NavIn' : '';
  return (
    <Button
      type="button"
      noUiEdit
      className={classes.join(' ')}
      aria-label={tr(
        courseUp
          ? `Bateau · cap en haut${twice} · appui long : nord en haut`
          : `Bateau${twice} · appui long : cap en haut`,
      )}
      aria-pressed={courseUp}
      aria-hidden={shared && railFace.value === 'navin' ? true : undefined}
      onClick={() => {
        // The second touch within 2 s: the button turns into NavIn (G13).
        if (touchFace('gps') === 'navin') {
          buzz();
          hideZoom();
          navinRailTap();
          return;
        }
        boatTouch();
      }}
      {...press.handlers}
    >
      <span className="rail-icon">
        {markupToReact(courseUp ? BOAT_UP_SVG : BOAT_SVG)}
      </span>
      <GpsNavinSign face="gps" />
      {/* A touch unrolls ＋ and − at its right, under it upright (G7) */}
      <LongPressMark corner="top-right">
        <UnrollSign />
      </LongPressMark>
      <LongPressMark>
        {courseUp ? <BoatArrowSign /> : <BoatUpSign />}
      </LongPressMark>
    </Button>
  );
}

/**
 * Last fixed button of the left column, as low as the magnifier: a pin where
 * the boat is. Touched, it stays pressed in a moment, as a real button.
 * @returns The button.
 */
function PinButton() {
  useSignals();
  const tr = useTr();
  const [pressed, setPressed] = useState(0);
  // A long press opens « Marques ».
  const press = useLongPress(() => {
    buzz();
    go('marks');
  });
  const view = state.view.currentView.value;
  const here = view === 'marks';
  // A mark is saved only from the map of NavIn: elsewhere — the traces, the
  // marks, LiveMétéo, whose small maps are not it — the pin is pale and a
  // touch does nothing (its long press still opens « Marques »).
  const onMap = view === 'tracker';
  const idle = !here && !onMap;
  useEffect(() => {
    if (!pressed) return undefined;
    const timer = setTimeout(() => setPressed(0), PRESSED_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [pressed]);
  return (
    <Button
      type="button"
      noUiEdit
      className={[
        'rail-btn rail-bare rail-pin',
        pressed ? 'rail-pressed' : '',
        here ? 'menu-here' : '',
        idle ? 'rail-idle' : '',
        press.hit ? 'lp-hit' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={tr(
        here
          ? 'Retour à la carte'
          : idle
            ? 'Marque : sur une carte seulement · appui long : mes marques'
            : 'Point ici · appui long : mes marques',
      )}
      aria-pressed={pressed > 0}
      onClick={() => {
        // In « Marques », a touch saves nothing: back to the map, on the
        // boat at its usual zoom during a track.
        if (here) {
          buzz();
          go('tracker');
          if (state.view.tracking.value) setTimeout(boatArrowTap, MAP_BACK_MS);
          return;
        }
        if (idle) return;
        setPressed(Date.now());
        run(PIN_KEY);
      }}
      {...press.handlers}
    >
      <span className="rail-icon">
        <RailIcon name={PIN_KEY} />
      </span>
      {/* Its long press opens the list of the marks */}
      <ListSign />
    </Button>
  );
}

/** Time for the map to open before the dividers are laid on it. */
const MAP_OPEN_MS = 600;

function rulerButton(): HTMLElement | null {
  const map = shownMap() ?? tracker.current?.map;
  const box = map?.getContainer();
  return box?.isConnected && box.offsetParent !== null
    ? box.querySelector<HTMLElement>('.ruler-btn')
    : null;
}

/**
 * The dividers on the map shown, or on the map of the boat: one touch lays
 * them, the second measures several segments, the third takes them away.
 */
function toggleRuler(): void {
  const button = rulerButton();
  if (button) {
    button.click();
    return;
  }
  buzz();
  go('tracker');
  setTimeout(() => rulerButton()?.click(), MAP_OPEN_MS);
}

/**
 * The dividers, distance and course, at their fixed place in the right
 * column: lit while laid on the map.
 * @returns The button.
 */
function RulerButton() {
  useSignals();
  const tr = useTr();
  const on = rulerOn.value;
  // While several segments are measured, their sign blinks (Corban
  // 2/12/2026, rule G11).
  const multi = rulerMulti.value;
  // A long press turns the measure about (Corban 2/12/2026); the second
  // touch measures several segments.
  const press = useLongPress(() => {
    if (!flipRuler()) toast('Touchez le compas pour le poser sur la carte.');
  });
  const classes = ['rail-btn', 'rail-bare', 'rail-ruler'];
  if (on) classes.push('rail-on');
  if (press.hit) classes.push('lp-hit');
  return (
    <Button
      type="button"
      noUiEdit
      className={classes.join(' ')}
      aria-label={tr(
        'Compas : distance et cap · touchez encore : plusieurs segments · appui long : inverser le sens',
      )}
      aria-pressed={on}
      onClick={toggleRuler}
      {...press.handlers}
    >
      <span className="rail-icon">{markupToReact(DIVIDERS_ICON)}</span>
      <LongPressMark corner="top-left" blink={multi}>
        <SegmentsSign />
      </LongPressMark>
      <LongPressMark>
        <TurnSign />
      </LongPressMark>
    </Button>
  );
}

function openCalls(zone: 'ext' | 'int'): void {
  buzz();
  go('vhf', zone);
}

/**
 * « Prolonger » and « Nouvelle trace », buttons of the column beside START
 * (under it on T upright), for 3 s after START when the outing of the day
 * already has a track.
 * @returns The two buttons, or nothing.
 */
function StartChoice() {
  useSignals();
  const tr = useTr();
  if (!startChoice.value || state.view.tracking.value) return null;
  // As ＋ and −: 3 s fully shown, then 3 s fading out (rule G7).
  const fading = startChoiceFading.value ? ' fading' : '';
  return (
    <>
      <Button
        type="button"
        noUiEdit
        className={`rail-btn rail-extend${fading}`}
        id="railExtend"
        aria-label={tr('Prolonger la trace précédente')}
        onClick={chooseExtend}
      >
        <span className="rail-icon">↪</span>
        <span className="rail-label">{tr('Prolonger')}</span>
      </Button>
      <Button
        type="button"
        noUiEdit
        className={`rail-btn rail-new${fading}`}
        id="railNew"
        aria-label={tr('Nouvelle trace : repartir de zéro')}
        onClick={chooseNew}
      >
        <span className="rail-icon">⏺</span>
        <span className="rail-label">
          {tr('Nouvelle')}
          <span className="rail-word-more"> {tr('trace')}</span>
        </span>
      </Button>
    </>
  );
}

/**
 * START under NavIn: a short touch starts the track, then the button holds
 * every step of it; during a track Amarrage stands at its right; when the
 * outing of the day has a track, « Prolonger » and « Nouvelle trace » stand
 * at its right for 3 s.
 * @returns The line.
 */
function StartLine() {
  useSignals();
  const tr = useTr();
  const tracking = state.view.tracking.value;
  let start = <StartButton />;
  if (tracking) start = <TrackRailButton />;
  else if (trackDone.value) start = <TrackDoneButton />;
  return (
    <div className="rail-line rail-depart">
      {start}
      <StartChoice />
      {tracking ? (
        <Button
          type="button"
          noUiEdit
          className="rail-btn rail-bare rail-moor"
          aria-label={tr('Amarrage : fin de la trace, puis check-out')}
          onClick={() => {
            buzz();
            domainActions.moorNow();
          }}
        >
          <span className="rail-icon">{markupToReact(MOOR_SVG)}</span>
        </Button>
      ) : null}
    </div>
  );
}

/**
 * Last of the row of NavIn: at sea the VHF, a long press opens the phone
 * numbers (the handset then takes the button, the VHF goes small, and a long
 * press goes back); on a lake the phone.
 * @returns The button.
 */
function CommButton() {
  useSignals();
  const tr = useTr();
  const lake = navZone() === 'lac';
  const inCalls = state.view.currentView.value === 'vhf';
  // At sea, the phone numbers opened by a long press: the handset takes the
  // button, the VHF goes small; leaving the menu brings the VHF back.
  const phones = inCalls && state.view.viewArg.value === 'int';
  const press = useLongPress(() => openCalls(phones ? 'ext' : 'int'));
  const here = inCalls ? ' menu-here' : '';
  if (lake) {
    return (
      <Button
        type="button"
        noUiEdit
        className={`rail-btn rail-comm${here}`}
        aria-label={tr('Téléphone')}
        onClick={() => openCalls('int')}
      >
        <span className="rail-icon">
          <RailIcon name="phone" />
        </span>
      </Button>
    );
  }
  const [big, small] = phones ? ['phone', 'vhf'] : ['vhf', 'phone'];
  return (
    <Button
      type="button"
      noUiEdit
      className={`rail-btn rail-comm${here}${press.hit ? ' lp-hit' : ''}`}
      aria-label={tr(
        phones
          ? 'Téléphone · appui long : VHF'
          : 'VHF · appui long : téléphone',
      )}
      onClick={() => openCalls(phones ? 'int' : 'ext')}
      {...press.handlers}
    >
      <span className="rail-icon">
        <RailIcon name={big} />
      </span>
      <span className="rail-badge" aria-hidden="true">
        <RailIcon name={small} />
      </span>
    </Button>
  );
}

function RailButton({
  entry,
  onPick,
  className = '',
  label = '',
}: {
  entry: FunctionEntry;
  onPick: () => void;
  className?: string;
  label?: string;
}) {
  useSignals();
  const tr = useTr();
  const press = useLongPress(onPick);
  // Météo stays Météo during a track: LiveMétéo is inside its menu.
  const shown = entry;
  const { icon, label: words } = splitTitle(shown.title);
  const drawn = DRAWN.has(shown.key);
  // A clear drawing speaks for itself: no word under it.
  const bare = drawn;
  const classes = ['rail-btn'];
  if (className) classes.push(className);
  if (bare) classes.push('rail-bare');
  // Its menu is open: the button blinks yellow, as PréP.
  const weather = shown.key === 'weather';
  if (
    state.view.currentView.value === shown.key ||
    (weather && inMenu('weather'))
  ) {
    classes.push('menu-here');
  }
  // The weather check, as PréP: orange blinking while started, green once
  // every point is ticked (for the day).
  const check = weather
    ? wxCheckState(isLake() || navZone() === 'lac')
    : 'none';
  if (check === 'ok') classes.push('prep-ready', 'prep-ready-ok');
  if (check === 'part') classes.push('prep-held', 'menu-here');
  if (press.hit) classes.push('lp-hit');
  return (
    <Button
      type="button"
      noUiEdit
      className={classes.join(' ')}
      aria-label={bare ? tr(label || words) : undefined}
      onClick={() => {
        if (!weather) {
          run(shown.key);
          return;
        }
        // Météo is a menu button: one step back inside, then out.
        menuButtonPress(
          'weather',
          navBack,
          () => run('weather'),
          () =>
            state.view.currentView.value === 'weather' &&
            !state.view.viewArg.value,
        );
      }}
      {...press.handlers}
    >
      <span className="rail-icon">
        {drawn ? <RailIcon name={shown.key} /> : icon || '•'}
      </span>
      {bare ? null : <span className="rail-label">{tr(words)}</span>}
    </Button>
  );
}
