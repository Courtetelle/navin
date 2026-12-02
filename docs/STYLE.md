# Guide de style de NavIn

Une seule façon de faire chaque chose, avec le même aspect et les mêmes mots sur tous les écrans, sur T, P et X, de jour comme de nuit. Ce guide reprend les règles choisies par Corban le 2/12/2026 dans le document [Harmonisation de NavIn](https://claude.ai/artifact/UtMMY8S7UWsNWoZh3sA6Uz). Les écrans y passent lot par lot ; le test `src/styles/__tests__/harmony.test.ts` empêche les écarts de revenir.

État de chaque règle : **en place**, **lot n** (prévue dans ce lot) ou **à décider** (Corban n'a pas encore tranché).

## Règles déjà acquises

- Partager est toujours le dernier élément de la page ou de la carte, sous Supprimer. La procédure SOS en cours n'a pas de Partager et finit par « Fin du SOS ».
- Horloge en UTC (rouge) : toutes les heures passent en UTC et en rouge, par `src/lib/format.ts`.
- Toute alerte qui s'allume ou s'éteint utilise `AlertSwitch`.
- Au retour d'une tuile, la liste revient à la même position.
- Passage d'un menu à l'autre par la grande flèche bleue (`ExitIcon`) ; fermeture d'un mode par le ✕ de la barre du titre.
- Jour et nuit au choix manuel ; la nuit reste entièrement rouge.

## A. Textes

- A1 · Six tailles seulement : `--fs-title`, `--fs-section`, `--fs-sub`, `--fs-text`, `--fs-small`, `--fs-digits` (variables en place, écrans au lot 4).
- A2 · Un seul style de titre de section et un seul de sous-titre (lot 4).
- A3 · Un écran porte le même nom partout. « data » n'est que le dessin du bouton ; partout ailleurs, « Données » (lot 4).
- A4 · Trois graisses : `--fw-normal`, `--fw-bold`, `--fw-heavy` (chiffres de bord) (lot 4).
- A5 · Les aides sous le titre, pastille ⓘ pour les longues, même taille et même couleur (lot 4).
- A6 · Taille du texte réglable dans Paramétrages (A− / A+), sans texte qui déborde (lot 5).

## B. Boutons et menus

- B1 · Une seule forme d'entrée de menu : icône, titre, ligne grise, › à droite (lot 4).
- B2 · Cinq sortes de boutons : principal (bleu), normal (gris), ajout ＋, danger (rouge), choix ou onglet allumé (lot 4).
- B3 · Plus de couleur ni d'arrondi écrits en dur : tout passe par les variables du thème (lot 4).
- B4 · Deux tailles : grande pour la page, normale pour une ligne (lot 4).
- B5 · Un seul signe pour modifier (le crayon), la coche verte pour terminer (lot 4).
- B6 · « ＋ Nouveau … » crée, « ＋ Ajouter … » met un élément existant dans une liste (lot 4).
- B7 · Le bouton ＋ en tête de liste, sous le titre (lot 4).
- B8 · Un seul bouton de tri ; pour les personnes, A→Z au choix par nom ou par prénom (lot 4).
- B9 · Icône en tête de toutes les entrées de menu ; sur les boutons d'action, seulement 🗑, 📤 et ＋ (lot 4).
- H1 · Téléphone : tous les menus en haut, en défilement horizontal comme la colonne verticale de X ; la languette latérale droite disparaît (lot 3).

## C. Supprimer

- C1 · Une seule façon : bouton 🗑 rouge, puis appui long pour confirmer (`HoldDeleteButton`), même texte, mêmes délais (lot 2).
- C2 · Dans une liste, glisser vers la gauche ouvre le menu de la ligne, dans l'ordre 👁, 🗑, 📤 (Partager en dernier) ; son 🗑 suit C1 (lot 2).
- C3 · Aucune suppression sans confirmation (lot 2).
- C4 · Supprimer = va à la Poubelle ; Retirer = enlève d'une croisière ou d'une liste, l'original reste ; Masquer = cache, « Réafficher » le ramène ; Supprimer définitivement = seulement dans la Poubelle. Plus de « Effacer » ni de « Vider » (lot 2).
- C5 · Après une suppression : « « Nom » est dans la Poubelle », avec Annuler pendant 8 s (lot 2).
- C6 · Le bouton Supprimer d'une fiche en bas, pleine largeur, juste au-dessus de Partager (lot 2).
- C7 · Le double toucher reste pour les actions qui ne détruisent rien (amarré, arrivée, recommencer).
- C8 · Supprimer plusieurs éléments : même geste, avec le nombre dans le texte (lot 2).

## D. Poubelle

- D1 · Tout ce qui se supprime va à la Poubelle 30 jours et se synchronise entre T, P et X. Seule exception : les cartes hors ligne téléchargées, supprimées directement après la confirmation C1 (lot 2).
- D2 · Photos et documents dans la Poubelle, avec leur vignette (lot 2).
- D3 · Aucune écriture de plus par élément au relais (quota de 1 000 par jour) (lot 2).
- D4 · Récupérer ramène aussi ce qui allait avec (lot 2).
- D5 · Chaque ligne : type, nom, origine, date et heure, jours restants ; les plus récents en haut (lot 2).
- D6 · Toucher une ligne propose « Récupérer » ; « Supprimer définitivement » suit C1 (lot 2).
- D7 · La Poubelle s'ouvre aussi depuis Données et depuis le message Annuler (lot 2).
- D8 · Filtre par type au-delà de 20 lignes (lot 2).
- D9 · « Rétablir » et « Réafficher » : même bouton, même place, même texte (lot 2).

## E. Navigation

- E1 · ◀ ramène à l'écran d'où l'on vient, à la même section, au même endroit, avec les mêmes volets ouverts (lot 3).
- E2 · « ◀ » suivi du nom de l'écran précédent ; plus de « Retour », « Revenir » ni « Fermer » (lot 3).
- E3 · Le chemin survit à un rechargement et à la mise en veille ; après un rechargement, l'appli rouvre la carte si une trace s'enregistre, sinon le dernier écran (lot 3).
- E4 · Le retour d'Android et le geste de l'iPad font comme ◀ (lot 3).
- E5 · Le bouton de droite remonte d'un coup au menu de l'onglet, même icône partout (lot 3).
- E6 · Le ✕ du titre quitte un mode et ramène là où on était avant (lot 3).
- E7 · Tout s'enregistre au fil de la saisie ; le ✔ vert ferme la modification (lot 3).
- E8 · Le chemin affiché sous la barre, chaque étape touchable (lot 3).

## F. Autres règles

- F1 · Ce guide et le test garde-fou (en place).
- F2 · Zones de toucher d'au moins 48 px (lot 4).
- F3 · Dates et heures au format jj.mm.aa · hh:mm, par les fonctions communes (lot 4).
- F4 · Appui long : sur une ligne de liste, renommer ; il ne supprime jamais seul (lot 2).
- F5 · Messages courts : le nom, puis ce qui s'est passé ; jamais sur les boutons du bas (lot 5).
- F6 · Les mots du lexique ci-dessous (lot 4).
- F7 · Tous les textes passent par la traduction (lot 5).
- F8 · Champs de saisie pareils partout : libellé au-dessus, unité à droite, virgule décimale (lot 5).
- F9 à F14 · Listes vides, loupe dans les longues listes, sélection multiple, ordre des gestes dans les aides, noms lus pour les boutons à icône, vibration (lot 5).

## G. Appui long des boutons principaux

- G1 · Tout bouton principal qui a un appui long montre en petit, dans un coin, le logo de ce que fait l'appui long, de jour comme de nuit (`LongPressMark`). Bouton Bateau : petite aiguille rouge du Nord en haut à droite (en place).
- G2 · Tout bouton principal dont l'appui long ouvre une liste (Marques, Traces…) porte le petit logo de liste (`ListSign`) en bas à droite, où qu'il soit : colonne de gauche, rangée du haut ou du bas (lot 4).
- G3 à G6 et les logos des autres boutons : à décider.

## Lexique

| Mot          | Sens                                                            |
| ------------ | --------------------------------------------------------------- |
| Données      | le menu des fiches ; « data » n'est que le dessin de son bouton |
| Paramétrages | les réglages de l'appli (jamais « Paramètres »)                 |
| Croisière    | en mer, plusieurs jours                                         |
| Sortie       | sur un lac                                                      |
| Navigation   | un trajet enregistré, avec sa trace et son journal              |
| Trace        | les points GPS d'une navigation                                 |
| Route        | un trajet dessiné à l'avance                                    |
| Routage      | une route calculée avec la météo                                |
| Supprimer    | envoyer à la Poubelle, récupérable 30 jours                     |
| Retirer      | enlever d'une croisière ou d'une liste, l'original reste        |
| Masquer      | cacher, « Réafficher » le ramène                                |
