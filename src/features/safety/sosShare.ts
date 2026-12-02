import type { SosLog } from '../../model/types.ts';

/** A SOS log ended this recently can still be shared from the SOS pages. */
export const SHARE_AFTER_END_MS = 3_600_000;

/**
 * The SOS log to share from a SOS page: the one running, else the one that
 * ended within the hour.
 * @param logs - The SOS logs.
 * @param now - Now (ms).
 * @returns The log, or null.
 */
export function sosLogToShare(
  logs: readonly SosLog[],
  now: number,
): SosLog | null {
  const running = logs.find((log) => !log.end);
  if (running) return running;
  let latest: SosLog | null = null;
  for (const log of logs) {
    const end = Date.parse(log.end ?? '');
    if (!Number.isFinite(end) || now - end > SHARE_AFTER_END_MS) continue;
    if (!latest || end > Date.parse(latest.end ?? '')) latest = log;
  }
  return latest;
}
