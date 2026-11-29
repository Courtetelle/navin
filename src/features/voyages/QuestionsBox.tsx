import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { fmtShortDate } from '../../lib/format.ts';
import type { VoyageQuestion } from '../../model/voyages.ts';
import { state } from '../../state/index.ts';

import { addQuestion, patchQuestion, removeQuestion } from './voyageNotes.ts';

function QuestionLine({ item }: { item: VoyageQuestion }) {
  const tr = useTr();
  const [sure, setSure] = useState(false);
  const when = item.at ? fmtShortDate(new Date(item.at)) : '';
  return (
    <div className="voy-question" data-voyq={item.id}>
      <div className="cgrid">
        <div className="cf wide">
          <label htmlFor={`vq-${item.id}`}>
            {tr('Question ou observation')}
            {when ? <small>{` · ${when}`}</small> : null}
          </label>
          <textarea
            id={`vq-${item.id}`}
            className="text"
            rows={2}
            value={item.question}
            onChange={(event) =>
              patchQuestion(item.id, { question: event.target.value })
            }
          />
        </div>
        <div className="cf wide">
          <label htmlFor={`va-${item.id}`}>{tr('Réponse')}</label>
          <textarea
            id={`va-${item.id}`}
            className="text"
            rows={2}
            value={item.answer}
            onChange={(event) =>
              patchQuestion(item.id, { answer: event.target.value })
            }
          />
        </div>
      </div>
      <ButtonRow>
        <Button
          className={`btn ${sure ? 'danger' : ''}`}
          data-voyqdel={item.id}
          onClick={() => {
            buzz();
            if (!sure) {
              setSure(true);
              setTimeout(() => setSure(false), 4000);
              return;
            }
            removeQuestion(item.id);
          }}
        >
          {tr(sure ? '🗑 Confirmer' : '🗑 Effacer la question et sa réponse')}
        </Button>
      </ButtonRow>
    </div>
  );
}

/**
 * Questions and observations of the cruise opened to its charter company,
 * boat or broker, each with its answer and the date it was written
 * (Corban, 29/11); always open to writing.
 * @param props - Where.
 * @param props.chapter - `loueur`, `courtiers` or `boat`.
 * @returns The section.
 */
export function QuestionsBox({ chapter }: { chapter: string }) {
  useSignals();
  const tr = useTr();
  const items = (state.data.voyages.value.questions ?? []).filter(
    (item) => item.chapter === chapter,
  );
  const word = state.data.voyages.value.lake ? 'sortie' : 'croisière';
  return (
    <section className="voy-questions" data-voyquestions={chapter}>
      <h2 className="sub-h">{tr('❓ Questions et observations')}</h2>
      {items.length === 0 ? (
        <HelpText>
          {`Propres à cette ${word}, chacune avec sa réponse ; la date se met seule.`}
        </HelpText>
      ) : null}
      {items.map((item) => (
        <QuestionLine key={item.id} item={item} />
      ))}
      <ButtonRow>
        <Button
          className="btn big act-add"
          data-voyqadd={chapter}
          onClick={() => {
            buzz();
            addQuestion(chapter);
          }}
        >
          {tr('＋ Question ou observation')}
        </Button>
      </ButtonRow>
    </section>
  );
}
