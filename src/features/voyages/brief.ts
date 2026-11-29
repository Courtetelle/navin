import { BRIEF_NAME } from '../../model/checklistBases.ts';
import { go } from '../../shell/router.ts';
import { state } from '../../state/index.ts';
import { ckDefs } from '../checklists/index.ts';

/**
 * Open the safety briefing (Corban, 29/11: in each cruise and outing, no
 * longer in PréP): the one of the navigation open, to tick with the crew;
 * without one, its model in data › Check-lists.
 */
export function openBrief(): void {
  if (state.data.cruise.peek()) {
    const brief = ckDefs().find(([, , name]) => name === BRIEF_NAME);
    go('checklist', brief ? brief[0] : 'dep');
    return;
  }
  const base = state.data.ckLib.peek().find((item) => item.seed === 'brief');
  go('ckbases', base?.id ?? null);
}
