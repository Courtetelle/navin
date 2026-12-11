/**
 * The land farther than 1 km from the sea or a lake of 2 km² or more, on a
 * grid of 0.005° over Europe (built from OpenStreetMap, see
 * `scripts/shore/build_shore.py`). A wind station there says little of the
 * wind on the water.
 */
interface ShoreGrid {
  perDeg: number;
  lon0: number;
  lat0: number;
  tilesLon: number;
  tilesLat: number;
  /** Per tile: 0 all kept, 1 all far land, 2 mixed. */
  kinds: Uint8Array;
  /** Start of the runs of each mixed tile, by tile index. */
  runsAt: Map<number, number>;
  bytes: Uint8Array;
}

const MAGIC = 'NVSH';
const HEAD = 14;

/**
 * Read the grid file.
 * @param bytes - The file, unpacked.
 * @returns The grid, or `null` when the file is not one.
 */
export function parseShoreGrid(bytes: Uint8Array): ShoreGrid | null {
  if (bytes.length < HEAD) return null;
  if (String.fromCodePoint(...bytes.subarray(0, 4)) !== MAGIC) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint8(4) !== 1) return null;
  const perDeg = view.getUint8(5);
  const lon0 = view.getInt16(6, true);
  const lat0 = view.getInt16(8, true);
  const tilesLon = view.getUint16(10, true);
  const tilesLat = view.getUint16(12, true);
  const count = tilesLon * tilesLat;
  if (bytes.length < HEAD + count) return null;
  const kinds = bytes.subarray(HEAD, HEAD + count);
  const runsAt = new Map<number, number>();
  let at = HEAD + count;
  for (let tile = 0; tile < count; tile++) {
    if (kinds[tile] !== 2) continue;
    if (at + 2 > bytes.length) return null;
    const length = view.getUint16(at, true);
    runsAt.set(tile, at + 2);
    at += 2 + length;
  }
  return { perDeg, lon0, lat0, tilesLon, tilesLat, kinds, runsAt, bytes };
}

/**
 * Whether a place is on land, farther than 1 km from the sea or a lake.
 * @param grid - The grid.
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @returns `true` only when the grid says so; `false` outside the grid.
 */
export function farFromShore(
  grid: ShoreGrid,
  lat: number,
  lon: number,
): boolean {
  const tileLon = Math.floor(lon - grid.lon0);
  const tileLat = Math.floor(lat - grid.lat0);
  if (
    tileLon < 0 ||
    tileLat < 0 ||
    tileLon >= grid.tilesLon ||
    tileLat >= grid.tilesLat
  ) {
    return false;
  }
  const tile = tileLat * grid.tilesLon + tileLon;
  const kind = grid.kinds[tile];
  if (kind !== 2) return kind === 1;
  const per = grid.perDeg;
  const column = Math.min(
    per - 1,
    Math.floor((lon - grid.lon0 - tileLon) * per),
  );
  const row = Math.min(per - 1, Math.floor((lat - grid.lat0 - tileLat) * per));
  return cellIsFar(grid.bytes, grid.runsAt.get(tile) ?? 0, row * per + column);
}

/** Walk the runs, kept then far by turns, up to the cell. */
function cellIsFar(bytes: Uint8Array, start: number, cell: number): boolean {
  let at = start;
  let far = false;
  let passed = 0;
  for (;;) {
    let run = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = bytes[at++] ?? 0;
      run += (byte & 0x7f) * 2 ** shift;
      shift += 7;
    } while (byte & 0x80);
    passed += run;
    if (cell < passed) return far;
    if (at >= bytes.length) return false;
    far = !far;
  }
}

let loading: Promise<ShoreGrid | null> | null = null;

/** Forget the grid read, so that it is read again. */
export function forgetShoreGrid(): void {
  loading = null;
}

async function fetchGrid(name = 'shore-far.bin'): Promise<ShoreGrid | null> {
  const response = await fetch(`${import.meta.env.BASE_URL}${name}`);
  if (!response.ok) return null;
  const packed = new Blob([await response.arrayBuffer()]).stream();
  const stream = packed.pipeThrough(new DecompressionStream('gzip'));
  return parseShoreGrid(
    new Uint8Array(await new Response(stream).arrayBuffer()),
  );
}

/**
 * The grid, read once; `null` when it cannot be read (it is tried again
 * next time).
 * @returns The grid or `null`.
 */
export function shoreGrid(): Promise<ShoreGrid | null> {
  const reading = loading ?? fetchGrid().catch(() => null);
  loading = reading;
  void reading.then((grid) => {
    if (!grid && loading === reading) forgetShoreGrid();
  });
  return reading;
}

/**
 * The places that are not on land far from the water: those at sea, on a
 * lake or within 1 km of the shore. Everything is kept without the grid, and
 * a place without a position is kept.
 * @param places - Stations or readings.
 * @returns Those kept, in the same order.
 */
export async function nearWater<T extends { lat?: number; lon?: number }>(
  places: readonly T[],
): Promise<T[]> {
  const grid = await shoreGrid();
  if (!grid) return [...places];
  return places.filter(
    ({ lat, lon }) =>
      lat == null || lon == null || !farFromShore(grid, lat, lon),
  );
}

let loadingSea: Promise<ShoreGrid | null> | null = null;

/**
 * The land farther than 500 m from the sea or the Léman, on a grid of
 * 0.004° over the French coasts and the Léman (`scripts/shore/build_zones.py`), read once; `null` when it
 * cannot be read (tried again next time).
 * @returns The grid or `null`.
 */
export function seaGrid500(): Promise<ShoreGrid | null> {
  const reading = loadingSea ?? fetchGrid('shore-sea500.bin').catch(() => null);
  loadingSea = reading;
  void reading.then((grid) => {
    if (!grid && loadingSea === reading) loadingSea = null;
  });
  return reading;
}

