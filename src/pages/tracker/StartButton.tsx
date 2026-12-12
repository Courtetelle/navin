import { useSignals } from '@preact/signals-react/runtime';

import { Button } from '../../components/shared/Button.tsx';
import {
  LongPressMark,
  UnrollSign,
} from '../../components/shared/LongPressMark.tsx';
import { markupToReact } from '../../components/shared/markupToReact.ts';
import { useLongPress } from '../../components/shared/useLongPress.ts';
import { startUnrolls } from '../../features/prep/index.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { go } from '../../shell/router.ts';
import { domainActions } from '../../shell/topbar/tabDisplays.ts';
import { START_SVG } from '../../shell/topbar/tabIcons.ts';

import { ListSign } from './ListSign.tsx';

/**
 * START: a touch starts the track, or unrolls « Prolonger » and « Nouvelle
 * trace » when the outing of the day has one (its small arrow top right,
 * rule G7); a long press opens all the routes (Corban 12/12/2026; the
 * traces stay in Données).
 * @returns The button.
 */
export function StartButton() {
  useSignals();
  const tr = useTr();
  const press = useLongPress(() => go('routes'));
  return (
    <Button
      type="button"
      noUiEdit
      className={`rail-btn rail-start${press.hit ? ' lp-hit' : ''}`}
      aria-label={tr(
        'START : démarrer la trace · appui long : Toutes les routes',
      )}
      onClick={() => {
        buzz();
        domainActions.quickStart();
      }}
      {...press.handlers}
    >
      <span className="rail-icon">{markupToReact(START_SVG)}</span>
      {startUnrolls() ? (
        <LongPressMark corner="top-right">
          <UnrollSign />
        </LongPressMark>
      ) : null}
      {/* Its long press opens all the routes */}
      <ListSign />
    </Button>
  );
}
