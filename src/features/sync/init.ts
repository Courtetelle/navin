import { effect } from '@preact/signals-react';

import { state } from '../../state/index.ts';

import { installFlingSync } from './flingSync.ts';
import { syncReady, syncRound } from './syncEngine.ts';

/**
 * While NavIn is shown, a look at the relay this often (a few reads there,
 * whose free plan allows 100 000 a day); coming back on screen or a list
 * swiped hard looks at once.
 */
const LOOK_MS = 5 * 60 * 1000;
/** The first round waits for the start of NavIn. */
const FIRST_MS = 8000;

// The synchronisation runs by itself: at the start, every 5 minutes while
// NavIn is shown, when it comes back on screen or goes away, and when a
// recording ends (the track kept waiting is merged then). Each round reads
// what the others sent; what changed here leaves every 15 minutes at most,
// and at once when NavIn goes away (see syncEngine).
setTimeout(() => {
  void syncRound();
}, FIRST_MS);
setInterval(() => {
  if (document.visibilityState === 'visible') void syncRound();
}, LOOK_MS);
document.addEventListener('visibilitychange', () => {
  // Going away (another app, the screen off, NavIn closed): what changed
  // here leaves at once — otherwise it would wait until NavIn is shown again
  // on this device. Nothing changed, nothing is written: each pack is a
  // write on the relay, 1 000 a day (see syncEngine).
  void syncRound(document.visibilityState === 'hidden' ? 'leave' : 'auto');
});
let wasTracking = state.view.tracking.peek();
effect(() => {
  const tracking = state.view.tracking.value;
  // The recording ended: its track leaves at once.
  if (wasTracking && !tracking) void syncRound('now');
  wasTracking = tracking;
});
// A list swiped hard up or down: the news of the other devices at once,
// quietly in the background; what changed here leaves as when going away.
installFlingSync(() => {
  if (syncReady()) void syncRound('soon');
});
