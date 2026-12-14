/*
 * The sheets of the ports of the cruising areas (Corban, 11/12/2026, Q1 of
 * « Fiche de port NavIn : nouveau format à valider »): made with the request
 * of src/model/portSheet.ts for the boat of the roadbook of June 2027 (45
 * pieds, 13,7 m, tirant d'eau 2,20 m, croisière partie de Saint-Quay-
 * Portrieux), from the pages read on 11/12/2026 and cited in each sheet.
 * Loaded once per version, by loadPortSeeds; « À vérifier » until Corban
 * checks them. Version 2 (11/12/2026): the 9 ports of Toulon – Saint-Tropez,
 * for the same boat. Version 3: the 5 anchorages of the roadbook.
 * Version 6 (13/12/2026): « Lieu » gives the place when the name does not,
 * the sailing region and the country, for the labels of the list.
 * A position « lieu contrôlé par Corban » is the place he found right on the
 * map on 11/12/2026: no page read gave the visitors' berth.
 */

import type { PortSeed } from './homePorts.ts';

const DAY = '2026-12-11';

/** The pages of the French customs, cited by the French ports. */
const DOUANE_SCHENGEN =
  'Douane, Vous naviguez en provenance ou à destination d’un pays non-membre de l’espace Schengen — https://www.douane.gouv.fr/particuliers/vous-naviguez/vous-naviguez-en-provenance-ou-destination-dun-pays-non-membre-de — mise à jour : lu le 11.12.26';
const DOUANE_PORTS =
  'Douane, Liste des ports de plaisance éligibles et rattachement aux points de passage frontaliers — https://douane.gouv.fr/sites/default/files/2024-06/10/Annexe-2-Liste-ports-plaisance-eligibles.pdf — mise à jour : juin 2024';

/** Leaving France for the islands and coming back, from an eligible port. */
const eligible = (ppf: string, a: number, b: number): string =>
  `Formalités :
- En arrivant de France : aucune frontière.
- Vers les îles Anglo-Normandes (hors Schengen) : port de plaisance éligible, rattaché au point de passage frontalier ${ppf} [${b}] ; envoyer le formulaire entrée/sortie au bureau du port au départ [${a}]
- Au retour des îles : demander au bureau du port l’autorisation d’entrer et lui envoyer le formulaire entrée/sortie au plus tard 24 h avant l’arrivée, ou au départ de l’île pour une traversée de moins de 24 h [${a}]`;

/** A French port that is not on the list of the customs. */
const notEligible = (b: number): string =>
  `Formalités :
- En arrivant de France : aucune frontière.
- Au retour des îles Anglo-Normandes : ce port n’est pas sur la liste des ports de plaisance éligibles [${b}] ; entrer d’abord par un point de passage frontalier ou un port de la liste.`;

const bloc = (title: string, url: string, update: string): string =>
  `Bloc Marine (Figaro Nautisme), ${title} — ${url} — mise à jour : ${update}`;

/** A port of the Mediterranean coast, from France or from outside Schengen. */
const medNotEligible = (b: number): string =>
  `Formalités :
- En arrivant d’un port français : aucune frontière.
- En arrivant d’un pays hors Schengen : ce port n’est pas sur la liste des ports de plaisance éligibles [${b}] ; entrer d’abord par un point de passage frontalier ou un port de la liste.`;

/** An eligible port of the Var, tied to the customs of Toulon. */
const medEligible = (a: number, b: number): string =>
  `Formalités :
- En arrivant d’un port français : aucune frontière.
- En arrivant d’un pays hors Schengen : port de plaisance éligible, rattaché au point de passage frontalier Douane de Toulon [${b}] ; demander au bureau du port l’autorisation d’entrer et lui envoyer le formulaire entrée/sortie au plus tard 24 h avant l’arrivée [${a}]`;

/** The pages of sea-seek, cited for a position. */
const seaSeek = (title: string, url: string): string =>
  `Sea-Seek, ${title} — ${url} — sans date (position de la page)`;

/** The pages cited by the anchorages of the Channel Islands. */
const GUERNSEY_ENTRY =
  'States of Guernsey, Vessel declaration — https://gov.gg/vesseldeclaration — mise à jour : lu le 11.12.26';
const SARK =
  'Sark Tourism, Visiting boats — https://www.sark.co.uk/visiting-boats — mise à jour : sans date';
const SIMPLY_SARK =
  'SimplySark, Sark visitor moorings — https://www.simplysark.co.uk/en/visit-sark/sark-visitor-moorings — mise à jour : sans date';
const HIGGS =
  'Noonsite, Channel Islands, Guernsey: Unique, Delightful and Magical (Kieran Higgs, Guernsey Ports) — https://www.noonsite.com/?p=1150770 — mise à jour : publié il y a un an, non vérifié par Noonsite';
const JERSEY_HANDBOOK =
  'Ports of Jersey, Jersey Mariners Handbook 2025 — https://cdn.ports.je/web/Jersey-Mariners-Handbook-2025.pdf — mise à jour : 2025';
const JERSEY_ENTRY =
  'Government of Jersey, Visiting private vessels — https://www.gov.je/Travel/MaritimeAviation/GuidanceLegislation/Pages/VisitingPrivateVessels.aspx — mise à jour : lu le 11.12.26';

/** Arriving in Herm or Sark from France. */
const guernseyEntry = (n: number): string =>
  `Formalités :
- En arrivant de France : premier arrêt dans un port d’entrée (St Peter Port, St Sampson’s, Beaucette ou Braye), jamais directement Herm ni Sercq [${n}]
- Au retour en France : voir la fiche du port d’arrivée.`;

/** Arriving in Jersey from France. */
const jerseyEntry = (n: number): string =>
  `Formalités :
- En arrivant de France : déclaration en ligne « Private maritime Customs and Immigration declaration » environ une semaine avant, si quelqu’un à bord n’est ni britannique ni irlandais [${n}]
- Sans déclaration faite : accoster d’abord à St Helier, hisser le pavillon Q, la remplir ; tout le monde reste à bord jusqu’à l’autorisation [${n}]
- Au retour en France : voir la fiche du port d’arrivée.`;

/** What Sark says of its visitors' buoys, the same in its two bays. */
const SARK_SHARED = `Contacts :
- Harbourmaster de Sercq : harbourmaster@sarkgov.co.uk [1]
- Bureau de l’administration de Sercq : +44 1481 832345 [1]
${guernseyEntry(2)}
Règles et restrictions :
- Bouées visiteurs à ses risques ; contrôlées chaque année [1]
Tarifs :
- Bouée : 25 £ par 24 h, au Visitor Centre ou par le code QR SumUp (année non indiquée) [1]
Services :
- Au Creux : WC gratuits, douches payantes, café en été [1]`;

