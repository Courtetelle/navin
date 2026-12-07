# Guide de style de NavIn

Une seule façon de faire chaque chose, avec le même aspect et les mêmes mots sur tous les écrans, sur T, P et X, de jour comme de nuit. Ce guide reprend les règles choisies par Corban le 2/12/2026 dans le document [Harmonisation de NavIn](https://claude.ai/artifact/UtMMY8S7UWsNWoZh3sA6Uz). Les écrans y passent lot par lot ; le test `src/styles/__tests__/harmony.test.ts` empêche les écarts de revenir.

État de chaque règle : **en place**, **lot n** (prévue dans ce lot) ou **à décider** (Corban n'a pas encore tranché).

## Contrôle à chaque nouvelle fonction

Consigne permanente de Corban (2/12/2026) : chaque nouvelle fonction, chaque PR, passe ce contrôle avant d'être proposée, pour garder la cohérence d'ensemble et une appli simple à utiliser.

1. Relire ce guide et vérifier les écrans touchés : concision (rien en double), textes (A), boutons et menus (B), suppression (C), Poubelle (D), navigation (E, dont le titre identique au bouton, E9), appui long et petits logos (F15, G), mots du lexique.
2. Si la fonction a besoin d'une façon de faire que ce guide ne couvre pas, ajouter la règle ici, dans la même PR, et la signaler à Corban.
3. Aucune exception à une règle sans l'accord de Corban, demandé avant la PR : il veut les réduire au strict minimum (consigne du 2/12/2026, 23 h). Une exception acceptée est écrite dans la règle, avec sa date.
4. Lancer `npx vitest run src/styles` : aucun compte du garde-fou ne doit augmenter ; s'il baisse, baisser son plafond.
5. Dire dans la description de la PR ce que le contrôle a vérifié, les règles ajoutées et les exceptions accordées.

## Règles déjà acquises

- Partager est toujours le dernier élément de la page ou de la carte, sous Supprimer, sans exception : pendant un SOS, « 📤 Partager » (le journal SOS, actions, heures et positions) vient sous « Fin de procédure SOS », et reste une heure après la fin (Corban, 2/12/2026, 23 h 03).
- Horloge en UTC (rouge) : toutes les heures passent en UTC et en rouge, par `src/lib/format.ts`.
- Toute alerte qui s'allume ou s'éteint utilise `AlertSwitch`.
- Au retour d'une tuile, la liste revient à la même position.
- Passage d'un menu à l'autre par la grande flèche bleue (`ExitIcon`) ; fermeture d'un mode par le ✕ de la barre du titre.
- Jour et nuit au choix manuel ; la nuit reste entièrement rouge.

## Concision : rien en double

Règle d'architecture de Corban (3/12/2026, 17 h 30) : une appli simple n'offre qu'un moyen pour chaque chose.

- Un bouton, un geste, un menu ou un écran n'est ajouté que si rien d'autre ne fait déjà la même chose au même endroit.
- 👁 (Visualiser) n'apparaît dans le menu d'une ligne glissée que si rien d'autre ne montre son contenu. Une ligne qu'un toucher ouvre déjà (marques, traces, croisières), ou qui a déjà son bouton 🗺 ou « Ouvrir », n'a pas de 👁. Le garde-fou compte ces 👁 (plafond 0).
- Le premier bouton du menu glissé reste quand il fait autre chose que montrer : 🎯 Go to, 🗺 Sur la carte, ✏️ Modifier, ⭐ Dans la croisière en cours.

## A. Textes

- A1 · Six tailles seulement : `--fs-title` (26 px), `--fs-section` (22), `--fs-sub` (18), `--fs-text` (16), `--fs-small` (14), `--fs-digits` (34) ; aucune taille écrite en dur sur les écrans (en place, 4/12). Les dessins gardent les leurs (voir « Dessins » plus bas).
- A2 · Un seul style de titre de section (h2, `.sub-h`, titre d'un volet : `--fs-section`, gras, couleur du texte) et un seul de sous-titre (h3 : `--fs-sub`, gras, gris) ; les étiquettes de champ restent à part (en place, 4/12).
- A3 · Un écran porte le même nom partout. « data » n'est que le dessin du bouton ; partout ailleurs, « Données » : titres, retour, aides, bulles, Poubelle (« Données › Bateaux »), journal SOS (en place, 4/12).
- A4 · Trois graisses : `--fw-normal` (600, celle du texte), `--fw-bold` (700), `--fw-heavy` (900, chiffres de bord seulement) (en place, 4/12).
- A5 · Les aides sous le titre, pastille ⓘ pour les longues, même taille et même couleur : `PageTitle` les place, ses `helps` ; une aide de section suit le titre de sa section (en place, 4/12 ; taille et couleur avec A1).
- A6 · Taille du texte réglable dans Paramétrages › 🔠 Taille du texte (A− / A+ : 85, 100, 115 ou 130 %), propre à l'appareil, sans texte qui déborde (en place, 4/12 : les tailles de A1 suivent `--fs-scale`, sauf les chiffres de bord `--fs-digits` et les dessins ; `src/shell/textScale.ts` ; le smoke test monte à 130 % et vérifie que rien ne déborde sur Paramétrages et Données).

## B. Boutons et menus

- B1 · Une seule forme d'entrée de menu : icône, titre, ligne grise, › à droite (`MenuEntry`), dans Données, Météo, Paramétrages et la croisière (tuiles, journaux, contrats) ; une colonne sur le téléphone, deux sur X (en place, 4/12). Un document qu'un toucher ouvre (PDF, photo) a la même forme : 📄 ou 🖼, son titre, la ligne grise avec le nom du fichier et la date, › à droite, pour qu'on voie du premier coup d'œil qu'il s'ouvre (Corban, 6/12 : documents de la croisière ; en place, 6/12).
- B2 · Cinq sortes de boutons : principal (bleu), normal (gris), ajout ＋ (bleu plein, mis tout seul sur tout bouton qui commence par ＋), danger (rouge), choix ou onglet allumé (en place, 4/12).
- B3 · Plus de couleur ni d'arrondi écrits en dur : tout passe par les variables du thème, pour que la nuit reste rouge. Arrondis : `--r-small` (6 px), `--r-btn` (14), `--r-card` (18), `--r-round` (pastilles et ronds). Couleurs : celles du thème par leurs variables (`--primary`, `--danger`, `--fg`…), le blanc des textes sur fond de couleur par `--primary-fg` (en place, 4/12 ; le garde-fou compte les couleurs écrites, qui ne peuvent que baisser).
- B4 · Deux tailles : grande (`btn big`) pour la page, normale (`btn`) pour une ligne ; plus de troisième taille (en place, 4/12).
- B5 · Un seul signe pour modifier, le crayon ✎ (pas ✏️, qui ne passe pas au rouge la nuit), et la coche ✔ pour terminer : un formulaire de création finit par « ✔ Terminé » (en place, 4/12 ; ✏️ reste le logo du menu Routes).
- B6 · « ＋ Nouveau … » crée, « ＋ Ajouter … » met un élément existant ou tout juste écrit dans une liste (« ＋ Ajouter ce point ») ; plus de « Créer » (en place, 4/12).
- B7 · Le bouton ＋ en tête de liste, sous le titre de la page ou de sa section ; un formulaire « ＋ Nouveau … » (section, étape, point, tâche, libellé) aussi (en place, 4/12).
- B8 · Un seul bouton de tri, à droite du titre (`PageTitle sort`), pour toute liste ou tout menu de plus de 8 lignes : A→Z, l'usage, les plus récentes d'abord ou le GPS selon la liste ; pour les personnes, A→Z par prénom, par nom, puis les plus souvent à bord, le même ordre dans toutes les listes de personnes (en place, 4/12 : ajouté aux croisières, sorties, traces, routes et à l'équipage de la sortie).
- B9 · Icône en tête de toutes les entrées de menu (un bouton qui ouvre un écran ou un panneau) ; sur les boutons d'action (enregistrer, copier, tester, arrêter, importer, télécharger…), seulement 🗑, 📤, ＋, et le crayon ✎ et la coche ✔ de B5 ; ↺ et ↩ partent aussi (Réafficher, Version d'origine, Récupérer : Corban, 4/12). Les boutons d'état ou de choix (qui s'allument : moteur, voiles, baignade, croisière active) et les boutons sans texte (▲ ▼, ◀ ▶, ✕) gardent leur signe (en place, 4/12).
- H1 · Téléphone : tous les menus en haut, en défilement horizontal comme la colonne verticale de X ; la languette latérale droite disparaît (en place, 3/12 : Routes, Données et Paramétrages dans la rangée du haut, en troisième paquet de cinq ; les deux premiers paquets de T ne changent pas et SOS reste à un glissement ; Routes déroule Nouvelle route et Routage météo sous lui, comme sur X sa liste s'ouvre depuis Routage météo par la flèche bleue ; couché, le téléphone les a dans sa colonne comme X ; plus aucune languette).
- H5 · Retour : un seul bouton, en haut à gauche, l'icône bleue de retour (`ExitIcon` back, la boîte et la flèche qui rentre) suivie du nom de l'écran où il ramène, sans ◀, sans « Retour » ni « Revenir », ni gris ni rouge ; un nom trop long finit par « … » (Corban, 2/12 et 3/12, 18 h 13) (en place, 3/12, avec le pas en arrière E1).
- H6 · La loupe des boutons latéraux reste ; les longues listes ont en plus leur propre loupe (F10, lot 5). La loupe ne montre que la lune le jour et que le soleil la nuit, en indice, en bas à droite comme tout appui long (G12) (en place, 4/12 : `MoonSign`, `SunSign`).

### Dessins

Choix de Corban (4/12/2026) : A1 et B3 s'appliquent aux textes, aux boutons et aux menus. Les dessins gardent leurs tailles et leurs couleurs : étiquettes des cartes et des balises LiveMétéo, chiffres et heures des graphiques météo, couleurs de l'échelle du vent, logos et mots des boutons de la rangée et des onglets (« data », « START »), signes dessinés. L'impression (PDF, livre de bord) a ses propres tailles.

## C. Supprimer

- C1 · Une seule façon : bouton 🗑 rouge, puis appui long pour confirmer (`HoldDeleteButton`), même texte, mêmes délais : le premier toucher le rend orange (« appui long pour confirmer · sinon rien dans 5 s »), 650 ms d'appui long font « ✓ Supprimé ». Petit bouton dans une ligne : 🗑 seul (`compact`), il devient orange et le message dit le reste. Le même geste sert à tout ce qui détruit ce qui est enregistré sans aller à la Poubelle : « Version d'origine », « Repartir de zéro », « Refaire la signature », « Annuler les échanges », qui finissent par « ✓ Fait » (en place, 3/12).
- C2 · Dans une liste, glisser vers la gauche ouvre le menu de la ligne, dans l'ordre : le bouton qui fait autre chose que le toucher (🎯, 🗺, ✏️…), 🗑, 📤 (Partager en dernier) ; son 🗑 suit C1 : un toucher donne le message, l'appui long supprime. 👁 seulement si rien d'autre ne montre la ligne (Concision, Corban 3/12, 17 h 30 : retiré des zones de cartes, des cartes hors ligne et des croisières) (en place, 3/12).
- C3 · Aucune suppression sans confirmation (en place, 3/12 : les ✕ des voiles et des points Météo passent par C1).
- C4 · Supprimer = va à la Poubelle ; Retirer = enlève d'une croisière ou d'une liste, l'original reste ; Masquer = cache, « Réafficher » le ramène ; Supprimer définitivement = seulement dans la Poubelle ; « Recommencer » = reprendre de zéro ce qu'on est en train de remplir (une saisie, une check-list, une signature qu'on trace). Plus de « Effacer » ni de « Vider » (en place, 3/12 ; le garde-fou les compte à zéro).
- C5 · Après une suppression faite au doigt : la bulle « « Nom » est dans la Poubelle », avec « Annuler » et « 🗑 Poubelle » pendant 8 s ; plusieurs à la fois : « 12 éléments sont dans la Poubelle ». Ce qu'un autre appareil supprime n'a pas de bulle (en place, 3/12).
- C6 · Le bouton « 🗑 Supprimer … » d'une fiche en bas, seul sur sa ligne, pleine largeur, juste au-dessus de Partager (en place, 3/12 : fiche, bateau, croisière, port, équipage, entrée du journal).
- C7 · Le double toucher (`ArmedButton`, « Toucher encore : … ») reste pour les actions qui ne détruisent rien : amarré, arrivée, recommencer une check-list ou une nouvelle entrée, vidange notée, personne récupérée (MOB). Le garde-fou en compte 8 au plus.
- C8 · Supprimer plusieurs éléments : même geste, avec le nombre dans le texte (« 🗑 Supprimer 12 alertes », « 🗑 Tout supprimer (5) ») (en place, 3/12).

## D. Poubelle

- D1 · Tout ce qui se supprime va à la Poubelle 30 jours : navigations, croisières, bateaux, fiches, équipages, marques, routes, routages, journaux SOS, alertes, ports, check-lists, contacts du répertoire, entrées du journal, projets, questions, documents, photos, documents obligatoires à bord. Ce qui se synchronise entre T, P et X y arrive aussi des autres appareils. Exceptions accordées par Corban : les cartes hors ligne téléchargées, supprimées directement après la confirmation C1 ; les lignes retirées en modifiant une fiche (ligne de check-list, étape MOB, voile, point Météo…), protégées par C1 mais hors Poubelle (3/12, 17 h 28) (en place, 3/12).
- D2 · Photos et documents dans la Poubelle, avec leur vignette (en place, 3/12).
- D3 · Aucune écriture de plus par élément au relais (quota de 1 000 par jour) : la Poubelle reste sur l'appareil, seule la récupération passe par la synchronisation habituelle (en place, 3/12).
- D4 · Récupérer ramène aussi ce qui allait avec : ses photos, ses documents, sa place dans la croisière ou la navigation ; si sa fiche, son bateau ou sa croisière n'est plus là, le message demande de la récupérer d'abord (en place, 3/12).
- D5 · Chaque ligne : type, nom, origine, date et heure, jours restants ; les plus récents en haut (en place, 3/12).
- D6 · Toucher une ligne propose « Récupérer » ; son 🗑 (ligne glissée, C2) la supprime définitivement, avec l'appui long de C1 ; en bas, « Tout récupérer » et « 🗑 Supprimer définitivement », avec le nombre (C8) (en place, 3/12).
- D7 · La Poubelle (Paramétrages › 🗑 Poubelle) s'ouvre aussi depuis la tuile « 🗑 Poubelle » de Données et depuis le bouton « 🗑 Poubelle » de la bulle C5 (en place, 3/12).
- D8 · Filtre par type au-delà de 20 lignes, avec le nombre de chaque type (en place, 3/12).
- D9 · Ce qui est masqué revient par un seul bouton, « Réafficher … », en bas de sa liste (alertes fixes, sites internet) ; plus de « Rétablir » (en place, 3/12 ; le garde-fou le compte à zéro).

## E. Navigation

- E1 · Le retour ramène à l'écran d'où l'on vient, à la même section, au même endroit, avec les mêmes volets ouverts (en place, 3/12 : un pas en arrière dans l'historique quand le bouton de la page mènerait ailleurs, la section et la position de la liste reviennent ; une page dont le retour reste sur elle, une étape ou une sous-page, garde le sien ; la carte n'est jamais une étape. Les volets ouverts reviennent aussi, 4/12 : chaque volet `<details>` d'un écran se rouvre ou se replie comme on l'a laissé, par écran et par titre, comme les volets repliables ; `src/components/shared/openPanels.ts` ; le smoke test le vérifie sur les règles de navigation).
- E2 · Le retour porte le nom de l'écran où il ramène (H5) ; plus de ◀, de « Retour », de « Revenir » ni de « Fermer » (en place, 3/12 : la barre du titre porte le nom de l'écran d'où l'on vient ; le ◀ des pages reste caché, la barre le remplace).
- E3 · Le chemin survit à un rechargement et à la mise en veille ; après un rechargement, l'appli rouvre la carte si une trace s'enregistre, sinon le dernier écran (en place, 3/12 : `src/shell/navPath.ts`, clé `ldb.navPath` propre à l'appareil, jamais synchronisée ; l'impression et l'écran sans navigation ne se rouvrent pas).
- E4 · Le retour d'Android et le geste de l'iPad font comme le bouton de retour (en place, 3/12 : `src/shell/systemBack.ts` ; hors de la carte, NavIn garde un pas dans l'historique du navigateur ; un menu sans barre du titre ramène à la carte ; sur la carte, le retour du système quitte NavIn comme avant).
- E5 · ~~À droite du titre, un bouton remonte d'un coup au menu de l'onglet~~ : abandonnée, le chemin E8 le fait déjà (Concision ; Corban, 3/12, 22 h 09 : « Le chemin seul »).
- E6 · Le ✕ du titre ne sert qu'à quitter un mode (route, compas, homme à la mer) et ramène là où on était avant ; jamais à sortir d'un menu (Corban, 3/12) (en place, 3/12 : le ✕ des listes Routes et Routages météo est enlevé, NavIn ramène à la carte (Corban, 3/12, 22 h 21) ; `PageTitle` n'a plus de ✕. Restent les ✕ des modes, celui qui efface une case et celui qui ferme la photo en grand).
- E7 · Tout s'enregistre au fil de la saisie ; le ✔ vert ferme la modification (vérifié, 3/12 : fiches des personnes, équipages, bateaux, dossier du bateau et chapitres des croisières).
- E8 · Le chemin affiché sous la barre, chaque étape touchable (en place, 3/12 : à partir de deux pas de profondeur, « Données › Croisières », sans la carte ni l'écran affiché, qui est le titre ; chaque étape touchée y ramène d'un coup ; zones de toucher de 48 px ; Corban, 3/12, 22 h 09).
- E9 · Le titre de l'écran ouvert est exactement le libellé du bouton qui l'ouvre, signe et mots : « 🛰 Toutes les traces » ouvre « 🛰 Toutes les traces », pas « Traces » ; « ⛵ Tous les routages », pas « Routages météo ». Rien n'y est ajouté (pas de nombre « · 3 » : la ligne grise du bouton le dit), et la suite d'un libellé de Paramétrages (« LiveMétéo · zones… ») passe en aide sous le titre. Le retour et le chemin reprennent ce nom (A3, E2) (Corban, 6/12 ; en place, 6/12 : le smoke test touche chaque entrée de Données, Météo, Paramétrages et d'une croisière, et compare le titre ouvert).

## F. Autres règles

- F1 · Ce guide et le test garde-fou (en place).
- F2 · Zones de toucher d'au moins 48 px (en place, 4/12 : rangée du haut de T et colonne du téléphone couché à 48 px de haut, bouton de tri, lignes des alertes fixes, flèches et boutons des éditeurs ; un petit signe comme ⓘ garde son aspect, un carré invisible de 48 px autour de lui prend le doigt ; le smoke test mesure chaque bouton de Météo, Données et Paramétrages).
- F3 · Dates et heures au format jj.mm.aa · hh:mm (« 05.12.26 · 14:00 »), par les fonctions communes de `src/lib/format.ts` : `fmtShortDate`, `fmtTime`, `fmtDateTime` ; plus de jour en toutes lettres, de « à 11h30 » ni d'année à quatre chiffres sur les écrans, les partages et les impressions (en place, 4/12). Les fichiers de données (tableur CSV, GPX, noms de fichiers) gardent leurs formats de machine. Prévisions météo et avertissements (Corban, 4/12) : le jour en mots et l'heure en hh:mm, « 14:00 » aujourd'hui, « dem. 14:00 », « sam. 14:00 » dans la semaine, au-delà « 12.12.26 · 14:00 » (`fmtWhen`, `fmtHourAt`, `fmtWeekday`) ; plus de « 14 h » pour une heure, « 2 h » reste une durée (en place, 4/12 : bulletins des zones, Go/no-go, routes, avis des lacs). Le garde-fou compte les dates écrites par le navigateur : il n'en reste qu'une, une heure calculée pour une station, jamais montrée.
- F4 · Appui long : sur une ligne de liste, renommer (traces, marques, routes, routages) ; il ne supprime jamais seul (en place, 3/12).
- F5 · Messages courts : le nom, puis ce qui s'est passé (« Trace supprimée », « Équipage 3 créé », « Croisière ouverte ») ; pas de signe devant (✓, ✔, ■, 📌, 🛰, ⚠…) ; jamais sur les boutons du bas (en place, 4/12 : la bulle se tient au-dessus des deux rangées du bas en vertical, entre les colonnes en paysage, depuis le 30/11 ; le smoke test vérifie qu'elle ne couvre aucun bouton de la carte ; le garde-fou refuse un signe devant le nom).
- F6 · Les mots du lexique ci-dessous (en place, 4/12 : « Paramètres » et « réglages » de NavIn deviennent « Paramétrages » ; ceux du téléphone sont « les réglages du téléphone » ; « Paramètres » ne reste que pour citer une autre appli ; le garde-fou le compte).
- F7 · Tous les textes passent par la traduction, y compris les confirmations (en place, 4/12 : `HoldDeleteButton`, `ArmedButton`, le menu glissé et « Partager » traduisent leurs textes, les nouvelles phrases ont leur anglais, italien et espagnol ; la traduction s'allume sur les écrans des fiches, avec le bouton de langue ; le garde-fou vérifie ces composants et leurs mots).
- F8 · Champs de saisie pareils partout : libellé au-dessus, unité à droite, virgule décimale, même hauteur (en place, 4/12 : `NumberField` et `WithUnit` ; cases des fiches, marges, Go/no-go, lecture combinée Beaufort, routage, polaire, CV, projets, check-lists ; plus de `type="number"`, qui refuse la virgule ; toutes les cases en `input.text` ; le garde-fou refuse une unité entre parenthèses dans un libellé de champ et une taille de texte en pixels).
- F9 · Une liste vide montre, à la place de ses lignes, une seule phrase « Aucun·e … pour l'instant. », toujours visible (`EmptyList`) ; le bouton ＋ de la liste reste au-dessus, à la même place qu'avec des lignes. Une liste qui se remplit ailleurs le dit après deux-points, sans ＋ en double (Concision) : « Aucune trace pour l'instant : START en enregistre une. », « Aucune marque pour l'instant : l'épingle de la carte en pose une. » (en place, 4/12 : fiches, équipages, journal, traces, marques, routes, routages, cartes, alertes, ports, croisières et sorties, bateaux, documents, journaux SOS, points d'une check-list, bases, Poubelle, répertoire, remarques ; « Importer une carte » passe au-dessus de sa liste ; le garde-fou refuse une liste vide écrite à la main).
- F10 · Une loupe en tête de chaque longue liste, dès 10 lignes : un champ « 🔍 Rechercher dans la liste » qui garde les lignes où l'on retrouve chaque mot tapé, sans majuscules ni accents (`ListSearch`) ; rien ne correspond : « Aucune … ne correspond à la recherche. » (F9). La loupe des boutons latéraux reste pour chercher dans toute l'appli (H6) (en place, 4/12 : fiches, marques, ports, répertoire, traces, routes, croisières et sorties ; le garde-fou vérifie ces listes).
- F11 · Sélection multiple : sous une liste de données, « ☑ Sélectionner » avant « 📤 Tout partager » ; une case à gauche de chaque ligne (toucher la ligne la coche), la case « Tout » en tête (les lignes montrées par la loupe) ; en bas de l'écran, la barre du menu glissé, dans l'ordre de C2 : « ☑ Sélectionner » allumé (le toucher termine), « 🗑 Supprimer (n) » (appui long, C1), « 📤 Partager (n) » en dernier. Quitter l'écran termine la sélection. Une ligne protégée reste (fiche dans un équipage, trace en cours) et le message le dit (en place, 6/12 : fiches, marques, traces, routes ; enregistrements d'une croisière, crayon ouvert, avec « Déplacer (n) » et « Retirer (n) » avant « 🗑 Supprimer (n) » ; `PickLine` pour la ligne, `MasterCheck` pour « Tout » ; le garde-fou vérifie ces listes).
- F12 · Les aides décrivent les gestes dans le même ordre : toucher, appui long, glisser (en place, 4/12 : éditeur de route et sites internet remis dans l'ordre ; « (appui long) » après un 🗑 est la confirmation de C1, pas un geste de la ligne ; le garde-fou lit chaque texte).
- F13 · Un nom lu à voix haute pour chaque bouton à icône seule (🗑, ✕, ▲, ▼) : `aria-label` (en place, 4/12 : ✕ de la photo, ■ du Go to, 🗺 des journées, −1 et +1 de l'équipage à bord ; le garde-fou refuse un bouton sans mot ni nom).
- F14 · La même petite vibration sur chaque bouton, plus marquée pour une suppression confirmée (en place, 4/12 : `buzz` sur tout bouton touché, par `src/shell/pressFeedback.ts` ; `buzzDeleted`, trois battements, quand l'appui long de C1 supprime).
- F15 · Appui long sur une donnée lue (n° de carte d'identité, téléphone, valeur d'une fiche, d'un bateau ou d'un chapitre de croisière) : le menu Copier du téléphone ou de la tablette (iOS, iPadOS, Android), rien de NavIn par-dessus. Pour modifier, le crayon ✎ (B5) ; le cadenas des données protégées et son appui long ne servent qu'en modification. Le toucher d'un téléphone ou d'un courriel appelle ou écrit, comme avant (Corban, 6/12 ; en place, 6/12 : `.fiche-reading` et `.voy-lines`, le garde-fou vérifie la règle du style).
- F16 · Numérotation qui relie chaque élément à sa croisière ou sa sortie (Corban, 6/12) : la croisière a son code, « C » puis l'année et son rang dans l'année (« C27-01 ») ; une sortie lacustre « S26-14 » ; ce qui est fait hors croisière ou sortie « H26 », jusqu'à son ajout à une croisière par 🛰 Enregistrements. Chaque élément porte ce code, sa lettre et son rang dans la croisière : trace « C27-01 T3 », route « C27-01 R2 », routage « C27-01 R2.1 » (le premier routage de la route 2), marque « C27-01 M05 ». Le code s'écrit en entier partout (listes, carte, partages, GPX : A3) et le nom libre le suit (« C27-01 R2 · Portrieux → Bréhat ») ; un rang n'est jamais réutilisé. Le code est donné tout seul (aucune saisie) : changer un nom ne change que le nom libre, le code reste en tête ; un élément déplacé dans une autre croisière y prend le rang suivant ; les numéros automatiques d'avant (« 13 Nouvelle croisière 2026 », « 26·03_Sortie », « Route 3 », « M007 ») cèdent la place au code. Contrôle : `src/model/__tests__/numbering.test.ts`.
- F17 · Bulletins météo (recadrage, Corban 3/12 et 6/12) : un seul bulletin par zone, en quatre blocs fixes, dans cet ordre : Avis, Prévision, Situation, Sources. En tête du bloc Avis, ce qui est officiel : les feux d'avis MétéoSuisse lus sur les lacs, le bouton du BMS en cours et celui de la vigilance en mer, la carte des dangers MétéoSuisse sur les lacs (B6, E3) ; « Aucun avis » s'écrit en vert. Les avis de NavIn portent le feu de leur gravité, 🟡 à surveiller, 🟠 prudence, 🔴 no-go, trois au plus ; les feux des jours suivent ceux du GoNoGo (🟢 🟠 🔴). Leurs couleurs passent par le thème (`--lt-go`, `--lt-prudence`, `--lt-nogo`, `--lt-attention` ; la nuit, trois rouges). La prévision se lit en Texte ou en Frise, deux boutons de choix (B2), le choix gardé sur l'appareil ; pas de glissement en plus (Concision). Chaque période est un volet `<details>` qui déroule ses pas de 2 h (E1). La frise défile dans sa boîte, jamais la page ; le nom et l'unité de chaque ligne restent à gauche ; sur le téléphone elle arrive par la droite Chaque plan d'eau a son profil (`src/model/bulletinProfiles.ts`) : ses rubriques, ses mots et ses liens ; le Léman n'emploie aucun mot de la mer et a sa rubrique Rafales (lot 2, 7/12) (en place, 7/12 : `src/model/bulletin.ts`, `src/pages/weather/Bulletin.tsx` ; le smoke test vérifie l'ordre des blocs, les périodes, la frise et la largeur de la page).

## G. Appui long des boutons principaux

- G1 · Tout bouton principal qui a un appui long montre en indice (en bas à droite) un petit logo de ce que fera l'appui long, de jour comme de nuit (`LongPressMark`) ; il était en haut à droite jusqu'au 2/12, 23 h 10 (Corban : les deux coins de droite inversés, voir G12). Bouton Bateau : aiguille rouge du Nord ; cap en haut, la flèche bleue penchée du départ (en place).
- G2 · Tout bouton principal dont l'appui long ouvre une liste (Marques, Traces…) porte le petit logo de liste (`ListSign`) en indice, en bas à droite, où qu'il soit : colonne de gauche, rangée du haut ou du bas (en place sur l'épingle et START).
- G7 · Un bouton qui déroule d'autres boutons d'un simple toucher porte en exposant (en haut à droite) une petite flèche tournée vers l'endroit où ils apparaissent : vers la droite sur X couché, vers le bas sur T et sur X en vertical. Sur T, les coins restent les mêmes ; seule la flèche est tournée vers le bas (Corban, 2/12, 23 h 36) (en place, 4/12 : Bateau pour le zoom ＋ et −, Routes dans la rangée, START quand la sortie du jour a déjà une trace (« Prolonger » et « Nouvelle trace »), NavIn sur le téléphone couché ; plus de languettes depuis H1 ; `UnrollSign`, le garde-fou réserve ce coin à cette flèche).
- G8 · Une étiquette de la carte qui a un appui long porte elle aussi le petit logo en bas à droite, et le même geste est offert par un bouton de la boîte qui s'ouvre au toucher de l'étiquette. Étiquette du compas : ligne brisée pour mesurer en plusieurs segments (en place, 2/12).
- G9 · Un bouton à deux modes les enchaîne par appuis courts successifs. Compas : un toucher pose le compas, le deuxième passe en plusieurs segments, le troisième le retire ; logo ligne brisée en exposant en haut à gauche pour le deuxième toucher. Son appui long inverse le sens de la mesure, en un ou plusieurs segments (ordre des points et caps retournés), avec le logo de deux flèches circulaires en indice, en bas à droite, comme tout appui long (Corban, 2/12, 22 h 05, 22 h 09, 22 h 59 et 23 h 10) (en place).
- G10 · Pendant une saisie de points sur la carte, rien de grand ne couvre la carte : chaque élément porte une petite étiquette qui laisse passer le doigt, et le détail attend dans une barre fine en bas, dépliée d'un toucher, au-dessus des instruments ; Partager en dernier (compas en plusieurs segments, en place, 2/12).
- G11 · Quand un bouton a un mode lancé par un deuxième toucher (son petit logo en haut à gauche), ce petit logo clignote tant que le mode est actif, et s'arrête quand il prend fin (Corban, 2/12, 22 h 20). Compas : la ligne brisée clignote pendant la mesure en plusieurs segments (en place, 4/12 : le compas est aujourd'hui le seul bouton à deux modes ; le garde-fou exige `blink` sur tout logo en haut à gauche, pour que les suivants clignotent aussi).
- G12 · Les quatre coins d'un bouton principal (Corban, 2/12, 22 h 55 ; coins de droite inversés à 23 h 10) : chaque coin a un seul rôle, partout dans l'appli, sans exception (22 h 59).

  | Coin                            | Rôle du petit logo                                                                                                                                                        | Règles         |
  | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
  | Exposant droit (haut à droite)  | des boutons se déroulent d'un toucher : petite flèche vers l'endroit où ils apparaissent (vers la droite sur X couché, vers le bas sur T et X debout ; même coin partout) | G7             |
  | Exposant gauche (haut à gauche) | le mode lancé par un deuxième toucher ; il clignote tant que ce mode est actif                                                                                            | G9, G11        |
  | Indice droit (bas à droite)     | ce que fait l'appui long ; logo de liste quand l'appui long ouvre une liste                                                                                               | G1, G2, G8, G9 |
  | Indice gauche (bas à gauche)    | libre : ne s'emploie pas sans l'accord de Corban                                                                                                                          | —              |

  Le petit téléphone (ou la petite VHF) du bouton VHF, ce que fait son appui long, est passé en bas à droite le 4/12.

  Pour les quatre : un seul logo par coin ; un coin sans geste reste vide ; le logo garde sa couleur, passe en blanc sur un bouton allumé de jour et en rouge la nuit ; jamais de texte ; il laisse passer le doigt (le geste est celui du bouton entier).

- En résumé : exposant droit = des boutons se déroulent, exposant gauche = deuxième toucher (clignote quand il est actif), indice droit = appui long, indice gauche = libre.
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
| Recommencer  | reprendre de zéro ce qu'on est en train de remplir              |
| Récupérer    | ramener de la Poubelle à sa liste                               |
| Réafficher   | faire revenir ce qui a été masqué                               |
