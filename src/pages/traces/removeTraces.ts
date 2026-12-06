import { drawTrkList } from '../../features/map/traceList.ts';
import { deleteTrace } from '../../features/prep/index.ts';

/**
 * The part of a record a trace is, from its id.
 * @param id - `cruise` or `cruise#part`.
 * @returns The part, 0 for a whole record.
 */
function partOf(id: string): number {
  return Number(id.split('#', 2)[1] ?? 0);
}

/**
 * Delete several traces at once (rule F11): the parts of one record from the
 * last, so that the numbers of the others hold.
 * @param ids - Their ids, `cruise` or `cruise#part`.
 * @returns How many.
 */
export function removeTraces(ids: readonly string[]): number {
  const ordered = ids.toSorted(
    (first, second) => partOf(second) - partOf(first),
  );
  const count = ordered.filter((id) => deleteTrace(id)).length;
  if (count > 0) drawTrkList();
  return count;
}
