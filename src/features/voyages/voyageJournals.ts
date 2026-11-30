/*
 * The journals of a cruise or outing: the SOS logs and the alerts given
 * while it was active (tagged with its id), and the older ones, untagged,
 * given between its dates « Du » and « Au » (Corban, 30/11).
 */
import type { AlertRecord } from '../../model/alertLog.ts';
import { localDay } from '../../model/alertLog.ts';
import type { SosLog } from '../../model/logTypes.ts';
import { alertLog, state } from '../../state/index.ts';

/** What a journal needs of its cruise. */
interface JournalVoyage {
  id: string;
  info: Readonly<Record<string, string>>;
}

/**
 * Whether a record belongs to a cruise or outing.
 * @param voyage - The cruise.
 * @param tagged - The cruise the record was given in, if known.
 * @param at - When it was given, ISO.
 * @returns True when it is one of its.
 */
export function inVoyage(
  voyage: JournalVoyage,
  tagged: string | undefined,
  at: string,
): boolean {
  if (tagged) return tagged === voyage.id;
  const from = voyage.info.du?.trim() ?? '';
  const to = voyage.info.au?.trim() ?? '';
  if (!from || !to) return false;
  const day = localDay(at);
  return day !== '' && day >= from && day <= to;
}

/**
 * A cruise or outing by its id.
 * @param id - Its id.
 * @returns It, or undefined.
 */
export function voyageById(id: string): JournalVoyage | undefined {
  return state.data.voyageStore.value.list.find((item) => item.id === id);
}

/**
 * The alerts of a cruise or outing.
 * @param voyage - The cruise.
 * @returns Its alerts.
 */
export function voyageAlerts(voyage: JournalVoyage): AlertRecord[] {
  return alertLog.value.filter((alert) =>
    inVoyage(voyage, alert.voyage, alert.t),
  );
}

/**
 * The SOS logs of a cruise or outing.
 * @param voyage - The cruise.
 * @returns Its logs.
 */
export function voyageSosLogs(voyage: JournalVoyage): SosLog[] {
  return state.data.sosLogs.value.filter((log) =>
    inVoyage(voyage, log.voyage, log.start),
  );
}
