# Bulletins météo de NavIn : les règles

Ce fichier est le seul endroit où vivent les règles du bulletin météo de NavIn (règle M1, Corban, 2/12/2026). Il remplace, pour NavIn, la procédure des anciens bulletins (`PROCEDURE.md`) et leur prompt unique. Les anciens bulletins de Morges, Saint-Malo et Toulon restent en pause depuis le 13/11/2026 et gardent leur procédure dans les fichiers du projet ; ils ne repartent que si Corban le demande (ancienne règle 20).

- Toute nouvelle consigne de Corban sur le bulletin s'ajoute ici, avec son test, dans la même pull request, puis dans la mémoire du projet (ancienne règle 11).
- La présentation suit `docs/STYLE.md`, règle F17, et son « Contrôle à chaque nouvelle fonction ».
- Pour ouvrir une nouvelle zone ou un nouveau bassin : [METHODE-ZONE.md](METHODE-ZONE.md).

Origine : le recadrage des bulletins (prompt-doc du 2/12/2026, choix de Corban du 3/12, précisions du 4/12 et du 7/12), livré en six lots du 7/12/2026 (PR #111 à #118, puis ce fichier au lot 6).

## 1. Le bulletin en bref

Un seul bulletin par zone, en tête de Météo › Prévisions, qui remplace tout ce que Prévisions montrait avant (Q1). Il est écrit par les règles de NavIn, sans IA (F1), et se lit de haut en bas, du plus urgent au plus détaillé : on peut s'arrêter après le premier bloc et savoir s'il faut sortir.

1. **Avis** : ce qui est officiel d'abord (feux d'avis MétéoSuisse, BMS et vigilance en mer), puis 0 à 3 avis de NavIn classés par gravité et délai, le feu GoNoGo du jour ; sinon « Aucun avis ».
2. **Prévision** : par période glissante, avec les rubriques du plan d'eau, en Texte ou en Frise de 24 h ; puis la tendance jour par jour jusqu'à J+4.
3. **Situation** : une ligne par échelle (Hémisphère, Europe, Région, Zone), puis « Analyse complète ».
4. **Fiabilité et sources** : accord des modèles, prévu contre mesuré, heure du run, bateau des seuils, sources et liens officiels, puis « Complément IA », et « Partager » en dernier.

Derrière chaque ligne, des couches plus profondes (section H) : « pourquoi » (couche 2), puis plan et coupe du vent régional ou cartes annotées (couche 3).

Le point du bulletin est le lieu de la zone choisie dans Paramétrages (mer ou lac), sinon la position GPS récente (D3, `src/features/onwater/pointSea.ts`). Son profil (Manche et Atlantique, Méditerranée, Léman et lacs) se choisit seul d'après ce point (`zoneKindOf`, `src/model/zoneBulletin.ts`).

## 2. Où est chaque chose dans le code

| Partie                                                                     | Fichiers                                                                                                |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Moteur du bulletin (avis, périodes, frise, tendance, situation, fiabilité) | `src/model/bulletin.ts` (`buildBulletin`)                                                               |
| Profils des plans d'eau (rubriques, mots, avis officiels, liens, frise)    | `src/model/bulletinProfiles.ts`, liens dans `src/state/siteCatalog.ts`                                  |
| Vents nommés, situation, Léman et Provence                                 | `src/model/zoneBulletin.ts`                                                                             |
| Prévu contre mesuré                                                        | `src/model/bulletinFoot.ts`                                                                             |
| Couche « pourquoi »                                                        | `src/model/bulletinWhy.ts`, `src/pages/weather/BulletinWhy.tsx`                                         |
| Cartes annotées, plan et coupe                                             | `src/model/analysisMaps.ts`, `src/pages/weather/AnnotatedMaps.tsx`, `src/pages/weather/WindPlan.tsx`    |
| Complément IA                                                              | `src/model/bulletinAi.ts`, `src/pages/weather/AiPrompt.tsx`                                             |
| Seuils et feux (GoNoGo)                                                    | `src/model/goNoGo.ts`, bateau des seuils `src/features/onwater/forecastBoat.ts`                         |
| Données (Open-Meteo, cache, paquet hors réseau)                            | `src/features/onwater/briefing.ts`, `src/pages/weather/useZoneBulletin.ts`                              |
| Écran                                                                      | `src/pages/weather/Bulletin.tsx`, `src/pages/weather/WeatherPage.tsx`                                   |
| Analyse complète (cartes, jets, fronts, plans et coupes)                   | `analyse/` (workflow « Analyse météo », voir `analyse/README.md`)                                       |
| Règles du Léman (écran Règles)                                             | `src/pages/rules/lemanRules.ts`                                                                         |
| Zones de croisière (lieux nommés, eaux des îles, heures)                   | `src/model/cruiseAreas.ts`, boutons officiels selon le point `headAt` (`src/model/bulletinProfiles.ts`) |

## 3. Les règles

Chaque règle est à « Oui » (choix de Corban du 3/12). Les précisions de Corban, section 4, priment sur le texte des règles.

### A. Structure

