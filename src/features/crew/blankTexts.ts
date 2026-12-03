/** Languages a blank sheet can be sent in besides French. */
export type BlankForeignLanguage = 'en' | 'it' | 'es';

/** The parts of a blank sheet, each under its title. */
export type BlankPart = 'identity' | 'document' | 'licence' | 'contact';

/** Texts of a blank sheet in one foreign language. */
interface BlankTexts {
  /** First line, recognised when the sheet comes back. */
  head: string;
  /** The rules read before filling in, numbered. */
  rules: readonly string[];
  /** The titles of the parts of the sheet. */
  parts: Readonly<Record<BlankPart, string>>;
  /** Last line: the sheet ends here. */
  end: string;
  /** Older sheets: how to fill in the message (still recognised). */
  fillIn: string;
  /** Older sheets: a field that cannot be filled in (still recognised). */
  leaveBlank: string;
  /** The identity card or passport instruction. */
  choice: string;
  /** Word between identity card and passport. */
  or: string;
  /** Title of the printed sheet. */
  pdfTitle: string;
  /** Subtitle of the printed sheet. */
  pdfSubtitle: string;
  /** Line of the identity document on the printed sheet. */
  pdfDocument: string;
  /** Field labels, by key. */
  labels: Readonly<Record<string, string>>;
}

