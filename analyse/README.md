# Analyse météo, de l'hémisphère au local

Fabriquée sans Claude par le workflow GitHub « Analyse météo » (`.github/workflows/analyse.yml`) :

- toutes les 30 minutes il regarde si ECMWF IFS ou DWD ICON-EU ont publié un nouveau run ; si oui, il refait l'analyse des zones automatiques (`auto=True` dans `zones.py` : Saint-Quay-Portrieux, Porquerolles et Rolle depuis le 2/12/2026) et la position du bateau que NAVIn suit ;
- le bouton « Run workflow » de GitHub, ou le bouton « Relancer pour ce lieu » de NavIn (Prévisions › Situation › Analyse complète), refont une zone d'essai ou l'analyse autour d'un point GPS ;
- chaque version complète (page, cartes en WebP) est gardée dans la branche `analyses`, publiée avec NAVIn sous `analyse/v/` ; le menu déroulant des versions lit `analyse/v/index.json`.

Les scripts de `bin/` font les cartes et les chiffres, `texte.py` écrit le texte avec des règles fixes (aucune IA, aucune donnée inventée ; ce qui manque est dit avec un lien). Les courants Copernicus Marine demandent les secrets `COPERNICUSMARINE_SERVICE_USERNAME` et `COPERNICUSMARINE_SERVICE_PASSWORD` du dépôt.

Essai en local :

```sh
pip install -r analyse/requirements.txt
python3 -I analyse/run.py --store /tmp/store --zone saint-quay
python3 -I analyse/run.py --store /tmp/store --lat 48.7167 --lon -2.75
```

- `pluie.py` : pluie prévue heure par heure (ICON-EU, 48 h) pour la carte LiveMétéo, dans `pluie/`, publiée sous `analyse/v/pluie/`.
- `icon.py` : ICON-EU à l'adresse du DWD en vigueur depuis le 7/12/2026 (`/weather/nwp/v1/m/icon-eu/…`, grille native), remis sur l'ancienne grille régulière de 0,0625° pour `pluie.py`, `runs.py` et `bin/local.py`.
- `bin/dwd_geo.py` : géoréférencement des cartes DWD prévues avec fronts (ICON « tkb », +36 à +108 h) pour la visionneuse de NavIn (règle H2, 11/12/2026). Projection stéréographique polaire nord ajustée sur le trait de côte ; chaque carte est revérifiée (écart médian entre le trait de côte projeté et le bord des terres grises) et n'entre dans `cartes.json` (`layer` du jour, échelle Europe) qu'à 3 px près. À l'échelle Hémisphère, `layer` est la carte des courants-jets du même instant (`jet_nh.py`).
- `bin/vents.py` : plans et coupes des vents régionaux de la zone (recadrage des bulletins, lot 4, règles H4 et Q9) : bise, joran, vaudaire et fœhn autour des lacs suisses ; mistral, tramontane et vent d'est en Provence et dans le golfe du Lion. Chaque vent a sa règle sur les champs IFS (écart de pression entre deux lieux et vent du modèle à un niveau, dans un secteur), réglée sur trois mois d'archives (septembre à décembre 2026) ; pour chaque jour de J à J+4 où elle est atteinte, l'échéance la plus forte donne un plan géoréférencé (source A, dépression D, couloir, axe de la coupe) et une coupe de la source de l'air à la sortie du couloir, avec et sans annotations, et leurs phrases à mots fixes, listés dans `cartes.json` (`winds`, `plans`) pour l'écran « Plan et coupe » de NavIn. Essai : `ZONE='{"court":"Rolle","lat":46.46,"lon":6.338}' RUN=2026110100 NOW=2026110100 python3 -I analyse/bin/vents.py`.