- **A1** Quatre blocs fixes, toujours dans cet ordre : Avis, Prévision, Situation, Fiabilité et sources.
- **A2** Avis : 0 à 3 lignes, seulement ce qui dépasse un seuil, sinon « Aucun avis » en vert ; le feu GoNoGo du jour à côté. Au-delà de trois, une ligne renvoie au GoNoGo (« 2 autres seuils passés : voir le GoNoGo. »).
- **A3** Prévision par période (0–6 h, 6–12 h, 12–24 h : Q2), les mêmes rubriques dans chaque période.
- **A4** Situation : une ligne par échelle, seulement si elle explique le temps de la zone, chaque structure située d'abord depuis le lieu d'observation, puis triangulée par deux lieux connus (A9). L'hémisphère et l'Europe viennent de l'analyse la plus proche (moins de 250 km) ; « ancienne » après 6 h, retirée après 24 h.
- **A9** Repérage, règle générale de NavIn et de l'analyse (Corban, 13/12/2026) : la position par rapport au lieu d'observation vient d'abord, puis la triangulation par deux lieux connus : « Anticyclone 1029 hPa à 2 100 km à l'ouest-sud-ouest de ta position (Binic, 48°36,0' N 002°49,2' W), triangulé à 700 km à l'ouest de Lisbonne et à 800 km à l'ouest de Porto ». Le lieu d'observation est « ta position » pour le GPS du bateau, sinon le lieu consulté ; il dit le lieu connu le plus proche à 5 km au plus et ses coordonnées, sinon les coordonnées seules. Un seul repère : « situé à … » ; à moins de 60 km d'un lieu : « au-dessus de Tolède ». Dépression et goutte froide : « triangulée ». Toutes les structures : centres d'action, thalwegs, dorsales, gouttes froides, courants-jets (`position`, `reperer` de `analyse/bin/geo.py` ; `src/model/positionWords.ts` ; tests `positionWords.test.ts`, `bulletinWhy.test.ts`). On dit « la mer à la position », jamais « au point ».
- **A10** Période des vagues (Corban, 13/12/2026) : chaque période en secondes est suivie de la longueur entre les crêtes et de la mention « calculé » ou « mesuré » : « houle O 1 m, 10 s (156 m entre les crêtes, calculé) ». NavIn la calcule en eau profonde depuis la période (L = g T² / 2π, `src/model/waveLength.ts`) ; « mesuré » seulement pour une longueur mesurée par une bouée. Bulletin, GoNoGo, LiveMétéo, routes et Beaufort/Douglas.
- **A5** L'Analyse complète reste entière derrière « Analyse complète » (section 7).
- **A6** Une seule frise horaire de 24 h ; une ligne de tendance par jour jusqu'à J+4 (de 08:00 à 18:00).
- **A7** Pied : fiabilité, prévu contre mesuré de la station sur l'eau la plus proche, heure du run, liens officiels. Remplace le chapitre « Prévision précédente et observations ».
- **A8** Maintenant, 12 prochaines heures et Bulletin de la zone ne sont plus dans Prévisions : ils sont dans le bulletin.

### B. Importance et urgence

