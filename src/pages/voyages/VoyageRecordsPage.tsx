import { useSignals } from '@preact/signals-react/runtime';

import { Button } from '../../components/shared/Button.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { NoVoyage } from '../../features/voyages/NoVoyage.tsx';
import { voyageBack } from '../../features/voyages/voyageWords.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { go } from '../../shell/router.ts';
import { alertLog, state } from '../../state/index.ts';

/**
 * Screen `vrecords` (a cruise or outing › Journaux): its SOS journal and its
 * journal of the alerts, what was given while it was active (Corban, 29/11).
 * @returns The screen content.
 */
export function VoyageRecordsPage() {
  useSignals();
  const tr = useTr();
  const voyage = state.data.voyages.value;
  const back = (
    <PageBack
      label={voyageBack()}
      data-go="voyage"
      onClick={() => {
        buzz();
        go('voyage');
      }}
    >
      {tr(voyageBack())}
    </PageBack>
  );
  if (!voyage.id) {
    return (
      <>
        {back}
        <NoVoyage />
      </>
    );
  }
  const word = voyage.lake ? 'sortie' : 'croisière';
  const sos = state.data.sosLogs.value.filter(
    (log) => log.voyage === voyage.id,
  ).length;
  const alerts = alertLog.value.filter(
    (alert) => alert.voyage === voyage.id,
  ).length;
  const tiles = [
    {
      key: 'soslogs',
      title: '🆘 Journal SOS',
      sub: sos > 0 ? `${sos} log${sos > 1 ? 's' : ''}` : 'aucun log SOS',
    },
    {
      key: 'alerts',
      title: '🔔 Journal des alertes',
      sub:
        alerts > 0
          ? `${alerts} alerte${alerts > 1 ? 's' : ''}`
          : 'aucune alerte',
    },
  ];
  return (
    <>
      {back}
      <PageTitle
        helps={[
          `Les logs SOS et les alertes données pendant que la ${word} est active la rejoignent tout seuls. Tous les journaux restent aussi dans data › Tous les journaux SOS et Tous les journaux des alertes.`,
        ]}
      >
        📓 Journaux
      </PageTitle>
      <div className="row more-grid data-tiles">
        {tiles.map((tile) => (
          <Button
            key={tile.key}
            className="btn big"
            data-go={tile.key}
            data-tile={`journal-${tile.key}`}
            onClick={() => {
              buzz();
              go(tile.key, voyage.id);
            }}
          >
            {tr(tile.title)}
            <small>{tr(tile.sub)}</small>
          </Button>
        ))}
      </div>
    </>
  );
}
