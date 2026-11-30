import { useEffect } from 'react';

import { openActiveVoyage } from '../../features/voyages/openActive.ts';

/**
 * Screen `info`, once « Bateau et croisière »: gone (Corban, 29/11), its
 * values live in the active cruise or outing and its boat. An old link
 * opens the active one.
 * @returns Nothing.
 */
export function InfoPage() {
  useEffect(() => {
    openActiveVoyage();
  }, []);
  return null;
}