export const BLANK_FIELDS: ReadonlyArray<readonly [string, string]> = [
  ['prenom', 'Prénom'],
  ['nom', 'Nom'],
  ['sexe', 'Homme ou femme (remplis H ou F)'],
  ['naissance', 'Date de naissance (JJ.MM.AAAA)'],
  ['lieu', 'Lieu de naissance ou d’origine'],
  ['nationalite', 'Nationalité'],
  ['tel', 'Téléphone (format +41 79 123 45 67)'],
  ['email', 'Courriel'],
  ['pieceCI', 'Carte d’identité'],
  ['piecePP', 'Passeport'],
  ['piece', 'N° de la pièce d’identité'],
  ['expiration', 'Date d’expiration de la pièce (JJ.MM.AAAA)'],
  ['permis', 'Permis mer n°'],
  ['emisPar', 'Permis établi par'],
  ['vhf', 'Certificat d’opérateur VHF n°'],
  ['vhfType', 'Type de certificat VHF (remplis SRC ou LRC)'],
  ['adresseRue', 'Rue et n°'],
  ['adresseNpa', 'NPA'],
  ['adresseLieu', 'Lieu'],
  ['adressePays', 'Pays'],
  ['sante', 'Santé, allergies à connaître'],
  ['procheNom', 'Proche à contacter, prénom et nom'],
  ['procheTel', 'Téléphone du proche (format +41 79 123 45 67)'],
];
export const BLANK_OLD: ReadonlyArray<readonly [string, string]> = [
  ['sexe', 'Homme ou femme'],
  ['pieceType', 'Pièce d’identité (passeport ou carte d’identité)'],
  ['proche2Nom', '2ᵉᵐᵉ proche, prénom et nom'],
  ['proche2Tel', 'Téléphone du 2ᵉᵐᵉ proche'],
  ['tel', 'Téléphone (avec indicatif, ex. +41)'],
  ['procheTel', 'Téléphone du proche'],
  ['vhf', 'Licence VHF n°'],
  ['adresse', 'Adresse postale'],
  ['vhf', 'VHF licence no.'],
  ['adresse', 'Postal address'],
  ['vhf', 'Licenza VHF n.'],
  ['adresse', 'Indirizzo postale'],
  ['vhf', 'Licencia VHF n.º'],
  ['adresse', 'Dirección postal'],
  ['tel', 'Phone (with country code, e.g. +41)'],
  ['procheTel', 'Emergency contact phone'],
  ['tel', 'Telefono (con prefisso, es. +41)'],
  ['procheTel', 'Telefono della persona da contattare'],
  ['tel', 'Teléfono (con prefijo, p. ej. +41)'],
  ['procheTel', 'Teléfono del contacto de emergencia'],
];
/** First lines of older sheets, still recognised when they come back. */
export const BLANK_OLD_HEADS: readonly string[] = [
  'NavIn · Fiche coéquipier·ère',
];
/** The rules of the French sheet, read before filling it in. */
export const BLANK_RULES: readonly string[] = [
  '📌 À LIRE AVANT DE REMPLIR',
  '1️⃣ Appuie longuement sur ce message, « Copier », colle-le dans ta réponse, puis complète-le.',
  '2️⃣ Écris chaque réponse juste APRÈS les deux-points « : », sur la même ligne.',
  '3️⃣ Ne change RIEN avant les « : » et n’efface AUCUNE ligne : ni le titre « NavIn · Fiche équipier·ère », ni les intitulés, ni les lignes « — … — ». C’est grâce à eux que NavIn reprend ta fiche telle quelle et l’enregistre.',
  '4️⃣ Ce que tu n’as pas (par exemple pas de certificat VHF) : laisse vide après les « : », sans supprimer la ligne.',
  '5️⃣ Les dates s’écrivent JJ.MM.AAAA, par exemple 14.11.1985.',
  '6️⃣ Les téléphones s’écrivent avec l’indicatif du pays, par exemple +41 79 123 45 67 (Suisse) ou +33 6 12 34 56 78 (France).',
  '7️⃣ Renvoie-moi le message en entier, du titre jusqu’à « Fin de la fiche ».',
];
/** The titles of the parts of the French sheet. */
export const BLANK_PARTS: Readonly<Record<BlankPart, string>> = {
  identity: 'Identité',
  document: 'Pièce d’identité',
  licence: 'Permis mer et certificat VHF',
  contact: 'Adresse, santé, proche',
};
/** Last line of the French sheet. */
export const BLANK_END = 'Fin de la fiche, merci !';
export const BLANK_HEAD = 'NavIn · Fiche équipier·ère';
export const BLANK_I18N: Readonly<Record<BlankForeignLanguage, BlankTexts>> = {
  en: {
    head: 'NavIn · Crew member sheet',
    rules: [
      '📌 PLEASE READ BEFORE FILLING IN',
      '1️⃣ Press and hold this message, « Copy », paste it into your reply, then fill it in.',
      '2️⃣ Write each answer right AFTER the colon « : », on the same line.',
      '3️⃣ Change NOTHING before the « : » and delete NO line: not the title « NavIn · Crew member sheet », not the labels, not the « — … — » lines. They let NavIn take your sheet back as it is and save it.',
      '4️⃣ Anything you do not have (for example no VHF certificate): leave it blank after the « : », without deleting the line.',
      '5️⃣ Dates are written DD.MM.YYYY, for example 14.11.1985.',
      '6️⃣ Phone numbers are written with the country code, for example +41 79 123 45 67 (Switzerland) or +44 7700 900123 (UK).',
      '7️⃣ Send me back the whole message, from the title down to « End of the sheet ».',
    ],
    parts: {
      identity: 'Identity',
      document: 'Identity document',
      licence: 'Sea licence and VHF certificate',
      contact: 'Address, health, emergency contact',
    },
    end: 'End of the sheet, thank you!',
    fillIn:
      'Please fill in after each « : » and send this message back to me as it is, without changing any of my text.',
    leaveBlank:
      'Leave blank anything you cannot fill in (for example VHF licence no.).',
    choice:
      '(Fill in either your identity card or your passport here, not both)',
    or: 'Or',
    pdfTitle: 'Crew member sheet',
    pdfSubtitle: 'NavIn · to fill in and send back',
    pdfDocument: 'Identity card or passport (circle)',
    labels: {
      prenom: 'First name',
      nom: 'Last name',
      sexe: 'Man or woman (write M or W)',
      naissance: 'Date of birth (DD.MM.YYYY)',
      lieu: 'Place of birth or origin',
      nationalite: 'Nationality',
      tel: 'Phone (format +41 79 123 45 67)',
      email: 'Email',
      pieceCI: 'Identity card',
      piecePP: 'Passport',
      piece: 'Identity document no.',
      expiration: 'Document expiry date (DD.MM.YYYY)',
      permis: 'Sea licence no.',
      emisPar: 'Licence issued by',
      vhf: 'VHF operator certificate no.',
      vhfType: 'VHF certificate type (write SRC or LRC)',
      adresseRue: 'Street and no.',
      adresseNpa: 'Postcode',
      adresseLieu: 'Town',
      adressePays: 'Country',
      sante: 'Health, allergies to know about',
      procheNom: 'Emergency contact, first and last name',
      procheTel: 'Emergency contact phone (format +41 79 123 45 67)',
    },
  },
  it: {
    head: 'NavIn · Scheda membro dell’equipaggio',
    rules: [
      '📌 DA LEGGERE PRIMA DI COMPILARE',
      '1️⃣ Tieni premuto questo messaggio, « Copia », incollalo nella tua risposta, poi compilalo.',
      '2️⃣ Scrivi ogni risposta subito DOPO i due punti « : », sulla stessa riga.',
      '3️⃣ Non cambiare NIENTE prima dei « : » e non cancellare NESSUNA riga: né il titolo « NavIn · Scheda membro dell’equipaggio », né le voci, né le righe « — … — ». Grazie a loro NavIn riprende la tua scheda così com’è e la salva.',
      '4️⃣ Ciò che non hai (per esempio niente certificato VHF): lascia vuoto dopo i « : », senza cancellare la riga.',
      '5️⃣ Le date si scrivono GG.MM.AAAA, per esempio 14.11.1985.',
      '6️⃣ I numeri di telefono si scrivono con il prefisso del paese, per esempio +41 79 123 45 67 (Svizzera) o +39 312 345 6789 (Italia).',
      '7️⃣ Rimandami il messaggio intero, dal titolo fino a « Fine della scheda ».',
    ],
    parts: {
      identity: 'Identità',
      document: 'Documento d’identità',
      licence: 'Patente mare e certificato VHF',
      contact: 'Indirizzo, salute, persona da contattare',
    },
    end: 'Fine della scheda, grazie!',
    fillIn:
      'Per favore compila dopo ogni « : » e rimandami questo messaggio così com’è, senza modificare il mio testo.',
    leaveBlank:
      'Lascia vuoto ciò che non puoi compilare (per esempio Licenza VHF n.).',
    choice:
      '(Compila qui la carta d’identità oppure il passaporto, non entrambi)',
    or: 'Oppure',
    pdfTitle: 'Scheda membro dell’equipaggio',
    pdfSubtitle: 'NavIn · da compilare e rimandare',
    pdfDocument: 'Carta d’identità o passaporto (cerchiare)',
    labels: {
      prenom: 'Nome',
      nom: 'Cognome',
      sexe: 'Uomo o donna (scrivi U o D)',
      naissance: 'Data di nascita (GG.MM.AAAA)',
      lieu: 'Luogo di nascita o di origine',
      nationalite: 'Nazionalità',
      tel: 'Telefono (formato +41 79 123 45 67)',
      email: 'E-mail',
      pieceCI: 'Carta d’identità',
      piecePP: 'Passaporto',
      piece: 'N. del documento d’identità',
      expiration: 'Data di scadenza del documento (GG.MM.AAAA)',
      permis: 'Patente mare n.',
      emisPar: 'Patente rilasciata da',
      vhf: 'Certificato di operatore VHF n.',
      vhfType: 'Tipo di certificato VHF (scrivi SRC o LRC)',
      adresseRue: 'Via e n.',
      adresseNpa: 'CAP',
      adresseLieu: 'Località',
      adressePays: 'Paese',
      sante: 'Salute, allergie da conoscere',
      procheNom: 'Persona da contattare, nome e cognome',
      procheTel:
        'Telefono della persona da contattare (formato +41 79 123 45 67)',
    },
  },
  es: {
    head: 'NavIn · Ficha de tripulante',
    rules: [
      '📌 LEER ANTES DE RELLENAR',
      '1️⃣ Mantén pulsado este mensaje, « Copiar », pégalo en tu respuesta y luego rellénalo.',
      '2️⃣ Escribe cada respuesta justo DESPUÉS de los dos puntos « : », en la misma línea.',
      '3️⃣ No cambies NADA antes de los « : » y no borres NINGUNA línea: ni el título « NavIn · Ficha de tripulante », ni los encabezados, ni las líneas « — … — ». Gracias a ellos NavIn recupera tu ficha tal cual y la guarda.',
      '4️⃣ Lo que no tengas (por ejemplo, sin certificado VHF): déjalo vacío después de los « : », sin borrar la línea.',
      '5️⃣ Las fechas se escriben DD.MM.AAAA, por ejemplo 14.11.1985.',
      '6️⃣ Los teléfonos se escriben con el prefijo del país, por ejemplo +41 79 123 45 67 (Suiza) o +34 612 34 56 78 (España).',
      '7️⃣ Devuélveme el mensaje entero, desde el título hasta « Fin de la ficha ».',
    ],
    parts: {
      identity: 'Identidad',
      document: 'Documento de identidad',
      licence: 'Titulación de mar y certificado VHF',
      contact: 'Dirección, salud, contacto de emergencia',
    },
    end: 'Fin de la ficha, ¡gracias!',
    fillIn:
      'Por favor, rellena después de cada « : » y devuélveme este mensaje tal cual, sin cambiar nada de mi texto.',
    leaveBlank:
      'Deja vacío lo que no puedas rellenar (por ejemplo Licencia VHF n.º).',
    choice:
      '(Rellena aquí el documento de identidad o el pasaporte, no los dos)',
    or: 'O',
    pdfTitle: 'Ficha de tripulante',
    pdfSubtitle: 'NavIn · para rellenar y devolver',
    pdfDocument: 'Documento de identidad o pasaporte (rodear)',
    labels: {
      prenom: 'Nombre',
      nom: 'Apellido',
      sexe: 'Hombre o mujer (escribe H o M)',
      naissance: 'Fecha de nacimiento (DD.MM.AAAA)',
      lieu: 'Lugar de nacimiento o de origen',
      nationalite: 'Nacionalidad',
      tel: 'Teléfono (formato +41 79 123 45 67)',
      email: 'Correo electrónico',
      pieceCI: 'Documento de identidad',
      piecePP: 'Pasaporte',
      piece: 'N.º del documento de identidad',
      expiration: 'Fecha de caducidad del documento (DD.MM.AAAA)',
      permis: 'Titulación de mar n.º',
      emisPar: 'Titulación expedida por',
      vhf: 'Certificado de operador VHF n.º',
      vhfType: 'Tipo de certificado VHF (escribe SRC o LRC)',
      adresseRue: 'Calle y n.º',
      adresseNpa: 'Código postal',
      adresseLieu: 'Localidad',
      adressePays: 'País',
      sante: 'Salud, alergias a tener en cuenta',
      procheNom: 'Contacto de emergencia, nombre y apellido',
      procheTel:
        'Teléfono del contacto de emergencia (formato +41 79 123 45 67)',
    },
  },
};
