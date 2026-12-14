import { effect } from '@preact/signals-react';

import { setLakeOpen } from '../../shell/routing.ts';
import type { TrackPoint } from '../../state/index.ts';
import {
  endTraceVoyage,
  startTraceVoyage,
  state,
  traceCutTimes,
  traceVoyagesVersion,
  whenHeldRanks,
} from '../../state/index.ts';
import { store } from '../../storage/store.ts';
import { savedRoutings } from '../map/routingState.ts';
import { traceListVersion } from '../map/traceList.ts';

import { heldTops } from './numberPlan.ts';
import { binnedCodes, numberRecords } from './numbering.ts';
import { openIsLake } from './voyageWords.ts';

// The back button of an outing goes to « Sorties lacustres ».
setLakeOpen(openIsLake);

// A trace recorded while a cruise or outing is active is classed in it.
let recording: string | null = null;
effect(() => {
  const tracking = state.view.tracking.value;
  const cruise = state.data.cruise.peek();
  if (tracking && cruise && recording !== cruise.id) {
    recording = cruise.id;
    startTraceVoyage(
      cruise.id,
      Date.now(),
      state.data.voyageStore.peek().active,
    );
  } else if (!tracking && recording) {
    const id = recording;
    recording = null;
    const track = store.get<TrackPoint[]>(`ldb.track.${id}`, []);
    const first = track[0]?.[0];
    endTraceVoyage([
      ...(typeof first === 'number' ? [first] : []),
      ...traceCutTimes(id),
    ]);
  }
});

// A new cruise takes the rank after the highest one still held, in the list
// or the Poubelle (F16, Corban 13/12).
whenHeldRanks(() => heldTops(binnedCodes()));

// Every cruise, outing, trace, route, routing and mark is numbered (F16),
// a moment after each change of them; once all are, nothing is written.
let numbering: ReturnType<typeof setTimeout> | undefined;
effect(() => {
  const seen = [
    state.data.voyageStore.value,
    state.data.routes.value,
    state.data.marks.value,
    state.data.index.value,
    savedRoutings.value,
    traceListVersion.value,
    traceVoyagesVersion.value,
  ];
  if (seen.length === 0) return;
  clearTimeout(numbering);
  numbering = setTimeout(numberRecords, 1500);
});
