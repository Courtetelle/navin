import { useSignals } from '@preact/signals-react/runtime';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { HoldDeleteButton } from '../../components/shared/HoldDeleteButton.tsx';
import { WithUnit } from '../../components/shared/NumberField.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { NoVoyage } from '../../features/voyages/NoVoyage.tsx';
import { useChapterEdit } from '../../features/voyages/useChapterEdit.tsx';
import {
  addPlan,
  patchPlan,
  removePlan,
} from '../../features/voyages/voyageNotes.ts';
import { voyageBack, voyageWord } from '../../features/voyages/voyageWords.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import type { VoyagePlan } from '../../model/voyages.ts';
import { PLAN_FIELDS } from '../../model/voyages.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { go } from '../../shell/router.ts';
import { state } from '../../state/index.ts';

function PlanReading({ plan, index }: { plan: VoyagePlan; index: number }) {
  const tr = useTr();
  const lines = PLAN_FIELDS.filter(
    ([key]) => key !== 'name' && plan[key].trim(),
  );
  return (
    <section className="field voy-plan" data-voyplan={plan.id}>
      <h2>{plan.name.trim() || `${tr('Projet')} ${index + 1}`}</h2>
      {lines.length === 0 ? (
        <HelpText>À compléter : touchez le crayon en haut.</HelpText>
      ) : (
        <dl className="voy-lines">
          {lines.map(([key, label]) => (
            <div key={key} className={`voy-line voy-plan-${key}`}>
              <dt>{tr(label)}</dt>
              <dd className="voy-text">{plan[key]}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function PlanEdit({ plan }: { plan: VoyagePlan }) {
  const tr = useTr();
  return (
    <section className="field voy-plan" data-voyplan={plan.id}>
      <div className="cgrid">
        {PLAN_FIELDS.map(([key, label, area]) => (
          <div
            key={key}
            className={`cf ${area || key === 'name' ? 'wide' : ''}`}
          >
            <label htmlFor={`vp-${plan.id}-${key}`}>
              {tr(key === 'distance' ? 'Distance' : label)}
            </label>
            {area ? (
              <textarea
                id={`vp-${plan.id}-${key}`}
                className="text"
                rows={key === 'days' ? 6 : 3}
                value={plan[key]}
                onChange={(event) =>
                  patchPlan(plan.id, { [key]: event.target.value })
                }
              />
            ) : (
              <WithUnit unit={key === 'distance' ? 'NM' : ''}>
                <input
                  id={`vp-${plan.id}-${key}`}
                  className="text"
                  value={plan[key]}
                  autoComplete="off"
                  inputMode={key === 'distance' ? 'decimal' : undefined}
                  onChange={(event) =>
                    patchPlan(plan.id, { [key]: event.target.value })
                  }
                />
              </WithUnit>
            )}
          </div>
        ))}
      </div>
      <ButtonRow>
        <HoldDeleteButton
          className="btn danger"
          data-voyplandel={plan.id}
          onClick={buzz}
          onDelete={() => removePlan(plan.id)}
        >
          {tr('🗑 Supprimer ce projet')}
        </HoldDeleteButton>
      </ButtonRow>
    </section>
  );
}

/**
 * Screen `vplans` (a cruise or outing › Projets d’itinéraires, Corban
 * 29/11): several projects, each with its specifications, distance,
 * duration, day by day, comments and points of attention. The pencil at
 * the top changes them.
 * @returns The screen content.
 */
export function VoyagePlansPage() {
  useSignals();
  const tr = useTr();
  const voyage = state.data.voyages.value;
  const plans = voyage.plans ?? [];
  const { editing, validate } = useChapterEdit(undefined, plans.length === 0);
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
  return (
    <>
      {back}
      {validate}
      <PageTitle
        helps={[
          `Les itinéraires envisagés pour la ${voyageWord()} : spécifications, distances, durées, planning des journées, commentaires et points d’attention. Le crayon en haut permet d’en ajouter, de les changer ou de les supprimer.`,
        ]}
      >
        {`🗺 Projets d’itinéraires · ${plans.length}`}
      </PageTitle>
      {plans.map((plan, index) =>
        editing ? (
          <PlanEdit key={plan.id} plan={plan} />
        ) : (
          <PlanReading key={plan.id} plan={plan} index={index} />
        ),
      )}
      {editing ? (
        <ButtonRow>
          <Button
            className="btn big act-add"
            data-voyplanadd
            onClick={() => {
              buzz();
              addPlan();
            }}
          >
            {tr('＋ Projet d’itinéraire')}
          </Button>
        </ButtonRow>
      ) : null}
    </>
  );
}
