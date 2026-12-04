import { untracked } from '@preact/signals-react';
import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { EmptyList } from '../../components/shared/EmptyList.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { ListPublishRow } from '../../features/publish/index.ts';
import { SosEndButton } from '../../features/safety/SosEndButton.tsx';
import { SosShareButton } from '../../features/safety/SosShareButton.tsx';
import { useRedraw } from '../../features/safety/useRedraw.ts';
import {
  inVoyage,
  voyageById,
  voyageSosLogs,
} from '../../features/voyages/voyageJournals.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { useNavFields } from '../../shell/navbar/navHooks.ts';
import { go } from '../../shell/router.ts';
import { sosLogActive, state } from '../../state/index.ts';

import { EndedLog } from './EndedLog.tsx';
import { ActiveHeading, SosEvents } from './SosEvents.tsx';

/**
 * Screen `soslogs` (legacy `VIEWS.soslogs`): the running procedure and the
 * ended logs, whose deletion asks for a password.
 * @returns The screen content.
 */
export function SoslogsPage() {
  useSignals();
  useNavFields();
  const { version, redraw: redrawScreen } = useRedraw();
  const [openLog, setOpenLog] = useState<string | null>(null);
  const redraw = (open: string | null = null) => {
    setOpenLog(open);
    redrawScreen();
  };
  return <SosLogsContent key={version} openLog={openLog} onRedraw={redraw} />;
}

interface SosLogsContentProps {
  /** Log whose details stay open. */
  openLog: string | null;
  onRedraw: (open?: string | null) => void;
}

function SosLogsContent({ openLog, onRedraw }: SosLogsContentProps) {
  const tr = useTr();
  // From a cruise or outing › Journaux: only its logs (Corban, 29/11).
  const arg: unknown = state.view.viewArg.value;
  const mine =
    typeof arg === 'string' && arg ? (voyageById(arg) ?? null) : null;
  const { active, ended } = untracked(() => readScreen(mine));
  return (
    <>
      <PageBack
        label={mine ? '◀ Journaux' : '◀ data'}
        data-go={mine ? 'vrecords' : 'more'}
        onClick={() => {
          buzz();
          go(mine ? 'vrecords' : 'more');
        }}
      >
        {tr(mine ? '◀ Journaux' : '◀ data')}
      </PageBack>
      <PageTitle
        helps={[
          'Dès qu’on touche SOS, un log démarre tout seul et note chaque action avec l’heure et la position. Si on quitte l’appli, il se met en pause et repart à la réouverture. Seule la « Fin de procédure SOS » (appui long, puis confirmer) l’arrête.',
        ]}
      >
        {mine ? '🆘 Journal SOS' : '🆘 Tous les journaux SOS'}
      </PageTitle>
      {active ? (
        <div className="mob-live">
          <ActiveHeading log={active} />
          <SosEvents log={active} />
          <SosEndButton onEnded={() => onRedraw()} />
          <SosShareButton />
        </div>
      ) : null}
      {ended.length === 0 && !active ? (
        <EmptyList>Aucun log SOS pour l’instant.</EmptyList>
      ) : null}
      {ended.map((log) => (
        <EndedLog
          key={log.id}
          log={log}
          open={openLog === log.id}
          onRedraw={onRedraw}
        />
      ))}
      {mine ? null : <ListPublishRow kind="soslogs" />}
    </>
  );
}

function readScreen(
  voyage: { id: string; info: Record<string, string> } | null,
) {
  const ended = [];
  const logs = voyage ? voyageSosLogs(voyage) : state.data.sosLogs.value;
  for (const log of logs) {
    if (log.end) ended.unshift(log);
  }
  const active = sosLogActive();
  return {
    active:
      active && (!voyage || inVoyage(voyage, active.voyage, active.start))
        ? active
        : null,
    ended,
  };
}
