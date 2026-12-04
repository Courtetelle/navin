import { useId } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { ButtonRow } from '../../components/shared/ButtonRow.tsx';
import { HelpText } from '../../components/shared/HelpText.tsx';
import { HoldDeleteButton } from '../../components/shared/HoldDeleteButton.tsx';
import { WithUnit } from '../../components/shared/NumberField.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { uid } from '../../lib/format.ts';
import type {
  CvCert,
  CvTrip,
  CvWaters,
  MemberCv,
} from '../../model/memberCv.ts';
import {
  CV_BOAT_TYPES,
  CV_ROLES,
  cvBoatName,
  cvCharterText,
  cvFacts,
  cvFilled,
  cvNmText,
  cvTotals,
  cvTrips,
} from '../../model/memberCv.ts';
import { toast } from '../../state/index.ts';

import { nmShown } from './cvParts.ts';
import type { FicheRecord } from './useFicheRecord.ts';

/** Props of {@link FicheCv}. */
interface FicheCvProps {
  record: FicheRecord;
  /** The card is read, not edited. */
  reading: boolean;
}

const WATERS_TITLE: Record<CvWaters, string> = {
  mer: 'Navigations en mer',
  lac: 'Navigations sur les lacs',
};

/**
 * The sailing CV of a card: its navigations at sea and on lakes, its
 * licences, and whether the member owns a boat; shared as a PDF for renters.
 * @param props - The card and its mode.
 * @returns `details.section`, none on a read card without CV.
 */
export function FicheCv({ record, reading }: FicheCvProps) {
  const tr = useTr();
  // Only what was typed: NavIn adds no navigation of its own.
  const cv = (record.data.cv ?? {}) as MemberCv;
  const filled = cvFilled(cv);
  if (reading && !filled) return null;
  const save = (next: MemberCv) => {
    record.change({ ...record.latest(), cv: next });
    if (!record.persist()) {
      toast('Saisissez d’abord le prénom');
      record.prenomInput.current?.focus();
    }
  };
  return (
    <details className="section cv-sec" open={reading || filled}>
      <summary>{tr('⛵ CV nautique')}</summary>
      {reading ? <CvReading cv={cv} /> : <CvEditor cv={cv} save={save} />}
    </details>
  );
}

/**
 * A CV read: its totals, then each navigation on one line.
 * @param props - The CV.
 * @param props.cv - The CV.
 * @returns The block.
 */
