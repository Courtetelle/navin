import { createElement } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';

import type { ShareFormat } from '../../components/shared/shareFormat.ts';

import { PublishHost } from './PublishHost.tsx';
import { keepOnly } from './listChoiceActions.ts';
import { listItems } from './listKinds.ts';
import { prepareList } from './listPublishState.ts';
import { openFormat, openKind } from './publishWindowState.ts';
import type { ListKind } from './types.ts';

let host: Root | null = null;

/**
 * Open the « 📤 Partager » window of a data list. No component is needed on the
 * page: the window is a portal on `<body>`.
 * @param kind - List kind.
 * @param only - Id of the only element to keep checked (Partager from a sheet),
 * or the ids of the lines picked in the list (rule F11).
 * @param format - The format chosen with « Partager ».
 */
export function openListPublish(
  kind: ListKind,
  only?: string | readonly string[],
  format: ShareFormat = 'image',
): void {
  const ids = listItems(kind).map((item) => item.id);
  const kept = new Set(typeof only === 'string' ? [only] : only);
  if (only) {
    if (ids.some((id) => kept.has(id))) {
      keepOnly(
        kind,
        ids.filter((id) => !kept.has(id)),
      );
    }
  } else {
    // « Tout partager »: the whole list.
    keepOnly(kind, []);
  }
  prepareList(kind);
  // Its own root, detached from the page tree: the window stays open and keeps
  // its state whatever happens to the screen below it.
  host ??= createRoot(document.createElement('div'));
  host.render(createElement(PublishHost));
  openFormat.value = format;
  openKind.value = kind;
}
