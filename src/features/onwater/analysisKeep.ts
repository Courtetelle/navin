/*
 * Keep a version of the analysis on the phone (rule H6 of the bulletins,
 * lot 7): its page, its maps, its annotated maps and its plans and
 * sections go to the service worker's analysis cache when fetched once, so
 * the layers of the bulletin open off the network, from the last run read.
 */

import { VERSIONS_DIR } from '../../model/analysis.ts';

import { readKey, writeKey } from './analysisFollow.ts';

const KEPT_KEY = 'navin-analyse-kept';
/** The versions kept, newest first. */
const KEPT_MOST = 6;

/** The versions being fetched now. */
const keeping = new Set<string>();

/**
 * Keep a version of the analysis on the phone, once.
 * @param path - Path of its page, relative to `analyse/v/`.
 */
export async function keepAnalysis(path: string): Promise<void> {
  if (keeping.has(path) || readKey(KEPT_KEY).split('|').includes(path)) {
    return;
  }
  keeping.add(path);
  try {
    const base = `${import.meta.env.BASE_URL}${VERSIONS_DIR}`;
    const dir = path.slice(0, path.lastIndexOf('/') + 1);
    const listing = await fetch(`${base}${dir}files.json`);
    if (!listing.ok) return;
    const files = (await listing.json()) as unknown;
    if (!Array.isArray(files)) return;
    for (const file of files) {
      if (typeof file !== 'string' || file.includes('..')) continue;
      // eslint-disable-next-line no-await-in-loop -- one after the other, gently on a phone connection
      await fetch(`${base}${dir}${file}`).catch(() => null);
    }
    const kept = [path, ...readKey(KEPT_KEY).split('|').filter(Boolean)];
    writeKey(KEPT_KEY, kept.slice(0, KEPT_MOST).join('|'));
  } catch {
    // Off the network halfway: tried again at the next reading.
  } finally {
    keeping.delete(path);
  }
}
