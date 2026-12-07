import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { EmptyList } from '../../components/shared/EmptyList.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { ListSearch } from '../../components/shared/ListSearch.tsx';
import { PageTitle } from '../../components/shared/PageTitle.tsx';
import { matchesSearch } from '../../components/shared/listSearch.ts';
import { inMenuOrder } from '../../features/data/dataOrder.ts';
import { VoyageMedal } from '../../features/voyages/VoyageMedal.tsx';
import { cruiseSpan } from '../../features/voyages/voyageDates.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { fmtShortDate } from '../../lib/format.ts';
import type { VoyageSectionKey } from '../../model/voyages.ts';
import { VOYAGE_SECTIONS, knownSections } from '../../model/voyages.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { go } from '../../shell/router.ts';
import { createVoyage, openVoyage, state, toast } from '../../state/index.ts';

/**
 * The form of a new cruise: the sections of the cruises kept, ticked, and
 * whether it becomes the active one.
 * @param props - How to close it.
 * @param props.onClose - Closes the form.
 * @returns The form.
 */
function NewVoyage({ onClose, lake }: { onClose: () => void; lake: boolean }) {
  const tr = useTr();
  // A lake outing offers every section, its contract unticked.
  const offered = lake
    ? VOYAGE_SECTIONS.map((section) => section.key)
    : knownSections(
        state.data.voyageStore.value.list.filter((voyage) => !voyage.lake),
      );
  const [ticked, setTicked] = useState<VoyageSectionKey[]>(
    lake ? offered.filter((key) => key !== 'contracts') : offered,
  );
  const [active, setActive] = useState(true);
  return (
    <section className="field voy-new">
      <h2>{tr(lake ? 'Nouvelle sortie' : 'Nouvelle croisière')}</h2>
      <HelpText>
        Sections à reprendre, vides : d’autres s’ajoutent ensuite une à une.
      </HelpText>
      <ButtonRow className="row c3">
        {VOYAGE_SECTIONS.filter((section) => offered.includes(section.key)).map(
          (section) => {
            const on = ticked.includes(section.key);
            return (
              <Button
                key={section.key}
                className={`btn big ${on ? 'on' : ''}`}
                data-voynewsec={section.key}
                onClick={() => {
                  buzz();
                  setTicked(
                    on
                      ? ticked.filter((key) => key !== section.key)
                      : [...ticked, section.key],
                  );
                }}
              >
                {on ? '☑ ' : '☐ '}
                {tr(
                  lake && section.key === 'contracts'
                    ? '📑 Contrat'
                    : section.title,
                )}
              </Button>
            );
          },
        )}
      </ButtonRow>
      <ButtonRow>
        <Button
          className={`btn big ${active ? 'on' : ''}`}
          data-voynewactive
          onClick={() => {
            buzz();
            setActive(!active);
          }}
        >
          {active ? '☑ ' : '☐ '}
          {tr(lake ? '⭐ Sortie active' : '⭐ Croisière active')}
          <small>
            {tr(
              'les nouvelles navigations (traces, photos), routes et routages la rejoignent',
            )}
          </small>
        </Button>
      </ButtonRow>
      <ButtonRow className="row c2">
        <Button
          className="btn big primary"
          data-voynew="ok"
          onClick={() => {
            buzz();
            const voyage = createVoyage(ticked, active, lake);
            toast(`« ${voyage.name} » créée`);
            onClose();
            go('voyage');
          }}
        >
          {tr('✔ Terminé')}
        </Button>
        <Button
          className="btn big"
          data-voynew="cancel"
          onClick={() => {
            buzz();
            onClose();
          }}
        >
          {tr('Annuler')}
        </Button>
      </ButtonRow>
    </section>
  );
}

/**
 * Screen `voyages` (data › Croisières): the list of the cruises, the active
 * one marked ⭐, and the creation of a new one.
 * @returns The screen content.
 */
export function VoyagesPage() {
  return <VoyageList lake={false} />;
}

