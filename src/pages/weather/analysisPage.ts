/*
 * The page the full analysis shows (rule F21 of docs/STYLE.md). The site
 * keeps the newest versions only (`prune` of `analyse/run.py`), while NavIn
 * opens again on its last screen (rule E3): the version left open may be
 * gone, and the 404 page of GitHub Pages then covered NavIn, with no way
 * back (Corban, 30/12/2026, on T).
 */

import { VERSIONS_DIR, readIndex } from '../../model/analysis.ts';

import { isAnalysisPage } from './whyLink.ts';

/** Whether the site, or the phone off the network, has the page. */
async function answers(base: string, path: string): Promise<boolean> {
  try {
    const response = await fetch(`${base}${VERSIONS_DIR}${path}`);
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * The page to show for the one asked: itself while it is kept, else the
 * newest version of the same place.
 * @param base - Base URL of the app.
 * @param path - The page asked, relative to `analyse/v/`.
 * @returns The page, relative to `analyse/v/`, or null when there is none.
 */
export async function analysisPageToShow(
  base: string,
  path: string,
): Promise<string | null> {
  if (await answers(base, path)) return path;
  const index = await readIndex(base);
  const zone = path.slice(0, path.indexOf('/'));
  const newest = index?.zones[zone]?.versions[0]?.path;
  if (!newest || newest === path || !isAnalysisPage(newest)) return null;
  return (await answers(base, newest)) ? newest : null;
}
