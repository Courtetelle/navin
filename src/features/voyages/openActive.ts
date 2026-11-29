import { go } from '../../shell/router.ts';
import { navZone, openVoyage, state } from '../../state/index.ts';

/**
 * Open the active cruise or outing, where « Bateau et croisière » sent
 * before (Corban, 29/11: that page is gone): its page, or one of its
 * chapters; none active, the list of the zone sailed in.
 * @param view - The chapter, the page of the cruise or outing by default.
 */
export function openActiveVoyage(view = 'voyage'): void {
  const { active, list } = state.data.voyageStore.peek();
  const voyage = list.find((item) => item.id === active);
  if (!voyage) {
    go(navZone() === 'lac' ? 'sorties' : 'voyages');
    return;
  }
  openVoyage(voyage.id);
  go(view);
}
