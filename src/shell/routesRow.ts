import { makeUnroll } from '../lib/unroll.ts';

const routes = makeUnroll();

/**
 * In the column: Nouvelle route and Routages météo unrolled by Routes. They
 * roll back on their own as ＋ and − of the boat (rule G7, Corban
 * 12/12/2026).
 */
export const routesRowOpen = routes.shown;
/** They are fading out. */
export const routesRowFading = routes.fading;

/** Unroll Nouvelle route and Routages météo for a moment. */
export function openRoutesRow(): void {
  routes.show();
}

/** Roll them back at once. */
export function closeRoutesRow(): void {
  routes.hide();
}
