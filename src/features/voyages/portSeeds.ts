/*
 * The sheets of the ports of the cruising areas (Corban, 11/12/2026, Q1 of
 * « Fiche de port NavIn : nouveau format à valider »): made with the request
 * of src/model/portSheet.ts for the boat of the roadbook of June 2027 (45
 * pieds, 13,7 m, tirant d'eau 2,20 m, croisière partie de Saint-Quay-
 * Portrieux), from the pages read on 11/12/2026 and cited in each sheet.
 * Loaded once, by loadPortSeeds; « À vérifier » until Corban checks them.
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

export const PORT_SEEDS: readonly PortSeed[] = [
  {
    id: 'seed-roscoff',
    day: DAY,
    match: ['roscoff', 'bloscon'],
    text: `FICHE NAVIN 1
Nom : Roscoff (Bloscon)
Lieu : Finistère, France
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
    match: ['treguier'],
    text: `FICHE NAVIN 1
Nom : Tréguier
Lieu : Côtes-d’Armor, France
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
    match: ['lezardrieux'],
    text: `FICHE NAVIN 1
Nom : Lézardrieux
Lieu : Côtes-d’Armor, France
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
    match: ['brehat'],
    text: `FICHE NAVIN 1
Nom : Bréhat
Lieu : île de Bréhat, Côtes-d’Armor, France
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
    match: ['saint-quay', 'portrieux', 'port d’armor', "port d'armor"],
    text: `FICHE NAVIN 1
Nom : Saint-Quay-Portrieux (Port d’Armor)
Lieu : Côtes-d’Armor, France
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
    match: ['binic'],
    text: `FICHE NAVIN 1
Nom : Binic
Lieu : Côtes-d’Armor, France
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
    match: ['erquy'],
    text: `FICHE NAVIN 1
Nom : Erquy
Lieu : Côtes-d’Armor, France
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
    match: ['saint-cast', 'st cast', 'st-cast'],
    text: `FICHE NAVIN 1
Nom : Saint-Cast-le-Guildo
Lieu : Côtes-d’Armor, France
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
    match: ['saint-malo', 'st malo', 'sablons'],
    text: `FICHE NAVIN 1
Nom : Saint-Malo (port des Sablons)
Lieu : Ille-et-Vilaine, France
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
    match: ['cherbourg', 'chantereyne'],
    text: `FICHE NAVIN 1
Nom : Cherbourg (Port Chantereyne)
Lieu : Manche, France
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
    match: [
      'st peter port',
      'saint-pierre-port',
      'st-peter-port',
      'saint peter',
    ],
    text: `FICHE NAVIN 1
Nom : St Peter Port
Lieu : Guernesey, bailliage de Guernesey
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
    match: ['st helier', 'saint-helier', 'saint helier', 'st-helier'],
    text: `FICHE NAVIN 1
Nom : St Helier
Lieu : Jersey, bailliage de Jersey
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
    match: ['gorey'],
    text: `FICHE NAVIN 1
Nom : Gorey
Lieu : Jersey, bailliage de Jersey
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
    match: ['braye', 'aurigny', 'alderney'],
    text: `FICHE NAVIN 1
Nom : Braye (Aurigny)
Lieu : Aurigny, bailliage de Guernesey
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
];
