import { useSignals } from '@preact/signals-react/runtime';
import type { ReactElement } from 'react';

import { MasterCheck } from '../../components/shared/MasterCheck.tsx';

import { pickKind, picked, togglePickAll } from './listPick.ts';
import type { ListKind } from './types.ts';

/**
 * The master box « Tout » at the head of a list picking its lines (rule
 * F11), as in the Partager window: checks every line shown, or unchecks them
 * all.
 * @param props - The list and the lines shown.
 * @param props.kind - The list.
 * @param props.ids - The ids of the lines shown (after the search).
 * @returns The box, or null when the list is not picking.
 */
export function PickAll({
  kind,
  ids,
}: {
  kind: ListKind;
  ids: readonly string[];
}): ReactElement | null {
  useSignals();
  if (pickKind.value !== kind || ids.length === 0) return null;
  const chosen = new Set(picked.value);
  return (
    <MasterCheck
      checked={ids.filter((id) => chosen.has(id)).length}
      total={ids.length}
      attribute="data-lxpickall"
      onClick={() => togglePickAll(ids)}
    />
  );
}
