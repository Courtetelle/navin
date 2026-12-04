import { useSignals } from '@preact/signals-react/runtime';
import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { LinkButton } from '../../components/shared/EditableLinks.tsx';
import { EmptyList } from '../../components/shared/EmptyList.tsx';
import { FoldSection } from '../../components/shared/FoldSection.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { TitleInNav } from '../../components/shared/TitleInNav.tsx';
import { SwipeRow } from '../../features/prep/index.ts';
import { shareCards } from '../../features/publish/index.ts';
import type {
  PhoneEntry,
  PhoneSection,
  SavedPhone,
} from '../../features/safety/phoneBook.ts';
import {
  PHONE_KINDS,
  addPhone,
  currentPhoneBook,
  deletePhone,
  savedPhones,
  searchPhones,
  setPhoneSection,
} from '../../features/safety/phoneBook.ts';
import { WhatsAppLogo } from '../../features/voyages/WhatsAppLogo.tsx';
import { voyageCrewLines } from '../../features/voyages/voyageCrew.ts';
import { whatsappHref } from '../../features/voyages/whatsapp.ts';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { PageBack } from '../../shell/navbar/PageBack.tsx';
import { go } from '../../shell/router.ts';
import { state, toast } from '../../state/index.ts';

/** The active cruise or outing, its crew and its word. */
interface ActiveVoyage {
  id: string;
  word: string;
  members: ReadonlySet<string>;
}

function activeVoyage(): ActiveVoyage | null {
  const { active, list } = state.data.voyageStore.value;
  const voyage = list.find((item) => item.id === active);
  if (!voyage) return null;
  return {
    id: voyage.id,
    word: voyage.lake ? 'sortie' : 'croisière',
    members: new Set(voyageCrewLines(voyage).map((line) => line.memberId)),
  };
}

/** The member a line of the crew cards belongs to (`m-<id>-…`). */
function memberOf(entry: PhoneEntry): string | null {
  const found = /^m-(?<id>.+)-(?:t|p\d+-)\d+$/u.exec(entry.id);
  return found?.groups?.id ?? null;
}

function inSection(
  entry: PhoneEntry,
  section: PhoneSection,
  voyage: ActiveVoyage,
  saved: ReadonlyMap<string, SavedPhone>,
): boolean {
  const own = saved.get(entry.id);
  if (own) return (own[section] ?? []).includes(voyage.id);
  const member = memberOf(entry);
  if (section === 'proches') {
    return (
      entry.kind === 'proche' && member !== null && voyage.members.has(member)
    );
  }
  if (entry.kind === 'bateau' || entry.id.startsWith('c-')) return true;
  return (
    entry.kind === 'equipier' && member !== null && voyage.members.has(member)
  );
}

/**
 * The phone page (Corban, 29/11: « Appels téléphoniques ou WhatsApp »): the
 * useful numbers, no emails, in three sections, the active cruise or
 * outing, its relatives and the whole book; a number touched offers a
 * classic call or a WhatsApp call. The emergency numbers and the position
 * are in SOS.
 * @returns The screen content.
 */