/**
 * The places within 500 m of the sea (or on the water): a station farther
 * inland says little of the wind on the water. On a lake (`onLake`), 1 km
 * of its shore: St-Prex and Pully, 1 km and 750 m from the Léman, stay
 * (Corban, 6/12/2026). Outside the grid, or without it, the rule of 1 km
 * ({@link nearWater}) is kept.
 * @param places - Stations or readings.
 * @param onLake - Whether a place belongs to a lake zone.
 * @returns Those kept, in the same order.
 */
export async function nearSea500<T extends { lat?: number; lon?: number }>(
  places: readonly T[],
  onLake: (lat: number, lon: number) => boolean = () => false,
): Promise<T[]> {
  const [grid, wide] = await Promise.all([seaGrid500(), shoreGrid()]);
  return places.filter(({ lat, lon }) => {
    if (lat == null || lon == null) return true;
    if (onLake(lat, lon)) return !wide || !farFromShore(wide, lat, lon);
    if (grid && insideGrid(grid, lat, lon)) {
      return !farFromShore(grid, lat, lon);
    }
    return !wide || !farFromShore(wide, lat, lon);
  });
}

/**
 * An airport (METAR) this close to the sea stays on the map of LiveMétéo, in
 * km: it measures the wind at 10 m in open ground, and those of Guernsey,
 * Jersey, Cherbourg-Maupertus and Dinard stand 1.7 to 3.5 km from the sea
 * (Corban, 11/12/2026). The other stations keep their 500 m.
 */
export const AIRPORT_SEA_KM = 4;

/** Km in a degree of latitude. */
const KM_PER_DEG = 111.2;

/**
 * Whether the water is at most `km` from a place: a cell that the grid keeps
 * (water, or land within `gridKm` of it) lies within `km - gridKm`.
 * @param grid - The grid.
 * @param lat - Latitude.
 * @param lon - Longitude.
 * @param km - Distance to the water, km.
 * @param gridKm - Distance of the land the grid keeps, km (0.5 or 1).
 * @returns `true` when the water is that close.
 */
export function waterWithin(
  grid: ShoreGrid,
  lat: number,
  lon: number,
  km: number,
  gridKm: number,
): boolean {
  if (!farFromShore(grid, lat, lon)) return true;
  const reach = km - gridKm;
  if (reach <= 0) return false;
  const kmLon = KM_PER_DEG * Math.cos((lat * Math.PI) / 180);
  // Half a cell: no cell is jumped over.
  const step = 1 / grid.perDeg / 2;
  const rows = Math.ceil(reach / KM_PER_DEG / step);
  const columns = Math.ceil(reach / kmLon / step);
  for (let row = -rows; row <= rows; row++) {
    for (let column = -columns; column <= columns; column++) {
      const away = Math.hypot(row * step * KM_PER_DEG, column * step * kmLon);
      if (away > reach) continue;
      if (!farFromShore(grid, lat + row * step, lon + column * step)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * A test of the sea within `km` of a place, from the grids read once: the
 * grid of 500 m on the French coasts (the Channel Islands too), else the grid
 * of 1 km over Europe. Without a grid, everything passes.
 * @param km - Distance to the sea, km.
 * @returns Whether the sea is that close to a place.
 */
export async function seaWithin(
  km: number,
): Promise<(lat: number, lon: number) => boolean> {
  const [grid, wide] = await Promise.all([seaGrid500(), shoreGrid()]);
  return (lat, lon) => {
    if (grid && insideGrid(grid, lat, lon)) {
      return waterWithin(grid, lat, lon, km, 0.5);
    }
    return wide ? waterWithin(wide, lat, lon, km, 1) : true;
  };
}

function insideGrid(grid: ShoreGrid, lat: number, lon: number): boolean {
  return (
    lon >= grid.lon0 &&
    lat >= grid.lat0 &&
    lon < grid.lon0 + grid.tilesLon &&
    lat < grid.lat0 + grid.tilesLat
  );
}

/**
 * A test of the land, from the grids read once: the grid of 500 m on the
 * French coasts and the Léman, else the grid of 1 km over Europe. Without
 * a grid, nothing is land.
 * @returns Whether a place is on land, away from the water.
 */
export async function landTest(): Promise<
  (lat: number, lon: number) => boolean
> {
  const [grid, wide] = await Promise.all([seaGrid500(), shoreGrid()]);
  return (lat, lon) => {
    if (grid && insideGrid(grid, lat, lon)) {
      return farFromShore(grid, lat, lon);
    }
    return wide ? farFromShore(wide, lat, lon) : false;
  };
}

/**
 * Whether a square of 1° deserves a map: it holds a shore (of the sea or of a
 * lake), or it is open water beside such a square. Land far from any water,
 * and the open sea far out, are left out.
 * @param grid - The grid.
 * @returns The test, by the south-west corner of the square.
 */
export function squareHasShore(
  grid: Pick<ShoreGrid, 'lon0' | 'lat0' | 'tilesLon' | 'tilesLat' | 'kinds'>,
): (south: number, west: number) => boolean {
  const kind = (south: number, west: number) => {
    const column = west - grid.lon0;
    const row = south - grid.lat0;
    if (
      column < 0 ||
      row < 0 ||
      column >= grid.tilesLon ||
      row >= grid.tilesLat
    ) {
      return null;
    }
    return grid.kinds[row * grid.tilesLon + column] ?? null;
  };
  return (south, west) => {
    const own = kind(south, west);
    if (own === null) return true;
    if (own === 2) return true;
    if (own === 1) return false;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (kind(south + dy, west + dx) === 2) return true;
      }
    }
    return false;
  };
}
