/** A site of the internet NavIn links to. */
export interface SiteDef {
  /** Key of the site, for the changes kept. */
  id: string;
  /** Text of its button, by default. */
  label: string;
  /** Its address, by default. */
  url: string;
  /** Where its button stands in NavIn. */
  where: string;
}

/**
 * Every site NavIn links to, the one place their buttons and addresses are
 * listed (data › Sites internet changes them).
 */
export const SITES: readonly SiteDef[] = [
  {
    id: 'wx-meteoswiss',
    label: 'Alertes MeteoSwiss',
    url: 'https://www.meteoswiss.admin.ch/weather/hazards/hazard-map.html',
    where: 'Météo › Prévisions › Avis (lac)',
  },
  {
    id: 'wx-meteoswiss-mesures',
    label: 'Vent mesuré aux stations MétéoSuisse',
    url: 'https://www.meteoswiss.admin.ch/weather/measurement-values-and-satellite-images/measurement-values-at-meteorological-stations.html',
    where: 'Météo › Prévisions › Sources (lac)',
  },
  {
    id: 'wx-vigilance',
    label: 'Vigilance Météo-France (orages, vagues, pluie-inondation)',
    url: 'https://vigilance.meteofrance.fr/fr',
    where: 'Météo › Prévisions › Avis (en mer)',
  },
  {
    id: 'wx-windfinder',
    label: 'Windfinder (vent prévu et mesuré)',
    url: 'https://www.windfinder.com/',
    where: 'Météo › Prévisions › Sources (lac)',
  },
  {
    id: 'wx-meteoconsult',
    label: 'METEO CONSULT Marine (cartes et bulletins)',
    url: 'https://www.meteoconsult-marine.com/',
    where: 'Météo › Prévisions › Sources (en mer)',
  },
  {
    id: 'wx-mf-marine',
    label: 'Bulletins Météo Spéciaux (BMS)',
    url: 'https://meteofrance.com/meteo-marine',
    where: 'Météo › Prévisions › Sources (en mer)',
  },
  {
    id: 'wx-bms-manche',
    label: 'BMS en cours, côte Cap de la Hague – Penmarc’h',
    url: 'https://meteofrance.com/meteo-marine/cap-de-la-hague-penmarc-h/BMSCOTE-01-03',
    where: 'Météo › Prévisions › Avis (Manche et Atlantique)',
  },
  {
    id: 'wx-bms-somme-hague',
    label: 'BMS en cours, côte Baie de Somme – Cap de la Hague',
    url: 'https://meteofrance.com/meteo-marine/baie-de-somme-cap-de-la-hague/BMSCOTE-01-02',
    where: 'Météo › Prévisions › Avis (de Cherbourg à la baie de Somme)',
  },
  {
    id: 'wx-jersey-met',
    label:
      'Jersey Met : prévision marine des îles Anglo-Normandes (en anglais)',
    url: 'https://www.gov.je/weather/shipping/',
    where:
      'Météo › Prévisions › Avis (de Bréhat au cap de la Hague, îles comprises)',
  },
  {
    id: 'wx-metoffice-shipping',
    label:
      'Met Office : shipping forecast et avis de coup de vent (en anglais)',
    url: 'https://weather.metoffice.gov.uk/specialist-forecasts/coast-and-sea/shipping-forecast',
    where:
      'Météo › Prévisions › Avis (de Bréhat au cap de la Hague, îles comprises)',
  },
  {
    id: 'wx-bms-provence',
    label: 'BMS en cours, côte Port-Camargue – Saint-Raphaël',
    url: 'https://meteofrance.com/meteo-marine/port-camargue-saint-raphael/BMSCOTE-02-02',
    where: 'Météo › Prévisions › Avis (Méditerranée)',
  },
  {
    id: 'wx-shom-marees',
    label: 'Marées du SHOM (heures, hauteurs, coefficients)',
    url: 'https://maree.shom.fr/',
    where: 'Météo › Prévisions › Sources (Manche et Atlantique)',
  },
  {
    id: 'blitzortung',
    label: 'Carte Blitzortung (à regarder)',
    url: 'https://map.blitzortung.org/',
    where: 'Météo › Alerte orage',
  },
  {
    id: 'map-arcgis-leman',
    label: 'Carte ArcGIS du Léman',
    url: 'https://www.arcgis.com/apps/instant/sidebar/index.html?appid=37cabc11c62a446faa17e32a035850c0&locale=fr&center=6.5218;46.366&level=10',
    where: 'Données › Cartes',
  },
  {
    id: 'docs-arcgis-leman',
    label: 'Carte interactive du Léman (ArcGIS)',
    url: 'https://www.arcgis.com/apps/instant/sidebar/index.html?appid=37cabc11c62a446faa17e32a035850c0&locale=fr&center=6.5218;46.366&level=10',
    where: 'Données › Règles du Léman et documents obligatoires à bord',
  },
  {
    id: 'moncvnautique',
    label: 'Mon CV Nautique (expérience en mer)',
    url: 'https://moncvnautique.com/',
    where: 'Données › Sites internet',
  },
];

/**
 * A site of the list.
 * @param id - Its key.
 * @returns The site, or undefined.
 */
export function siteDef(id: string): SiteDef | undefined {
  return SITES.find((site) => site.id === id);
}
