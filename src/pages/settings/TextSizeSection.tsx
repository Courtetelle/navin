import { useSignals } from '@preact/signals-react/runtime';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { TEXT_STEPS, stepTextScale, textScale } from '../../shell/textScale.ts';

/**
 * A− and A+: the size of every text of NavIn on this device (docs/STYLE.md,
 * rule A6); the drawings — maps, charts, logos of the buttons — keep theirs.
 * @returns The section content.
 */
export function TextSizeSection() {
  useSignals();
  const tr = useTr();
  const scale = textScale.value;
  const index = TEXT_STEPS.indexOf(scale);
  return (
    <>
      <HelpText>
        Sur cet appareil seulement ; les cartes, les graphiques et les logos des
        boutons gardent leur taille.
      </HelpText>
      <p className="text-scale-now" id="textScaleNow">
        {`${Math.round(scale * 100)} %`}
      </p>
      <ButtonRow className="row c2">
        <Button
          className="btn big"
          id="textSmaller"
          disabled={index <= 0}
          aria-label={tr('Texte plus petit')}
          onClick={() => {
            buzz();
            stepTextScale(-1);
          }}
        >
          A−
        </Button>
        <Button
          className="btn big"
          id="textBigger"
          disabled={index >= TEXT_STEPS.length - 1}
          aria-label={tr('Texte plus grand')}
          onClick={() => {
            buzz();
            stepTextScale(1);
          }}
        >
          A+
        </Button>
      </ButtonRow>
    </>
  );
}
