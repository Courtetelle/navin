/*
 * Numbering that ties every record to its cruise or outing (rule F16,
 * Corban 6/12/2026): the cruise « C27-01 » (C, year, rank in the year), the
 * lake outing « S26-14 », what belongs to none « H26 » (the year it was
 * made). Each record adds its letter and its rank in the cruise: trace
 * « C27-01 T3 », route « C27-01 R2 », routing « C27-01 R2.1 » (the first
 * routing of route 2), mark « C27-01 M05 ». The free name follows the
 * code: « C27-01 R2 · Portrieux → Bréhat ». A new rank comes right after
 * the highest one still held, in the lists or in the Poubelle, and starts
 * again at 1 when none is held anywhere (Corban, 13/12/2026; `numberPlan`).
 */

/** Between the code and the free name. */
export const CODE_SEP = ' · ';

/** The highest rank given under each prefix (« C27- », « C27-01 R »). */
export type RankTops = Record<string, number>;

const HEAD =
  /^(?<owner>[CSH]\d\d(?:-\d{2,})?)(?: (?<item>[TRM]\d+(?:\.\d+)?))?(?=\s|$)/u;

/**
 * The year of a time, two digits.
 * @param time - ISO text or epoch ms.
 * @returns e.g. `26`.
 */
export function yearOf(time: string | number): string {
  const date = new Date(time);
  const year = Number.isNaN(date.getTime())
    ? new Date().getFullYear()
    : date.getFullYear();
  return String(year % 100).padStart(2, '0');
}

/**
 * The code at the head of a name.
 * @param name - The name.
 * @returns The whole code (« C27-01 R2.1 »), or undefined.
 */
export function codeOf(name: string): string | undefined {
  const head = HEAD.exec(name.trim());
  if (!head?.groups) return undefined;
  const { owner, item } = head.groups;
  return item ? `${owner} ${item}` : owner;
}

/**
 * A name without its code.
 * @param name - The name.
 * @returns The free name, maybe empty.
 */
export function freeOf(name: string): string {
  const trimmed = name.trim();
  const code = codeOf(trimmed);
  if (!code) return trimmed;
  return trimmed
    .slice(code.length)
    .replace(/^\s*·?\s*/u, '')
    .trim();
}

/**
 * The code then the free name.
 * @param code - The code.
 * @param free - The free name.
 * @returns « C27-01 R2 · Portrieux → Bréhat », or the code alone.
 */
export function coded(code: string, free: string): string {
  const rest = freeOf(free);
  return rest ? `${code}${CODE_SEP}${rest}` : code;
}

/** Automatic names the code replaces, dropped when a record is first coded. */
const OLD_NAMES: Readonly<Record<string, RegExp>> = {
  // « 13 Nouvelle croisière 2026 »
  cruise: /^\d+\s+/u,
  // « 26·03_Sortie », « L 26.11.27·01_ »
  outing: /^(?:L )?\d\d(?:\.\d\d\.\d\d)?·\d+_?/u,
  // « Route 3 », « Route 3 · Bréhat »
  route: /^Route \d+\b\s*·?\s*/u,
  // « M007 »
  mark: /^M\d{3,}$/u,
  // « Routage 06/12 14:00 »
  routing: /^Routage\s+/u,
};

/**
 * A name made before the codes, without its automatic number.
 * @param name - The name.
 * @param kind - What it names.
 * @returns The free name.
 */
export function withoutOldNumber(
  name: string,
  kind: keyof typeof OLD_NAMES,
): string {
  const old = OLD_NAMES[kind];
  return old ? name.trim().replace(old, '').trim() : name.trim();
}

/**
 * The rank a lake outing named before the codes had in its year.
 * @param name - « 26·03_Sortie ».
 * @returns `3`, or undefined.
 */
export function oldOutingRank(name: string): number | undefined {
  const said = /^(?:L )?\d\d(?:\.\d\d\.\d\d)?·(?<n>\d+)/u.exec(name.trim());
  return said?.groups?.n ? Number(said.groups.n) : undefined;
}

/** A record to number. */
export interface ToNumber {
  key: string;
  /** When it was made, epoch ms: the older is numbered first. */
  time: number;
  /** Its code is this prefix then its rank (« C27-01 R », « C27- »). */
  prefix: string;
  /** The code it has, if any. */
  current?: string | undefined;
  /** A rank it had before the codes, given back when free. */
  wish?: number | undefined;
}

/**
 * Give each record its code: the one it has when it starts with its prefix,
 * else the next rank of that prefix, the older first. Two records with the
 * same code (made apart on two devices): the older keeps it.
 * @param items - The records.
 * @param tops - Highest rank given under each prefix.
 * @param pad - Digits of the rank (2 for « C27-01 » and « M05 »).
 * @returns The code of each record by key, and the tops.
 */
