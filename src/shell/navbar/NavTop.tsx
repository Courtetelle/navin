import { signal } from '@preact/signals-react';
import { useSignals } from '@preact/signals-react/runtime';
import type { ReactNode, RefObject } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ExitIcon } from '../../components/shared/ExitIcon.tsx';
import { navTitleSlot } from '../../components/shared/navTitleSlot.ts';
import { useAutoRoll } from '../../components/shared/useAutoRoll.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { useRails } from '../../lib/useWide.ts';
import { VIEW_LABELS } from '../../model/views.ts';
import { state } from '../../state/index.ts';
import { hasBodyClass, setBodyClass } from '../bodyClass.ts';
import { backDestination, navigation, previousView } from '../router.ts';
import { MagnifierButton } from '../search/SearchButton.tsx';

import { PathLine } from './PathLine.tsx';
import { PrepLine } from './PrepLine.tsx';
import {
  backInHistory,
  navBack,
  navExit,
  navExitLabel,
  navExitView,
  navNext,
  navOk,
  navPillClick,
  pathSteps,
  stepBack,
} from './navActions.ts';
import {
  backName,
  fieldOwners,
  firstInDocument,
  navBackLabel,
  navBarShown,
  navEdit,
  navSteps,
  pageBackTarget,
  prepLineContent,
  screenName,
  validateTargets,
} from './navBarState.ts';
import { pathTrail } from './pathTrail.ts';
import { useExitHold } from './useExitHold.ts';

/** What legacy only refreshes while the bar is shown (nav.js:48 returns early). */
interface StickyNav {
  backLabel: string;
  hasSteps: boolean;
  pills: ReactNode;
  nextShown: boolean;
  lineHidden: boolean;
}

const sticky = signal<StickyNav>({
  backLabel: 'Retour',
  hasSteps: false,
  pills: null,
  nextShown: false,
  lineHidden: true,
});

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true">
      <path
        fill="currentColor"
        d="M3 21l1.2-5.2L15.6 4.4a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L8.2 19.8 3 21zm3-4.2-.5 2.7 2.7-.5L17.6 9.6l-2.2-2.2L6 16.8z"
      />
    </svg>
  );
}

/** The click after a touch that already acted is ignored this long. */
const SWALLOW_MS = 800;

function stop(event: Event): void {
  event.preventDefault();
  event.stopPropagation();
}

/** Ignore the next click anywhere (the touch already acted). */
function swallowNextClick(): void {
  globalThis.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => {
    globalThis.removeEventListener('click', stop, { capture: true });
  }, SWALLOW_MS);
}

/**
 * The nav bar under the top bar (`#navtop`, nav.js:10-96 and 1242-1336):
 * « ◀ Retour » (the page's own back button or the history), the PréP pills and
 * ▶, the green ✔ that validates a sheet, « Sortir » to the tab root, and the
 * PréP step line.
 * @returns The nav bar.
 */
