/*
 * The general rule of locating (Corban, 13/12/2026): a structure is placed
 * from the place of observation first, then triangulated by two known
 * places: « Anticyclone 1029 hPa à 2 100 km à l’OSO de ta position (Binic,
 * 48°36,0' N 002°49,2' W), triangulé à 700 km à l’ouest de Lisbonne et à
 * 800 km à l’ouest de Porto ». The position is the boat's own (« ta
 * position ») or the place consulted; it says the known place within 5 km
 * and its coordinates, else the coordinates alone. Same words as the
 * analysis (`position`, `reperer` of analyse/bin/geo.py).
 */

/**
 * « 48°39,1' », degrees on `width` digits, minutes to a tenth.
 * @param value - Degrees.
 * @param width - Digits of the degrees.
 * @returns The words.
 */
function one(value: number, width: number): string {
  const absolute = Math.abs(value);
  let degrees = Math.floor(absolute);
  let minutes = Math.round((absolute - degrees) * 600) / 10;
  if (minutes >= 60) {
    degrees += 1;
    minutes = 0;
  }
  const text = minutes.toFixed(1).padStart(4, '0').replace('.', ',');
  return `${String(degrees).padStart(width, '0')}°${text}'`;
}

/**
 * « 48°39,1' N 002°49,8' W », like the analysis.
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @returns The coordinates.
 */
export function gpsWords(lat: number, lon: number): string {
  return `${one(lat, 2)} ${lat >= 0 ? 'N' : 'S'} ${one(lon, 3)} ${lon >= 0 ? 'E' : 'W'}`;
}

/** Where the observation is made. */
export interface PositionSource {
  lat: number;
  lon: number;
  /** The boat's own position (GPS): « ta position ». */
  mine: boolean;
  /** The known place within 5 km, or the place of the zone, or null. */
  near: string | null;
}

/**
 * « ta position (Binic, 48°36,0' N 002°49,2' W) », « ta position (48°…) »,
 * « Saint-Quay (48°39,1' N 002°49,8' W) », or the coordinates alone.
 * @param source - The position.
 * @returns The words.
 */
export function positionWords(source: PositionSource): string {
  const gps = gpsWords(source.lat, source.lon);
  if (source.mine) {
    return `ta position (${source.near ? `${source.near}, ` : ''}${gps})`;
  }
  return source.near ? `${source.near} (${gps})` : gps;
}

/**
 * « de ta position (…) », « du Lavandou (…) », « d’Erquy (…) ».
 * @param words - The position, as {@link positionWords} gives it.
 * @returns With its « de ».
 */
export function ofPosition(words: string): string {
  if (words.startsWith('ta position') || /^\d/u.test(words)) {
    return `de ${/^\d/u.test(words) ? 'la position ' : ''}${words}`;
  }
  if (words.startsWith('Le ')) return `du ${words.slice(3)}`;
  if (words.startsWith('Les ')) return `des ${words.slice(4)}`;
  return /^[aeiouyéèêîôâAEIOUYÉÈÊÎÔÂ]/u.test(words)
    ? `d’${words}`
    : `de ${words}`;
}

/**
 * The landmarks of a structure after its position: « triangulé à … et à
 * … » with two, « situé à … » with one, « au-dessus de Tolède » as it is.
 * An analysis of before 13/12 writes « …, soit 800 km … » for the second.
 * @param lieu - Its place, as the analysis writes it.
 * @param feminine - A low, a cold drop: « triangulée ».
 * @returns The words.
 */
export function landmark(lieu: string, feminine: boolean): string {
  const text = lieu.replace(', soit ', ' et à ');
  if (!text.startsWith('à ')) return text;
  const e = feminine ? 'e' : '';
  return text.includes(' et à ')
    ? `triangulé${e} ${text}`
    : `situé${e} ${text}`;
}

/** The 16 directions « au nord », « à l’ouest-nord-ouest »… */
const TOWARD = [
  'au nord',
  'au nord-nord-est',
  'au nord-est',
  'à l’est-nord-est',
  'à l’est',
  'à l’est-sud-est',
  'au sud-est',
  'au sud-sud-est',
  'au sud',
  'au sud-sud-ouest',
  'au sud-ouest',
  'à l’ouest-sud-ouest',
  'à l’ouest',
  'à l’ouest-nord-ouest',
  'au nord-ouest',
  'au nord-nord-ouest',
] as const;

/**
 * « au nord-nord-ouest »: one of the sixteen directions, like the analysis
 * (`dir16` of analyse/bin/geo.py).
 * @param degrees - The bearing, degrees.
 * @returns The words.
 */
export function towardWords(degrees: number): string {
  return TOWARD[Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16] ?? '';
}

/**
 * A distance rounded as the analysis rounds it (`arrondi` of
 * analyse/bin/geo.py, Corban 20/12/2026): to 10 km under 250 km, to 50 km
 * under 1 000 km, to 100 km beyond, so that the two landmarks of a
 * triangulation meet.
 * @param km - The distance, km.
 * @returns The rounded distance, km.
 */
export function kmRounded(km: number): number {
  const step = km < 250 ? 10 : km < 1000 ? 50 : 100;
  return Math.round(km / step) * step;
}

/** The coordinates after a position: « (Morges, 46°30,6' N 006°29,9' E) ». */
const COORDINATES =
  / \((?:[^()]*, )?\d{2}°\d{2},\d['′’] [NS] \d{3}°\d{2},\d['′’] [EW]\)/gu;

/**
 * The position is said once (Corban, 20/12/2026; F25 of docs/STYLE.md):
 * the first line that names it keeps its coordinates, the next ones say
 * only « ta position » or the name of the place. The analysis writes them
 * in each of its sentences.
 * @param texts - The lines, in the order they are read.
 * @returns The lines, the coordinates said once.
 */
export function positionOnce(texts: readonly string[]): string[] {
  const said = new Set<string>();
  return texts.map((text) =>
    text.replaceAll(COORDINATES, (found) => {
      if (said.has(found)) return '';
      said.add(found);
      return found;
    }),
  );
}
