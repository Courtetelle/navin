import { useTr } from '../../i18n/useTr.ts';
import { utcMark } from '../../lib/clockMode.ts';
import { fmtWhen } from '../../lib/format.ts';
import { useOnline } from '../../lib/useOnline.ts';
import type { NearAnalysis } from '../../model/analysis.ts';

/**
 * Off the network, a layer of the bulletin says that its maps come from the
 * analysis kept on the phone, and from when (rule H6, lot 7).
 * @param props - The analysis.
 * @param props.near - The analysis the layer reads.
 * @param props.now - Now, epoch ms.
 * @returns The line, or nothing online.
 */
export function KeptNote({ near, now }: { near: NearAnalysis; now: number }) {
  const tr = useTr();
  const online = useOnline();
  if (online) return null;
  return (
    <p className="bl-missing" data-layer-kept>
      {tr(
        `⚠ Hors réseau : cartes gardées sur l’appareil, analyse de ${near.place} faite à ${fmtWhen(near.at, now)}${utcMark()}.`,
      )}
    </p>
  );
}