function CvReading({ cv }: { cv: MemberCv }) {
  const tr = useTr();
  const now = new Date().getFullYear();
  const totals = cvTotals(cv);
  const facts = cvFacts(cv, now);
  return (
    <div className="cv-read">
      {/* A read card hides the titles of its sections: the CV says its own. */}
      <h2 className="cv-read-title">{tr('⛵ CV nautique')}</h2>
      {cv.intro ? <p className="cv-intro">{cv.intro}</p> : null}
      <p className="cv-totals">
        {[
          totals.seaNm ? `${cvNmText(totals.seaNm)} NM en mer` : '',
          totals.lakeNm ? `${cvNmText(totals.lakeNm)} NM sur les lacs` : '',
          totals.skipperTrips
            ? `${totals.skipperTrips} fois skipper en mer`
            : '',
        ]
          .filter(Boolean)
          .map((part) => tr(part))
          .join(' · ')}
      </p>
      {facts.length > 0 ? (
        <>
          <h3 className="lx-sec-h">{tr('En bref')}</h3>
          <ul className="cv-list cv-facts">
            {facts.map(([question, answer]) => (
              <li key={question}>
                {tr(question)} : <b>{answer}</b>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {(['mer', 'lac'] as const).map((waters) => {
        const trips = cvTrips(cv, waters, now);
        if (trips.length === 0) return null;
        return (
          <div key={waters}>
            <h3 className="lx-sec-h">{tr(WATERS_TITLE[waters])}</h3>
            <ul className="cv-list">
              {trips.map((trip) => (
                <li key={trip.id}>
                  <b>{trip.when}</b>{' '}
                  {[
                    trip.boat,
                    cvBoatName(trip),
                    trip.boatType,
                    trip.role,
                    trip.route,
                    cvCharterText(trip),
                    trip.duration,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  {trip.nm ? (
                    <span className="cv-nm"> · {nmShown(trip.nm)}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {cv.certs?.length ? (
        <>
          <h3 className="lx-sec-h">
            {tr('Brevets, certificats et formations')}
          </h3>
          <ul className="cv-list">
            {cv.certs.map((cert) => (
              <li key={cert.id}>
                {cert.label}
                {cert.when ? <b> · Délivré le : {cert.when}</b> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

/** Props of the editor parts. */
interface EditProps {
  cv: MemberCv;
  save: (next: MemberCv) => void;
}

/**
 * The CV edited: every field free, none required.
 * @param props - The CV and its saving.
 * @returns The block.
 */
function CvEditor({ cv, save }: EditProps) {
  const tr = useTr();
  const trips = cv.trips ?? [];
  const certs = cv.certs ?? [];
  const setTrip = (id: string, patch: Partial<CvTrip>) => {
    save({
      ...cv,
      trips: trips.map((trip) =>
        trip.id === id ? { ...trip, ...patch } : trip,
      ),
    });
  };
  const setCert = (id: string, patch: Partial<CvCert>) => {
    save({
      ...cv,
      certs: certs.map((cert) =>
        cert.id === id ? { ...cert, ...patch } : cert,
      ),
    });
  };
  const addTrip = (waters: CvWaters) => {
    buzz();
    save({ ...cv, trips: [{ id: uid(), waters }, ...trips] });
  };
  return (
    <div className="cv-edit">
      <HelpText>
        Pour les compagnies charter. Tout est libre : une année ou une période
        (« 1996 – 1998 », « Dès 2015 »), une phrase seule ou un bateau avec son
        rôle et ses milles. Les navigations se rangent de la plus récente à la
        plus ancienne. Seul ce qui est écrit ici figure dans le CV : NavIn n’y
        ajoute rien de lui-même. Le CV peut aussi être rempli par la personne :
        Équipiers·ères › « ✉️ CV nautique à remplir », puis sa réponse collée
        dans « 📥 Coller une fiche ou un CV reçu ».
      </HelpText>
      <div className="cgrid">
        <CvText
          wide
          area
          label="Présentation (facultatif)"
          value={cv.intro}
          onChange={(intro) => save({ ...cv, intro })}
        />
      </div>
      <ButtonRow className="row c2">
        <Button
          className="btn"
          data-cv="add-mer"
          onClick={() => addTrip('mer')}
        >
          {tr('＋ Navigation en mer')}
        </Button>
        <Button
          className="btn"
          data-cv="add-lac"
          onClick={() => addTrip('lac')}
        >
          {tr('＋ Navigation sur un lac')}
        </Button>
      </ButtonRow>
      {trips.map((trip) => (
        <div className="cv-trip" key={trip.id} data-cv-trip={trip.id}>
          <ButtonRow className="row c2" choice>
            {(['mer', 'lac'] as const).map((waters) => (
              <Button
                key={waters}
                className={trip.waters === waters ? 'btn on' : 'btn'}
                onClick={() => {
                  buzz();
                  setTrip(trip.id, { waters });
                }}
              >
                {tr(waters === 'mer' ? '🌊 En mer' : '🏞 Sur un lac')}
              </Button>
            ))}
          </ButtonRow>
          <div className="cgrid">
            <CvText
              label="Année ou période"
              placeholder="ex. 2024, Dès 2015"
              value={trip.when}
              onChange={(when) => setTrip(trip.id, { when })}
            />
            <CvText
              label="Milles"
              unit="NM"
              inputMode="numeric"
              value={trip.nm}
              onChange={(nm) => setTrip(trip.id, { nm })}
            />
            <CvText
              label="Bateau"
              placeholder="ex. Dufour 530"
              value={trip.boat}
              onChange={(boat) => setTrip(trip.id, { boat })}
            />
            <CvText
              label="Nom du bateau"
              placeholder="ex. Inspiration"
              value={trip.boatName}
              onChange={(boatName) => setTrip(trip.id, { boatName })}
            />
            <CvText
              label="Type de bateau"
              list="cvTypes"
              value={trip.boatType}
              onChange={(boatType) => setTrip(trip.id, { boatType })}
            />
            <CvText
              label="Rôle à bord"
              list="cvRoles"
              value={trip.role}
              onChange={(role) => setTrip(trip.id, { role })}
            />
            <CvText
              label="Durée"
              placeholder="ex. 7 jours"
              value={trip.duration}
              onChange={(duration) => setTrip(trip.id, { duration })}
            />
            <CvText
              wide
              label={
                trip.waters === 'lac'
                  ? 'Propriétaire (pas dans le CV)'
                  : 'Compagnie de location Charter'
              }
              placeholder={
                trip.waters === 'lac' ? '' : 'ex. Dream Yacht, Sunsail'
              }
              value={trip.charter}
              onChange={(charter) => setTrip(trip.id, { charter })}
            />
            <CvText
              wide
              area
              label="Navigation : itinéraire, zone, régates"
              value={trip.route}
              onChange={(route) => setTrip(trip.id, { route })}
            />
          </div>
          <ButtonRow>
            <HoldDeleteButton
              className="btn danger"
              onClick={buzz}
              onDelete={() =>
                save({
                  ...cv,
                  trips: trips.filter((one) => one.id !== trip.id),
                })
              }
            >
              {tr('🗑 Supprimer cette navigation')}
            </HoldDeleteButton>
          </ButtonRow>
        </div>
      ))}
      <h3 className="lx-sec-h">{tr('Brevets, certificats et formations')}</h3>
      {certs.map((cert) => (
        <div className="cv-trip" key={cert.id} data-cv-cert={cert.id}>
          <div className="cgrid">
            <CvText
              wide
              label="Brevet, certificat ou formation"
              placeholder="ex. Permis mer (hauturier)"
              value={cert.label}
              onChange={(label) => setCert(cert.id, { label })}
            />
            <CvText
              label="Délivré le :"
              value={cert.when}
              onChange={(when) => setCert(cert.id, { when })}
            />
          </div>
          <ButtonRow>
            <HoldDeleteButton
              className="btn danger"
              onClick={buzz}
              onDelete={() =>
                save({
                  ...cv,
                  certs: certs.filter((one) => one.id !== cert.id),
                })
              }
            >
              {tr('🗑 Supprimer')}
            </HoldDeleteButton>
          </ButtonRow>
        </div>
      ))}
      <ButtonRow>
        <Button
          className="btn"
          data-cv="add-cert"
          onClick={() => {
            buzz();
            save({ ...cv, certs: [...certs, { id: uid() }] });
          }}
        >
          {tr('＋ Brevet, certificat ou formation')}
        </Button>
      </ButtonRow>
      <h3 className="lx-sec-h">
        {tr('Ce que demandent les compagnies charter')}
      </h3>
      <div className="cgrid">
        <CvText
          wide
          label="Jours de navigation par an"
          placeholder="ex. 15"
          value={cv.daysPerYear}
          onChange={(daysPerYear) => save({ ...cv, daysPerYear })}
        />
      </div>
      <CvYesNo
        question="A déjà loué un bateau comme chef de bord"
        name="charter"
        value={cv.charterSkipper}
        onChange={(charterSkipper) => save({ ...cv, charterSkipper })}
      />
      <CvYesNo
        question="Propriétaire d’un bateau (ou l’a été)"
        name="owner"
        value={cv.owner}
        onChange={(owner) => save({ ...cv, owner })}
      />
      <div className="cgrid">
        {cv.owner === 'Oui' ? (
          <>
            <CvText
              label="Depuis combien d’années"
              value={cv.ownerYears}
              onChange={(ownerYears) => save({ ...cv, ownerYears })}
            />
            <CvText
              label="Longueur"
              placeholder="ex. 7,65 m"
              value={cv.ownerLength}
              onChange={(ownerLength) => save({ ...cv, ownerLength })}
            />
            <CvText
              wide
              label="Type de bateau"
              placeholder="ex. Voilier, Surprise"
              value={cv.ownerType}
              onChange={(ownerType) => save({ ...cv, ownerType })}
            />
            <CvText
              wide
              label="Lieu"
              placeholder="ex. Port de Morges"
              value={cv.ownerPlace}
              onChange={(ownerPlace) => save({ ...cv, ownerPlace })}
            />
          </>
        ) : null}
        <CvText
          wide
          label="Lieu écrit en bas du CV"
          placeholder="ex. Lausanne"
          value={cv.place}
          onChange={(place) => save({ ...cv, place })}
        />
      </div>
      <datalist id="cvRoles">
        {CV_ROLES.map((role) => (
          <option key={role} value={role} />
        ))}
      </datalist>
      <datalist id="cvTypes">
        {CV_BOAT_TYPES.map((type) => (
          <option key={type} value={type} />
        ))}
      </datalist>
    </div>
  );
}

/**
 * A question answered Oui or Non; touched again, nothing is said.
 * @param props - The question, its answer and its saving.
 * @param props.question - The question.
 * @param props.name - Its key, for the tests.
 * @param props.value - Oui, Non or empty.
 * @param props.onChange - Saves the answer.
 * @returns The title and its two buttons.
 */
function CvYesNo({
  question,
  name,
  value,
  onChange,
}: {
  question: string;
  name: string;
  value: string | undefined;
  onChange: (value: string) => void;
}) {
  const tr = useTr();
  return (
    <>
      <p className="cv-question">{tr(question)}</p>
      <ButtonRow className="row c2" choice>
        {['Oui', 'Non'].map((answer) => (
          <Button
            key={answer}
            className={value === answer ? 'btn on' : 'btn'}
            data-cv-yes={`${name}-${answer}`}
            onClick={() => {
              buzz();
              onChange(value === answer ? '' : answer);
            }}
          >
            {tr(answer)}
          </Button>
        ))}
      </ButtonRow>
    </>
  );
}

/** Props of {@link CvText}. */
interface CvTextProps {
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  placeholder?: string;
  wide?: boolean;
  area?: boolean;
  list?: string;
  inputMode?: 'numeric';
  /** The unit, on the right of the field (rule F8). */
  unit?: string;
}

/**
 * A free field of the CV.
 * @param props - Its title, value and kind.
 * @returns `div.cf`.
 */
function CvText({
  label,
  value,
  onChange,
  placeholder,
  wide,
  area,
  list,
  inputMode,
  unit,
}: CvTextProps) {
  const tr = useTr();
  const id = useId();
  // The field stands beside its label, not inside it: inside, it took the
  // small capitals of the label (Corban, 30/11).
  return (
    <div className={wide ? 'cf wide' : 'cf'}>
      <label htmlFor={id}>{tr(label)}</label>
      {area ? (
        <textarea
          id={id}
          className="text"
          rows={2}
          value={value ?? ''}
          placeholder={placeholder ? tr.placeholder(placeholder) : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <WithUnit unit={unit ?? ''}>
          <input
            id={id}
            className="text"
            type="text"
            list={list}
            inputMode={inputMode}
            value={value ?? ''}
            placeholder={placeholder ? tr.placeholder(placeholder) : undefined}
            onChange={(event) => onChange(event.target.value)}
          />
        </WithUnit>
      )}
    </div>
  );
}
