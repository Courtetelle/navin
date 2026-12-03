import { uid } from '../../lib/format.ts';
import { toast, updateCrewSets } from '../../state/index.ts';
import { delPhoto, putPhoto, shrinkPhoto } from '../../storage/photos.ts';
import { throwAway } from '../trash/trash.ts';

/** Where a crew keeps a photo: its medallion or its group photo. */
type CrewPhotoKey = 'medal' | 'photo';

function photoOf(
  sets: ReadonlyArray<Record<string, unknown> & { id: string }>,
  setId: string,
  key: CrewPhotoKey,
): string | undefined {
  const value = sets.find((set) => set.id === setId)?.[key];
  return typeof value === 'string' ? value : undefined;
}

async function store(
  setId: string,
  file: File,
  previous: string | undefined,
): Promise<void> {
  try {
    const photo = uid();
    await putPhoto(photo, await shrinkPhoto(file));
    if (previous) void delPhoto(previous);
    updateCrewSets((sets) => {
      const set = sets.find((item) => item.id === setId);
      if (set) set.medal = photo;
    });
    toast('📷 Médaillon de l’équipage ajouté');
  } catch {
    toast('Photo impossible à enregistrer');
  }
}

/**
 * Choose the medallion of a crew, as the one of a cruise (Corban, 29/11):
 * photo library, file or camera.
 * @param setId - The crew of data › Équipages.
 * @param previous - Its medallion now, replaced.
 */
export function pickCrewMedal(setId: string, previous?: string): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) void store(setId, file, previous);
  });
  input.click();
}

/**
 * Remove the medallion or the group photo of a crew (Corban, 29/11).
 * @param sets - The crews.
 * @param setId - The crew.
 * @param key - The medallion or the group photo.
 */
export function removeCrewPicture(
  sets: ReadonlyArray<Record<string, unknown> & { id: string }>,
  setId: string,
  key: CrewPhotoKey,
): void {
  const photo = photoOf(sets, setId, key);
  if (!photo) return;
  const set = sets.find((item) => item.id === setId);
  throwAway(
    'photos',
    photo,
    key === 'photo' ? 'Photo de groupe' : 'Médaillon d’équipage',
    {
      owner: 'crewSet',
      ownerId: setId,
      item: photo,
      key,
      cap: set?.photoCap,
    },
  );
  void delPhoto(photo);
  updateCrewSets((list) => {
    const set = list.find((item) => item.id === setId);
    if (!set) return;
    if (key === 'photo') {
      delete set.photo;
      delete set.photoCap;
    } else {
      delete set.medal;
    }
  });
  toast(key === 'photo' ? 'Photo de groupe supprimée' : 'Médaillon supprimé');
}