- **B1** Trois gravités, celles du GoNoGo : 🟡 à surveiller, 🟠 prudence, 🔴 no-go.
- **B2** Quatre mots de délai : maintenant (déjà là), imminent (moins de 6 h), bientôt (6 à 12 h), plus tard (12 à 24 h) ; au-delà, le jour.
- **B3** Ordre des avis : gravité, puis délai ; à égalité, vent, orages et grains, mer (cambrure, mer croisée), courants (vent contre courant), visibilité, pluie, goutte froide. Le même ordre partout (Q5).
- **B4** Goutte froide en avis seulement si le cœur froid est confirmé et qu'elle déclenche quelque chose sur la zone dans les 72 h ; sinon une ligne dans Situation. NavIn lit les gouttes froides confirmées de l'analyse la plus proche (moins de 24 h, `gouttes` de `summary.json`, écrites par `gf_auto.py`), à moins de 1 500 km du point ; dans les 12 h autour de chaque carte de midi, il cherche dans sa prévision, dans l'ordre de B3, un vent qui passe les seuils de prudence du bateau, des orages, puis de fortes pluies (4 mm en 3 h). Avis « à surveiller », « prudence » au niveau 3 de Corban (cœur à moins de 500 km à l'ouest ou au sud-ouest, lent) : « Goutte froide, dem. : cœur 400 km SO, orages possibles, 15:00–19:00. »
- **B5** No-go dès 27 nd de vent moyen (force 7), quel que soit le bateau (`NOGO_WIND_MAX`). Les seuils sont ceux du bateau de la croisière ou de la sortie active dans la zone ; sinon du dernier bateau qui a enregistré une trace dans la zone ; le Dufour 445 de référence seulement si aucune trace n'y a jamais été faite. Le pied du bulletin nomme ce bateau. La durée d'une route du GoNoGo se calcule avec la polaire du bateau de la croisière de cette route, sinon de la croisière ou sortie active, quel que soit le jour (une croisière de juin 2027 a déjà son bateau en décembre) ; sinon celle du bateau des seuils ; la ligne « Durée » nomme ce bateau (Corban, 13/12 : « ce bateau n'a pas de polaire » alors que Monarque en a ; `routeBoat` de `src/features/onwater/forecastBoat.ts`).
- **B6** Un avis officiel en cours passe toujours en tête, même si les modèles disent moins.
- **B7** Chaque avis dit aussi sa fin, en aussi peu de mots que C2 le permet : « jusqu'à 13:00 » s'il est déjà là, « 14:00–20:00 », « dem. 02:00–08:00 », « 22:00–dem. 04:00 » ; « dès 14:00, durable » s'il dure au-delà des 48 h lues. La fin est l'heure qui suit la dernière où son thème tient encore, une heure calme pardonnée ; le jour n'est pas redit après son mot de délai.

### C. Concision et mots

- **C1** Phrases normées, chiffres d'abord : « O 5 à 6, rafales 30 nd, fraîchissant 7 cette nuit. »
- **C2** Une ligne d'avis tient en 15 mots au plus ; une période en 4 lignes au plus.
- **C3** Lexique fixe : fraîchissant, mollissant, s'orientant, revenant, temporairement, localement, sous grains, en fin de période.
- **C4** Les explications vont dans la couche « pourquoi » ou le glossaire, jamais dans le texte du bulletin.
- **C5** Vent en nœuds et Beaufort, mer en mètres et Douglas, courant en nœuds ; sur les lacs, rafales aussi en km/h (Q3). Les heures suivent l'horloge de NavIn : en UTC quand l'horloge est en UTC, chaque heure suivie de « UTC » et en rouge (« 14:00 UTC », une fourchette « 14:00–17:00 UTC », la frise sous l'en-tête « Heure UTC »), sinon en heure locale du lieu (en heure française dans tout le golfe normand-breton, même aux îles : I4) ; écrites « 14:00 », « dem. 14:00 », « sam. 14:00 » (`fmtWhen`, `src/lib/format.ts`). Une heure locale ne dit pas sa zone ; une heure UTC (un run « 00 UTC ») porte « UTC », l'heure et « UTC » en rouge, même horloge locale ; le texte copié pour une IA ne dit jamais « heure locale » (F23 du guide de style, Corban 12/12/2026).
- **C6** Unités toujours en haut de la frise (nom et unité de chaque ligne à gauche) ; répétées en bas seulement si la frise est plus haute que l'écran.
- **C7** Niveaux en hPa suivis de leur altitude (« 500 hPa (≈ 5 600 m) »), seulement dans l'Analyse complète et les plans et coupes.
- **C8** Écart à la normale (géopotentiel, CAPE, CIN) dans l'Analyse complète ; dans le bulletin, seulement s'il est anormal et change le temps de la zone.

### D. Plans d'eau

- **D1** Trois profils séparés : Léman et lacs, Manche et Atlantique, Méditerranée.
- **D2** Le Léman n'emploie jamais les mots de la mer (« mer », « houle », « marée », « BMS ») : « plan d'eau », « vagues », « clapot », « feux d'avis ».
- **D3** Le profil se choisit seul d'après la zone de Paramétrages ou le GPS.
- **D4** Un nouveau bassin = un nouveau profil, sans toucher au moteur ([METHODE-ZONE.md](METHODE-ZONE.md)).
- **D5** Recommandations de navigation par bassin (allures, caps, zones agréables et à éviter), d'après les tableaux validés par Corban le 11/12/2026 (fiche https://claude.ai/artifact/Nn3YjuRw1h64rcnR5jaDdq) : Morges – Lausanne (moitié nord du Léman de Saint-Prex à Lutry), Saint-Quay-Portrieux (15 NM autour du port), Porquerolles et îles d'Hyères (8 NM autour du village). Dans Prévision, après la tendance, la liste « Navigation » a une ligne par jour (aujourd'hui tant que sa fenêtre de 08:00 à 18:00 n'est pas finie, puis les jours de la tendance), jamais un jour no-go (le GoNoGo le dit) : la ligne du tableau pour le vent le plus fort du jour (Léman : par son nom ; Saint-Quay et Porquerolles : par son secteur), puis « Allures au cap direct » vers trois ports du bassin (Ouchy, Rolle, Thonon ; Bréhat, Binic, Erquy ; Port-Cros, Hyères, Toulon) : près en louvoyant sous 45° du vent, près sous 70°, travers sous 110°, largue sous 150°, sinon vent arrière ; pas d'allures pour une brise. Saint-Quay : « éviter le large vers le cap Fréhel » seulement si le courant porte au nord-ouest ; « vent contre courant » dès 1 nd de courant à 45° du lit du vent. Porquerolles : la Petite Passe à éviter au-delà de force 5 par mistral ou levant ; par grécal, repli au port au-delà de force 4. Le vent blanc, le séchard et le môlan n'ont pas de ligne. Ailleurs, rien. La liste part dans « Partager ». Code : `src/model/bulletinNav.ts`.

### E. Données et honnêteté

- **E1** Seulement des données à jour ; au-delà de 6 h, la ligne dit « ancienne », avec le lien vers la donnée du jour.
- **E2** Aucune donnée inventée ; une source bloquée ou absente est dite (« non lu : … »), avec un bouton qui l'ouvre en un toucher.
- **E3** Jamais de BMS ancien : NavIn ne lit pas le BMS, il donne le bouton du BMS en cours sur Météo-France.
- **E4** Modèles en désaccord sur le vent (plus de 8 nd) : « incertain » et la fourchette, repris en gras dans la tendance du jour. Les modèles comparés : la prévision du bulletin et ICON-EU de l'analyse la plus proche.
- **E5** Hors réseau, le bulletin s'écrit depuis le paquet gardé sur l'appareil (à moins de 30 km du point) et le dit ; au-delà de 6 h, la prévision est dite « ancienne ».
- **E6** Prévision lue sur Open-Meteo (ECMWF IFS 0,25°, ou MeteoSwiss ICON-CH2 en Suisse, plus le modèle marin) ; gardée 30 min, et pause après un refus (429, `src/lib/openMeteo.ts`), pour le budget d'Open-Meteo. L'analyse est refaite à chaque nouveau run ECMWF ou DWD.

### F. Complément IA

- **F1** Le bulletin est complet sans IA.
- **F2** Le volet « 🤖 Complément IA » est le dernier élément du bulletin avant « Partager » ; il ne s'ouvre jamais tout seul.
- **F3** Deux usages : « Relire » (incohérences, oubli, valeur proche d'un seuil) et « Chercher l'exceptionnel » (vigilances, avis urgents, BMS en cours, tempête nommée, épisode méditerranéen, avis des lacs, zone fermée ; chaque point avec sa source, son lien et son heure ; jamais un BMS ancien).
- **F4** Avec la façon a) de Q6, la réponse reste dans l'IA choisie et ne touche ni au bulletin ni au GoNoGo. Un cadre IA dans NavIn ne viendra qu'avec la façon c), si Corban la demande.
- **F5** Ce qui part : les chiffres du bulletin, la zone à 0,1° près (environ 10 km), l'heure, les seuils du bateau sans son nom, les sources officielles. Jamais l'équipage, la croisière, le nom du bateau ni sa position exacte ; pour un point GPS, pas de nom. Le prompt du GoNoGo suit la même règle.
- **F6** Hors réseau, les boutons sont grisés, avec la raison.

### G. Présentation

- **G1** Maquette A (texte officiel) de base, avec le choix Texte | Frise dans Prévision (Q7, section 4).
- **G2** Police : la taille du texte de NavIn (A− / A+ de Paramétrages), que l'Analyse complète suit aussi ; aucun texte qui déborde.
- **G3** Cartes annotées par défaut ; un bouton « Annotations » les masque. Sur chaque carte : le lieu de la zone consultée, toujours, avec son nom ; et le bateau (signe de la carte de navigation), dès qu'une trace s'enregistre ou que le GPS est sur un plan d'eau, partout où il tombe dans le cadre.
- **G4** La nuit, tout est rouge ; la gravité se lit aussi par le mot, écrit après le feu de chaque avis (À surveiller, Prudence, No-go) et de chaque jour de la tendance (Go, Prudence, No-go), pas seulement par la couleur.
- **G5** « 📤 Partager » en dernier, sous le Complément IA : le bulletin court, en image (WhatsApp) ou en PDF comme tout « Partager » de NavIn : les avis avec leur gravité en mots, le feu du jour, les périodes, la tendance et la source ; la Situation, le pied et les couches restent dans NavIn (`src/pages/weather/bulletinShare.ts`).
- **G6** Contrôle des styles (`docs/STYLE.md`) avant chaque PR ; pas d'icône sur un bouton d'action (B9).

### H. Couches successives

- **H1** Chaque avis de vent, ligne de vent d'une période, jour de la tendance et ligne de la Situation est un lien (souligné, ›) vers la couche suivante.
- **H2** « Cartes annotées » : Hémisphère, Europe, Région, Zone ; annotations par défaut, un bouton les masque ; ◀ ▶ d'un jour, jusqu'à J+4 (Q10) ; le lieu et le bateau selon G3. Fronts et jets (11/12/2026, section à part entière depuis le 13/12 à la demande de Corban, plus de bouton à bascule) : à l'Hémisphère, la section « Courants-jets » sous la carte de l'analyse montre la carte des jets du même instant (vent à 250 hPa (≈ 10 400 m), ECMWF IFS, `jet_nh.py`) ; en Europe, la section « Fronts (DWD) » montre la carte officielle du DWD avec ses fronts, non modifiée, prévue par ICON du même jour UTC (+36 à +108 h, donc pas pour J), avec le lieu consulté et le bateau posés par NavIn. La carte DWD n'entre que si son géoréférencement est revérifié à 3 px près sur le trait de côte (`analyse/bin/dwd_geo.py`) ; un jour sans carte le dit en gris. La légende dit le modèle, le run et l'heure de validité.
- **H3** Navigation du guide de style : le retour (icône bleue et nom) remonte d'une couche ; le chemin « Prévisions › Bise › Plan et coupe » sous le titre permet de sauter à n'importe quel niveau ; « Prévisions » ramène le bulletin là où on l'a quitté. Pas de ✕.
- **H4** Plans et coupes des vents régionaux, seulement en couche 3 : bise, joran, vaudaire, fœhn, mistral, tramontane, vent d'est (Q9). Chaque vent est décrit depuis son vrai lieu d'origine : l'axe de la coupe part de la source de l'air (l'anticyclone qui la pousse), puis suit le couloir jusqu'à sa sortie, jamais la ligne droite A–D ; A et D situés par des lieux, altitudes avec les hPa.
- **H5** Sur X couché, la couche s'ouvre dans la colonne de droite ; le bulletin reste à gauche.
- **H6** Hors réseau, les couches viennent du dernier run téléchargé, avec son heure. Dès que le bulletin lit sa prévision en ligne, il garde sur l'appareil toute la version de l'analyse qu'il lit (page, cartes annotées, plans et coupes : `src/features/onwater/analysisKeep.ts`) ; hors réseau, chaque couche le dit en tête : « Hors réseau : cartes gardées sur l'appareil, analyse de Rolle faite à 19:46 ».
- **H7** Les couches sont calculées par les scripts, sans IA, avec les mêmes mots fixes que le bulletin.

### I. Zones de croisière (Corban, 11/12/2026)

Choix P1 à P14 de la fiche « Météo de la croisière anglo-normande » (https://claude.ai/artifact/RjjJBYuvSZWnGf5Trm6pqY), pour la croisière du 5 au 12 juin 2027 au départ de Saint-Quay-Portrieux et pour Porquerolles. Code : `src/model/cruiseAreas.ts`.

- **I1** Deux zones de croisière (P1, P11) : le golfe normand-breton, 48,45–49,85 N et 4,05–1,45 W (de Roscoff à Cherbourg, d'Aurigny à Saint-Malo, îles Anglo-Normandes comprises) ; de Toulon à Saint-Tropez, 42,60–43,32 N et 5,70–6,80 E, avec le large au sud des îles jusqu'au rebord du plateau continental. Le bulletin s'y calcule comme partout ; seuls I2 à I5 changent.
- **I2** Lieux nommés (P2, P12) : dans une zone de croisière, le point du bulletin (croix, GPS ou lieu des menus) prend le nom du port ou de l'île (Bréhat, à moins de 3 km), du mouillage (1,5 km) ou du passage (Raz Blanchard, Swinge, Petit et Grand Russel, Corbière, Déroute, Minquiers) le plus proche, sinon du plan d'eau (rade de Toulon, presqu'île et golfe de Giens, rade d'Hyères, rade de Bormes, golfe de Saint-Tropez) ; au sud de 42,97 N entre Toulon et Saint-Tropez, « Large au sud des îles d'Hyères » ; sinon sa position. Positions approchées, contrôlées par Corban sur la carte le 11/12/2026 ; les ports qu'il a déplacés sont au poste visiteurs de leur fiche de port (Saint-Quay au port d'Armor, Saint-Malo aux Sablons, Cherbourg à Chantereyne, St Peter Port à Victoria Marina, Erquy et Gorey à leur jetée ; Saint-Mandrier, Port-Cros, Le Lavandou et Saint-Tropez à la position de leur fiche ; Marines de Cogolin ajoutées ; rade d'Hyères déplacée vers Giens).
- **I3** Avis officiels selon le point (P3) : le bouton du BMS est celui de la zone côtière de Météo-France où est le point (`public/meteo-zones.json`) : Cap de la Hague – Penmarc'h à l'ouest de la Hague, Baie de Somme – Cap de la Hague à Cherbourg. Dans la zone de la prévision marine de Jersey Met (bornée par 50° N, 3° W et la côte française du cap de la Hague à l'île de Bréhat, selon sa page lue le 11/12/2026 ; Saint-Quay et Saint-Malo y sont, Tréguier, Roscoff et Cherbourg non), les boutons « Jersey Met » (Channel Islands shipping forecast) et « Met Office » (shipping forecast and gale warnings) suivent le BMS. Liens seulement : NavIn ne lit pas leur texte (E3).
- **I4** Heures (P7, choix a) : dans le golfe normand-breton, toutes les heures du bulletin sont en heure française, même aux îles, comme le roadbook et les marées de Saint-Malo (l'heure légale des îles a une heure de moins en été) ; la ligne des sources le dit. L'horloge de NavIn en UTC passe avant (C5).
- **I5** Analyse (P9, P11) : pas de nouvelle zone d'analyse ; la carte « Zone » de Saint-Quay couvre le golfe normand-breton (de Roscoff à Cherbourg, îles comprises) et celle de Porquerolles va de Toulon à Saint-Tropez avec le large. Les titres disent la taille du cadre (« ≈ 210 km », « ≈ 90 km ») et les flèches s'espacent sur un grand cadre.

### Pas encore en place

Ces règles sont à « Oui » mais pas encore dans le code. Chacune s'ajoute avec son test, et cette liste se met à jour dans la même PR. B4, B7, G4, G5 et H6 sont faites depuis le lot 7 (7/12/2026), D5, les fronts et les jets de la visionneuse depuis le 11/12/2026, I1 à I5 (lot G1 des zones de croisière) depuis le 11/12/2026.

- **Lot G2, courants et large** : l'atlas de courants du SHOM à 500 m (golfe normand-breton, et Bretagne nord pour Tréguier et Roscoff) à la place du courant du modèle dans la zone : bulletin, frise, LiveMétéo (P4) ; calé sur les pleines mers et coefficients de Saint-Malo que Corban saisit dans NavIn (P5 b, en attendant l'achat de « Marées à la carte » Saint-Malo 2027, à lui rappeler). Avis « vent contre courant » des passages : 🔴 au-delà de force 4 par coefficient ≥ 90, 🟠 au-delà de force 5 sinon (P6). Ligne « Large » au sud des îles d'Hyères : mer du vent et houle au rebord du plateau, distance et cap de l'abri le plus proche, 🟠 au-delà des seuils de mer du bateau, rappel du sanctuaire Pelagos avec sa source officielle (P14).
- **Lot G3, navigation** : la liste « Navigation » (D5) de cinq bassins normands-bretons (Bréhat–Trieux–Tréguier ; Saint-Malo–Saint-Cast–Rance ; Jersey–Minquiers–Écréhou ; Guernesey–Herm–Sercq ; Aurigny–Raz Blanchard–Cherbourg) et de quatre bassins méditerranéens (Toulon–Saint-Mandrier ; Giens et rade d'Hyères ; Port-Cros–Le Lavandou ; Cavalaire–Saint-Tropez), allures vers le prochain port de la route active, sinon vers trois ports du bassin (P8, P13). Tableaux rédigés, validés par Corban, puis codés ; jamais avant son « validé ».
- **Lot G4, roadbook** : stations des îles dans le prévu contre mesuré, si le Met Office les donne sans clé payante (P9). Choix du parcours (P10) : Corban hésite, car à un point donné l'alternative est plutôt une destination qu'un parcours ; à reformuler en « destinations possibles depuis ici » et à lui soumettre avant tout code.

## 4. Décisions de Corban

| Point          | Décision                                                                                                                                                                                                                                                                                                     | Date       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| Q1             | Bulletin en tête de Prévisions ; Prévisions est refondu : ce qui existait est fondu dans le bulletin ou supprimé.                                                                                                                                                                                            | 3/12       |
| Q2             | Sans réponse : périodes glissantes 0–6 h, 6–12 h, 12–24 h, puis les jours.                                                                                                                                                                                                                                   | 3/12       |
| Q3             | Nœuds et Beaufort partout ; sur les lacs, km/h entre parenthèses pour les rafales.                                                                                                                                                                                                                           | 3/12       |
| Q4             | Sans réponse : au lac, prudence dès 25 nd de rafales (avis de vent fort), no-go dès 33 nd (avis de tempête) ou 27 nd de vent moyen (`lakeLimits`).                                                                                                                                                           | 3/12       |
| Q5             | Sans réponse : le même ordre des thèmes partout.                                                                                                                                                                                                                                                             | 3/12       |
| Q6             | a) « Copier la demande » : la demande se copie et s'ouvre dans l'IA choisie (ChatGPT, Claude, Le Chat la reçoivent déjà remplie, Gemini par collage). Plus tard, c) un workflow GitHub si la réponse doit arriver dans NavIn ; b) une clé API seulement si la vitesse compte plus que la sécurité de la clé. | 3/12, 7/12 |
| Q7, G1         | Maquette A. Dans Prévision, le choix Texte ou Frise de 24 h (gardé sur l'appareil). En Texte, chaque période se déroule sur elle-même heure par heure (Corban, 13/12/2026 ; pas de 2 h avant). En Frise sur le téléphone, elle arrive par la droite ; sur X couché, elle prend la colonne de droite.         | 3/12       |
| Q9             | Plans et coupes pour bise, mistral, tramontane, joran, vaudaire, vent d'est et fœhn.                                                                                                                                                                                                                         | 3/12       |
| Q10            | Jour par jour : cartes annotées et visionneuse avancent d'un jour à toutes les échelles.                                                                                                                                                                                                                     | 7/12       |
| Q11, G3        | Cartes annotées par défaut ; le lieu de la zone consultée toujours, et le bateau (GPS) dès qu'une trace s'enregistre ou que le GPS est sur un plan d'eau. Remplace les anciennes règles 7 et 18.                                                                                                             | 3/12, 4/12 |
| A5             | Analyse plus explicite et concise ; avancer dans les jours de la carte hémisphérique ; un bouton pour revenir à tout moment à l'application.                                                                                                                                                                 | 3/12       |
| B5             | Bateau des seuils : actif dans la zone, sinon le dernier qui y a enregistré une trace (exemple : Savannah sur le Léman). Plafond de 27 nd pour tous.                                                                                                                                                         | 4/12       |
| C5             | Heures selon l'horloge maîtresse de NavIn.                                                                                                                                                                                                                                                                   | 3/12       |
| C6             | Unités répétées en bas seulement si la frise est longue.                                                                                                                                                                                                                                                     | 3/12       |
| D4             | Profils ajoutés par fichier du dépôt, remplis depuis la fiche de recherche ; un profil générique par famille ; pas d'éditeur dans NavIn.                                                                                                                                                                     | 3/12       |
| H3             | Retour = icône bleue et nom ; chemin sous le titre ; pas de ✕.                                                                                                                                                                                                                                               | 3/12       |
| H4             | Chaque vent régional décrit depuis son vrai lieu d'origine (la bise vient de plus loin que Zurich).                                                                                                                                                                                                          | 3/12       |
| P1, P11        | Zones de croisière : golfe normand-breton de Roscoff à Cherbourg, îles comprises ; de Toulon à Saint-Tropez avec le large (I1).                                                                                                                                                                              | 11/12      |
| P2, P12        | Lieux nommés : ports, mouillages et passages du roadbook ; rades, golfes et large entre Toulon et Saint-Tropez (I2).                                                                                                                                                                                         | 11/12      |
| P3             | Boutons officiels selon le point : BMS de la zone côtière, Jersey Met et Met Office dans les eaux des îles (I3).                                                                                                                                                                                             | 11/12      |
| P4, P5         | Atlas de courants du SHOM ; en attendant l'achat de « Marées à la carte », pleines mers et coefficients saisis par Corban (rappel demandé).                                                                                                                                                                  | 11/12      |
| P6             | Vent contre courant dans les passages : 🔴 au-delà de force 4 par coefficient ≥ 90, 🟠 au-delà de force 5 sinon.                                                                                                                                                                                             | 11/12      |
| P7             | a) Heure française partout dans le golfe, même aux îles (I4).                                                                                                                                                                                                                                                | 11/12      |
| P8, P13        | Cinq bassins normands-bretons et quatre méditerranéens de plus, tableaux à valider avant tout code.                                                                                                                                                                                                          | 11/12      |
| P9             | Carte « Zone » élargie plutôt qu'une nouvelle zone d'analyse (I5) ; stations des îles si elles sont gratuites.                                                                                                                                                                                               | 11/12      |
| P10            | Hésite : à un point donné, l'alternative est plutôt une destination qu'un parcours ; à reformuler avant le lot G4.                                                                                                                                                                                           | 11/12      |
| P14            | Ligne « Large » au sud des îles d'Hyères, avec le rappel du sanctuaire Pelagos.                                                                                                                                                                                                                              | 11/12      |
| Vents du Léman | Séchard, bornan et môlan selon les définitions de Corban (section 5) ; séchard de force 1 à 3, soit jusqu'à 10 nd (19 km/h). Vent blanc : seulement l'été, l'après-midi, par beau temps sans pluie (11/12).                                                                                                  | 7/12       |

## 5. Le Léman : vents nommés

Les mots viennent de `lemanWind` et `lemanLocalWind` (`src/model/zoneBulletin.ts`) ; l'écran Règles du Léman (`src/pages/rules/lemanRules.ts`) dit les mêmes définitions.

- **Bise, joran, vaudaire, rebat, morget** : par secteur, force et heure (lot 2) ; bise, joran et vaudaire ont aussi leur plan et coupe (H4), comme le fœhn.
- **Morget** (Corban 11/12/2026) : brise nocturne de terre sur toute la côte nord, la côte vaudoise de Coppet à Villeneuve, dont Morges (pas seulement la rive de Rolle). La côte nord est ce qui est au nord du milieu du lac (`onMorgetShore`).
- **ⓘ des vents** (Corban 11/12/2026) : chaque ligne du bulletin qui nomme un vent (avis, périodes, heures, tendance) porte un ⓘ par vent, juste après la ligne ; touché, il dit dans la bulle ce qu'est ce vent (direction, force, saison, conditions, plan d'eau), puis « NavIn le nomme : » et les critères du code. Il n'ouvre pas la ligne. Les textes sont dans `src/model/windInfo.ts` ; l'écran Règles du Léman les lit au même endroit (une seule définition par vent).
- **Séchard** (« séchard possible ») : brise thermique de nord-est dans l'axe du lac, toutes ces conditions à la fois : Petit-Lac seulement (sud-ouest de la ligne Promenthoux–Yvoire : lat < 46,39 et lon < 6,32), de juin à août, de 10 h à 16 h, vent de 40 à 60°, force 1 à 3, couverture nuageuse ≤ 25 %, pression > 1 020 hPa.
- **Vent blanc** (« vent blanc possible », Corban 11/12/2026) : la forme d'été du vent de sud-ouest, thermique et de beau temps ; surtout sur le Petit-Lac, parfois sur le Grand-Lac. Toutes ces conditions à la fois : de juin à août, de 12 h à 18 h, vent de 200 à 285°, force 3 à 4, couverture nuageuse ≤ 25 %, pas de pluie dans l'heure (< 0,1 mm), pas d'orage. Sinon, un vent de 200 à 285° est le « vent » et la ligne ne dit que sa direction (un OSO 3 de décembre sous la pluie, à Rolle le 11/12, n'est jamais un vent blanc). NavIn n'ayant pas de limite du Haut-Lac, le nom est possible sur tout le Léman.
- **Bornan** : vent d'orage violent du sud au sud-est, par la vallée de la Dranse, sur le Grand-Lac (surtout entre Rolle et Lutry) jusqu'au Haut-Lac ; en été ; rafales soudaines de 30 à 40 nd.
- **Môlan** : vent d'orage du sud au sud-est, depuis le Môle et la vallée de l'Arve, sur le Petit-Lac ; en été ; 8 à 15 nd selon MétéoSuisse, parfois tempétueux.
- Bornan et môlan sont nommés quand le modèle prévoit un orage (CAPE ≥ 500 J/kg, CIN > −50) en été (juin à août), avec un vent de 135 à 180°. L'avis d'orage d'été dit « bornan possible, rafales jusqu'à 40 nd (74 km/h) » ou « môlan possible, parfois tempétueux ».
- Ces vents sont locaux (thermique ou orage) : ils n'ont pas de plan et coupe. Aucun autre critère ne s'ajoute sans l'accord de Corban.

## 6. Les trois profils côte à côte

|                        | Léman et lacs (Rolle)                                                          | Manche et Atlantique (Saint-Quay)                                                                                                                                       | Méditerranée (Porquerolles)                                           |
| ---------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Avis officiels en tête | Feux d'avis MétéoSuisse, carte des dangers                                     | BMS de la zone côtière du point (Cap de la Hague – Penmarc'h ; Baie de Somme – Cap de la Hague à Cherbourg), Jersey Met et Met Office dans les eaux des îles, vigilance | BMS Port-Camargue – Saint-Raphaël, vigilance                          |
| Rubriques              | Vent, Rafales, Plan d'eau, Temps                                               | Vent, Mer, Courants, Temps                                                                                                                                              | Vent, Mer, Temps                                                      |
| Ce qui commande        | Les rafales et leur arrivée brutale                                            | Le vent moyen, puis vent contre courant                                                                                                                                 | Le vent moyen et la mer courte                                        |
| Vents nommés           | Bise, joran, vaudaire, vent, vent blanc, rebat, morget, séchard, bornan, môlan | Aucun ; fronts, grains, brise thermique                                                                                                                                 | Mistral, vent d'est, labé, brise de mer ; tramontane pour information |
| État de l'eau          | Clapot en cm, jamais de houle                                                  | Mer du vent en Douglas, houle, cambrure, mer croisée                                                                                                                    | Mer courte et creuse (cambrure forte dès 1 m), houle                  |
| Seuils GoNoGo          | Q4 (rafales 25 et 33 nd)                                                       | Seuils du bateau                                                                                                                                                        | Seuils du bateau, plus mer courte (période de moins de 6 s)           |
| Frise                  | Vent, Beaufort, Rafales, Clapot, Pluie                                         | Vent, Beaufort, Rafales, Mer, Houle, Courant, Pluie                                                                                                                     | Vent, Beaufort, Rafales, Mer, Houle, Pluie                            |

