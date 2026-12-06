import { useSignals } from '@preact/signals-react/runtime';
import type { ReactElement } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { HoldDeleteButton } from '../../components/shared/HoldDeleteButton.tsx';
import { ShareButton } from '../../components/shared/ShareButton.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { toast } from '../../state/index.ts';

import { listHasContent } from './listKinds.ts';
import { pickKind, picked, startPick, stopPick } from './listPick.ts';
import { openListPublish } from './publishWindow.ts';
import type { ListKind } from './types.ts';

/** Several lines of a list deleted at once (rule F11). */
export interface ListPickRemove {
  /**
   * Delete those lines.
   * @returns How many were deleted (a line may refuse: a trace being
   * recorded, a card in a crew).
   */
  remove: (ids: readonly string[]) => number;
  /** The word of a line, one and several, feminine: « trace », « traces ». */
  words: readonly [string, string];
}

/** Props of {@link ListPublishRow}. */
export interface ListPublishRowProps {
  /** The list shown by the page. */
  kind: ListKind;
  /**
   * The whole list as a GPX file too (marks): 📝 Texte or 📍 GPX first.
   * @default undefined
   */
  onGpx?: () => void;
  /**
   * « ☑ Sélectionner » first: the lines get a box, to delete or share
   * several at once (rule F11).
   * @default undefined
   */
  pick?: ListPickRemove;
}

/**
 * The « 📤 Tout partager » row at the bottom of a data list: the whole list,
 * every element checked (one element is shared by swiping its band). With
 * `pick`, « ☑ Sélectionner » before it: once on, a bar like the menu of a
 * swiped band stays at the bottom of the screen, « ☑ Sélectionner » lit (a
 * touch ends), « 🗑 Supprimer (n) » (long press) and « 📤 Partager (n) ».
 * Renders nothing when the list has nothing to publish.
 * @param props - List kind.
 * @returns The row or null.
 */
export function ListPublishRow({
  kind,
  onGpx,
  pick,
}: ListPublishRowProps): ReactElement | null {
  useSignals();
  const tr = useTr();
  if (!listHasContent(kind)) return null;
  const picking = pick !== undefined && pickKind.value === kind;
  const count = picking ? picked.value.length : 0;
  if (pick && picking) {
    // As the menu of a swiped band (rule C2), for the lines checked.
    return (
      <div className="pick-dock no-print">
        <div className="sw-confirm sw-menu pick-bar">
          <Button
            choice
            className="btn on"
            data-lxpick={kind}
            aria-pressed
            onClick={stopPick}
          >
            ☑<small>{tr('Sélectionner')}</small>
          </Button>
          <HoldDeleteButton
            compact
            className="btn danger"
            data-lxpickdel={kind}
            disabled={count === 0}
            onDelete={() => {
              const ids = [...picked.value];
              stopPick();
              const done = pick.remove(ids);
              const kept = ids.length - done;
              const [one, several] = pick.words;
              const said = (number: number, word: string) =>
                `${number} ${number > 1 ? several : one} ${word}${number > 1 ? 's' : ''}`;
              if (done > 0) {
                toast(
                  kept > 0
                    ? `${said(done, 'supprimée')}, ${said(kept, 'gardée')}`
                    : said(done, 'supprimée'),
                );
              }
            }}
          >
            🗑<small>{`${tr('Supprimer')} (${count})`}</small>
          </HoldDeleteButton>
          {/* Partager last (rule C2). */}
          <ShareButton
            small
            data-lxpub={kind}
            label={
              <>
                📤<small>{`${tr('Partager')} (${count})`}</small>
              </>
            }
            disabled={count === 0}
            onShare={(format) => {
              const ids = [...picked.value];
              stopPick();
              openListPublish(kind, ids, format);
            }}
          />
        </div>
      </div>
    );
  }
  return (
    <ButtonRow className="row ck-pub-row lx-pub no-print">
      {pick ? (
        <Button
          choice
          className="btn"
          data-lxpick={kind}
          aria-pressed={false}
          onClick={() => startPick(kind)}
        >
          {tr('☑ Sélectionner')}
        </Button>
      ) : null}
      <ShareButton
        data-lxpub={kind}
        label="📤 Tout partager"
        onGpx={onGpx}
        onShare={(format) => openListPublish(kind, undefined, format)}
      />
    </ButtonRow>
  );
}
