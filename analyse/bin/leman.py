"""Le lac, l'ensemble et les fronts du Léman pour le morget et le joran de NavIn (lot 2 de Corban, 18/12/2026 ;
règles dans docs/METEO.md, section 5) :
- lac : température de surface du modèle 3D Alplakes (Eawag, licence CC BY 4.0) aux points d'eau de NavIn
  (LEMAN_WATER de src/model/zoneBulletin.ts), lue ici parce que l'API refuse le navigateur ; et la dernière mesure
  de surface (0,25 m) de la chaîne de thermistances de LéXPLORE, devant Pully (Datalakes, Eawag, jeu 448), pour
  comparer le modèle à la mesure ;
- joran : part des scénarios d'un ensemble qui réunissent J1 à J3 (J4), heure par heure. ICON-D2-EPS du DWD
  (20 scénarios, 48 h) d'abord, sinon ECMWF IFS ENS (51 scénarios), par l'API d'ensemble d'Open-Meteo ; un modèle
  n'est pris que s'il donne les quatre grandeurs pour ses scénarios. ICON-CH1-EPS n'a pas de niveaux de pression par
  cette API et ses fichiers bruts font environ 1 Go par échéance : pas lu ;
- fronts : J1 « ou un front froid atteint le Jura » lu sur les cartes de surface avec fronts du DWD (+36 à +108 h,
  géoréférencées par dwd_geo.py) : trait bleu des fronts froids à moins de FRONT_KM du Jura vaudois.
Seuils de J1 à J3 : ceux de joranFront (src/model/zoneBulletin.ts). Un échec n'arrête rien (comme vents.py) : NavIn
garde alors ses règles du lot 1.
Entrées : ZONE (json), data/dwd_geo.json et fig/dwd_tkb_*.jpg (dwd.py, dwd_geo.py) dans le dossier courant.
Sortie : data/leman.json.
Usage : ZONE='<json>' python3 -I bin/leman.py"""
import datetime as dt, json, math, os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

UTC = dt.timezone.utc
WATER = [(46.42, 6.36), (46.45, 6.55), (46.45, 6.7), (46.44, 6.8)]   # LEMAN_WATER de NavIn, d'ouest en est
JURA = (46.62, 6.2); BESANCON = (47.24, 6.02); GENEVE = (46.2, 6.15)
COOLING = 3.0; GRADIENT = 1.0; SECTOR = (290, 360); KN850 = 15.0       # J1, J2, J3
FRONT_KM = 100; FRONT_H = 3                                             # front froid à moins de 100 km, ± 3 h
ENSEMBLES = (('icon_d2', 'ICON-D2-EPS du DWD'), ('ecmwf_ifs025', 'ECMWF IFS ENS'))
VARS = ('temperature_850hPa', 'wind_speed_850hPa', 'wind_direction_850hPa', 'pressure_msl')


def on_leman(lat, lon):
    """Comme onLeman de NavIn."""
    return 46.15 < lat < 46.56 and 6.1 < lon < 6.95


def get_json(url, timeout=60):
    r = subprocess.run(['curl', '-s', '-f', '-m', str(timeout), url], capture_output=True, text=True)
    if r.returncode: raise RuntimeError(f'HTTP en échec ({r.returncode}) : {url}')
    return json.loads(r.stdout)


def epoch(s):
    """« 2026-12-18T00:00 » ou ISO avec zone → secondes."""
    t = dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
    return int((t if t.tzinfo else t.replace(tzinfo=UTC)).timestamp())


def lake(now):
    """Surface du lac d'Alplakes aux points d'eau, de maintenant − 6 h à + 72 h au plus."""
    t0 = now - dt.timedelta(hours=6)
    points = []
    for lat, lon in WATER:
        for hours in (72, 48, 24):   # le modèle s'arrête à la fin de sa semaine : on raccourcit
            t1 = now + dt.timedelta(hours=hours)
            url = (f'https://alplakes-api.eawag.ch/simulations/point/delft3d-flow/geneva/'
                   f'{t0:%Y%m%d%H%M}/{t1:%Y%m%d%H%M}/0/{lat}/{lon}?variables=temperature')
            try: d = get_json(url, 90)
            except Exception as e:
                print('leman : Alplakes', lat, lon, hours, 'h :', e, flush=True); continue
            v = d['variables']['temperature']['data']
            t = [epoch(s) for s in d['time']]
            ok = [(a, round(b, 1)) for a, b in zip(t, v) if b is not None and math.isfinite(b) and -2 < b < 35]
            if ok:
                points.append(dict(lat=lat, lon=lon, prof=d.get('depth', {}).get('data'), t=[a for a, _ in ok],
                                   v=[b for _, b in ok]))
                print('leman : Alplakes', lat, lon, len(ok), 'valeurs', ok[0], ok[-1], flush=True)
            break
    return dict(source='Alplakes (Eawag), CC BY 4.0', points=points) if points else None


def measured(now):
    """Surface du lac mesurée à LéXPLORE (jeu 448 de Datalakes : x = heures, y1 = surface) : dernière mesure de moins de 3 h."""
    A = 'https://api.datalakes-eawag.ch'
    f = get_json(f'{A}/files/recent/448')
    d = get_json(f"{A}/files/{int(f['id'])}?get=raw", 120)
    for t, v in zip(reversed(d['x']), reversed(d['y1'])):
        if v is None or not math.isfinite(v) or not -2 < v < 35: continue
        if now.timestamp() - t > 3 * 3600: return None
        print('leman : LéXPLORE', dt.datetime.fromtimestamp(t, UTC), round(v, 2), '°C', flush=True)
        return dict(source='LéXPLORE (Datalakes, Eawag)', lat=46.5, lon=6.67, t=int(t), v=round(v, 1))
    return None


