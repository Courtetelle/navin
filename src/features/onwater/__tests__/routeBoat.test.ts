import { beforeEach, expect, test } from 'vitest';

import { emptyPolar } from '../../../model/polars.ts';
import {
  createVoyage,
  initState,
  setActiveVoyage,
  state,
  updateBoat,
  updateVoyageStore,
} from '../../../state/index.ts';
import { createMemoryStorage } from '../../../storage/memoryStorage.ts';
import { routeBoat } from '../forecastBoat.ts';

const polar = { polar: emptyPolar(), from: 'hand', label: '', coef: 1, at: '' };

beforeEach(() => {
  initState(createMemoryStorage({}));
});

/**
 * A cruise in June 2027 sailed by the first boat, with a polar.
 * @returns The cruise id and the boat id.
 */
function juneCruise(): { voyage: string; boat: string } {
  const boat = state.data.boats.value[0]?.id ?? '';
  updateBoat(boat, (draft) => {
    draft.polar = polar;
  });
  const voyage = createVoyage(['boat'], false).id;
  updateVoyageStore((draft) => {
    const own = draft.list.find((one) => one.id === voyage);
    if (own) own.boat = boat;
  });
  return { voyage, boat };
}

test('a route sails with the boat of its cruise, whatever the day (Corban, 13/12)', () => {
  const { voyage, boat } = juneCruise();
  expect(routeBoat({ voyage } as never, undefined)?.id).toBe(boat);
});

test('a route of no cruise sails with the boat of the active cruise', () => {
  const { voyage, boat } = juneCruise();
  setActiveVoyage(voyage);
  expect(routeBoat({} as never, undefined)?.id).toBe(boat);
});

test('without a polar, the forecast boat stays', () => {
  const { voyage, boat } = juneCruise();
  updateBoat(boat, (draft) => {
    delete draft.polar;
  });
  const other = state.data.boats.value[1];
  expect(routeBoat({ voyage } as never, other)).toBe(other);
});