## 7. L'Analyse complète

Faite par le workflow « Analyse météo » (`analyse/`, sans IA), toutes les 30 minutes si ECMWF ou DWD ont publié un nouveau run, pour Saint-Quay (carte « Zone » sur tout le golfe normand-breton depuis le 11/12/2026), Porquerolles (de Toulon à Saint-Tropez et le large), Rolle et la position suivie du bateau ; ouverte depuis Prévisions › Situation › « Analyse complète », dans NavIn et en plein écran (F21 du guide de style). Elle montre les causes, de l'hémisphère au local ; le vent, la mer, les avis et les feux du bateau sont dans le bulletin et le GoNoGo, pas dans l'analyse (lot 6 : son tableau des feux et son tableau horaire sont retirés).

- Bouton « Prévisions » toujours visible en haut, qui revient à NavIn (A5, H3).
- En tête : « Version du samedi 12 décembre 2026 · 13:21 », puis les jours et les runs ; heures locales sans « heure de Paris » ni « heure suisse », heures UTC en rouge (l'heure et « UTC »), dans la page et sur les cartes faites par l'analyse (F23, `analyse/bin/heures.py`).
- Sur écran couché (X, iPad) : colonne fixe à gauche avec « Prévisions » et les boutons de la carte à l'écran, cartes toutes à la même hauteur, texte de l'échelle sous sa carte, une échéance à la fois pour la carte DWD « 500 hPa + pression mer » ; heures « sam. 16:00 » ; taille du texte et nuit de NavIn (F21 du guide de style).
- L'essentiel : seulement la grande échelle pertinente (jets, A et D, thalwegs et dorsales qui touchent la zone), chaque structure située par un lieu (anciennes règles 13 à 15).
- Hémisphère Nord centré sur l'Europe, jours J à J+4, bouton des courants-jets (ancienne règle 12) ; Europe (cartes DWD et ses calques), Région, Zone, courants, goutte froide (deux cartes, sol et altitude, seulement si le cœur froid est confirmé : ancienne règle 6) ; plans et coupes des vents régionaux.
- Annotations par défaut, bouton « Annotations » pour les masquer ; sur chaque carte, seulement le lieu de la zone (G3).
- Niveaux en hPa avec leur altitude (C7), écarts à la normale (C8), unités sur chaque tableau, en haut et en bas (ancienne règle 4).

## 8. Les 20 anciennes règles

| N°  | Sujet                                             | Devient                                                                                                         |
| --- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 1   | Données à jour, sinon lien ; jamais de BMS ancien | E1, E3                                                                                                          |
| 2   | Aucune donnée inventée                            | E2                                                                                                              |
| 3   | Prévision précédente et observations              | Prévu contre mesuré au pied (A7)                                                                                |
| 4   | Unités en haut et en bas des tableaux             | Frise (C6) ; Analyse complète                                                                                   |
| 5   | Écart à la normale                                | Analyse complète ; au bulletin seulement si anormal (C8)                                                        |
| 6   | Goutte froide : deux cartes, cœur froid confirmé  | Analyse complète ; avis selon B4                                                                                |
| 7   | Cartes sans annotations par défaut                | Remplacée : annotations par défaut (G3)                                                                         |
| 8   | Police A− / A+, rien ne déborde                   | G2                                                                                                              |
| 9   | Recommandations de navigation                     | Par profil (D5)                                                                                                 |
| 10  | Procédure, tests, artefacts à republier           | Le bulletin vit dans NavIn, ses tests et ce fichier ; les artefacts Morges, Saint-Malo, Toulon restent en pause |
| 11  | Toute consigne reportée partout                   | Dans ce fichier, avec son test, et la mémoire du projet                                                         |
| 12  | Carte hémisphérique, bouton des courants-jets     | Analyse complète                                                                                                |
| 13  | Situer chaque structure par un lieu               | A4                                                                                                              |
| 14  | L'essentiel commence par la grande échelle        | L'Avis passe d'abord ; la grande échelle devient la Situation                                                   |
| 15  | Un paramètre seulement s'il est pertinent         | B3, C8                                                                                                          |
| 16  | hPa suivi de l'altitude                           | Analyse complète (C7)                                                                                           |
| 17  | Liens MétéoSuisse vérifiés                        | Gardée (test des liens)                                                                                         |
| 18  | Morges, Saint-Malo, Toulon sur toutes les cartes  | Remplacée : lieu consulté et bateau (G3)                                                                        |
| 19  | Plans et coupes des vents régionaux               | Couche 3 seulement (H4)                                                                                         |
| 20  | Bulletins automatiques en pause                   | Inchangée                                                                                                       |

## 9. Tests

- Unitaires (`npx vitest run`) : `src/model/__tests__/bulletin.test.ts`, `zoneBulletin.test.ts`, `bulletinFoot.test.ts`, `bulletinWhy.test.ts`, `bulletinAi.test.ts`, `analysisMaps.test.ts`, `analysis.test.ts`, `goNoGo.test.ts`, `cruiseAreas.test.ts` (zones de croisière, lieux, eaux des îles, heures, boutons selon le point).
- Garde des styles : `npx vitest run src/styles`.
- Smoke (`npm run smoke`, aussi dans la CI) : `zoneBulletinSmoke` dans `scripts/smoke/smoke.ts` vérifie l'ordre des blocs, la Situation, le pied, le Complément IA et son état hors réseau, les périodes, la frise, les couches, le chemin, X couché et la largeur de la page.
- Analyse : essai local décrit dans `analyse/README.md` ; après fusion, relancer le workflow pour les trois zones (`zone=toutes`).
