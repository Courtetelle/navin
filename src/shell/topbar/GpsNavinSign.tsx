import { useSignals } from '@preact/signals-react/runtime';

import {
  BoatArrowSign,
  BoatUpSign,
  LongPressMark,
  NavinSign,
} from '../../components/shared/LongPressMark.tsx';
import { mapOrientation } from '../../features/map/mapOrientation.ts';
import { useRails } from '../../lib/useWide.ts';
import type { RailFace } from '../gpsNavin.ts';
import { railFace } from '../gpsNavin.ts';

/**
 * The top left sign of the button the boat and NavIn share around the map
 * (rules G12 and G13, Corban 12/12/2026; on T and P too since 17/12): what two touches within 2 s turn it into. On
 * the boat, the mast and sail of NavIn; on NavIn, the arrow of the boat as it comes
 * back: blue and leaning north up, red and upright course up. It blinks
 * while NavIn shows, the face a second touch brings (rule G11).
 * @param props - The face it stands on.
 * @param props.face - The boat or NavIn.
 * @returns The sign, or nothing where the two have their own buttons.
 */
export function GpsNavinSign({ face }: { face: RailFace }) {
  useSignals();
  const shared = useRails();
  if (!shared) return null;
  let sign = <NavinSign />;
  if (face === 'navin') {
    sign = mapOrientation() === 'course' ? <BoatUpSign /> : <BoatArrowSign />;
  }
  return (
    <LongPressMark corner="top-left" blink={railFace.value === 'navin'}>
      {sign}
    </LongPressMark>
  );
}