export function NavTop() {
  useSignals();
  const tr = useTr();
  const shown = navBarShown.value;
  const view = state.view.currentView.value;
  const prepOn = hasBodyClass('prep-on');
  const steps = navSteps.value;
  const prepBar = prepOn ? steps?.prepBar : undefined;
  const validate = firstInDocument(validateTargets.value);
  const okShown =
    shown &&
    (Boolean(steps) ||
      Boolean(validate) ||
      (!prepOn && view !== 'prep' && fieldOwners.value > 0));
  // ◀ already goes back to the map: one button, not two to the same place.
  const backGo = pageBackTarget()?.element()?.dataset.go;
  const exitTwice =
    !steps && backGo === 'tracker' && navExitView() === 'tracker';
  const reference = useRef<HTMLDivElement>(null);
  const exitHold = useExitHold(Boolean(steps), () => steps?.onReset());
  const previous = sticky.value;
  const live: StickyNav = {
    backLabel: navBackLabel(
      pageBackTarget(),
      prepOn,
      VIEW_LABELS[backDestination()],
    ),
    hasSteps: Boolean(steps),
    pills: steps ? steps.pills : previous.pills,
    nextShown: Boolean(prepBar?.onNext),
    lineHidden: !steps,
  };
  const nav = shown ? live : previous;
  // The screens with the buttons around the map: a fixed title line, ◀ (only
  // back to a menu of choices, never to the map), the title of the page and,
  // on a page being filled in, ✔ alone (no exit to data).
  const rails = useRails();
  const plain = rails && shown && !nav.hasSteps && !nav.nextShown;
  const pageGo = pageBackTarget()?.element()?.dataset.go;
  const before = previousView();
  const pageStep = pageBackTarget() !== null && pageGo !== 'tracker';
  // The blue sign of coming back and the name of the screen it goes back to
  // (rule H5, Corban 3/12): no ◀, no « Retour » nor « Revenir ».
  // One step back (E1): the screen it was opened from, named as such.
  const throughHistory = plain && backInHistory();
  const name =
    throughHistory && before !== null && before !== pageGo
      ? screenName(before)
      : backName(nav.backLabel, pageGo, navigation.peek().from);
  const historyStep = before !== null && before !== 'tracker';
  const backHidden = plain && !pageStep && !historyStep;
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const backLabel = tr(nav.backLabel);
  const backReference = useRef<HTMLButtonElement>(null);
  const backRoll = useAutoRoll(
    backReference,
    backLabel,
    backLabel,
    nav.backLabel,
    okShown,
  );

  useLayoutEffect(() => {
    setBodyClass('has-navtop', shown);
    if (shown) setBodyClass('prep-top', Boolean(prepBar));
    // The magnifier sits between ◀ and Sortir when nothing else is there.
    setBodyClass(
      'nav-search',
      shown && !nav.hasSteps && !okShown && !nav.nextShown,
    );
    if (shown) keepSticky(live);
    setBodyClass('nav-plain', plain);
    placeTitle(plain ? slot : null);
  });
  useNavHeight(reference, shown);

  // The way there, from two steps deep (E8).
  const pathShown = plain && pathSteps().length + pathTrail.value.length >= 2;
  const classes = [
    nav.hasSteps && 'has-steps',
    okShown && 'has-ok',
    pathShown && 'has-path',
  ]
    .filter(Boolean)
    .join(' ');
  const lineContent = prepLineContent.value;
  return (
    <div
      id="navtop"
      hidden={!shown}
      className={classes || undefined}
      ref={reference}
    >
      <Button
        className={['btn', backRoll.className, plain ? 'nav-revenir' : '']
          .filter(Boolean)
          .join(' ')}
        id="navBack"
        ref={backReference}
        hidden={backHidden}
        onPointerDown={() => {
          // A page whose ◀ must answer a mere touch (data-instant): it goes
          // at once, and the click that follows is swallowed so it does not
          // land on the screen that opens.
          if (pageBackTarget()?.element()?.dataset.instant !== '1') return;
          swallowNextClick();
          navBack();
        }}
        onClick={() => {
          // One step back, to the screen it was opened from (E1).
          if (plain) stepBack();
          else navBack();
        }}
      >
        {plain ? (
          <>
            <ExitIcon back />
            <span className="nav-back-name">{tr(name)}</span>
          </>
        ) : null}
        {plain ? null : backRoll.content}
      </Button>
      {plain ? (
        <div
          id="navTitle"
          ref={setSlot}
          // A page that sends no title: the name of its screen.
          data-fallback={tr(VIEW_LABELS[view] ?? '')}
        />
      ) : null}
      <div
        id="navMid"
        className="prep-steps"
        hidden
        onClick={(event) => navPillClick(event.target)}
      >
        {nav.pills}
      </div>
      <Button
        className="btn"
        id="navNext"
        hidden={!nav.nextShown}
        onClick={navNext}
      >
        {tr('Suivant')}
      </Button>
      <Button
        className={navEdit.value ? 'btn nav-edit' : 'btn'}
        id="navOk"
        hidden={!okShown}
        aria-label={navEdit.value ? 'Modifier' : 'Valider'}
        onClick={(event) => {
          event.stopPropagation();
          navOk();
        }}
      >
        {navEdit.value ? <PencilIcon /> : '✔'}
      </Button>
      <div id="navSearchSlot">
        <MagnifierButton id="navSearch" />
      </div>
      <Button
        className={exitHold.holding ? 'btn holding' : 'btn'}
        id="navExit"
        hidden={exitTwice}
        onClick={(event) => {
          if (!exitHold.consumeClick(event)) navExit();
        }}
        {...exitHold.handlers}
      >
        {navExitLabel()}
      </Button>
      <Button className="btn primary" id="navAct" hidden />
      {lineContent === null ? null : (
        <PrepLine hidden={nav.lineHidden}>{lineContent}</PrepLine>
      )}
      {pathShown ? <PathLine /> : null}
    </div>
  );
}

/**
 * Keep what the nav bar showed last, for the moment it is hidden.
 * @param live - What it shows now.
 */
function keepSticky(live: StickyNav): void {
  if (!sameSticky(live, sticky.peek())) sticky.value = live;
}

/**
 * Where the page puts its title: the fixed title line, or nowhere.
 * @param target - The slot, or null.
 */
function placeTitle(target: HTMLDivElement | null): void {
  if (navTitleSlot.peek() !== target) navTitleSlot.value = target;
}

function sameSticky(first: StickyNav, second: StickyNav): boolean {
  return (
    first.backLabel === second.backLabel &&
    first.hasSteps === second.hasSteps &&
    first.pills === second.pills &&
    first.nextShown === second.nextShown &&
    first.lineHidden === second.lineHidden
  );
}

/**
 * Keep `--navtop-h` equal to the bar height, 0 when hidden (nav.js:1317-1321).
 * @param reference - The bar element.
 * @param shown - The bar is visible.
 */
function useNavHeight(
  reference: RefObject<HTMLDivElement | null>,
  shown: boolean,
): void {
  useLayoutEffect(() => {
    const bar = reference.current;
    if (!bar) return undefined;
    const set = () => {
      const style = document.documentElement.style;
      style.setProperty('--navtop-h', `${bar.hidden ? 0 : bar.offsetHeight}px`);
      // Where the title line ends: nothing of the page shows above it.
      style.setProperty(
        '--navtop-bottom',
        `${bar.hidden ? 0 : Math.ceil(bar.getBoundingClientRect().bottom)}px`,
      );
    };
    set();
    if (!globalThis.ResizeObserver) return undefined;
    const observer = new ResizeObserver(set);
    observer.observe(bar);
    globalThis.addEventListener('resize', set);
    return () => {
      observer.disconnect();
      globalThis.removeEventListener('resize', set);
    };
  }, [reference, shown]);
}