export function numbered(
  items: readonly ToNumber[],
  tops: Readonly<RankTops>,
  pad: number | ((prefix: string) => number) = 1,
): { codes: Map<string, string>; tops: RankTops } {
  const width = typeof pad === 'number' ? () => pad : pad;
  const next: RankTops = { ...tops };
  const codes = new Map<string, string>();
  const taken = new Map<string, Set<number>>();
  const takenOf = (prefix: string) => {
    let set = taken.get(prefix);
    if (!set) {
      set = new Set();
      taken.set(prefix, set);
    }
    return set;
  };
  const ordered = items.toSorted(
    (a, b) => a.time - b.time || a.key.localeCompare(b.key),
  );
  const rankIn = (item: ToNumber): number | undefined => {
    const current = item.current ?? '';
    if (!current.startsWith(item.prefix)) return undefined;
    const rest = current.slice(item.prefix.length);
    return /^\d+$/u.test(rest) ? Number(rest) : undefined;
  };
  const say = (prefix: string, rank: number) =>
    `${prefix}${String(rank).padStart(width(prefix), '0')}`;
  const waiting: ToNumber[] = [];
  for (const item of ordered) {
    const rank = rankIn(item);
    const set = takenOf(item.prefix);
    if (rank === undefined || rank < 1 || set.has(rank)) {
      waiting.push(item);
      continue;
    }
    set.add(rank);
    codes.set(item.key, say(item.prefix, rank));
    next[item.prefix] = Math.max(next[item.prefix] ?? 0, rank);
  }
  // Ranks wished (before the codes) come back when nobody holds them.
  const rest: ToNumber[] = [];
  for (const item of waiting) {
    const set = takenOf(item.prefix);
    if (
      item.wish !== undefined &&
      item.wish > 0 &&
      !set.has(item.wish) &&
      item.wish > (tops[item.prefix] ?? 0)
    ) {
      set.add(item.wish);
      codes.set(item.key, say(item.prefix, item.wish));
      next[item.prefix] = Math.max(next[item.prefix] ?? 0, item.wish);
    } else {
      rest.push(item);
    }
  }
  for (const item of rest) {
    const set = takenOf(item.prefix);
    let rank = (next[item.prefix] ?? 0) + 1;
    while (set.has(rank)) rank++;
    set.add(rank);
    codes.set(item.key, say(item.prefix, rank));
    next[item.prefix] = rank;
  }
  return { codes, tops: next };
}

/**
 * The tops of two devices: the highest of each.
 * @param a - Tops of one.
 * @param b - Tops of the other.
 * @returns The tops kept.
 */
export function mergedTops(
  a: Readonly<RankTops> | undefined,
  b: Readonly<RankTops> | undefined,
): RankTops {
  const out: RankTops = { ...a };
  for (const [prefix, rank] of Object.entries(b ?? {})) {
    out[prefix] = Math.max(out[prefix] ?? 0, rank);
  }
  return out;
}

/**
 * Read stored tops.
 * @param raw - Untrusted value.
 * @returns The tops, or undefined.
 */
export function cleanTops(raw: unknown): RankTops | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: RankTops = {};
  for (const [prefix, rank] of Object.entries(raw)) {
    if (typeof rank === 'number' && rank > 0) out[prefix] = Math.floor(rank);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Read stored codes by key (the traces).
 * @param raw - Untrusted value.
 * @returns The codes, or undefined.
 */
export function cleanCodes(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string> = {};
  for (const [key, code] of Object.entries(raw)) {
    if (typeof code === 'string' && codeOf(code) === code) out[key] = code;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * A code of no cruise yet, « H26 … ».
 * @param code - The code.
 * @returns True when waiting for a cruise.
 */
const waiting = (code: string): boolean => code.startsWith('H');

/**
 * The codes of two devices: a record numbered on both keeps the lower code,
 * the same on both devices; but a code « H26 … » (of no cruise, waiting)
 * never wins over the code of a cruise or outing: the active one is the
 * master (Corban, 13/12 : « S26-04 » and its trace « H26 T3 »).
 * @param a - Codes of one.
 * @param b - Codes of the other.
 * @returns The codes kept.
 */
export function mergedCodes(
  a: Readonly<Record<string, string>> | undefined,
  b: Readonly<Record<string, string>> | undefined,
): Record<string, string> {
  const out: Record<string, string> = { ...a };
  for (const [key, code] of Object.entries(b ?? {})) {
    const known = out[key];
    if (known === undefined || waiting(known) !== waiting(code)) {
      out[key] = known === undefined || waiting(known) ? code : known;
      continue;
    }
    out[key] =
      code.localeCompare(known, 'en', { numeric: true }) < 0 ? code : known;
  }
  return out;
}