export const PORT_SEEDS: readonly PortSeed[] = [
  {
    id: 'seed-roscoff',
    day: DAY,
    fixed: 6,
    match: ['roscoff', 'bloscon'],
    text: `FICHE NAVIN 1
Nom : Roscoff (Bloscon)
Lieu : Bretagne Nord, France
Position : 48.7190, -3.9660 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 2 98 79 79 49 [1]
Site internet : https://www.plaisancehautfinistere.bzh
Où accoster : port de plaisance du Bloscon, pontons visiteurs B et D [1]
Bassins et zones :
- VISITEURS · Pontons B et D : 50 places, catways jusqu’à 25 m ; le bateau y entre [1]
Accès et marée :
- Ouvert 24 h/24 toute l’année ; avant-port 4 m, bassin 3 m [1]
- Feux rouges sur le môle Lemaire : entrée interdite ; sur le musoir de la Criée : sortie interdite [1]
- Courant fort à l’entrée en vives-eaux [1]
VHF :
- Capitainerie du Bloscon : 9 [1]
Contacts :
- Capitainerie : +33 2 98 79 79 49, plaisance@roscoff.port.bzh ; en saison 7:00–21:00, hors saison 8:30–12:00 et 14:00–17:30 [1]
${notEligible(2)}
Règles et restrictions :
- Chenal prioritaire des ferries ; mouillage interdit [1]
Tarifs :
- 14 m : 52 € par jour (2026) [1]
Services :
- Gazole et SP95 24 h/24 (panne signalée sur la page), eau et électricité comprises, douches [1]
Liens officiels :
- Port de plaisance : https://www.plaisancehautfinistere.bzh
Sources :
[1] ${bloc('Roscoff – Bloscon', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-roscoff_-_bloscon-7609.php', '2026')}
[2] ${DOUANE_PORTS}
À vérifier :
- Le carburant : la page signale une panne [1]
- Le point de passage frontalier de Roscoff (Douane de Roscoff) et ses horaires, pour un retour direct des îles [2]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-treguier',
    day: DAY,
    fixed: 6,
    match: ['treguier'],
    text: `FICHE NAVIN 1
Nom : Tréguier
Lieu : Bretagne Nord, France
Position : 48.7860, -3.2220 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 2 96 92 42 37 [1]
Site internet : https://www.eskaledarmor.com
Où accoster : bout des premiers pontons D et E, places visiteurs [1]
Bassins et zones :
- VISITEURS · Pontons D et E : 36 places au bout des pontons [1]
- VISITEURS · Ponton F : 2 places jusqu’à 30 m, 3 m d’eau [1]
- INTERDIT · Mouillage devant les quais du port de commerce [1]
Accès et marée :
- Chenal dragué à 2 m ; port de 1,5 à 3 m [1]
- Courant violent au-delà du coefficient 90, traversier dans le port : accoster face au courant [1]
VHF :
- Capitainerie : 9 [1]
Contacts :
- Capitainerie : +33 2 96 92 42 37, portdetreguier@eskaledarmor.com ; haute saison 7:00–21:00 tous les jours, basse saison lun.–sam. 8:00–12:00 et 13:30–17:30 [1]
- Réservation : +33 6 72 70 70 20 [1]
${eligible('Douane de Saint-Brieuc', 2, 3)}
Règles et restrictions :
- Pas de réservation : prévenir la capitainerie avant d’arriver [1]
- Rocher de Cancale signalé par 3 bouées vertes avant les pontons ; espar cardinal E non éclairé à 50 m en aval du ponton E [1]
Tarifs :
- 14 m : 52 € par jour (2026) [1]
Services :
- Carburant au ponton E : haute saison 7:00–20:30, basse saison 9:00–12:30 et 14:00–17:30 sauf dimanche ; eau, électricité, douches [1]
Liens officiels :
- Eskale d’Armor : https://www.eskaledarmor.com
Sources :
[1] ${bloc('Tréguier', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-treguier-7588.php', '2026')}
[2] ${DOUANE_SCHENGEN}
[3] ${DOUANE_PORTS}
À vérifier :
- Profondeur aux places visiteurs pour 2,20 m de tirant d’eau : le port a de 1,5 à 3 m [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-lezardrieux',
    day: DAY,
    fixed: 6,
    match: ['lezardrieux'],
    text: `FICHE NAVIN 1
Nom : Lézardrieux
Lieu : Bretagne Nord, France
Position : 48.7870, -3.1010 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 2 96 20 14 22 [1]
Site internet : https://www.port-lezardrieux.fr
Où accoster : ponton visiteurs aval, 37 m [1]
Bassins et zones :
- VISITEURS · Ponton aval : 43 places, jusqu’à 25 m, tirant d’eau 3 m ; le bateau y entre [1]
- ATTENTE · Ponton flottant au milieu de la rivière, quand le port ne répond pas [1]
- SUR RÉSERVATION · Bassin à flot à l’ouest : seuil submersible à 4,95 m, porte ouverte à 6,15 m [1]
Accès et marée :
- Approche de jour comme de nuit, à toute heure [1]
- Arriver et partir dans le sens du courant ; courant sur les bouées [1]
VHF :
- Bureau du port : 9, à appeler avant d’arriver [1]
Contacts :
- Bureau du port : +33 2 96 20 14 22 ou +33 6 62 74 81 13, accueilport@lezardrieux.fr [1]
- Horaires : 1/7–31/8 8:00–21:00 tous les jours ; avril–juin et sept.–oct. 9:00–12:00 et 13:00–17:00 tous les jours [1]
${eligible('Douane de Saint-Brieuc', 2, 3)}
Tarifs :
- 14 m au ponton : 47 € par jour (2026) [1]
Services :
- Carburant 24 h/24 par carte, eau et électricité aux pontons, 12 douches [1]
Liens officiels :
- Port de Lézardrieux : https://www.port-lezardrieux.fr
Sources :
[1] ${bloc('Lézardrieux', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-lezardrieux-7584.php', '2026')}
[2] ${DOUANE_SCHENGEN}
[3] ${DOUANE_PORTS}
À vérifier :
- Statut du bassin à flot pour un visiteur : la page ne dit pas s’il se réserve [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-brehat',
    day: DAY,
    fixed: 6,
    match: ['brehat'],
    text: `FICHE NAVIN 1
Nom : Bréhat
Lieu : Bretagne Nord, France
Position : 48.8400, -3.0000 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 7 57 76 44 97 [1]
Site internet : https://www.iledebrehat.fr
Où accoster : sur une des 22 bouées visiteurs de saison ; pas de port en eau profonde [1]
Bassins et zones :
- BOUÉES · 22 bouées visiteurs en saison [1]
- BOUÉES · Port de la Chambre : échouage sur bouées visiteurs pour moins de 6 m ; pas pour ce bateau [1]
Accès et marée :
- Les chenaux balisés, dont celui de la Chambre, s’assèchent à mi-marée [1]
- Marnage de 11 m en vives-eaux, 7 m en mortes-eaux [1]
VHF :
- Bureau du port : 9 [1]
Contacts :
- Service des ports : +33 7 57 76 44 97, port@mairie-brehat.fr [1]
- Sémaphore de Bréhat : +33 2 96 20 00 12 [1]
${notEligible(2)}
Tarifs :
- Bouée : 24 € les 24 h, 15,50 € les 12 h (2026) [1]
Services :
- Eau douce, sanitaires et douches à la cale de la Chambre [1]
Liens officiels :
- Île de Bréhat, ports et mouillages : https://www.iledebrehat.fr
Sources :
[1] ${bloc('Bréhat', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-port/237-informations-port-brehat', 'sans date')}
[2] ${DOUANE_PORTS}
À vérifier :
- Les bouées visiteurs qui gardent assez d’eau pour 2,20 m à basse mer : la page ne le dit pas [1]
- Les mouillages de Bréhat (La Chambre, Port-Clos, Guerzido) : à ajouter avec les mouillages
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-saint-quay',
    day: DAY,
    fixed: 6,
    match: ['saint-quay', 'portrieux', 'port d’armor', "port d'armor"],
    text: `FICHE NAVIN 1
Nom : Saint-Quay-Portrieux (Port d’Armor)
Lieu : Bretagne Nord, France
Position : 48.6465, -2.8184 [2]
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 2 96 70 81 30 [1]
Site internet : https://www.eskaledarmor.com
Où accoster : Port d’Armor, en eau profonde ; accueil au ponton 7 [1][2]
Bassins et zones :
- VISITEURS · Port d’Armor : 100 places, de 6 à 25 m ; le bateau y entre [1]
- INTERDIT · L’autre port de Saint-Quay est un port d’échouage, pas pour ce bateau [3]
Accès et marée :
- 24 h/24, fond de 3 m sous le zéro des cartes [1]
VHF :
- Capitainerie : 9, accueil 7:00–20:00 toute l’année [1]
- Sémaphore de Saint-Quay : 10 [1]
Contacts :
- Capitainerie : +33 2 96 70 81 30, portdarmor@eskaledarmor.com ; 7:00–20:00, gardiennage de nuit [1]
- Sémaphore : +33 2 96 70 42 18 [1]
- Police portuaire : +33 6 08 50 06 93 [1]
${eligible('Douane de Saint-Brieuc', 4, 5)}
Règles et restrictions :
- Vitesse 3 nd dans le port [1]
- Pas de réservation [3]
Tarifs :
- Haute saison : 54 € pour 15 m, eau et électricité comprises (année non indiquée) [1]
Services :
- Gazole et SP95 au ponton, 24 h/24 par carte ; eau, électricité 16 A, douches [1]
Liens officiels :
- Eskale d’Armor : https://www.eskaledarmor.com
Sources :
[1] ${bloc('Marina Saint-Quay – Port d’Armor', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-marina/1-informations-marina-saint-quayport-d-armor', 'sans date')}
[2] Sea-seek, Saint Quay Portrieux — https://www.sea-seek.com/en/Saint-Quay-Portrieux — mise à jour : sans date
[3] ${bloc('Saint-Quay Port d’Armor', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/127883-informations-port-saint-quay-port-d-armor', 'sans date')}
[4] ${DOUANE_SCHENGEN}
[5] ${DOUANE_PORTS}
À vérifier :
- Le tarif de 14 m et son année : la page ne donne que 10 et 15 m [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-binic',
    day: DAY,
    fixed: 6,
    match: ['binic'],
    text: `FICHE NAVIN 1
Nom : Binic
Lieu : Bretagne Nord, France
Position : 48.6000, -2.8200 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 2 96 73 61 86 [1]
Site internet : https://www.eskaledarmor.com
Où accoster : ponton visiteurs le long du quai Jean-Bart, accueil aux pontons K1 et K2 [1]
Bassins et zones :
- VISITEURS · Bassin à flot, quai Jean-Bart : 50 places, moins de 16 m ; bassin de 1,50 à 3 m [1]
Accès et marée :
- Porte à marée, ouverte et fermée à 9 m ; le mieux entre mi-marée et pleine mer ; avant-port dès mi-marée [1]
- Feux : vert fixe passage autorisé, rouge fixe interdit, rouge clignotant écartez-vous [1]
- Courant jusqu’à 5 nd par grand coefficient ; entrée délicate par vent de SE [1]
VHF :
- Bureau du port : 9 [1]
Contacts :
- Bureau du port : +33 2 96 73 61 86, portdebinic@eskaledarmor.com ; lun.–ven. 9:00–12:00 et 14:00–18:00, et aux heures de la porte [1]
${eligible('Douane de Saint-Brieuc', 2, 3)}
Tarifs :
- 14 m : 45 € par jour (2026) [1]
Services :
- Carburant à une station à 1 km ; eau, électricité, 10 douches [1]
Liens officiels :
- Eskale d’Armor : https://www.eskaledarmor.com
Sources :
[1] ${bloc('Binic', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-binic-7576.php', '2026')}
[2] ${DOUANE_SCHENGEN}
[3] ${DOUANE_PORTS}
À vérifier :
- Place pour 2,20 m de tirant d’eau : le bassin a de 1,50 à 3 m [1]
- La hauteur « 9 m » de la porte : la page ne dit pas de quoi [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-erquy',
    day: DAY,
    fixed: 6,
    match: ['erquy'],
    text: `FICHE NAVIN 1
Nom : Erquy
Lieu : Bretagne Nord, France
Position : 48.6350, -2.4783 [1]
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 6 89 89 75 52 [1]
Où accoster : pas de place pour ce bateau : les coffres visiteurs vont jusqu’à 11 m [1]
Bassins et zones :
- BOUÉES · 11 coffres visiteurs, dont 6 bouées vertes, jusqu’à 11 m ; pas pour ce bateau [1]
Accès et marée :
- Port d’échouage [1]
- Courant jusqu’à 2 nd près de la pleine mer, près de la jetée intérieure [1]
VHF :
- Bureau du port : 9, en saison [1]
Contacts :
- Bureau du port : +33 6 89 89 75 52 ou +33 6 73 64 62 82, maitre-port@erquy.bzh ; horaires selon la marée, affichés sur place [1]
${notEligible(2)}
Règles et restrictions :
- De nuit, ne pas mouiller dans le secteur blanc du phare ; feux de mouillage [1]
- Tourelle à 1,9 M au WNW du phare ; viviers dans le secteur rouge [1]
Services :
- Eau et électricité à la zone visiteurs du vieux port [1]
Sources :
[1] ${bloc('Erquy', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-erquy-7568.php', 'sans date')}
[2] ${DOUANE_PORTS}
À vérifier :
- La position est celle du phare d’Erquy, donnée par la page pour l’accès de nuit [1]
- Visiteurs inconfortables par vent de SW à W [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-saint-cast',
    day: DAY,
    fixed: 6,
    match: ['saint-cast', 'st cast', 'st-cast'],
    text: `FICHE NAVIN 1
Nom : Saint-Cast-le-Guildo
Lieu : Bretagne Nord, France
Position : 48.6380, -2.2490 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 2 96 81 04 43 [1]
Site internet : https://www.bretagne.cci.fr/infrastructures/ports-de-plaisance/saint-cast-le-guildo
Où accoster : pontons visiteurs D et A, à l’entrée du port ; accueil en zodiac [1]
Bassins et zones :
- VISITEURS · Pontons D et A : 60 places, 2,25 m aux pannes [1]
Accès et marée :
- Accès 24 h/24 ; chenal à 1 m sous le zéro des cartes [1]
- Roche couverte de 1,1 m au milieu du chenal, gênante à basse mer de fort coefficient [1]
- Contourner le musoir, passer entre les rochers du Bec Rond et de la Feuillade [1]
VHF :
- Bureau du port : 9 [1]
Contacts :
- Bureau du port : +33 2 96 81 04 43, stcast.plaisance@cotesdarmor.cci.fr ; en saison 8:00–20:00 (accueil sur l’eau jusqu’à 20:30), hors saison 9:00–12:00 et 14:00–18:00 [1]
${eligible('Douane de Saint-Brieuc', 2, 3)}
Règles et restrictions :
- Réserver par courriel ou téléphone [1]
- Les Bourdinots, roches découvrant de 2 m à 1 M au NE : les contourner par l’est [1]
Tarifs :
- 14 m : 53 € par jour (année non indiquée) [1]
Services :
- Gazole et SP95 24 h/24 par carte au ponton G ; eau, électricité, 18 douches [1]
Liens officiels :
- CCI, port de Saint-Cast : https://www.bretagne.cci.fr/infrastructures/ports-de-plaisance/saint-cast-le-guildo
Sources :
[1] ${bloc('Saint-Cast-le-Guildo', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-saint-cast-le-guildo-7565.php', '2026')}
[2] ${DOUANE_SCHENGEN}
[3] ${DOUANE_PORTS}
À vérifier :
- Hauteur d’eau dans le chenal pour 2,20 m à basse mer [1]
- Le ponton visiteurs extérieur est gêné par le passage des bateaux [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-saint-malo',
    day: DAY,
    fixed: 6,
    match: ['saint-malo', 'st malo', 'sablons'],
    text: `FICHE NAVIN 1
Nom : Saint-Malo (port des Sablons)
Lieu : Bretagne Nord, France
Position : 48.6396, -2.0263 [2]
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 2 99 81 71 34 [1]
Site internet : https://www.bretagne.plaisance.bzh
Où accoster : port des Sablons, pontons visiteurs à catways (moins de 14 m) ; le bateau (13,7 m) y entre de justesse [1]
Bassins et zones :
- VISITEURS · Port des Sablons : 40 places à catways, moins de 14 m ; ponton I vers 2,5 m [1]
- VISITEURS · Pontons A et B, à droite en entrant [2]
- BOUÉES · Bouées visiteurs devant le môle des Sablons [1]
Accès et marée :
- Seuil découvrant à environ 2 m ; échelle de marée et panneau lumineux au bout de la digue donnent la hauteur d’eau [1]
- Entrée de 40 m entre le môle des Sablons et le poste des ferries ; courant au recouvrement du seuil [1]
- Panneau « STOP NAVIGATION » : entrée et sortie interdites pendant les manœuvres des ferries [1]
VHF :
- Capitainerie : 9 [1]
Contacts :
- Capitainerie : +33 2 99 81 71 34, ports@saintmalo.plaisance.bzh [1]
- Gendarmerie maritime : +33 2 90 04 40 04 [1]
Formalités :
- En arrivant de France : aucune frontière.
- Vers les îles et au retour : Saint-Malo Plaisance est un port éligible, rattaché à la PAF de Saint-Malo [4] ; formulaire entrée/sortie au bureau du port au départ, et au retour au plus tard 24 h avant l’arrivée ou au départ de l’île [3]
Règles et restrictions :
- 5 nd dans l’avant-port, 3 nd dans les bassins ; se signaler au bureau du port en arrivant [1]
Tarifs :
- 14 m au ponton : 67 € par jour (2025) [1]
Services :
- Gazole et SP95 24 h/24 par carte au ponton I ; eau, électricité, douches, laverie, Wi-Fi [1]
Liens officiels :
- Ports de plaisance de Bretagne : https://www.bretagne.plaisance.bzh
Sources :
[1] ${bloc('Saint-Malo – Les Sablons', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-saint-malo_-_les_sablons-7546.php', 'tarifs 2025')}
[2] Sea-seek, Saint Malo port des Sablons — https://www.sea-seek.com/en/Saint-Malo-port-des-Sablons — mise à jour : sans date
[3] ${DOUANE_SCHENGEN}
[4] ${DOUANE_PORTS}
À vérifier :
- Hauteur d’eau sur le seuil pour 2,20 m de tirant d’eau, au jour de l’arrivée [1]
- Le port Vauban, aussi possible : pas lu
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-cherbourg',
    day: DAY,
    fixed: 6,
    match: ['cherbourg', 'chantereyne'],
    text: `FICHE NAVIN 1
Nom : Cherbourg (Port Chantereyne)
Lieu : Cotentin, Normandie, France
Position : 49.6474, -1.6215 [2]
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 2 33 87 65 70 [1]
Site internet : https://www.portchantereyne.fr
Où accoster : Port Chantereyne, pontons visiteurs en face de l’entrée, après le ponton d’attente central [1][2]
Bassins et zones :
- VISITEURS · Port Chantereyne : 150 places, moins de 25 m, tirant d’eau 2,50 m ; le bateau y entre [1]
- ATTENTE · Ponton d’attente central [2]
- INTERDIT · Mouillage hors des zones fixées par le préfet maritime [1]
Accès et marée :
- Accès 24 h/24 ; « Pass-Nuit » pour une arrivée hors des heures du bureau [1]
- Deux passes : l’ouest est la plus profonde [1]
- Jetée des Flamands, dans la petite rade, couverte à pleine mer moyenne, signalée par une bouée [1]
VHF :
- Capitainerie : 9, à appeler avant d’arriver pour les places [1]
Contacts :
- Capitainerie : +33 2 33 87 65 70, portchantereyne@cherbourg.fr ; juillet–août 8:00–21:00 [1]
- Capitainerie du port de commerce : +33 2 33 20 41 25 [1]
- Gendarmerie maritime : +33 2 33 92 70 00 [1]
Formalités :
- En arrivant de France : aucune frontière.
- Vers les îles et au retour : Port Chantereyne est un port éligible, rattaché à la PAF de Cherbourg [4] ; formulaire entrée/sortie au bureau du port au départ, et au retour au plus tard 24 h avant l’arrivée ou au départ de l’île [3]
Règles et restrictions :
- Trafic important des ferries dans le port de commerce et le port militaire [1]
- Pas de réservation [1]
Tarifs :
- 14 m au ponton : 72 € par jour (2026) [1]
Services :
- Carburant 24 h/24 par carte au quai du bureau ; eau, électricité, 24 douches, laverie, Wi-Fi [1]
Liens officiels :
- Port Chantereyne : https://www.portchantereyne.fr
Sources :
[1] ${bloc('Cherbourg-en-Cotentin – Port Chantereyne', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-cherbourg-en-cotentin_-_port_chantereyne-9322.php', '2026')}
[2] Sea-seek, Cherbourg Port Chantereyne — https://www.sea-seek.com/en/Cherbourg-Port-Chantereyne — mise à jour : sans date
[3] ${DOUANE_SCHENGEN}
[4] ${DOUANE_PORTS}
À vérifier :
- Le canal 12 du contrôle du port, les vitesses et l’adresse de la PAF de ta réponse IA du 11/12 : aucune source lue ne les donne
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-st-peter-port',
    day: DAY,
    fixed: 6,
    match: [
      'st peter port',
      'saint-pierre-port',
      'st-peter-port',
      'saint peter',
    ],
    text: `FICHE NAVIN 1
Nom : St Peter Port
Lieu : Guernesey, îles Anglo-Normandes, bailliage de Guernesey
Position : 49.4552, -2.5275 [5]
Canal VHF de la marina : 80 [1]
Téléphone de la marina : +44 1481 725987 [2][6]
Station côtière radio : Guernsey Coastguard, VHF 20 [2]
Où accoster : Victoria Marina jusqu’à 12,8 m et 1,8 m de tirant d’eau ; ce bateau (13,7 m, 2,20 m) va donc aux pontons Swan, hors de la marina, sans contrainte de marée [1][3]
Bassins et zones :
- VISITEURS · Victoria Marina : 150 places visiteurs sur 300, 12,8 m et 1,8 m au plus ; pas pour ce bateau [1][3]
- VISITEURS · Swan Pontoons : hors de la marina, à toute heure, eau (son propre tuyau), pas d’électricité, passerelle vers la ville [1][3]
- ATTENTE · Ponton d’attente quand le seuil est fermé ; la vedette du port y guide [1]
- SUR RÉSERVATION · QE II Marina : visiteurs admis parfois, à la discrétion du personnel [7]
Accès et marée :
- Seuil de Victoria Marina à 4,2 m au-dessus du zéro des cartes, ouvert environ 2 h 30 avant et après la pleine mer [1]
- Feux de contrôle sur les deux musoirs ; entrée interdite quand le feu rouge du bout de White Rock Pier est allumé [1][3]
- Pas d’entrée pendant qu’un ferry entre ou sort ; marina inconfortable par fort vent d’est [2]
VHF :
- Guernsey VTS, contrôle du port : 12, veille recommandée à l’approche [2]
- Victoria Marina : 80 [1]
- Guernsey Coastguard : 20 [2]
Contacts :
- Bureau de la marina : +44 1481 725987, tous les jours 6:00–22:00 [2][6]
- Capitainerie (Guernsey Harbour) : +44 1481 220229, lun.–ven. 9:00–17:00 [2] ; guernsey.harbour@gov.gg [6]
- Guernsey VTS : +44 1481 220481, 24 h/24 [2]
- Guernsey Coastguard : +44 1481 720672 [2]
Formalités :
- En arrivant de France : premier arrêt dans un port d’entrée (St Peter Port, St Sampson’s, Beaucette ou Braye), jamais directement Herm ni Sercq [4]
- Pavillon Q jusqu’au dépôt du formulaire GC27 : feuillet blanc dans une boîte jaune des douanes, feuillet rose à bord [4]
- ETA obligatoire depuis le 23.04.26 pour les ressortissants sans visa venant hors de la zone commune de voyage, plaisance comprise : 16 £, valable deux ans [8]
- Animaux venant de France : pas de débarquement depuis un bateau privé [4]
- Au retour en France : voir la fiche du port d’arrivée.
Règles et restrictions :
- Pas de bateau laissé plus de 24 h sans accord du bureau de la marina [1]
Tarifs :
- QE II Marina, 12 à 13,99 m : 53 £ par jour, électricité 3 £ par jour (2026) [7]
Services :
- Douches, eau et électricité aux pontons de la marina ; carburant et accastillage au sud du chenal [1]
- Gazole hors taxes vers 0,85 £ le litre (février 2026) [7]
Liens officiels :
- Déclaration des bateaux de plaisance : https://gov.gg/vesseldeclaration
- ETA pour les Français : https://trade.visitguernsey.com/news/2026/guernsey-introduces-eta-for-french-visitors-from-23-april-2026/
Sources :
[1] Noonsite, St Peter Port – Docking — https://www.noonsite.com/place/channel-islands/guernsey/st-peter-port/view/docking — mise à jour : avril 2024
[2] Noonsite, St Peter Port — https://www.noonsite.com/place/channel-islands/guernsey/st-peter-port/ — mise à jour : sans date
[3] ${bloc('Saint Peter – Victoria Marina', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/9327-informations-port-saint-petervictoria-marina', 'sans date')}
[4] States of Guernsey, Vessel declaration — https://gov.gg/vesseldeclaration — mise à jour : lu le 11.12.26
[5] Sea-seek, St Peter (Guernsey) — https://sea-seek.com/en/St-Peter-Guernsey- — mise à jour : sans date
[6] States of Guernsey, Contact Us – Guernsey Harbour — https://gov.gg/article/154452/Contact-Us---Guernsey-Harbour — mise à jour : sans date
[7] Little Ship Club, Guernsey Marina Update — https://littleshipclub.co.uk/node/11472 — mise à jour : 13.02.26
[8] Visit Guernsey, ETA for French visitors from 23 April 2026 — https://trade.visitguernsey.com/news/2026/guernsey-introduces-eta-for-french-visitors-from-23-april-2026/ — mise à jour : 2026
À vérifier :
- La position est celle de Victoria Marina [5] ; les pontons Swan, où ira ce bateau, n’ont pas de position dans les sources lues
- Seuil 4,2 m et 2 h 30 [1], contre 4,4 m et 3 h [3]
- Tirant d’eau 1,8 m [1][3], contre 2,1 m dans ta réponse IA du 11/12
- Coastguard +44 1481 720672 [2], contre 220676 dans ta réponse IA
- Tarifs de Victoria Marina et des pontons Swan : non trouvés
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-st-helier',
    day: DAY,
    fixed: 6,
    match: ['st helier', 'saint-helier', 'saint helier', 'st-helier'],
    text: `FICHE NAVIN 1
Nom : St Helier
Lieu : Jersey, îles Anglo-Normandes, bailliage de Jersey
Position : 49.1790, -2.1130 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 80 [1]
Téléphone de la marina : +44 1534 447730 [1]
Site internet : https://www.ports.je
Station côtière radio : Jersey Coastguard, VHF 16 et 82 [1]
Où accoster : St Helier Marina, pontons visiteurs F, G et H au nord du bassin [1]
Bassins et zones :
- VISITEURS · St Helier Marina : 300 places visiteurs, moins de 20 m, pontons F, G, H ; 1,6 à 3 m d’eau [1]
- ATTENTE · Postes 4 et 5 d’Albert Pier [1]
- ATTENTE · La Collette, bassin des yachts signalé par une bouée rouge [1]
- INTERDIT · Mouillage en rade de St Helier (fort trafic) [1]
Accès et marée :
- Porte de la marina : au moins 1,8 m d’eau sur le seuil quand elle s’ouvre [1]
- Feux rouges des deux côtés : interdiction d’entrer, de sortir ou de gêner [1]
VHF :
- St Helier Marina : 80, veille obligatoire pour les visiteurs [1]
- St Helier VTS : 14, pour les bateaux de plus de 25 m [1]
- Jersey Coastguard : 16 et 82, ASN 70 [1]
Contacts :
- Bureau du port : +44 1534 447730, marinas@ports.je [1]
- Carburant du quai sud : +44 7700 347313, 8:00–21:00 en saison [1]
Formalités :
- En arrivant de France : déclaration en ligne « Private maritime Customs and Immigration declaration » environ une semaine avant, si quelqu’un à bord n’est ni britannique ni irlandais [2]
- Sans déclaration faite : accoster à St Helier, hisser le pavillon Q, la remplir ; tout le monde reste à bord jusqu’à l’autorisation [2]
- Passeport valide ; une ETA peut être demandée [2]
- Au retour en France : voir la fiche du port d’arrivée.
Règles et restrictions :
- 5 nd dans le port et en rade [1]
Services :
- Eau, électricité 16–32 A, carburant, douches, laverie, Wi-Fi [1]
Liens officiels :
- Déclaration en ligne : https://one.gov.je/service/Private_maritime_Customs_and_Immigration_declaration
- Ports of Jersey : https://www.ports.je
Sources :
[1] ${bloc('Saint-Helier', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-saint-helier-9330.php', 'sans date')}
[2] Government of Jersey, Visiting private vessels — https://www.gov.je/Travel/MaritimeAviation/GuidanceLegislation/Pages/VisitingPrivateVessels.aspx — mise à jour : lu le 11.12.26
À vérifier :
- Ouverture de la porte « 3 h avant et après la pleine mer » et téléphone +44 1534 447708 de ta réponse IA : la source lue donne seulement 1,8 m sur le seuil et le +44 1534 447730 [1]
- VTS 14 : obligatoire à l’approche selon ta réponse IA, pour plus de 25 m seulement selon [1]
- Interdiction des chiens sur les pontons visiteurs (ta réponse IA) : non trouvée
- Tarifs : non trouvés
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-gorey',
    day: DAY,
    fixed: 6,
    match: ['gorey'],
    text: `FICHE NAVIN 1
Nom : Gorey
Lieu : Jersey, îles Anglo-Normandes, bailliage de Jersey
Position : 49.1983, -2.0217 [1]
Canal VHF de la marina : 14 [1]
Téléphone de la marina : +44 1534 447722 [1]
Site internet : https://www.ports.je
Où accoster : port d’échouage : pas pour ce bateau ; visiteurs sur bouées de mouillage [1]
Bassins et zones :
- INTERDIT · Le port s’assèche à basse mer : pas pour 2,20 m de tirant d’eau [1]
- BOUÉES · Places visiteurs sur bouées de mouillage, nombre non donné [1]
Accès et marée :
- Approche par le SE, alignement au 298° sur le feu de la jetée ; fortes variations du courant [1]
- Bien abrité sauf par vent de S et SE [1]
VHF :
- Gorey : 14 [1]
- Jersey Coast Guard : 82, pour les règles d’approche [1]
Contacts :
- Bureau du port et réservation : +44 1534 447722 [1]
- Douane : +44 1534 448000 [1]
Formalités :
- En arrivant de France : déclaration en ligne environ une semaine avant ; ensuite on peut débarquer partout à Jersey [2]
- Sans déclaration faite : d’abord St Helier, pavillon Q [2]
Services :
- Eau, carburant à la station, WC, douches [1]
Liens officiels :
- Déclaration en ligne : https://one.gov.je/service/Private_maritime_Customs_and_Immigration_declaration
Sources :
[1] ${bloc('Gorey', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-gorey-9329.php', 'sans date')}
[2] Government of Jersey, Visiting private vessels — https://www.gov.je/Travel/MaritimeAviation/GuidanceLegislation/Pages/VisitingPrivateVessels.aspx — mise à jour : lu le 11.12.26
À vérifier :
- La position est celle du feu de la jetée [1]
- Le canal 14 est aussi celui de St Helier VTS : à confirmer pour Gorey [1]
- Les bouées visiteurs qui ne s’assèchent pas, ou le mouillage devant le port
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-braye',
    day: DAY,
    fixed: 6,
    match: ['braye', 'aurigny', 'alderney'],
    text: `FICHE NAVIN 1
Nom : Braye (Aurigny)
Lieu : îles Anglo-Normandes, bailliage de Guernesey
Position : 49.7220, -2.1970 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 74 [1]
Téléphone de la marina : +44 1481 822070 [1]
Site internet : https://www.visitalderney.com
Où accoster : sur une bouée jaune visiteurs dans Braye Bay ; aucun accostage à quai [1]
Bassins et zones :
- BOUÉES · Environ 70 bouées jaunes visiteurs ; les orange sont privées [1]
- MOUILLAGE · Braye Bay, bien abrité sauf par vent fort de N et NE [1]
- INTERDIT · Quai commercial, réservé au commerce [1]
Accès et marée :
- De jour, deux amers alignés au 142° ; attention à l’extrémité immergée du brise-lames [1]
- Forts courants ; port exposé au NE, houle désagréable par coup de vent d’W [1]
VHF :
- Bureau du port : 74 [1]
- Navette (water taxi) : 73, d’avril à septembre [1]
Contacts :
- Bureau du port : +44 1481 822070, harbour@alderney.gov.gg ; en saison 8:00–20:00 tous les jours, hors saison lun.–ven. 8:00–17:00 [1]
- Navette : +44 7781 121046 [1]
- Carburant : +44 1481 822772, en saison 8:30–18:00 [1]
Formalités :
- En arrivant de France : Braye est un port d’entrée du bailliage de Guernesey [2]
- Pavillon Q jusqu’au dépôt du formulaire GC27 ; feuillet blanc dans la boîte des douanes, en haut du ponton [1][2]
- ETA obligatoire depuis le 23.04.26 pour les ressortissants sans visa, plaisance comprise [3]
- Animaux venant de France : pas de débarquement depuis un bateau privé [2]
Services :
- Eau et carburant (Mainbrayce) dans l’Inner Harbour ; douches et WC au quai commercial ; Wi-Fi [1]
Liens officiels :
- Déclaration des bateaux de plaisance : https://gov.gg/vesseldeclaration
- Visit Alderney : https://www.visitalderney.com
Sources :
[1] ${bloc('Braye', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-port/1588-informations-port-braye', 'sans date')}
[2] States of Guernsey, Vessel declaration — https://gov.gg/vesseldeclaration — mise à jour : lu le 11.12.26
[3] Visit Guernsey, ETA for French visitors from 23 April 2026 — https://trade.visitguernsey.com/news/2026/guernsey-introduces-eta-for-french-visitors-from-23-april-2026/ — mise à jour : 2026
À vérifier :
- Téléphone : +44 1481 822070 [1] ; le +44 1481 820070 de ta réponse IA est le fax selon [1]
- Tarifs (bouée 25 £, 40 £ au-delà de 14 m, ancre 10 £, navette 3 £ dans ta réponse IA) : non trouvés dans les sources lues
FIN FICHE NAVIN`,
  },
  // Toulon – Saint-Tropez, west to east (11/12/2026, 9 ports with Port
  // Cogolin, which Corban asked to add).
  {
    id: 'seed-toulon',
    day: DAY,
    fixed: 6,
    match: ['toulon', 'darse vieille'],
    text: `FICHE NAVIN 1
Nom : Toulon (Darse Vieille)
Lieu : Côte varoise, France
Position : 43.1190, 5.9310 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 4 22 54 13 25 [1]
Site internet : https://maribaytoulonplaisance.fr
Où accoster : Darse Vieille, places visiteurs ; appeler en VHF 9 avant d’arriver [1]
Bassins et zones :
- VISITEURS · Darse Vieille : 160 places visiteurs sur 560, fonds de 6 à 8 m ; le bateau y entre [1]
- Darse Nord : places à la journée, au tarif de la Darse Vieille [2]
Accès et marée :
- Facile de jour et de nuit par tout temps ; abrité des vents dominants et de la houle par une longue digue [2]
VHF :
- Capitainerie de la Darse Vieille : 9, avant d’arriver [1]
Contacts :
- Capitainerie de la Darse Vieille : +33 4 22 54 13 25, vieilledarse@maribaytoulon.com, quai du Petit Rang ; en saison 8:00–18:00 tous les jours ; hors saison 8:00–17:00, samedi 8:00–12:00, fermée le dimanche [1]
${medNotEligible(3)}
Règles et restrictions :
- Port de la Marine nationale, de commerce et de pêche : les voiliers n’ont pas la priorité dans la rade intérieure [2]
Tarifs :
- 14 m : Darse Vieille 90 €, Darse Nord 89 € par jour (2026) [2]
Services :
- Gazole et SP98 24 h/24 au quai d’accueil ; eau, électricité, 4 douches, wifi, pompage des eaux usées [1]
Liens officiels :
- Maribay Toulon plaisance : https://maribaytoulonplaisance.fr
Sources :
[1] ${bloc('Toulon, Darse Vieille', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-marina/133-informations-marina-darse-vieille', 'sans date')}
[2] ${bloc('Toulon', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-port/62-informations-port-toulon', '2026 (tarifs)')}
[3] ${DOUANE_PORTS}
À vérifier :
- Le ponton d’accueil « S » vient d’un avis d’usager, pas de la page du port [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-saint-mandrier',
    day: DAY,
    fixed: 6,
    match: ['mandrier'],
    text: `FICHE NAVIN 1
Nom : Saint-Mandrier-sur-Mer
Lieu : rade de Toulon, Côte varoise, France
Position : 43.0805, 5.9252 [2]
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 4 94 22 88 55 [1]
Site internet : https://maribaytoulonplaisance.fr
Où accoster : quai d’accueil A, jetée ouest, à tribord en entrant ; appeler la capitainerie en VHF 9 avant [1]
Bassins et zones :
- VISITEURS · Quai A (accueil), jetée ouest : bateaux jusqu’à 20 m ; tirant d’eau variable dans le port, 2,5 m au bout des appontements [1]
- INTERDIT · Appontement Q : réservé aux professionnels de la plaisance [1]
Accès et marée :
- Passe de 4 m ; par la Grande Passe de Toulon, au sud de la Grande Jetée [1]
- Les bâtiments de la Marine nationale ont la priorité ; attention aux navires au mouillage dans l’avant-port [1]
VHF :
- Capitainerie : 9, avant d’arriver [1]
Contacts :
- Capitainerie : +33 4 94 22 88 55, stmandrier@maribaytoulon.com ; réservation +33 4 22 54 13 23 ; avril à juin et septembre 7:30–18:00, juillet-août 7:30–19:00, hors saison 8:00–17:00 en semaine et 8:00–14:00 le samedi [1]
${medNotEligible(3)}
Règles et restrictions :
- Franchise de 3 h au quai d’accueil, sans eau ni électricité, de 12:00 à 15:00 [1]
Tarifs :
- 14 m : 103 € par jour (2026) [1]
Services :
- Pas de carburant : aller à Toulon, Vieille Darse [1]
- Eau, électricité, wifi, laverie, pompe à eaux usées [1]
Liens officiels :
- Maribay Toulon plaisance : https://maribaytoulonplaisance.fr
Sources :
[1] ${bloc('Saint-Mandrier-sur-Mer', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-port/65-informations-port-saint-mandrier-sur-mer', '2026 (tarifs)')}
[2] ${seaSeek('Port de St Mandrier-sur-Mer', 'https://www.sea-seek.com/fr/Port-de-St-Mandrier-sur-Mer')}
[3] ${DOUANE_PORTS}
À vérifier :
- L’accueil : quai A selon Bloc Marine [1], ponton B selon Sea-Seek [2]
- Les places : 340, ou 323 de passage et 17 visiteurs, sur la même page [1]
- La position est celle de Sea-Seek, près de la jetée ouest et de l’accueil [2]
- Un poste à 2,20 m : le tirant d’eau varie dans le port [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-hyeres',
    day: DAY,
    fixed: 6,
    match: ['hyeres', 'port saint-pierre'],
    text: `FICHE NAVIN 1
Nom : Hyères (Port Saint-Pierre)
Lieu : Côte varoise, France
Position : 43.0810, 6.1580 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 4 94 12 54 40 [1]
Site internet : https://www.portshyeres.fr
Où accoster : ponton d’accueil près de la capitainerie, en saison ; réserver par téléphone 48 h avant [1]
Bassins et zones :
- VISITEURS · Port Saint-Pierre : 500 places visiteurs sur 1 432, tirant d’eau 3 m au plus ; le bateau y entre [1]
- MOUILLAGE · En rade, sur corps-morts ; interdit dans le port et au nord des bassins [1]
Accès et marée :
- Passe de 50 m au sud, orientée nord-sud, facile de jour ; 3 m à l’entrée [1]
- Forte houle par vent d’est [1]
VHF :
- Capitainerie : 9 [1]
Contacts :
- Capitainerie : +33 4 94 12 54 40, contact@portshyeres.fr ; juillet-août 7:00–20:00 tous les jours ; mai, juin et septembre 8:00–18:00 (vendredi 19:00), week-end 8:00–12:00 et 14:00–19:00 [1]
- Carburant : +33 4 94 12 54 51 [1]
${medEligible(3, 4)}
Règles et restrictions :
- Mouillage interdit au nord des bassins : cône d’approche de la base aérienne [1]
Tarifs :
- 14 m : 87 € par jour (2026) [2]
Services :
- Tous carburants 24 h/24 par carte ; eau, électricité, 18 douches, laverie, wifi [1]
Liens officiels :
- Ports d’Hyères : https://www.portshyeres.fr
Sources :
[1] ${bloc('Hyères, Port Saint-Pierre', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-marina/139-informations-marina-port-saint-pierre', 'sans date')}
[2] ${bloc('Hyères', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-port/53-informations-port-hyeres', '2026 (tarifs)')}
[3] ${DOUANE_SCHENGEN}
[4] ${DOUANE_PORTS}
À vérifier :
- La place du ponton d’accueil : pas dans les sources lues [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-porquerolles',
    day: DAY,
    fixed: 6,
    match: ['porquerolles'],
    text: `FICHE NAVIN 1
Nom : Porquerolles
Lieu : îles d’Hyères, Côte varoise, France
Position : 43.0000, 6.2030 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 4 98 04 63 10 [1]
Site internet : https://www.ports-tpm.fr
Où accoster : quai d’accueil ou visiteurs ; pas de réservation : téléphoner, puis appeler en VHF 9 avant d’arriver [1]
Bassins et zones :
- VISITEURS · Quais du port : 250 places visiteurs (moins de 45 m) ; bassins de 0,5 à 3 m [1]
- VISITEURS · Estacades sud F bis : tarif de passage [1]
- BOUÉES · 67 bouées visiteurs, bateaux de moins de 14 m : ce bateau (13,7 m) y entre [1]
- MOUILLAGE · Interdit, sauf sur les bouées payantes du 1er avril au 30 septembre ; certaines plages interdites [1]
Accès et marée :
- Par le nord, sur l’extrémité de la digue ; avant-port 3,2 m ; 11 bouées latérales [1]
- Très encombré en saison ; clapot dans le port par très fort mistral [1]
VHF :
- Capitainerie : 9, avant d’arriver [1]
Contacts :
- Capitainerie : +33 4 98 04 63 10, capitainerie.porquerolles@metropoletpm.fr ; haute saison 8:15–19:00 tous les jours, basse saison 8:30–12:00 et 14:00–17:00 [1]
${medNotEligible(2)}
Règles et restrictions :
- Parc national de Port-Cros : règles de la charte du Parc ; lavage des bateaux interdit en saison [1]
- Vitesse : 3 nd [1]
Tarifs :
- 14 m : à quai 103 €, estacades F bis 91 €, bouée 74 € par jour (2026) [1]
Services :
- Gazole et super 24 h/24 en libre-service ; eau hors saison (restreinte l’été), électricité, 10 douches, laverie, wifi [1]
Liens officiels :
- Ports Toulon Provence Méditerranée : https://www.ports-tpm.fr
Sources :
[1] ${bloc('Île de Porquerolles', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-port/55-informations-port-ile-de-porquerolles', '2026 (tarifs)')}
[2] ${DOUANE_PORTS}
À vérifier :
- Un poste à 2,20 m : bassins de 0,5 à 3 m, à demander à la capitainerie [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-port-cros',
    day: DAY,
    fixed: 6,
    match: ['port-cros', 'port cros'],
    text: `FICHE NAVIN 1
Nom : Port-Cros
Lieu : îles d’Hyères, Parc national de Port-Cros, Côte varoise, France
Position : 43.0086, 6.3815 [2]
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 4 94 01 40 72 [1]
Site internet : https://www.portcros-parcnational.fr
Où accoster : sur une bouée visiteurs, ou à l’extérieur du ponton B au-delà de 12 m ; le semi-rigide du port guide l’arrivée [1][2]
Bassins et zones :
- BOUÉES · 42 bouées visiteurs, bateaux de moins de 15 m, fonds de 1,80 à 4,50 m ; le bateau y entre [1]
- VISITEURS · Pontons : 75 places à quai avec pendilles, fonds de 1,25 à 2,50 m [1]
- INTERDIT · Le port, aux bateaux de plus de 15 m [1]
- MOUILLAGE · Libre de 8:00 à 18:00 ; interdit aux plus de 12 m dans la baie de Port-Man et à la Calanque Longue [1]
Accès et marée :
- Passe nord de Bagaud facile de jour ; passe sud délicate, fort courant [1]
- Aucun feu : pas d’arrivée de nuit [1]
- Exposé au mistral ; déconseillé au-delà de force 7 [1]
VHF :
- Capitainerie : 9, veille 16 [1]
Contacts :
- Capitainerie : +33 4 94 01 40 72, capitainerie@portcros-parcnational.fr ; juillet-août 8:00–19:00 ; avril à juin, septembre et octobre 8:00–12:00 et 15:00–18:00 [1]
${medNotEligible(3)}
Règles et restrictions :
- Baignade interdite dans le port ; pas de mise à couple sur les bouées [1]
- Interdits : groupe électrogène, barbecue, véhicule nautique à moteur, drone, nourrir les animaux [1]
- Vitesse : 3 nd dans le port, 5 nd dans la passe [1]
- Pas de réservation en haute saison : se présenter et appeler en VHF 9 [2]
Tarifs :
- 14 m : 78 € par jour (2026) [1]
Services :
- Ni carburant, ni douche, ni électricité ; eau 20 l par jour et par bateau, 2 WC [1]
Liens officiels :
- Parc national de Port-Cros : https://www.portcros-parcnational.fr
Sources :
[1] ${bloc('Île de Port-Cros', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-port-cros-9075.php', '2026 (tarifs)')}
[2] ${seaSeek('Port de Port-Cros', 'https://www.sea-seek.com/en/Port-de-Port-Cros')}
[3] ${DOUANE_PORTS}
À vérifier :
- La position est celle du port sur Sea-Seek, pas celle de la zone des bouées [2]
- Les heures du robinet : 10:00–14:00 et 18:30–22:00 [1], ou 18:00–21:00 [2]
- Navigation, mouillage et pêche interdits à moins de 600 m des côtes : autour de Bagaud seulement, ou aussi de Port-Cros [2]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-lavandou',
    day: DAY,
    fixed: 6,
    match: ['lavandou'],
    text: `FICHE NAVIN 1
Nom : Le Lavandou
Lieu : Côte varoise, France
Position : 43.1358, 6.3722 [2]
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 4 94 00 41 10 [1]
Site internet : https://www.portdulavandou.com
Où accoster : panne d’accueil à l’entrée du nouveau port ; guidage en VHF 9 [1]
Bassins et zones :
- VISITEURS · Nouveau port : 100 places visiteurs, pontons à catways, bassin de 2,5 à 7,5 m, jusqu’à 36 m ; le bateau y entre [1]
- Ancien port : sur chaînes, 1,5 à 2,5 m [1]
Accès et marée :
- Facile de jour et de nuit ; entrée de 50 m, avant-port 8 m [1]
- Îlot de la Fourmigue, à 2,25 M au SE : mouillage et amarrage interdits près de lui [1]
VHF :
- Capitainerie : 9 [1]
Contacts :
- Capitainerie : +33 4 94 00 41 10, capitainerie@le-lavandou.fr ; haute saison 7:30–20:00 ; intersaison 8:00–12:00 et 14:00–18:00 ; basse saison 8:00–12:00 et 14:00–17:00 [1]
${medNotEligible(3)}
Règles et restrictions :
- Accès aux pontons par badge, 24 h/24 [1]
- Mouillage interdit dans le bassin d’origine : chaînes au fond [2]
Tarifs :
- 14 m : 87 € par jour (2026) [1]
Services :
- Gazole détaxé et SP98 24 h/24 par carte, à l’entrée du nouveau port ; eau, électricité, douches, laverie, wifi [1]
Liens officiels :
- Port du Lavandou : https://www.portdulavandou.com
Sources :
[1] ${bloc('Le Lavandou', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-port/50-informations-port-le-lavandou', '2026 (tarifs)')}
[2] ${seaSeek('Port du Lavandou', 'https://www.sea-seek.com/en/Port-du-Lavandou')}
[3] ${DOUANE_PORTS}
À vérifier :
- La position est celle du port sur Sea-Seek, pas celle de la panne d’accueil [2]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-cavalaire',
    day: DAY,
    fixed: 6,
    match: ['cavalaire', 'heraclea'],
    text: `FICHE NAVIN 1
Nom : Cavalaire-sur-Mer (Port Heraclea)
Lieu : Côte varoise, France
Position : 43.1720, 6.5350 (lieu contrôlé par Corban le 11.12.26 ; poste visiteurs à préciser)
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 4 94 64 17 81 [1]
Site internet : https://www.port-heraclea.fr
Où accoster : places visiteurs sur pendilles, bateaux de moins de 24 m [1]
Bassins et zones :
- VISITEURS · Port Heraclea : 50 places visiteurs sur 1 100, moins de 24 m, sur pendilles [1]
- BOUÉES · Mouillage organisé : 85 bouées de 7 à 16 m, du 15 mai au 30 septembre [1]
- INTERDIT · Ancrage dans la baie pour un bateau habité [1]
Accès et marée :
- Passe de 50 m protégée par la jetée ; difficile par mistral [1]
- Travaux : passe ouest fermée définitivement [1]
VHF :
- Capitainerie : 9 [1]
Contacts :
- Capitainerie : +33 4 94 64 17 81, contact@port-heraclea.fr ; 7:00–21:00 en saison, 7:00–19:00 hors saison [1]
${medNotEligible(2)}
Règles et restrictions :
- Ancrage dans la baie : seulement les bateaux de moins de 7 m, du lever au coucher du soleil [1]
Tarifs :
- 14 m : 111 € par jour (2025) [1]
Services :
- SP95, gazole et gazole détaxé, automate 24 h/24 ; eau, électricité, sanitaires, wifi [1]
Liens officiels :
- Port Heraclea : https://www.port-heraclea.fr
Sources :
[1] ${bloc('Cavalaire-sur-Mer', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-port/49-informations-port-cavalaire-sur-mer', '2025 (tarifs)')}
[2] ${DOUANE_PORTS}
À vérifier :
- Les profondeurs : absentes des sources lues, à demander pour 2,20 m [1]
- Le tarif est celui de 2025 [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-saint-tropez',
    day: DAY,
    fixed: 6,
    match: ['saint-tropez', 'st tropez', 'st-tropez'],
    text: `FICHE NAVIN 1
Nom : Saint-Tropez
Lieu : Côte varoise, France
Position : 43.2725, 6.6333 [2]
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 4 94 56 68 70 [1]
Site internet : https://www.portsainttropez.com
Où accoster : bassin Jean Lescudier, sur pendilles ; appeler en VHF 9 avant d’entrer, le port accompagne le bateau à son poste [1]
Bassins et zones :
- VISITEURS · Bassin Lescudier : pendilles, 3 m ; le bateau y entre [1]
- VISITEURS · Vieux-Port : sur ancre le long du quai ou sur corps-morts, 4,5 m ; moins de 50 m [1][2]
- VISITEURS · Môle d’Estienne d’Orves : moins de 65 m [2]
Accès et marée :
- Entrée de 50 m ; 3 nd ; trafic intense, chenal balisé [1]
- Par fort mistral, entrée difficile (clapot, ressac) ; le port n’est pas protégé du mistral [1]
- Venant du SE, laisser du large aux tourelles de la Moutte et de Basse-Rabiou [1]
VHF :
- Capitainerie : 9, avant d’entrer [1]
Contacts :
- Capitainerie : +33 4 94 56 68 70, port@ville-sainttropez.fr ; 24 h/24 en saison, hors saison 8:00–12:00 et 13:00–17:00 [1]
- Carburant, jetée du Phare Vert : +33 7 85 21 48 71 [1]
${medEligible(3, 4)}
Règles et restrictions :
- En saison, pas de manœuvre à la voile dans le chenal ni dans le port [1]
- Réservation conseillée en saison, sur le site du port [1]
Tarifs :
- 14 m : bassin Lescudier 149 € par jour (2026) [1]
Services :
- Carburant 24 h/24 par carte à la jetée du Phare Vert ; eau, électricité, douches, laverie, wifi, pompage des eaux usées [1]
Liens officiels :
- Port de Saint-Tropez : https://www.portsainttropez.com
Sources :
[1] ${bloc('Saint-Tropez', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/informations-port-saint-tropez-9083.php', '2026 (tarifs)')}
[2] ${seaSeek('St Tropez', 'https://www.sea-seek.com/en/St-Tropez')}
[3] ${DOUANE_SCHENGEN}
[4] ${DOUANE_PORTS}
À vérifier :
- Le « nouveau port » : la position est celle de Sea-Seek, le bassin Lescudier n’a pas de position dans les sources lues [2]
- Réservation conseillée [1], ou aucune sous 20 m [2]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-port-cogolin',
    day: DAY,
    fixed: 6,
    match: ['port cogolin', 'port-cogolin'],
    // The sources differ on the length; the depth keeps out the 2.20 m of
    // the boat (11/12/2026).
    text: `FICHE NAVIN 1
Nom : Port Cogolin
Lieu : golfe de Saint-Tropez, Côte varoise, France
Position : 43.2696, 6.5873 [2]
Canal VHF de la marina : 9 [1]
Téléphone de la marina : +33 4 94 56 30 39 [1]
Où accoster : pas pour ce bateau : 1,70 m d’eau au port [1] ; voir la fiche des Marines de Cogolin, le port voisin [2]
Bassins et zones :
- INTERDIT · Quai visiteurs : 1,70 m d’eau [1], tirant d’eau de 2 m au plus [4] ; le bateau (2,20 m) n’y entre pas
Accès et marée :
- Par la Giscle, draguée à 2 m ; passe orientée SSE, balisage sur 0,8 M [1]
- Difficile par vent d’est : risque de rouleaux [1]
VHF :
- Bureau du port : 9 [1]
Contacts :
- Bureau du port : +33 4 94 56 30 39 ; réservation +33 6 03 35 39 99, asl.portcogolin@orange.fr ; juillet-août, du lundi après-midi au samedi 9:00–12:00 et 14:00–18:00 ; hors saison en semaine 9:00–12:00 et 14:00–17:00 [1]
${medNotEligible(3)}
Règles et restrictions :
- Vitesse : 3 nd sur la rivière ; ancres et bouées interdites ; port privé [1]
Tarifs :
- Pas de tarif au-delà de 12 m (2026) [1]
Services :
- Carburant aux Marines de Cogolin ou à Port-Grimaud ; eau, électricité, 2 douches [1]
Sources :
[1] ${bloc('Port Cogolin', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/9085-informations-port-port-cogolin', '2026 (tarifs)')}
[2] ${seaSeek('Port Cogolin', 'https://www.sea-seek.com/en/Port-Cogolin')}
[3] ${DOUANE_PORTS}
[4] ADAC Skipper-Portal, Port Cogolin — https://skipper.adac.de/en/marinas/port-cogolin — mise à jour : sans date
À vérifier :
- Visiteurs de moins de 12,5 m [1], ou de moins de 15 m [2][4]
- Le guide ADAC donne l’adresse de la capitainerie des Marines de Cogolin : ses chiffres sont peut-être ceux d’un autre bassin [4]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-marines-de-cogolin',
    day: DAY,
    fixed: 6,
    match: ['marines de cogolin'],
    text: `FICHE NAVIN 1
Nom : Les Marines de Cogolin
Lieu : golfe de Saint-Tropez, Côte varoise, France
Position : 43.2678, 6.5899 [2] (poste visiteurs à préciser)
Canal VHF de la marina : 9 [1][3]
Téléphone de la marina : +33 4 94 56 07 31 [1][3]
Site internet : https://www.marines2cogolin.fr
Où accoster : port des visiteurs, en face de la passe d’entrée [2] ; appeler en VHF 9 en approche pour recevoir les consignes d’accueil [3] ; l’équipe technique aide à l’amarrage [5]
Bassins et zones :
- VISITEURS · Port des visiteurs, en face de la passe : 4 à 5 m d’eau dans les bassins, postes jusqu’à 50 m ; le bateau (13,7 m, 2,20 m) y entre [1][2][3]
- INTERDIT · Bassins de la Galiote, de la Cascadelle et de la Brigantine : places louées [2]
Accès et marée :
- Passe orientée nord-sud, 80 m de large, 5 m d’eau ; grande zone d’évitage à l’intérieur [5]
- De nuit : feu Fl(2)R.6s au bout de la jetée principale, à laisser à bâbord en entrant [5]
- Par fort mistral ou vent d’est, renforcer les amarres [1][2]
VHF :
- Capitainerie : 9, en approche [3]
Contacts :
- Capitainerie : +33 4 94 56 07 31, contact@marines2cogolin.fr ; accueil du lundi au vendredi 8:00–18:00, le samedi 9:00–13:00 ; assistance technique tous les jours 7:00–21:00, sécurité de nuit 21:00–7:00 [4]
- Badge d’accès aux pontons et aux sanitaires à prendre à la capitainerie [3]
${medNotEligible(7)}
Règles et restrictions :
- Séjour de moins de 8 nuits : demande sur le site du port (Magelan e-resa), mise en attente, réponse au plus tard 12 h avant l’arrivée [6]
Tarifs :
- 14 m × 4,60 m : 31,70 € par jour en basse saison, 58,80 € en moyenne saison (1er avril – 1er juin), 76,90 € en haute saison (1er juin – 15 octobre) (2026) [8]
- Électricité au compteur, en plus, au-dessus de 11 m [8]
Services :
- Carburant à la pompe automatique, 24 h/24 (gazole, SP98) ; eau, électricité, 30 douches, wifi, pompage des eaux usées au quai d’accueil, chantier, élévateurs de 100 et 150 t [1][3]
- Navette du port en juillet-août [4], gratuite vers les autres ports [1]
Liens officiels :
- Les Marines de Cogolin : https://www.marines2cogolin.fr
Sources :
[1] ${bloc('Marines de Cogolin', 'https://figaronautisme.meteoconsult.fr/bloc-marine/fiche-port/9084-informations-port-marines-de-cogolin', '2026')}
[2] ${seaSeek('Marines de Cogolin', 'https://www.sea-seek.com/en/Marines-de-Cogolin')}
[3] Les Marines de Cogolin, site du port — https://www.marines2cogolin.fr — mise à jour : lu le 11.12.26
[4] Les Marines de Cogolin, Horaires, contact et accès — https://www.marines2cogolin.fr/horairescontact-acces-port-de-plaisance-des-marines-de-cogolin/ — mise à jour : lu le 11.12.26
[5] ${bloc('Marines de Cogolin, accès', 'https://figaronautisme.meteoconsult.fr/bloc-marine/info-port/4396-informations-port-marines-de-cogolin', '2026')}
[6] Les Marines de Cogolin, Réservation passage — https://www.marines2cogolin.fr/sejour-aux-marines/reservation-passage/ — mise à jour : lu le 11.12.26
[7] ${DOUANE_PORTS}
[8] Les Marines de Cogolin, Tarifs du port — https://www.marines2cogolin.fr/sejour-aux-marines/tarifs-du-port-de-plaisance-marines-de-cogolin/ — mise à jour : 2026
À vérifier :
- 300 places visiteurs de moins de 35 m [2], ou 1 400 postes de 6 à 50 m sans nombre de places visiteurs [1][3]
- Pas de réservation pour une escale de moins de 8 jours [5], ou demande mise en attente [6]
- 14 m : 81 € par jour [1], 72 € [5], ou 76,90 € en haute saison [8] ; la ligne de 14 m du tableau officiel est à relire [8]
- Le quai d’accueil n’a pas de position dans les sources lues [3]
FIN FICHE NAVIN`,
  },
  // The anchorages of the roadbook (11/12/2026, Q2 of Corban's choices).
  {
    id: 'seed-sercq-havre-gosselin',
    day: DAY,
    fixed: 6,
    match: ['havre gosselin'],
    text: `FICHE NAVIN 1
Nom : Sercq, Havre Gosselin
Lieu : côte ouest de Sercq, îles Anglo-Normandes, bailliage de Guernesey
Position : 49.4310, -2.3830 (lieu contrôlé par Corban le 11.12.26 ; mouillage à préciser)
Où accoster : bouée jaune visiteurs, au premier arrivé ; sinon au mouillage [1][3]
Bassins et zones :
- BOUÉES · Bouées jaunes visiteurs ; ni leur nombre ni la taille admise dans les sources lues [1]
- MOUILLAGE · Par 3 à 8 m ; tenue moyenne à bonne à cause du goémon [3]
- INTERDIT · Bouées permanentes des membres du Sark Yacht Club [3]
Accès et marée :
- Abrité de la plupart des vents, sauf de SW et de la houle des grandes marées ; souvent encombré en saison [3]
- Débarquement : marches et échelle pour la basse mer ; environ 15 min à pied jusqu’à l’Avenue [1]
${SARK_SHARED}
Sources :
[1] ${SARK}
[2] ${GUERNSEY_ENTRY}
[3] ${HIGGS}
[4] ${SIMPLY_SARK}
À vérifier :
- Bouée visiteurs : 25 £ par 24 h [1], ou 20 £ par jour [4]
- Bouées visiteurs [1], ou bouées réservées au Sark Yacht Club et mouillage pour les autres [3]
- Le rapport [3] écrit « Havre Grosse » : c’est Havre Gosselin
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-sercq-greve-de-la-ville',
    day: DAY,
    fixed: 6,
    match: ['greve de la ville'],
    text: `FICHE NAVIN 1
Nom : Sercq, Grève de la Ville
Lieu : côte est de Sercq, îles Anglo-Normandes, bailliage de Guernesey
Position : 49.4410, -2.3490 (lieu contrôlé par Corban le 11.12.26 ; mouillage à préciser)
Où accoster : bouée jaune visiteurs, au premier arrivé ; sinon au mouillage par 4 m près de la plage de galets [1][3]
Bassins et zones :
- BOUÉES · Bouées jaunes visiteurs [1]
- MOUILLAGE · Par 4 m, près de la plage de galets, au NW du phare de la pointe Robert [3]
- INTERDIT · Jetée de la Maseline : port de commerce et de secours, pas d’amarrage ; seulement déposer ou prendre des passagers quand elle est libre [1]
Accès et marée :
- Bon par vent de SW ou par temps calme [3]
- Débarquement : marches et accès à la plage à basse mer ; environ 5 min à pied jusqu’à l’Avenue [1]
${SARK_SHARED}
Sources :
[1] ${SARK}
[2] ${GUERNSEY_ENTRY}
[3] ${HIGGS}
[4] ${SIMPLY_SARK}
À vérifier :
- Bouée visiteurs : 25 £ par 24 h [1], ou 20 £ par jour [4]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-herm-shell-beach',
    day: DAY,
    fixed: 6,
    match: ['shell beach'],
    text: `FICHE NAVIN 1
Nom : Herm, Shell Beach
Lieu : nord-est de Herm, îles Anglo-Normandes, bailliage de Guernesey
Position : 49.4740, -2.4430 (lieu contrôlé par Corban le 11.12.26 ; mouillage à préciser)
Où accoster : au mouillage, au sud de Shell Beach [1]
Bassins et zones :
- MOUILLAGE · Sud de Shell Beach : sable et galets, bonne tenue par vent de SW à NW ; peu d’eau aux grandes marées [1]
- MOUILLAGE · Belvoir Bay, côte est : anse qui remonte vite vers un haut-fond à basse mer [1]
- MOUILLAGE · Rosaire : lagon par 3 à 4,5 m, encombré en saison et le week-end ; le goémon tient mal l’ancre côté est [1]
- BOUÉES · Port de Herm : port à mi-marée, chaînes et bouées sur la plage de sable ; un quillard peut s’appuyer aux murs [1]
Accès et marée :
- Un bateau qui peut échouer peut sécher sur la plage de sable ; reconnaître d’abord en annexe [1]
- Courants forts, surtout à la renverse [2]
Contacts :
- Nuit au port : permission du bureau du port ou du White House Hotel [1]
${guernseyEntry(3)}
Règles et restrictions :
- Rosaire : pas d’amarrage de bateau ni d’annexe au débarcadère ; quelques annexes peuvent être hissées sur les rochers, au-dessus de la pleine mer, loin des marches [1]
Tarifs :
- Amarrage au port : gratuit [1]
Sources :
[1] ${HIGGS}
[2] Herm, Beaches — https://herm.com/what-to-do/beaches/ — mise à jour : sans date
[3] ${GUERNSEY_ENTRY}
À vérifier :
- Le rapport [1] n’est pas vérifié par Noonsite : la gratuité et la permission de nuit sont à confirmer
- Assez d’eau pour 2,20 m au mouillage de Shell Beach aux grandes marées [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-jersey-st-brelade',
    day: DAY,
    fixed: 6,
    match: ['st brelade', 'saint-brelade', 'saint brelade'],
    text: `FICHE NAVIN 1
Nom : Jersey, St Brelade’s Bay
Lieu : côte sud de Jersey, îles Anglo-Normandes, bailliage de Jersey
Position : 49.1830, -2.2000 (lieu contrôlé par Corban le 11.12.26 ; mouillage à préciser)
Station côtière radio : Jersey Coastguard, VHF 82 (travail) et 16 [1]
Où accoster : au mouillage, à l’est de la jetée intérieure des corps-morts [1]
Bassins et zones :
- MOUILLAGE · À l’est de la jetée intérieure : abrité de la plupart des vents, sauf de SE [1]
VHF :
- Jersey Coastguard : 82 (travail), 16 (détresse et appel) [1]
- St Helier VTS : 14 [1]
Contacts :
- Jersey Coastguard : +44 1534 447705 [1]
- St Helier VTS : +44 1534 447722 [1]
${jerseyEntry(2)}
Règles et restrictions :
- 5 nd au plus à moins de 200 m du bord de l’eau dans une baie ou devant une plage [1]
- Vérifier qu’une zone n’est pas protégée avant de mouiller [1]
Sources :
[1] ${JERSEY_HANDBOOK}
[2] ${JERSEY_ENTRY}
À vérifier :
- La profondeur du mouillage pour 2,20 m : pas dans les sources lues [1]
FIN FICHE NAVIN`,
  },
  {
    id: 'seed-jersey-bouley-bay',
    day: DAY,
    fixed: 6,
    match: ['bouley'],
    text: `FICHE NAVIN 1
Nom : Jersey, Bouley Bay
Lieu : côte nord de Jersey, îles Anglo-Normandes, bailliage de Jersey
Position : 49.2400, -2.0800 (lieu contrôlé par Corban le 11.12.26 ; mouillage à préciser)
Station côtière radio : Jersey Coastguard, VHF 82 (travail) et 16 [1]
Où accoster : au mouillage, en eau profonde ; le port sèche [1][3]
Bassins et zones :
- MOUILLAGE · En eau profonde, toute l’année [3]
- Port de Bouley Bay : port à marée, corps-morts en eau profonde pour environ 50 bateaux locaux [1][3]
Accès et marée :
- Rochers à la tête de la jetée : prudence à marée descendante et à basse mer ; bouées d’approche de la jetée [3]
- École de plongée : plongeurs dans l’eau près de la jetée [3]
VHF :
- Jersey Coastguard : 82 (travail), 16 (détresse et appel) [1]
- St Helier VTS : 14 [1]
Contacts :
- Jersey Coastguard : +44 1534 447705 [1]
- Ports de l’île : outlyingharbours@ports.je [3]
${jerseyEntry(2)}
Règles et restrictions :
- 5 nd au plus à moins de 200 m du bord de l’eau dans une baie ou devant une plage [1]
Sources :
[1] ${JERSEY_HANDBOOK}
[2] ${JERSEY_ENTRY}
[3] Ports of Jersey, Berths and moorings in outlying harbours — https://www.ports.je/jerseymarinas/marinas/berthsoutlyingharbours/ — mise à jour : lu le 11.12.26
À vérifier :
- Aucune bouée visiteurs dans les sources lues [3]
FIN FICHE NAVIN`,
  },
];