export function PhoneBook() {
  useSignals();
  const tr = useTr();
  const [query, setQuery] = useState('');
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((value) => value + 1);
  // Read so that the list follows the crew cards and the boat.
  const all = state.data.members.value
    ? currentPhoneBook().filter((entry) => !entry.email)
    : [];
  const shown = searchPhones(all, query);
  const voyage = activeVoyage();
  const saved = new Map(savedPhones().map((phone) => [phone.id, phone]));
  const list = (entries: readonly PhoneEntry[]) => (
    <div className="contacts phone-book" key={version}>
      {entries.map((entry) => (
        <PhoneRow
          key={entry.id}
          entry={entry}
          voyage={voyage}
          saved={saved.get(entry.id)}
          onChanged={refresh}
        />
      ))}
    </div>
  );
  const sectionOf = (section: PhoneSection) =>
    voyage
      ? shown.filter((entry) => inSection(entry, section, voyage, saved))
      : [];
  const current = sectionOf('voyages');
  const relatives = sectionOf('proches');
  return (
    <>
      <PageBack
        label="◀ Carte"
        data-go="tracker"
        onClick={() => {
          buzz();
          go('tracker');
        }}
      />
      <TitleInNav>
        <h1>{tr('📞 Appels téléphoniques ou WhatsApp')}</h1>
      </TitleInNav>
      <div className="field">
        <input
          className="text"
          id="phoneSearch"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder={tr.placeholder('Rechercher un nom, un numéro, un port…')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {voyage ? (
        <>
          <FoldSection
            title={`${voyage.word === 'sortie' ? 'Sortie' : 'Croisière'} en cours · ${current.length}`}
            titleText="phones-current"
            data-phones="current"
          >
            {current.length > 0 ? (
              list(current)
            ) : (
              <HelpText>
                {`L’équipage de la ${voyage.word} active, son bateau, et les numéros qui y sont mis (glisser une ligne de « Tout le répertoire »).`}
              </HelpText>
            )}
          </FoldSection>
          <FoldSection
            title={`Proches de la ${voyage.word} en cours · ${relatives.length}`}
            titleText="phones-relatives"
            data-phones="relatives"
          >
            {relatives.length > 0 ? (
              list(relatives)
            ) : (
              <HelpText>
                Les proches des équipiers·ères, écrits dans leurs fiches.
              </HelpText>
            )}
          </FoldSection>
        </>
      ) : null}
      <FoldSection
        title={`Tout le répertoire · ${shown.length}`}
        titleText="phones-all"
        data-phones="all"
      >
        {list(shown)}
        {shown.length === 0 ? (
          <EmptyList>
            {all.length === 0
              ? 'Aucun numéro pour l’instant : ajoutez les ports et vos contacts ci-dessous ; les téléphones des fiches équipiers·ères et de leurs proches viennent d’eux-mêmes.'
              : 'Aucun numéro ne correspond à la recherche.'}
          </EmptyList>
        ) : null}
      </FoldSection>
      <AddPhone voyage={voyage} onAdded={refresh} />
    </>
  );
}

/**
 * A number: touched, it offers a classic call or a WhatsApp call.
 * @param props - The number.
 * @param props.entry - The line.
 * @returns The button and its two choices.
 */
function PhoneTile({ entry }: { entry: PhoneEntry }) {
  const tr = useTr();
  const [open, setOpen] = useState(false);
  const kind = entry.sub ?? PHONE_KINDS[entry.kind];
  const whatsapp = whatsappHref(entry.number);
  return (
    <div className="phone-tile">
      <Button
        className={`btn contact call ${open ? 'on' : ''}`}
        data-phone={entry.id}
        onClick={() => {
          buzz();
          setOpen(!open);
        }}
      >
        <span className="ph">📞</span>
        <span>
          <b>{entry.name}</b>
          <span>{`${entry.number} · ${kind}`}</span>
        </span>
      </Button>
      {open ? (
        <ButtonRow className="row c2 phone-how">
          <LinkButton
            className="btn big"
            data-phonecall={entry.id}
            href={`tel:${entry.number.replaceAll(/[^\d+]/gu, '')}`}
          >
            {tr('📞 Appel classique')}
          </LinkButton>
          {whatsapp ? (
            <LinkButton
              className="btn big"
              data-phonewa={entry.id}
              href={whatsapp}
              target="_blank"
              rel="noopener"
            >
              <WhatsAppLogo /> {tr('Appel WhatsApp')}
            </LinkButton>
          ) : (
            <HelpText>
              WhatsApp demande le numéro avec son indicatif (+33…, +41…).
            </HelpText>
          )}
        </ButtonRow>
      ) : null}
    </div>
  );
}

function PhoneRow({
  entry,
  voyage,
  saved,
  onChanged,
}: {
  entry: PhoneEntry;
  voyage: ActiveVoyage | null;
  saved: SavedPhone | undefined;
  onChanged: () => void;
}) {
  const kind = entry.sub ?? PHONE_KINDS[entry.kind];
  const tile = <PhoneTile entry={entry} />;
  if (!entry.own) return tile;
  const inCurrent = voyage ? (saved?.voyages ?? []).includes(voyage.id) : false;
  return (
    <SwipeRow
      id={entry.id}
      name={entry.name}
      onDelete={(id) => {
        deletePhone(id);
        onChanged();
      }}
      onView={
        voyage
          ? () => {
              setPhoneSection(entry.id, voyage.id, 'voyages', !inCurrent);
              toast(
                inCurrent
                  ? `${entry.name} retiré de la ${voyage.word} en cours`
                  : `${entry.name} mis dans la ${voyage.word} en cours`,
              );
              onChanged();
            }
          : null
      }
      viewAs={
        inCurrent
          ? {
              icon: '➖',
              label: `Retirer de la ${voyage?.word ?? 'croisière'}`,
            }
          : {
              icon: '⭐',
              label: `Dans la ${voyage?.word ?? 'croisière'} en cours`,
            }
      }
      onShare={(format) => {
        void shareCards(
          {
            title: entry.name,
            kicker: 'Contact',
            sub: kind,
            sections: [{ rows: [['Téléphone', entry.number]] }],
          },
          `contact-${entry.name.replaceAll(/[^\w-]+/g, '-')}`,
          format,
        );
      }}
    >
      {tile}
    </SwipeRow>
  );
}

function AddPhone({
  voyage,
  onAdded,
}: {
  voyage: ActiveVoyage | null;
  onAdded: () => void;
}) {
  const tr = useTr();
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [kind, setKind] = useState<'port' | 'contact'>('port');
  const [sections, setSections] = useState<PhoneSection[]>([]);
  return (
    <FoldSection title="＋ Nouveau numéro">
      <label className="cf wide">
        <span>{tr('Nom')}</span>
        <input
          className="text"
          id="phoneName"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="cf wide">
        <span>{tr('Numéro')}</span>
        <input
          className="text"
          id="phoneNumber"
          type="tel"
          inputMode="tel"
          value={number}
          onChange={(event) => setNumber(event.target.value)}
        />
      </label>
      <label className="cf wide">
        <span>{tr('Type')}</span>
        <select
          className="text"
          id="phoneKind"
          value={kind}
          onChange={(event) =>
            setKind(event.target.value === 'contact' ? 'contact' : 'port')
          }
        >
          <option value="port">{tr('Port')}</option>
          <option value="contact">{tr('Contact')}</option>
        </select>
      </label>
      {voyage ? (
        <ButtonRow className="row c2">
          {(['voyages', 'proches'] as const).map((section) => {
            const on = sections.includes(section);
            return (
              <Button
                key={section}
                className={`btn big ${on ? 'on' : ''}`}
                data-phonesec={section}
                onClick={() => {
                  buzz();
                  setSections(
                    on
                      ? sections.filter((item) => item !== section)
                      : [...sections, section],
                  );
                }}
              >
                {`${on ? '☑' : '☐'} ${
                  section === 'voyages'
                    ? `${voyage.word === 'sortie' ? 'Sortie' : 'Croisière'} en cours`
                    : `Proches de la ${voyage.word} en cours`
                }`}
              </Button>
            );
          })}
        </ButtonRow>
      ) : null}
      <ButtonRow>
        <Button
          className="btn big primary"
          id="phoneAdd"
          disabled={!name.trim() || !/\d/u.test(number)}
          onClick={() => {
            buzz();
            addPhone(
              name,
              number,
              kind,
              voyage
                ? Object.fromEntries(
                    sections.map((section) => [section, [voyage.id]]),
                  )
                : {},
            );
            setSections([]);
            toast(`${name.trim()} ajouté`);
            setName('');
            setNumber('');
            onAdded();
          }}
        >
          {tr('Enregistrer le numéro')}
        </Button>
      </ButtonRow>
    </FoldSection>
  );
}