def fronts():
    """Heures de validité des cartes du DWD lues, et celles qui ont un front froid à moins de FRONT_KM du Jura."""
    if not os.path.exists('data/dwd_geo.json'): return None
    import numpy as np
    from PIL import Image
    from dwd_geo import PR, PC, params
    lus, pres = [], []
    for c in json.load(open('data/dwd_geo.json')).get('cartes', []):
        f = f"fig/{c['fichier']}.jpg"
        if not os.path.exists(f): continue
        img = Image.open(f).convert('RGB'); w, h = img.size; s, x0, y0 = params(w)
        (xa, ya), (xb, yb) = [(s * q[0] + x0, -s * q[1] + y0) for q in
                              PR.transform_points(PC, np.array([JURA[1], JURA[1]]),
                                                  np.array([JURA[0], JURA[0] + FRONT_KM / 111.2]))[:, :2]]
        r = math.hypot(xb - xa, yb - ya)
        a = np.asarray(img).astype(int)
        yy, xx = np.ogrid[:h, :w]
        disk = (xx - xa) ** 2 + (yy - ya) ** 2 <= r * r
        R, G, B = a[..., 0], a[..., 1], a[..., 2]
        bleu = (B > 180) & (R < 90) & (G < 90) & (B - np.maximum(R, G) > 120)   # trait des fronts froids, (0, 0, 255)
        n = int((bleu & disk).sum())
        t = epoch(c['valid']); lus.append(t)
        if n >= 10: pres.append(t)
        print('leman : front froid', c['valid'], f'{n} px bleus à moins de {FRONT_KM} km du Jura (rayon {r:.1f} px)', flush=True)
    return dict(lus=lus, pres=pres) if lus else None


def members(H, var):
    keys = sorted(k for k in H if k == var or k.startswith(var + '_member'))
    return [H[k] for k in keys]


def joran(now, front_hours):
    """Part des scénarios qui réunissent J1 à J3, heure par heure (J4)."""
    for model, label in ENSEMBLES:
        url = ('https://ensemble-api.open-meteo.com/v1/ensemble?latitude={}&longitude={}&hourly={}&models={}'
               '&wind_speed_unit=kn&timezone=GMT&past_days=1&forecast_days=3').format(
            ','.join(str(p[0]) for p in (JURA, BESANCON, GENEVE)), ','.join(str(p[1]) for p in (JURA, BESANCON, GENEVE)),
            ','.join(VARS), model)
        try: d = get_json(url, 120)
        except Exception as e:
            print('leman : ensemble', model, e, flush=True); continue
        if not isinstance(d, list) or len(d) != 3:
            print('leman : ensemble', model, 'réponse inattendue', str(d)[:200], flush=True); continue
        ju, be, ge = (x['hourly'] for x in d)
        T = members(ju, VARS[0]); S = members(ju, VARS[1]); D = members(ju, VARS[2])
        PB = members(be, VARS[3]); PG = members(ge, VARS[3])
        n = min(map(len, (T, S, D, PB, PG)))
        filled = [sum(v is not None for v in X[0]) for X in (T, S, D, PB, PG)] if n else []
        print('leman : ensemble', model, n, 'scénarios, valeurs du premier', filled, flush=True)
        if n < 10 or min(filled) == 0: continue
        times = [epoch(s) for s in ju['time']]
        start = int(now.timestamp()) - 3600
        t_out, p_out = [], []
        for i, t in enumerate(times):
            if t < start or i < 6: continue
            ok = yes = 0
            front = any(abs(t - f) <= FRONT_H * 3600 for f in front_hours)
            for m in range(n):
                vals = (T[m][i], S[m][i], D[m][i], PB[m][i], PG[m][i])
                before = [x for x in T[m][i - 6:i] if x is not None]
                if any(v is None for v in vals) or not before: continue
                ok += 1
                j1 = front or max(before) - T[m][i] >= COOLING
                j2 = PB[m][i] - PG[m][i] >= GRADIENT
                j3 = SECTOR[0] <= D[m][i] % 360 <= SECTOR[1] or (SECTOR[1] == 360 and D[m][i] % 360 == 0)
                if j1 and j2 and j3 and S[m][i] >= KN850: yes += 1
            if ok >= n // 2:
                t_out.append(t); p_out.append(round(100 * yes / ok))
        if t_out:
            print('leman : joran', model, len(t_out), 'heures, plus forte part', max(p_out), '%', flush=True)
            return dict(modele=label, scenarios=n, t=t_out, p=p_out)
    return None


def main():
    Z = json.loads(os.environ['ZONE'])
    if Z.get('type') not in ('lac', 'auto') or not on_leman(Z['lat'], Z['lon']):
        return
    now = dt.datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
    out = dict(fait=now.strftime('%Y-%m-%dT%H:00Z'))
    for key, fn in (('lac', lambda: lake(now)), ('mesure', lambda: measured(now)), ('fronts', fronts)):
        try:
            got = fn()
            if got: out[key] = got
        except Exception as e:
            print('leman :', key, 'en échec :', e, flush=True)
    try:
        got = joran(now, out.get('fronts', {}).get('pres', []))
        if got: out['joran'] = got
    except Exception as e:
        print('leman : joran en échec :', e, flush=True)
    if len(out) > 1:
        os.makedirs('data', exist_ok=True)
        json.dump(out, open('data/leman.json', 'w'), separators=(',', ':'))
        print('leman : écrit', ', '.join(k for k in out if k != 'fait'), flush=True)


if __name__ == '__main__':
    main()
