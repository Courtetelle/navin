import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { TitleInNav } from '../../components/shared/TitleInNav.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { utcMark } from '../../lib/clockMode.ts';
import { fmtWhen } from '../../lib/format.ts';
import { versionDir } from '../../model/analysisMaps.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { usePathTrail } from '../../shell/navbar/pathTrail.ts';

import { AnalysisMap } from './AnalysisMap.tsx';
import { KeptNote } from './KeptNote.tsx';
import { STALE_MS, useMapMarks, useMaps } from './useAnalysisMaps.ts';
import { useZoneBulletin } from './useZoneBulletin.ts';
import {
  layerTrail,
  openForecastAgain,
  openWhy,
  planOfArg,
  whyName,
  windOfLine,
} from './whyLink.ts';

/**
 * The plan and the section of a regional wind (recadrage des bulletins, lot
 * 4, couche 3, rule H4): where its air comes from, the anticyclone and the
 * depression placed by known places, the corridor and the axis of the
 * section drawn on the plan, and the section from the source of the air to
 * the way out of the corridor, with the altitudes and their hPa. Written by
 * the analysis, without AI (H7). Its back button goes up to the layer
 * « pourquoi » of the line (H3).
 * @param props - The screen.
 * @param props.arg - `bise:1765123200000:p0` (wind, time of the plan, line).
 * @returns The screen content.
 */
export function WindPlan({ arg }: { arg: string }) {
  useSignals();
  const tr = useTr();
  const which = planOfArg(arg);
  const { point, read, bulletin, now } = useZoneBulletin();
  const [planOn, setPlanOn] = useState(true);
  const [cutOn, setCutOn] = useState(true);
  const analysis = read === 'reading' ? null : read.analysis;
  const found = analysis && now - analysis.at <= STALE_MS ? analysis : null;
  const dir = found
    ? versionDir(import.meta.env.BASE_URL, found.version.path)
    : null;
  const maps = useMaps(dir);
  const marks = useMapMarks(point, found?.km ?? Number.POSITIVE_INFINITY);
  const wind = which && bulletin ? windOfLine(bulletin, which.line) : null;
  const name = wind ? whyName(wind) : null;
  usePathTrail(
    layerTrail(name && which ? { name, line: which.line } : undefined),
  );
  const plan =
    which && maps && maps !== 'reading'
      ? (maps.plans.find(
          (one) => one.id === which.wind && one.valid === which.valid,
        ) ?? null)
      : null;
  const up = wind ? `◀ ${whyName(wind)}` : '◀ Prévisions';
  const head = (
    <>
      <PageBack
        label={up}
        data-go={name && which ? `why:${which.line}` : 'forecast'}
        onClick={() => {
          if (name && which) openWhy(which.line);
          else openForecastAgain();
        }}
      >
        {tr(up)}
      </PageBack>
      <TitleInNav>
        <h1>{tr(plan ? `${plan.name} : plan et coupe` : 'Plan et coupe')}</h1>
      </TitleInNav>
    </>
  );
  let body;
  if (read === 'reading' || maps === 'reading') {
    body = <p className="keep-help">{tr('Lecture de l’analyse…')}</p>;
  } else if (!found || !dir) {
    body = (
      <p className="bl-missing" data-plan="none">
        {tr(
          '⚠ Aucune analyse de moins de 24 h à moins de 250 km du point : « Analyse complète » dans Prévisions › Situation pour en demander une.',
        )}
      </p>
    );
  } else if (!plan) {
    body = (
      <p className="bl-missing" data-plan="none">
        {tr(
          `⚠ Ce plan n’est plus dans l’analyse de ${found.place} (nouvelle version) : revenez à la ligne du bulletin.`,
        )}
      </p>
    );
  } else {
    const when = `${fmtWhen(plan.valid, now)}${utcMark()}`;
    body = (
      <>
        <KeptNote near={found} now={now} />
        <p className="bl-why-title" data-plan="title">
          <b>{tr(plan.title)}</b>
          {tr(`, ${when}`)}
        </p>
        <section className="bl-block" data-plan="lines">
          <h2>{tr('D’où vient ce vent')}</h2>
          <ul className="bl-lines">
            {plan.lines.map((line) => (
              <li key={line}>{tr(line)}</li>
            ))}
          </ul>
        </section>
        <section className="bl-block" data-plan="plan">
          <h2>{tr('Plan')}</h2>
          <AnalysisMap
            dir={dir}
            day={plan.plan}
            marks={marks}
            alt={`Plan ${plan.name}, ${when}`}
            annotated={planOn}
            onAnnotated={setPlanOn}
            missing={`⚠ Plan ${plan.name} absent de l’analyse de ${found.place} : « Analyse complète » dans Prévisions › Situation.`}
          >
            {tr(
              'Relief du modèle, isobares et vent à 10 m. Annotations : la source de l’air A et la dépression D, le couloir (vert), l’axe de la coupe (violet, en km), le vent qui déclenche la règle.',
            )}
          </AnalysisMap>
        </section>
        <section className="bl-block" data-plan="coupe">
          <h2>{tr('Coupe')}</h2>
          <AnalysisMap
            dir={dir}
            day={plan.coupe}
            marks={[]}
            alt={`Coupe ${plan.name}, ${when}`}
            annotated={cutOn}
            onAnnotated={setCutOn}
            missing={`⚠ Coupe ${plan.name} absente de l’analyse de ${found.place} : « Analyse complète » dans Prévisions › Situation.`}
          >
            {tr(
              'De la source de l’air à la sortie du couloir, du sol à 500 hPa (≈ 5 600 m) : vent dans le sens de l’axe, température potentielle, air saturé, relief du modèle ; pression au niveau de la mer en haut. Annotations : sommet de la couche froide, vent maximal, air qui monte et qui descend.',
            )}
          </AnalysisMap>
        </section>
        {plan.notes.map((line) => (
          <p key={line} className="bl-foot-line" data-plan="note">
            {tr(line)}
          </p>
        ))}
      </>
    );
  }
  return (
    <>
      {head}
      <div
        className="wx-page wx-one bl bl-plan-page"
        data-plan-wind={which?.wind}
      >
        {body}
      </div>
    </>
  );
}
