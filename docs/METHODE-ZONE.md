# Ouvrir une nouvelle zone météo dans NavIn

Ce fichier dit comment établir une nouvelle zone pour le bulletin de NavIn, sans repartir de zéro (règles M1 à M5 et D4 du recadrage des bulletins, Corban, 2/12 et 3/12/2026). Les règles du bulletin lui-même sont dans [METEO.md](METEO.md).

## 1. Trois choses à ne pas confondre

| Quoi                   | Ce que c'est                                                                                                                           | Où                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Un **profil** (bassin) | Les rubriques, les mots, les seuils, les avis officiels, les liens et les vents nommés d'un plan d'eau. Tout point du bassin le prend. | `src/model/bulletinProfiles.ts`, `src/model/zoneBulletin.ts`            |
| Un **lieu d'analyse**  | Une zone de l'Analyse complète, refaite seule à chaque run : cadre régional, cadre local, point de référence, lieux à marquer.         | `analyse/zones.py`                                                      |
| Un **vent régional**   | Un vent avec couloir (bise, mistral…), sa règle de déclenchement, son plan et sa coupe.                                                | `analyse/bin/vents.py`, nom du secteur dans `src/model/zoneBulletin.ts` |

Une nouvelle zone peut demander les trois, ou seulement l'un d'eux :

- un nouveau port sur un bassin déjà connu n'a besoin de rien : tout point GPS a déjà son bulletin, et son analyse sur demande (`zones.gps`) ;
- un nouveau lieu suivi à chaque run est seulement un lieu d'analyse ;
- un nouveau bassin (façade atlantique, Corse, Croatie, un autre lac) est un nouveau profil.
- une zone de croisière autour d'un bassin connu (golfe normand-breton, de Toulon à Saint-Tropez : 11/12/2026) n'est pas un nouveau profil : ses lieux nommés, ses eaux à avis officiels propres et son heure vont dans `src/model/cruiseAreas.ts` (règles I1 à I5 de `METEO.md`), et sa carte « Zone » élargit le cadre local du lieu d'analyse le plus proche plutôt que d'en ajouter un.

## 2. Les étapes

1. **Demande** : Corban demande la zone dans le projet ; un fil prépare la fiche. Pas d'éditeur de profil dans NavIn, pour ne pas fausser les seuils par erreur (D4).
2. **Fiche de recherche** (M2) : remplir le modèle de la section 3. L'IA peut chercher les sources, mais chaque source est ouverte et vérifiée avant d'entrer dans le profil : adresse, date de la vérification, ce qu'elle donne, accès (libre, clé, payant, page en JavaScript illisible par un script) (M5).
3. **Validation** : Corban relit la fiche, en particulier les seuils, les vents nommés et leurs définitions. Aucun critère n'est inventé : une définition qui manque est demandée à Corban (comme le séchard, le bornan et le môlan du Léman, 7/12/2026).
4. **Trois situations réelles** (M4) : avant d'ouvrir la zone, comparer le bulletin de NavIn au bulletin officiel du pays sur trois journées réelles et différentes (temps calme, vent fort, orage ou front). Le bulletin de NavIn est écrit depuis la prévision de ce jour-là (archives de prévision d'Open-Meteo, ou une capture gardée comme cas d'essai) ; le bulletin officiel est celui publié le même jour, à la même heure. Noter les écarts dans la fiche : avis manqué ou en trop, force, direction, heure, mots.
5. **Pull request** : le profil, ses cas d'essai, la ligne du tableau « Les trois profils côte à côte » de `METEO.md` (section 6), puis le contrôle des styles (`docs/STYLE.md`, F17). Fusion quand les tests, le build et le smoke sont verts.
6. **Lieu d'analyse et vents régionaux**, si la fiche les demande (sections 5 et 6).

## 3. La fiche de recherche (modèle)

À copier dans le fil de la zone, puis dans la description de la PR.

```
Zone : <nom>, <bassin>                       Famille : lac | mer à marée | mer sans marée
Point de référence : <lat, lon>              Fiche vérifiée le : <date>

1. Service météo national et bulletins marine
   - service, bulletin côtier ou lacustre, heures de publication, zones, adresse
2. Avis officiels et seuils
   - avis (BMS, vigilances, feux d'avis…), seuils de déclenchement, durée, adresse ; lisible par NavIn ou bouton seulement
3. Modèles fins disponibles
   - modèle, maille, domaine, échéances, accès (Open-Meteo, service national, DWD…)
4. Stations de mesure
   - stations sur l'eau ou à moins de 1 km de la rive, mesure (vent moyen, rafales, direction), pas de temps, accès
5. Marées et courants
   - source des marées, coefficients, atlas de courants, passes et raz ; « sans objet » sur un lac ou en mer sans marée
6. Vents régionaux et locaux
   - nom, direction, couloir (du lieu d'origine de l'air à la sortie), A et D typiques, saison, heures, force ; définition et source
7. Dangers locaux
   - hauts-fonds, raz, zones de rafales, zones fermées, orages typiques, brouillard
8. Langue, unités et heures
   - langue des bulletins, unités du vent et de la mer, heure légale ou UTC, mots à éviter (comme « mer » sur un lac)
9. Trois situations comparées (M4)
   - date, bulletin officiel (lien), bulletin de NavIn, écarts
10. Sources : liste des adresses ouvertes et vérifiées, avec leur date
```

## 4. Le profil dans le code (M3)

Une zone = un profil et ses cas d'essai ; le moteur (`buildBulletin`, `src/model/bulletin.ts`) ne change pas.

