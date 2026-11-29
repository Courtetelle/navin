import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { FoldSection } from '../../components/shared/FoldSection.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { HoldDeleteButton } from '../../components/shared/HoldDeleteButton.tsx';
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
import { voyageTiles } from '../../features/voyages/voyageTiles.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { VOYAGE_SECTIONS } from '../../model/voyages.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { go } from '../../shell/router.ts';
import {
  patchVoyage,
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
  const [name, setName] = useState(voyage.name);
  const { editing, validate } = useChapterEdit();
  // A lake outing comes from « Sorties lacustres », a cruise from « Croisières maritimes ».
  const list = voyage.lake
    ? { view: 'sorties', back: '◀ Sorties lacustres' }
    : { view: 'voyages', back: '◀ Croisières maritimes' };
  const word = voyage.lake ? 'sortie' : 'croisière';
  const Word = voyage.lake ? 'Sortie' : 'Croisière';
  // Alphabetical, or by their use: the button at the right of the title.
  const tiles = inMenuOrder(
    'voyage',
    voyageTiles(),
    (tile) => tile.key,
    (tile) => tr(tile.title).replace(/^\P{L}+/u, ''),
  );
  const shown = tiles.map((tile) => tile.key);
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
          {voyage.name}
        </span>
      </PageTitle>
      <div className="row more-grid data-tiles">
        {tiles.map((tile) => (
          <Button
            key={tile.key}
            className="btn big"
            data-go={tile.view ?? tile.key}
            data-tile={tile.key}
            onClick={() => {
              bumpIn('voyage', shown, tile.key);
              buzz();
              if (tile.key === 'brief') openBrief();
              else go(tile.view ?? tile.key, tile.arg);
            }}
          >
            {tr(tile.title)}
            {tile.when ? (
              <span className="voy-tile-when">{tile.when}</span>
            ) : null}
            <small>{tr(tile.sub)}</small>
          </Button>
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
                ? 'les nouvelles navigations, routes et routages la rejoignent · toucher pour arrêter'
                : 'les nouvelles navigations, routes et routages la rejoindront',
            )}
          </small>
        </Button>
      </ButtonRow>
      {editing ? (
        <>
          <FoldSection title={`Nom de la ${word}`} titleText="voy-name">
            <div className="cgrid">
              <div className="cf wide">
                <label htmlFor="voyName">{tr('Nom')}</label>
                <input
                  id="voyName"
                  className="text"
                  value={name}
                  autoComplete="off"
                  onChange={(event) => setName(event.target.value)}
                  onBlur={() => {
                    if (name.trim() && name.trim() !== voyage.name) {
                      renameVoyage(voyage.id, name);
                      toast(`${Word} renommée`);
                    } else {
                      setName(voyage.name);
                    }
                  }}
                />
              </div>
            </div>
          </FoldSection>
          <FoldSection title={`Médaillon de la ${word}`} titleText="voy-medal">
            <HelpText>
              Une photo ronde à la place de l’étoile, dans la liste et en haut
              {`de la ${word}.`}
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
                {tr(voyage.photo ? '📷 Changer la photo' : '📷 + photo')}
                <small>{tr('photothèque, fichier ou appareil photo')}</small>
              </Button>
              {voyage.photo ? (
                <HoldDeleteButton
                  className="btn big danger"
                  data-voyphoto="del"
                  onClick={buzz}
                  onDelete={() => removeVoyagePhoto(voyage.id)}
                >
                  {tr('🗑 Retirer la photo')}
                </HoldDeleteButton>
              ) : null}
            </ButtonRow>
          </FoldSection>
          <FoldSection
            title={`Sections de la ${word}`}
            titleText="voy-sections"
          >
            <HelpText>
              Toucher une section l’ajoute ou la retire ; une section retirée
              garde ses données.
            </HelpText>
            <ButtonRow className="row c3">
              {VOYAGE_SECTIONS.map((section) => {
                const on = voyage.sections.includes(section.key);
                return (
                  <Button
                    key={section.key}
                    className={`btn big ${on ? 'on' : ''}`}
                    data-voysec={section.key}
                    onClick={() => {
                      buzz();
                      patchVoyage(voyage.id, (draft) => {
                        draft.sections = on
                          ? draft.sections.filter((key) => key !== section.key)
                          : VOYAGE_SECTIONS.map((item) => item.key).filter(
                              (key) =>
                                key === section.key ||
                                draft.sections.includes(key),
                            );
                      });
                    }}
                  >
                    {on ? '☑ ' : '☐ '}
                    {tr(
                      voyage.lake && section.key === 'contracts'
                        ? '📑 Contrat'
                        : section.title,
                    )}
                  </Button>
                );
              })}
            </ButtonRow>
          </FoldSection>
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
