/*
 * How the records kept by their own features come back from the Poubelle
 * (rule D1 of docs/STYLE.md, lot 2b): ports, numbers, entries of the logbook,
 * notes and documents of a cruise, documents and photos.
 */

import { produce } from 'immer';

import type { Entry } from '../../model/entryTypes.ts';
import type { Cruise, PhotoReference } from '../../model/types.ts';
import type {
  VoyageDoc,
  VoyagePlan,
  VoyageQuestion,
} from '../../model/voyages.ts';
import {
  boatById,
  patchVoyage,
  state,
  updateBoat,
  updateCrewSets,
  updateCruise,
} from '../../state/index.ts';
import { store } from '../../storage/store.ts';
import type { BoatDocument } from '../boats/boatDocs.ts';
import type { MemberPhoto } from '../crew/avatar.ts';
import { restoreFichePhoto } from '../crew/fichePhotoActions.ts';
import { purgeBinnedDoc, unbinDoc } from '../onwater/docStore.ts';
import type { SavedPhone } from '../safety/phoneBook.ts';
import { restorePhone } from '../safety/phoneBook.ts';
import type { HomePort } from '../voyages/homePorts.ts';
import { restoreHomePort } from '../voyages/homePorts.ts';

import { registerTrashKind } from './trash.ts';

const NO_CRUISE = 'Sa navigation n’est plus là : la récupérer d’abord';
const NO_VOYAGE = 'Sa croisière n’est plus là : la récupérer d’abord';
const NO_BOAT = 'Son bateau n’est plus là : le récupérer d’abord';
const NO_CREW = 'Son équipage n’est plus là : le récupérer d’abord';

/** Where a document or a photo was. */
type Owned =
  | { owner: 'voyage'; ownerId: string; item: VoyageDoc | string }
  | { owner: 'boat'; ownerId: string; item: BoatDocument }
  | { owner: 'member'; ownerId: string; item: MemberPhoto }
  | { owner: 'cruise'; ownerId: string; item: PhotoReference }
  | {
      owner: 'crewSet';
      ownerId: string;
      item: string;
      key: 'medal' | 'photo';
      cap?: string;
    };

/**
 * Change a navigation, open or not, without making it the current one.
 * @param id - Its id.
 * @param recipe - The change.
 * @returns Whether it was there.
 */
function changeCruise(id: string, recipe: (cruise: Cruise) => void): boolean {
  if (state.data.cruise.peek()?.id === id) return updateCruise(recipe);
  const key = `ldb.cruise.${id}`;
  const saved = store.get<Cruise | null>(key, null);
  if (!saved) return false;
  return store.set(key, {
    ...produce(saved, recipe),
    updated: new Date().toISOString(),
  });
}

function hasVoyage(id: string): boolean {
  return state.data.voyageStore.peek().list.some((item) => item.id === id);
}

function putBackOwned(content: Owned): true | string {
  switch (content.owner) {
    case 'voyage': {
      const { ownerId, item } = content;
      if (!hasVoyage(ownerId)) return NO_VOYAGE;
      patchVoyage(ownerId, (voyage) => {
        if (typeof item === 'string') {
          voyage.photo = item;
          return;
        }
        if (!voyage.docs.some((doc) => doc.id === item.id)) {
          voyage.docs.push(item);
        }
        voyage.docsGone = (voyage.docsGone ?? []).filter(
          (id) => id !== item.id,
        );
      });
      return true;
    }
    case 'boat': {
      const { ownerId, item } = content;
      if (!boatById(ownerId)) return NO_BOAT;
      updateBoat(ownerId, (boat) => {
        const docs = (boat.docs ?? []) as BoatDocument[];
        if (!docs.some((doc) => doc.id === item.id)) {
          boat.docs = [...docs, item];
        }
      });
      return true;
    }
    case 'member': {
      return restoreFichePhoto(content.ownerId, content.item);
    }
    case 'cruise': {
      const { ownerId, item } = content;
      return changeCruise(ownerId, (cruise) => {
        const photos = cruise.photos ?? [];
        if (!photos.some((photo) => photo.id === item.id)) {
          cruise.photos = [...photos, item];
        }
      })
        ? true
        : NO_CRUISE;
    }
    case 'crewSet': {
      const { ownerId, item, key, cap } = content;
      if (!state.data.crewSets.peek().some((set) => set.id === ownerId)) {
        return NO_CREW;
      }
      updateCrewSets((sets) => {
        const set = sets.find((one) => one.id === ownerId);
        if (!set) return;
        set[key] = item;
        if (key === 'photo' && cap) set.photoCap = cap;
      });
      return true;
    }
    default: {
      return NO_VOYAGE;
    }
  }
}

/** Register the kinds kept by their own features. */
export function registerTrashKinds(): void {
  registerTrashKind('ports', {
    putBack: (content) => restoreHomePort(content as HomePort),
  });
  registerTrashKind('phones', {
    putBack: (content) => restorePhone(content as SavedPhone),
  });
  registerTrashKind('entries', {
    putBack: (content) => {
      const { cruiseId, entry } = content as { cruiseId: string; entry: Entry };
      return changeCruise(cruiseId, (cruise) => {
        if (!cruise.entries.some((item) => item.id === entry.id)) {
          cruise.entries = [...cruise.entries, entry].toSorted((a, b) =>
            a.t.localeCompare(b.t),
          );
        }
        cruise.deleted = ((cruise.deleted ?? []) as string[]).filter(
          (id) => id !== entry.id,
        );
      })
        ? true
        : NO_CRUISE;
    },
  });
  registerTrashKind('plans', {
    putBack: (content) => {
      const { voyageId, item } = content as {
        voyageId: string;
        item: VoyagePlan;
      };
      if (!hasVoyage(voyageId)) return NO_VOYAGE;
      patchVoyage(voyageId, (voyage) => {
        const plans = voyage.plans ?? [];
        if (!plans.some((plan) => plan.id === item.id)) {
          voyage.plans = [...plans, item];
        }
      });
      return true;
    },
  });
  registerTrashKind('questions', {
    putBack: (content) => {
      const { voyageId, item } = content as {
        voyageId: string;
        item: VoyageQuestion;
      };
      if (!hasVoyage(voyageId)) return NO_VOYAGE;
      patchVoyage(voyageId, (voyage) => {
        const questions = voyage.questions ?? [];
        if (!questions.some((question) => question.id === item.id)) {
          voyage.questions = [...questions, item];
        }
      });
      return true;
    },
  });
  registerTrashKind('docs', {
    putBack: (content) => putBackOwned(content as Owned),
  });
  registerTrashKind('photos', {
    putBack: (content) => putBackOwned(content as Owned),
  });
  registerTrashKind('files', {
    putBack: (content) => unbinDoc((content as { id: string }).id),
    purge: purgeBinnedDoc,
  });
}
