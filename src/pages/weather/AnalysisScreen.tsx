import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { TitleInNav } from '../../components/shared/TitleInNav.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { VERSIONS_DIR } from '../../model/analysis.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { systemStep } from '../../shell/systemBack.ts';

import { analysisPageToShow } from './analysisPage.ts';
import { ANALYSIS_BACK, isAnalysisPage, openForecastAgain } from './whyLink.ts';

/**
 * The full analysis (« Analyse complète », rule F21 of docs/STYLE.md):
 * its page over the whole screen, inside NavIn, so the fullscreen of X
 * stays (F19) and the text size and the night of NavIn apply. Its own
 * « Prévisions », always shown, comes back here as the back of Android. The
 * page covers NavIn only once it is known to be there: a version the site no
 * longer keeps gives way to the newest of the same place, and without any
 * the title line keeps its back button (Corban, 30/12/2026).
 * @param props - The page.
 * @param props.path - Relative to `analyse/v/`.
 * @returns The screen, or a line when there is no page to show.
 */
export function AnalysisScreen({ path }: { path: string }) {
  const tr = useTr();
  const frame = useRef<HTMLIFrameElement>(null);
  const valid = isAnalysisPage(path);
  const [found, setFound] = useState<{
    asked: string;
    page: string | null;
  } | null>(null);
  useEffect(() => {
    if (!valid) return undefined;
    let closed = false;
    void analysisPageToShow(import.meta.env.BASE_URL, path).then((page) => {
      if (!closed) setFound({ asked: path, page });
    });
    return () => {
      closed = true;
    };
  }, [path, valid]);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== globalThis.location.origin) return;
      if (event.source !== frame.current?.contentWindow) return;
      const said = (event.data as { navin?: unknown } | null)?.navin;
      if (said !== ANALYSIS_BACK) return;
      systemStep();
    };
    globalThis.addEventListener('message', onMessage);
    return () => globalThis.removeEventListener('message', onMessage);
  }, []);
  // The way back of the title line, under the page: the back of Android and
  // the « Prévisions » of the page take it (rule E4).
  const head = (
    <>
      <PageBack
        label="◀ Prévisions"
        data-go="forecast"
        onClick={openForecastAgain}
      >
        {tr('◀ Prévisions')}
      </PageBack>
      <TitleInNav>
        <h1>{tr('Analyse complète')}</h1>
      </TitleInNav>
    </>
  );
  const looking = valid && found?.asked !== path;
  const page = valid && !looking ? found?.page : null;
  if (!page) {
    return (
      <>
        {head}
        <p className="keep-help" role="status" data-analysis-missing={!looking}>
          {tr(
            looking
              ? 'Lecture de l’analyse…'
              : navigator.onLine
                ? 'Analyse introuvable : touchez « Prévisions » pour en ouvrir une autre.'
                : 'Pas de réseau, et cette analyse n’est pas gardée sur l’appareil.',
          )}
        </p>
      </>
    );
  }
  return (
    <>
      {head}
      {createPortal(
        <div className="wx-analysis-screen" data-analysis-screen>
          <iframe
            ref={frame}
            src={`${import.meta.env.BASE_URL}${VERSIONS_DIR}${page}`}
            title={tr('Analyse complète')}
          />
        </div>,
        document.body,
      )}
    </>
  );
}
