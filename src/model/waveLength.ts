/*
 * The period of the waves always comes with the length between the crests,
 * and whether that length is computed or measured (Corban, 13/12/2026):
 * « houle O 1 m, 10 s (156 m entre les crêtes, calculé) ». NavIn computes
 * it from the period, in deep water (L = g T² / 2π); a buoy that measures
 * the length would say « mesuré ».
 */

/** Gravity, m/s². */
const G = 9.81;

/**
 * The length between the crests of a wave in deep water.
 * @param period - Period, s.
 * @returns Length, m.
 */
export function crestLength(period: number): number {
  return (G * period * period) / (2 * Math.PI);
}

/**
 * « 156 m entre les crêtes, calculé ».
 * @param period - Period, s.
 * @param measured - The length was measured, not computed.
 * @returns The words.
 */
export function crestWords(period: number, measured = false): string {
  return `${Math.round(crestLength(period))} m entre les crêtes, ${measured ? 'mesuré' : 'calculé'}`;
}