- **Type de plan d'eau** : `ZoneKind` dans `src/model/zoneBulletin.ts`. Les tables indexées par ce type (`PROFILES`, `STORM_WORDS`) font que `tsc` liste tout ce qu'il faut remplir.
- **Profil** : une entrée de `PROFILES` (`src/model/bulletinProfiles.ts`) : titre, rubriques de chaque période, mot de l'eau, km/h ou non, avis officiels en tête (`head`), autres liens (`links`), lignes de la frise.
- **Rattachement** : `zoneKindOf` dit quel point prend le profil (un lac, ou une boîte de latitudes et longitudes).
- **Liens officiels** : chaque lien a son identifiant dans `src/state/siteCatalog.ts`, vérifié comme les liens MétéoSuisse.
- **Vents nommés** : une fonction par bassin, comme `lemanWind` ou `provenceWind` (`src/model/zoneBulletin.ts`), appelée par `windName` (`src/model/bulletin.ts`) ; chaque nom suit la définition de la fiche.
- **Écarts de pression** : les lieux lus pour les vents régionaux (`GRADIENT_PLACES`, `gradientPlaces`).
- **Seuils** : ceux du bateau (`src/model/goNoGo.ts`) ; un bassin qui en demande d'autres les ajoute là, comme `lakeLimits` pour les lacs (Q4).
- **Cas d'essai** : dans `src/model/__tests__/bulletin.test.ts` et `zoneBulletin.test.ts` : le profil choisi pour un point du bassin, ses rubriques, ses mots (et ceux qu'il n'emploie jamais), chaque vent nommé et ses refus, un avis par thème. Le smoke (`zoneBulletinSmoke`, `scripts/smoke/smoke.ts`) vérifie la forme du bulletin au point de l'essai ; un profil qui ajoute une rubrique ou une ligne de frise y ajoute sa vérification.

Aujourd'hui, les trois types (`lac`, `manche`, `med`) sont aussi les trois familles : un point sur un lac prend le profil Léman et lacs, un point en Méditerranée celui de la Méditerranée, toute autre mer celui de la Manche et de l'Atlantique. Le moteur teste encore le type à une vingtaine d'endroits (`kind === 'lac'`, par exemple). Le premier nouveau profil commence donc par séparer les deux idées (D4) :

1. le profil reçoit un champ `famille` (lac, mer à marée, mer sans marée), et le moteur teste la famille au lieu du type ;
2. hors des profils connus, NavIn prend le profil générique de la famille la plus proche et l'écrit en tête du bulletin : « profil générique ».

## 5. Le lieu d'analyse

- Ajouter la zone dans `ZONES` (`analyse/zones.py`) : nom, cadre régional (`reg`, IFS), cadre local (`loc`, ICON-EU, EWAM, Copernicus), point de référence en mer ou sur le lac (`ref`), lieux à marquer (`points`), type (`maree`, `mer`, `lac`), `auto=True` pour la refaire à chaque run.
- Cadre local : jusqu'à 2 à 3° de large (golfe normand-breton, 11/12/2026). Au-delà de 1,1°, `analyse/bin/local.py` espace d'autant les barbules et les flèches (`KL`) ; les titres disent la taille du cadre, calculée par `analyse/texte.py`. Les lieux à marquer gardent leur nom dans le cadre (le nom part à droite du signe) ; si un nom touche la légende de la carte locale (en bas à droite), la zone la place ailleurs (`legende='upper left'` pour Saint-Quay). Essayer la carte avant la PR, et regarder la première carte publiée après la fusion.
- Domaine : les cartes locales demandent ICON-EU et EWAM, donc 30 à 66° N et 10,5° W à 30° E. Hors de ce domaine, la zone demande d'autres modèles, à trouver dans la fiche (section 3, point 3).
- Sur chaque carte, seulement le lieu de la zone (G3) : `analyse/bin/reperes.py` et `analyse/bin/dwd_overlay.py` le prennent de la zone.
- Essai local : `python3 -I analyse/run.py --store /tmp/store --zone <id>` (voir `analyse/README.md`), puis, après fusion, le workflow « Analyse météo » avec `zone=<id>`.

## 6. Un vent régional

- Ajouter le vent dans `VENTS` (`analyse/bin/vents.py`) : nom, secteur, conditions (écart de pression entre deux lieux, vent du modèle à un niveau, dans un secteur), boîtes où chercher A et D, couloir et massifs.
- Le couloir part du vrai lieu d'origine de l'air (l'anticyclone qui le pousse), puis suit le relief jusqu'à la sortie ; jamais la ligne droite A–D (H4).
- Régler la règle sur des archives IFS (trois mois au moins, comme les sept vents du lot 4 réglés sur septembre à décembre 2026), et dire dans la PR combien de jours elle déclenche et lesquels.
- Nommer le vent dans le bulletin par son secteur (`src/model/zoneBulletin.ts`), pour que la couche « pourquoi » ouvre son plan et sa coupe.
- Essai : `ZONE='<json>' RUN=<AAAAMMJJHH> NOW=<AAAAMMJJHH> python3 -I analyse/bin/vents.py`.

## 7. Avant d'ouvrir la zone

- [ ] Fiche remplie, sources ouvertes et datées (M2, M5).
- [ ] Fiche validée par Corban.
- [ ] Trois situations réelles comparées, écarts notés (M4).
- [ ] Profil, rattachement, liens, vents nommés et cas d'essai (M3).
- [ ] `METEO.md` (tableau des profils) et `STYLE.md` (F17) à jour.
- [ ] Tests, build et smoke verts ; contrôle des styles fait.
- [ ] Lieu d'analyse et vents régionaux essayés, si la fiche les demande.
