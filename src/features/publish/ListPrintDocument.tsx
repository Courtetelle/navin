import type { ReactElement, ReactNode } from 'react';

import { useCaptionLight } from '../../components/shared/useCaptionLight.ts';

import { stripName } from './listDocument.ts';
import type { DocumentFrame } from './sayOnce.ts';
import { printFrame, sectionOnce } from './sayOnce.ts';
import type {
  CardsDocument,
  LxTheme,
  PublishItem,
  PublishPhoto,
  PublishSection,
} from './types.ts';

/** Props of {@link ListPrintDocument}. */
interface ListPrintDocumentProps {
  /** Title, kicker and subtitle. */
  sheet: Pick<CardsDocument, 'title' | 'kicker' | 'sub'>;
  /** Layout: `carnet` hides the small line above the title. */
  theme: LxTheme;
  /** Elements to print. */
  list: readonly PublishItem[];
  /** Data URL of each photo. */
  urls: ReadonlyMap<string, string>;
  /** Data URL of each thumbnail, by element id. */
  avatars: ReadonlyMap<string, string>;
}

/**
 * The A4 document of a list: `.lx-doc` with its header, one `.lx-item` per
 * element, and the footer.
 * @param props - Texts, elements and pictures.
 * @returns The `section.pg.lx-doc`.
 */
export function ListPrintDocument({
  sheet,
  theme,
  list,
  urls,
  avatars,
}: ListPrintDocumentProps): ReactElement {
  const one = list.length === 1;
  const [first] = list;
  const firstAvatar = first ? avatars.get(first.id) : undefined;
  const frame = printFrame(theme, sheet);
  return (
    <section className="pg lx-doc">
      <header className={one && firstAvatar ? 'lx-hd lx-hd-av' : 'lx-hd'}>
        {one && first ? <Avatar item={first} avatars={avatars} /> : null}
        {frame.top ? <div className="lx-k">{frame.top}</div> : null}
        <h1>{frame.title}</h1>
        {frame.sub ? <p>{frame.sub}</p> : null}
      </header>
      {list.map((item) => (
        <div key={item.id} className="lx-item">
          {cardsOf(item, one, avatars, frame)}
          <Photos item={item} one={one} urls={urls} />
        </div>
      ))}
      {frame.foot ? <footer className="lx-ft">{frame.foot}</footer> : null}
    </section>
  );
}

function Avatar({
  item,
  avatars,
}: {
  item: PublishItem;
  avatars: ReadonlyMap<string, string>;
}): ReactElement | null {
  const url = avatars.get(item.id);
  if (!url) return null;
  return (
    <img
      className={item.faceRect ? 'lx-av lx-av-rect' : 'lx-av'}
      src={url}
      alt=""
    />
  );
}

function Card({
  item,
  section,
  one,
  avatar,
  avatars,
  frame,
}: {
  item: PublishItem;
  section: PublishSection;
  one: boolean;
  avatar: boolean;
  avatars: ReadonlyMap<string, string>;
  frame: DocumentFrame;
}): ReactElement {
  const title = sectionOnce(
    one ? stripName(section.title, item.name) : section.title,
    frame,
  );
  let heading: ReactNode = null;
  if (avatar) {
    heading = (
      <h2 className="lx-h2-av">
        <Avatar item={item} avatars={avatars} />
        {title || item.name}
      </h2>
    );
  } else if (title) {
    heading = <h2>{title}</h2>;
  }
  return (
    <section className="lx-card">
      {heading}
      <div className="lx-rows">{rowsOf(section)}</div>
    </section>
  );
}

function cardsOf(
  item: PublishItem,
  one: boolean,
  avatars: ReadonlyMap<string, string>,
  frame: DocumentFrame,
): ReactElement[] {
  const cards: ReactElement[] = [];
  for (const [position, section] of item.sections.entries()) {
    cards.push(
      <Card
        key={position}
        item={item}
        section={section}
        one={one}
        avatar={!one && position === 0 && avatars.has(item.id)}
        avatars={avatars}
        frame={frame}
      />,
    );
  }
  return cards;
}

function rowsOf(section: PublishSection): ReactElement[] {
  const rows: ReactElement[] = [];
  for (const [position, [label, value]] of section.rows.entries()) {
    rows.push(
      <div key={position} className="lx-r">
        <b>{label}</b>
        <span>{linesOf(value)}</span>
      </div>,
    );
  }
  return rows;
}

function linesOf(value: string): ReactNode[] {
  const lines: ReactNode[] = [];
  for (const [position, line] of value.split('\n').entries()) {
    if (position > 0) lines.push(<br key={position} />);
    lines.push(line);
  }
  return lines;
}

function Photos({
  item,
  one,
  urls,
}: {
  item: PublishItem;
  one: boolean;
  urls: ReadonlyMap<string, string>;
}): ReactElement | null {
  const photos = (item.photos ?? []).filter((photo) => urls.has(photo.id));
  if (photos.length === 0) return null;
  return (
    <section className="lx-card lx-phs">
      <h2>
        {photos.every((photo) => photo.id.startsWith('plan:marks:'))
          ? 'Situation des marques'
          : `${one ? '' : `${item.name} · `}Photos`}
      </h2>
      {photos.map((photo) => (
        <Photo
          key={photo.id}
          photo={photo}
          url={urls.get(photo.id) as string}
        />
      ))}
    </section>
  );
}

function Photo({
  photo,
  url,
}: {
  photo: PublishPhoto;
  url: string;
}): ReactElement {
  const { className, onLoad } = useCaptionLight('lx-ph');
  return (
    <figure className={className}>
      <img src={url} alt="" onLoad={onLoad} />
      <figcaption>{photo.cap}</figcaption>
    </figure>
  );
}
