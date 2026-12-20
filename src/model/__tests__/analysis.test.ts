/* eslint-disable camelcase -- the names of the analysis (vent_kn) */
import { describe, expect, it } from 'vitest';

import {
  analysisDays,
  analysisNear,
  checkGithubKey,
  dispatchAnalysis,
  dispatchInputs,
  formatPosition,
  inAnalysisDomain,
  isOld,
  lemanNear,
  parseIndex,
  parseLeman,
  parseSituation,
  pointInputs,
  servingKm,
  shouldAsk,
  shouldFollowBoat,
  zoneForPoint,
} from '../analysis.ts';

const version = (id: string, at: string) => ({
  id,
  label: id,
  at,
  path: `z/${id}/index.html`,
  auto: true,
});

describe('analysis versions', () => {
  it('reads the list of versions and drops what is not one', () => {
    const index = parseIndex({
      updated: '2026-11-21T18:00+01:00',
      zones: {
        rolle: {
          nom: 'Rolle',
          versions: [version('2', '2026-11-21T18:00+01:00')],
        },
        'saint-quay': {
          nom: 'Saint-Quay',
          versions: [
            version('1', '2026-11-21T17:00+01:00'),
            { id: 'x', path: 'https://evil/x', label: 'x', at: 'x' },
          ],
        },
        'gps-48p700_m2p750': {
          versions: [version('3', '2026-11-21T19:00+01:00')],
        },
        empty: { versions: [] },
      },
    });
    expect(index?.zones['saint-quay']?.versions).toHaveLength(1);
    expect(index?.zones.empty).toBeUndefined();
    expect(parseIndex('nope')).toBeNull();
  });

  it('says old after a day', () => {
    const v = version('1', '2026-11-20T10:00+01:00');
    expect(isOld(v, Date.parse('2026-11-21T09:00+01:00'))).toBe(false);
    expect(isOld(v, Date.parse('2026-11-21T11:00+01:00'))).toBe(true);
  });

  it('asks the workflow for a zone or a GPS point', async () => {
    expect(dispatchInputs('rolle')).toStrictEqual({
      zone: 'rolle',
      lat: '',
      lon: '',
      nom: '',
    });
    expect(
      dispatchInputs({ lat: 48.71667, lon: -2.75, nom: 'Saint-Quay' }),
    ).toStrictEqual({
      zone: '',
      lat: '48.7167',
      lon: '-2.7500',
      nom: 'Saint-Quay',
    });
    const calls: string[] = [];
    const ok = (async (url: string, init: RequestInit) => {
      calls.push(`${url} ${typeof init.body === 'string' ? init.body : ''}`);
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;
    expect(await dispatchAnalysis('t', { zone: 'rolle' }, ok)).toBeNull();
    expect(calls[0]).toContain('/actions/workflows/analyse.yml/dispatches');
    expect(calls[0]).toContain('"ref":"main"');
    const refused = (async () =>
      new Response(null, { status: 403 })) as unknown as typeof fetch;
    expect(await dispatchAnalysis('t', {}, refused)).toContain('refusée');
  });

  it('writes a position the way charts do', () => {
    expect(formatPosition(48.6521, -2.83063)).toBe("48°39,1' N 002°49,8' W");
  });
});

describe('analysis of the place of the zone or of the GPS', () => {
  const index = {
    zones: {
      'saint-quay': {
        nom: 'Saint-Quay-Portrieux',
        court: 'Saint-Quay',
        lat: 48.6521,
        lon: -2.83063,
        versions: [version('1', '2026-11-21T17:00+01:00')],
      },
    },
  };
  it('serves a point only from an analysis made within 5 km', () => {
    expect(zoneForPoint(index, 48.66, -2.8)).toBe('saint-quay');
    // The zone moved to Saint-Malo: no analysis there yet.
    expect(zoneForPoint(index, 48.6493, -2.0257)).toBeNull();
  });
  it('asks by itself when there is none or it is older than 6 h, not twice in 3 h', () => {
    const now = Date.parse('2026-11-21T20:00+01:00');
    expect(shouldAsk(null, 0, now)).toBe(true);
    expect(shouldAsk('2026-11-21T17:00+01:00', 0, now)).toBe(false);
    expect(shouldAsk('2026-11-21T13:00+01:00', 0, now)).toBe(true);
    expect(shouldAsk(null, now - 3_600_000, now)).toBe(false);
  });
});

describe('analysis that follows the boat (Corban 2/12/2026)', () => {
  const boat = {
    lat: 48.72,
    lon: -2.75,
    kind: 'gps',
    name: "48°43,2' N 002°45,0' W",
  };
  const index = {
    zones: {
      'gps-48p720_m2p750': {
        nom: `Position GPS ${boat.name}`,
        court: 'Point GPS',
        lat: 48.72,
        lon: -2.75,
        versions: [version('1', '2026-12-02T18:00+01:00')],
      },
    },
  };
  const now = Date.parse('2026-12-02T22:00+01:00');

  it('serves the boat from 10 km, a place from 5 km', () => {
    expect(servingKm(boat)).toBe(10);
    expect(servingKm({ ...boat, kind: 'zone-sea' })).toBe(5);
    // 8 km further on: still the analysis of the boat.
    expect(zoneForPoint(index, 48.79, -2.75, servingKm(boat))).toBe(
      'gps-48p720_m2p750',
    );
    expect(zoneForPoint(index, 48.79, -2.75)).toBeNull();
  });

  it('names the boat « Position GPS », so the workflow follows its last one', () => {
    expect(pointInputs(boat)).toEqual({
      zone: '',
      lat: '48.7200',
      lon: '-2.7500',
      nom: "Position GPS 48°43,2' N 002°45,0' W",
    });
    expect(pointInputs({ ...boat, kind: 'zone-lake', name: 'Rolle' }).nom).toBe(
      'Rolle',
    );
  });

  it('stays inside the domain of ICON-EU and EWAM', () => {
    expect(inAnalysisDomain(48.72, -2.75)).toBe(true);
    expect(inAnalysisDomain(28.1, -15.4)).toBe(false);
    expect(inAnalysisDomain(43, 31)).toBe(false);
  });

  it('asks for the boat when it left its analysis, at most once an hour', () => {
    const far = { ...boat, lat: 48.9 };
    const base = { index, askedHere: 0, askedBoat: 0, now };
    // Within reach and recent: nothing to ask.
    expect(shouldFollowBoat({ ...base, point: boat })).toBe(false);
    // 20 km further: a new analysis.
    expect(shouldFollowBoat({ ...base, point: far })).toBe(true);
    // Asked for the boat 30 min ago: wait.
    expect(
      shouldFollowBoat({ ...base, point: far, askedBoat: now - 1_800_000 }),
    ).toBe(false);
    // Its analysis older than 6 h: asked again.
    const old = { ...base, now: Date.parse('2026-12-03T01:00+01:00') };
    expect(shouldFollowBoat({ ...old, point: boat })).toBe(true);
  });

  it('asks nothing for a zone, a place of the map or outside the domain', () => {
    const base = { index, askedHere: 0, askedBoat: 0, now };
    const far = { ...boat, lat: 48.9 };
    expect(
      shouldFollowBoat({ ...base, point: { ...far, kind: 'zone-sea' } }),
    ).toBe(false);
    expect(shouldFollowBoat({ ...base, point: { ...far, kind: 'map' } })).toBe(
      false,
    );
    expect(
      shouldFollowBoat({ ...base, point: { ...far, lat: 28.1, lon: -15.4 } }),
    ).toBe(false);
  });
});

const answer = (status: number, headers: Record<string, string> = {}) =>
  (async () =>
    new Response(null, { status, headers })) as unknown as typeof fetch;

describe('checkGithubKey', () => {
  it('accepts a key GitHub reads with, and gives its end', async () => {
    const check = await checkGithubKey(
      'k',
      answer(200, {
        'github-authentication-token-expiration': '2027-11-30 00:00:00 UTC',
      }),
    );
    expect(check).toEqual({ ok: true, end: Date.UTC(2027, 10, 30) });
  });
  it('refuses on 401, 403 or 404', async () => {
    for (const status of [401, 403, 404]) {
      // eslint-disable-next-line no-await-in-loop -- three short answers
      const check = await checkGithubKey('k', answer(status));
      expect(check.ok).toBe(false);
    }
  });
  it('says nothing without network', async () => {
    const down = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    expect(await checkGithubKey('k', down)).toEqual({ ok: null, end: null });
  });
});

describe('the large scales for the bulletin (lot 3)', () => {
  it('keeps the situation of a version when well formed, drops it else', () => {
    const index = parseIndex({
      zones: {
        rolle: {
          nom: 'Rolle, Léman',
          court: 'Rolle',
          lat: 46.46,
          lon: 6.338,
          versions: [
            {
              ...version('b', '2026-12-07T08:00+01:00'),
              jours: [{ date: '2026-12-07', vent_kn: 9 }, { date: 3 }],
              situation: {
                valid: '2026-12-07T12:00:00',
                run: '2026120618',
                hemisphere: ['Jet.', 4],
                europe: ['Dépression.'],
                centres: [
                  {
                    type: 'D',
                    hpa: 1002,
                    lieu: 'sur Gênes',
                    lat: 44,
                    lon: 9,
                    km: 300,
                  },
                  { type: 'X', hpa: 1, lieu: '', km: 1 },
                ],
                gouttes: [
                  { valid: '2026-12-08T12:00:00', lat: 43, lon: 2, niveau: 2 },
                  { valid: '2026-12-09T12:00:00', lat: 'loin', niveau: 0 },
                ],
                altitude: ['Un talweg passe à 400 km à l’est.', 3],
                evolution: [
                  {
                    type: 'D',
                    mouvement: 'se décalant vers l’est',
                    fin: true,
                    suivi: [
                      {
                        valid: '2026-12-07T09:00:00',
                        hpa: 1002,
                        lat: 44,
                        lon: 9,
                        ou: 'à 300 km au sud-est de Rolle',
                        lieu: 'au-dessus de Gênes',
                      },
                      { valid: 'plus tard', hpa: 'creuse' },
                    ],
                  },
                  { type: 'X', suivi: [] },
                ],
              },
            },
            { ...version('a', '2026-12-06T08:00+01:00'), situation: 'non' },
          ],
        },
      },
    });
    const [last, before] = index?.zones.rolle?.versions ?? [];
    expect(last?.situation?.hemisphere).toStrictEqual(['Jet.']);
    expect(last?.situation?.centres.map((centre) => centre.type)).toStrictEqual(
      ['D'],
    );
    // B4: the cold drops confirmed near the zone, the ill-formed left out.
    expect(last?.situation?.gouttes).toStrictEqual([
      { valid: '2026-12-08T12:00:00', lat: 43, lon: 2, niveau: 2 },
    ]);
    expect(last ? analysisDays(last) : []).toStrictEqual([
      { date: '2026-12-07', windKn: 9 },
    ]);
    expect(before?.situation).toBeUndefined();
    // K8, K10 (20/12/2026): the altitude and the centres followed, the
    // ill-formed left out; an older version has none.
    expect(last?.situation?.altitude).toStrictEqual([
      'Un talweg passe à 400 km à l’est.',
    ]);
    expect(last?.situation?.evolution).toStrictEqual([
      {
        type: 'D',
        mouvement: 'se décalant vers l’est',
        fin: true,
        suivi: [
          {
            valid: '2026-12-07T09:00:00',
            hpa: 1002,
            lat: 44,
            lon: 9,
            ou: 'à 300 km au sud-est de Rolle',
            lieu: 'au-dessus de Gênes',
          },
        ],
      },
    ]);
    expect(parseSituation({ hemisphere: [] })?.evolution).toBeNull();
  });

  it('takes the newest version of the nearest zone within 250 km', () => {
    const index = parseIndex({
      zones: {
        'saint-quay': {
          court: 'Saint-Quay',
          lat: 48.652,
          lon: -2.831,
          versions: [version('sq', '2026-12-07T08:00+01:00')],
        },
        rolle: {
          court: 'Rolle',
          lat: 46.46,
          lon: 6.338,
          versions: [version('r', '2026-12-07T07:00+01:00')],
        },
      },
    });
    if (!index) throw new Error('index');
    const near = analysisNear(index, 46.51, 6.63);
    expect(near?.place).toBe('Rolle');
    expect(near?.version.id).toBe('r');
    expect(near?.km).toBeGreaterThan(20);
    expect(near?.at).toBe(Date.parse('2026-12-07T07:00+01:00'));
    expect(analysisNear(index, 43, 6.2)).toBeNull();
  });
});

describe('the Léman of the analysis (lot 2 of the morget and the joran)', () => {
  const raw = {
    fait: '2026-12-18T13:00Z',
    lac: {
      source: 'Alplakes (Eawag), CC BY 4.0',
      points: [
        {
          lat: 46.42,
          lon: 6.36,
          prof: 0.17,
          t: [1797584400, 1797595200],
          v: [8.5, 8.6],
        },
        { lat: 46.45, lon: 6.55, t: [1797584400], v: ['x'] },
      ],
    },
    mesure: {
      source: 'LéXPLORE (Datalakes, Eawag)',
      lat: 46.5,
      lon: 6.67,
      t: 1797600000,
      v: 9.6,
    },
    fronts: { lus: [1797681600, 1797768000], pres: [1797681600] },
    joran: { modele: 'ECMWF IFS ENS', scenarios: 51, t: [1797584400], p: [12] },
  };

  it('keeps what is well formed, times from seconds to ms', () => {
    const leman = parseLeman(raw);
    expect(leman?.at).toBe(Date.UTC(2026, 11, 18, 13));
    expect(leman?.lake?.points).toEqual([
      {
        lat: 46.42,
        lon: 6.36,
        t: [1797584400000, 1797595200000],
        v: [8.5, 8.6],
      },
    ]);
    expect(leman?.measured).toEqual({
      source: 'LéXPLORE (Datalakes, Eawag)',
      lat: 46.5,
      lon: 6.67,
      t: 1797600000000,
      v: 9.6,
    });
    expect(leman?.fronts).toEqual({
      read: [1797681600000, 1797768000000],
      near: [1797681600000],
    });
    expect(leman?.joran).toEqual({
      model: 'ECMWF IFS ENS',
      members: 51,
      t: [1797584400000],
      p: [12],
    });
    expect(parseLeman({ fait: 'x', lac: raw.lac })).toBeNull();
    expect(parseLeman({ fait: raw.fait })).toBeNull();
    expect(
      parseLeman({ fait: raw.fait, joran: { ...raw.joran, p: [] } }),
    ).toBeNull();
  });

  it('reads the newest Léman of any zone, younger than 6 h', () => {
    const index = parseIndex({
      zones: {
        rolle: {
          court: 'Rolle',
          lat: 46.46,
          lon: 6.338,
          versions: [{ ...version('2', '2026-12-18T14:05+01:00'), leman: raw }],
        },
        'gps-46p516_6p537': {
          court: 'Position GPS',
          lat: 46.516,
          lon: 6.537,
          versions: [
            {
              ...version('3', '2026-12-18T17:05+01:00'),
              leman: { ...raw, fait: '2026-12-18T16:00Z' },
            },
          ],
        },
        'saint-quay': {
          court: 'Saint-Quay',
          lat: 48.65,
          lon: -2.83,
          versions: [
            { ...version('4', '2026-12-18T17:05+01:00'), leman: 'nope' },
          ],
        },
      },
    });
    expect(index?.zones['saint-quay']?.versions[0]?.leman).toBeUndefined();
    const at = Date.UTC(2026, 11, 18, 18);
    expect(index && lemanNear(index, at)?.place).toBe('Position GPS');
    expect(index && lemanNear(index, Date.UTC(2026, 11, 18, 23))).toBeNull();
  });
});
