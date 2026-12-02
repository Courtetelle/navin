import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { ShareButton } from '../../components/shared/ShareButton.tsx';
import { state } from '../../state/index.ts';
import { openListPublish } from '../publish/index.ts';

import { sosLogToShare } from './sosShare.ts';

/**
 * « 📤 Partager » at the very end of a SOS page, under « Fin de procédure
 * SOS »: the SOS log, its actions with their times and positions, sent as
 * an image (WhatsApp) or a PDF (Corban 2/12/2026: no exception to
 * « Partager last » for the SOS).
 * @returns The button, or nothing without a SOS log to share.
 */
export function SosShareButton() {
  useSignals();
  // The page is drawn again at each step of the SOS: the time of its drawing.
  const [now] = useState(() => Date.now());
  const log = sosLogToShare(state.data.sosLogs.value, now);
  if (!log) return null;
  return (
    <ButtonRow className="row sos-share-row">
      <ShareButton
        data-sosshare={log.id}
        onShare={(format) => openListPublish('soslogs', log.id, format)}
      />
    </ButtonRow>
  );
}