/**
 * Screen `sorties` (data › Sorties lacustres): the lake outings, made and
 * shown like the cruises, with the owner of the boat instead of the companies.
 * @returns The screen content.
 */
export function LakeOutingsPage() {
  return <VoyageList lake />;
}

function VoyageList({ lake }: { lake: boolean }) {
  useSignals();
  const tr = useTr();
  const [creating, setCreating] = useState(false);
  const { list: all, active } = state.data.voyageStore.value;
  const list = all.filter((voyage) => Boolean(voyage.lake) === lake);
  const ordered = inMenuOrder(
    'voyages',
    list.toSorted(
      (first, second) =>
        Number(second.id === active) - Number(first.id === active) ||
        second.num - first.num ||
        second.created.localeCompare(first.created),
    ),
    (voyage) => voyage.id,
    (voyage) => voyage.name,
  );
  const [query, setQuery] = useState('');
  const shown = ordered.filter((voyage) => matchesSearch(query, voyage.name));
  return (
    <>
      <PageBack
        label="◀ data"
        data-go="more"
        onClick={() => {
          buzz();
          go('more');
        }}
      >
        {tr('◀ data')}
      </PageBack>
      <PageTitle
        sort="voyages"
        helps={[
          lake
            ? 'Une fiche par sortie sur le lac : bateau, propriétaire, équipage, documents, et ce qui est enregistré pendant qu’elle est active (navigations avec traces et photos, routes, routages). Son code est automatique (« S26-03 · Sortie ») et relie ses traces, routes, routages et marques (« S26-03 T1 ») ; le nom qui le suit se change dans la sortie.'
            : 'Une fiche par croisière en location : équipage, contrats, documents, et ce qui est enregistré pendant qu’elle est active (navigations avec traces et photos, routes, routages). Son code est automatique (« C27-01 · Nouvelle croisière ») et relie ses traces, routes, routages et marques (« C27-01 R2 ») ; le nom qui le suit se change dans la croisière.',
        ]}
      >
        {lake ? '🏞 Sorties lacustres' : '⛵ Croisières maritimes'}
      </PageTitle>
      {creating ? (
        <NewVoyage lake={lake} onClose={() => setCreating(false)} />
      ) : (
        <ButtonRow>
          <Button
            className="btn big act-add"
            data-voyadd="new"
            onClick={() => {
              buzz();
              setCreating(true);
            }}
          >
            {tr(lake ? '＋ Nouvelle sortie' : '＋ Nouvelle croisière')}
          </Button>
        </ButtonRow>
      )}
      <ListSearch
        id="voyagesSearch"
        count={ordered.length}
        value={query}
        onChange={setQuery}
      />
      {ordered.length > 0 && shown.length === 0 ? (
        <EmptyList>
          {lake
            ? 'Aucune sortie ne correspond à la recherche.'
            : 'Aucune croisière ne correspond à la recherche.'}
        </EmptyList>
      ) : null}
      {ordered.length === 0 ? (
        <EmptyList>
          {lake
            ? 'Aucune sortie pour l’instant.'
            : 'Aucune croisière pour l’instant.'}
        </EmptyList>
      ) : (
        <div className="row more-grid data-tiles voy-list">
          {shown.map((voyage) => (
            <Button
              key={voyage.id}
              className={`btn big voy-tile ${voyage.id === active ? 'on voy-active' : ''}`}
              data-voyopen={voyage.id}
              onClick={() => {
                buzz();
                openVoyage(voyage.id);
                go('voyage');
              }}
            >
              <span className="voy-tile-head">
                <VoyageMedal voyage={voyage} active={voyage.id === active} />
                {voyage.name}
              </span>
              <small>
                {/* The dates once both are given, else the day it was made. */}
                {cruiseSpan(voyage.info, lake) ||
                  (voyage.created
                    ? `${tr('créée le')} ${fmtShortDate(new Date(voyage.created))}`
                    : '')}
              </small>
            </Button>
          ))}
        </div>
      )}
    </>
  );
}
