# Essai cartes marines (30/11/2026)

Essai avant achat demandé par Corban : une carte vectorielle S-57 (ici une cellule NOAA du
domaine public, car le SHOM ne donne pas d'échantillon) est lue dans le navigateur et dessinée
sur Leaflet, la bibliothèque de carte de NavIn, avec le lecteur libre `@s57-parser` (licence MIT).

Le workflow `.github/workflows/essai-cartes.yml` télécharge les cellules, lance `lire.mjs`
(toutes les cellules, temps de lecture) puis `photos.mjs` (captures et temps dans Chrome,
dont un processeur ralenti ×4 en format iPhone) et range les résultats dans `resultats/`.

Aucune carte SHOM achetée ne doit être déposée ici : le dépôt est public.
