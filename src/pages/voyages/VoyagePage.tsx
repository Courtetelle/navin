import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { HoldDeleteButton } from '../../components/shared/HoldDeleteButton.tsx';
import { MenuEntry } from '../../components/shared/MenuEntry.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { bumpIn, inMenuOrder } from '../../features/data/dataOrder.ts';
import { NoVoyage } from '../../features/voyages/NoVoyage.tsx';
import { VoyageMedal } from '../../features/voyages/VoyageMedal.tsx';
import { openBrief } from '../../features/voyages/brief.ts';
import { useChapterEdit } from '../../features/voyages/useChapterEdit.tsx';
import {
  pickVoyagePhoto,
  removeVoyagePhoto,
} from '../../features/voyages/voyagePhotos.ts';
import {
  allVoyageTiles,
  toggleVoyageTile,
  voyageTiles,
} from '../../features/voyages/voyageTiles.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { freeOf } from '../../model/numbering.ts';
import { voyageCode } from '../../model/voyages.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { go } from '../../shell/router.ts';
import {
  removeVoyage,
  renameVoyage,
  setActiveVoyage,
  state,
  toast,
} from '../../state/index.ts';

/**
 * Screen `voyage` (data › Croisières › a cruise): built like data, one tile
 * per section of the cruise; below, its name, whether it is the active one,
 * its sections and its deletion.
 * @returns The screen content.
 */
export function VoyagePage() {
  useSignals();
  const tr = useTr();
  const voyage = state.data.voyages.value;
  const isActive = state.data.voyageStore.value.active === voyage.id;
  // Only the free name is written; the code stays (F16).
  const code = voyageCode(voyage);
  const [name, setName] = useState(freeOf(voyage.name));
  const { editing, validate } = useChapterEdit();
  // A lake outing comes from « Sorties lacustres », a cruise from « Croisières maritimes ».
  const list = voyage.lake
    ? { view: 'sorties', back: '◀ Sorties lacustres' }
    : { view: 'voyages', back: '◀ Croisières maritimes' };
  const word = voyage.lake ? 'sortie' : 'croisière';
  const Word = voyage.lake ? 'Sortie' : 'Croisière';
  // Alphabetical, or by their use: the button at the right of the title.
  // In the ✔ mode every tile, with its box to freeze it (Corban, 29/11).
  const tiles = inMenuOrder(
    'voyage',
    editing ? allVoyageTiles() : voyageTiles(),
    (tile) => tile.key,
    (tile) => tr(tile.title).replace(/^\P{L}+/u, ''),
  );
  const shown = tiles.filter((tile) => tile.on).map((tile) => tile.key);
  const saveName = () => {
    if (freeOf(name) && freeOf(name) !== freeOf(voyage.name)) {
      renameVoyage(voyage.id, name);
      toast(`${Word} renommée`);
    } else {
      setName(freeOf(voyage.name));
    }
  };
  const back = (
    <PageBack
      label={list.back}
      data-go={list.view}
      onClick={() => {
        buzz();
        go(list.view);
      }}
    >
      {tr(list.back)}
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
      <PageTitle titleText={voyage.name} sort="voyage">
        <span className="voy-title">
          <VoyageMedal voyage={voyage} active={isActive} />
          {/* The name is changed right in the title (Corban, 29/11). */}
          {editing && code ? <span className="voy-code">{code}</span> : null}
          {editing ? (
            <input
              id="voyName"
              className="text voy-title-input"
              aria-label={tr(`Nom de la ${word}`)}
              value={name}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
              onBlur={saveName}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
            />
          ) : (
            voyage.name
          )}
        </span>
      </PageTitle>
      <div className="row more-grid data-tiles menu-list">
        {tiles.map((tile) => (
          <MenuEntry
            key={tile.key}
            className={tile.on ? undefined : 'voy-tile-off'}
            title={tile.title}
            sub={tile.sub}
            data-go={tile.view ?? tile.key}
            data-tile={tile.key}
            lead={
              editing ? (
                <span
                  className="voy-tile-box"
                  data-voyfreeze={tile.key}
                  aria-hidden="true"
                >
                  {tile.on ? '☑' : '☐'}
                </span>
              ) : null
            }
            extra={
              tile.when ? (
                <span className="voy-tile-when">{tile.when}</span>
              ) : null
            }
            onClick={() => {
              if (editing) {
                buzz();
                toggleVoyageTile(tile);
                return;
              }
              bumpIn('voyage', shown, tile.key);
              buzz();
              if (tile.key === 'brief') openBrief();
              else go(tile.view ?? tile.key, tile.arg);
            }}
          />
        ))}
      </div>
      <ButtonRow>
        <Button
          className={`btn big ${isActive ? 'on' : ''}`}
          data-voyactive={voyage.id}
          onClick={() => {
            buzz();
            setActiveVoyage(isActive ? null : voyage.id);
            toast(
              isActive
                ? `Plus de ${word} active`
                : `« ${voyage.name} » est la ${word} active`,
            );
          }}
        >
          <span className="voy-tile-head">
            {voyage.photo ? (
              <VoyageMedal voyage={voyage} active={isActive} />
            ) : null}
            {tr(
              voyage.photo
                ? isActive
                  ? `${Word} active`
                  : 'Rendre active'
                : isActive
                  ? `⭐ ${Word} active`
                  : '☆ Rendre active',
            )}
          </span>
          <small>
            {tr(
              isActive
                ? 'les nouvelles traces, routes, routages, marques et journaux la rejoignent · toucher pour arrêter'
                : 'les nouvelles traces, routes, routages, marques et journaux la rejoindront',
            )}
          </small>
        </Button>
      </ButtonRow>
      {editing ? (
        <>
          <HelpText>
            Toucher une tuile la coche ou la décoche : décochée, elle sort du
            menu et ses données restent. Le nom se change dans le titre.
          </HelpText>
          <div className="voy-medal-edit" data-voymedal>
            <h3>{tr(`Médaillon de la ${word}`)}</h3>
            <HelpText>
              {`Une photo ronde à la place de l’étoile, dans la liste et en haut de la ${word}.`}
            </HelpText>
            <ButtonRow className={voyage.photo ? 'row c2' : undefined}>
              <Button
                className="btn big"
                data-voyphoto="pick"
                onClick={() => {
                  buzz();
                  pickVoyagePhoto(voyage.id);
                }}
              >
                {tr(voyage.photo ? 'Changer la photo' : '＋ Photo')}
                <small>{tr('photothèque, fichier ou appareil photo')}</small>
              </Button>
              {voyage.photo ? (
                <HoldDeleteButton
                  className="btn big danger"
                  data-voyphoto="del"
                  onClick={buzz}
                  onDelete={() => removeVoyagePhoto(voyage.id)}
                >
                  {tr('🗑 Supprimer la photo')}
                </HoldDeleteButton>
              ) : null}
            </ButtonRow>
          </div>
          <ButtonRow>
            <HoldDeleteButton
              className="btn big danger"
              data-voydel={voyage.id}
              onClick={buzz}
              onDelete={() => {
                removeVoyage(voyage.id);
                toast(voyage.lake ? 'Sortie supprimée' : 'Croisière supprimée');
                go(list.view);
              }}
            >
              {tr(
                voyage.lake
                  ? '🗑 Supprimer la sortie'
                  : '🗑 Supprimer la croisière',
              )}
            </HoldDeleteButton>
          </ButtonRow>
        </>
      ) : null}
    </>
  );
}
