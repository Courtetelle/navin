import { go } from '../../shell/router.ts';
import { noteRevived } from '../sync/index.ts';

import { registerTrashKinds } from './kinds.ts';
import { watchTrash, whenOpenTrash, whenRestored } from './trash.ts';

// What leaves a list goes to the Poubelle (Paramétrages), 30 days; what comes
// back from it comes back on the other devices too.
whenRestored(noteRevived);
// « 🗑 Poubelle » of a deletion message and the Données tile (rule D7).
whenOpenTrash(() => go('settings', 'trash'));
registerTrashKinds();
watchTrash();
