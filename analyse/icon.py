"""DWD ICON-EU à sa nouvelle adresse (le DWD a retiré /weather/nwp/icon-eu/grib/ le 7/12/2026 au matin).

Les champs sont maintenant sous /weather/nwp/v1/m/icon-eu/p/<VAR>/r/<AAAA-MM-JJTHH:00>/s/PT<hhh>H00M.grib2, non
compressés, sur la grille native icosaédrique (768 608 cellules) et non plus en latitude-longitude régulière. Ce
module les remet sur l'ancienne grille régulière de 0,0625° (29,5–70,5° N, 23,5° O–62,5° E), au plus proche voisin,
pour que pluie.py et bin/local.py restent les mêmes. Les centres des cellules (CLAT, CLON) sont lus une fois.
Les runs de 00, 06, 12 et 18 UTC vont jusqu'à +120 h (horaires jusqu'à +78 h, puis toutes les 3 h) ; ceux de 03, 09,
15 et 21 UTC s'arrêtent à +51 h et ne servent pas ici.

  icon.latest()                  dernier run complet (jusqu'à +120 h), 'AAAAMMJJHH', ou None
  icon.url(var, run, step)       adresse d'un champ (var en majuscules : U_10M, V_10M, VMAX_10M, TOT_PREC)
  icon.regular(raw, run)         message GRIB natif -> (lat, lon, valeurs) sur la grille régulière, lat et lon croissantes
"""
import re, threading, urllib.error, urllib.parse, urllib.request

import numpy as np

BASE = 'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p'
UA = {'User-Agent': 'navin-analyse'}
# L'ancienne grille régulière d'ICON-EU.
LAT = 29.5 + np.arange(657) * 0.0625
LON = -23.5 + np.arange(1377) * 0.0625
# Au-delà de cette distance (degrés d'arc) du centre de cellule le plus proche, le point est hors du domaine.
FAR = 0.1


def _get(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            if attempt == 3: raise
        except Exception:
            if attempt == 3: raise
    return None


def _ls(url):
    try:
        raw = _get(url)
        return urllib.parse.unquote(raw.decode('utf-8', 'replace')) if raw else ''
    except Exception:
        return ''


def run_dir(run):
    """'AAAAMMJJHH' -> 'AAAA-MM-JJTHH:00' (nom du dossier du run)."""
    return f'{run[:4]}-{run[4:6]}-{run[6:8]}T{run[8:10]}:00'


def url(var, run, step):
    return f'{BASE}/{var}/r/{urllib.parse.quote(run_dir(run))}/s/PT{step:03d}H00M.grib2'


def latest():
    """Dernier run de 00, 06, 12 ou 18 UTC dont le vent à +120 h est publié."""
    found = sorted(set(re.findall(r'(\d{4})-(\d\d)-(\d\d)T(00|06|12|18):00/', _ls(f'{BASE}/U_10M/r/'))), reverse=True)
    for y, m, d, h in found[:3]:
        run = f'{y}{m}{d}{h}'
        if 'PT120H00M.grib2' in _ls(f'{BASE}/U_10M/r/{urllib.parse.quote(run_dir(run))}/s/'):
            return run
    return None


def _values(raw):
    import eccodes
    g = eccodes.codes_new_from_message(raw)
    try:
        v = eccodes.codes_get_values(g).astype(float)
        miss = eccodes.codes_get(g, 'missingValue')
    finally:
        eccodes.codes_release(g)
    v[(v == miss) | (v > 9e19)] = np.nan
    return v


_NEAR = {}
_LOCK = threading.Lock()  # pluie.py et bin/local.py appellent regular() depuis plusieurs fils : l'index se calcule une fois


def _nearest(run):
    """Pour chaque point de la grille régulière, l'indice de la cellule native la plus proche (-1 hors domaine)."""
    with _LOCK:
        if 'index' not in _NEAR: _NEAR['index'] = _index(run)
    return _NEAR['index']


def _index(run):
    from scipy.spatial import cKDTree
    lat = lon = None
    for one in (run, latest()):
        if not one: continue
        a, b = _get(url('CLAT', one, 0)), _get(url('CLON', one, 0))
        if a and b: lat, lon = _values(a), _values(b); break
    if lat is None: raise SystemExit('ICON-EU : centres des cellules (CLAT, CLON) introuvables')

    def xyz(la, lo):
        la, lo = np.radians(la), np.radians(lo)
        return np.column_stack((np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)))

    tree = cKDTree(xyz(lat, lon))
    glon, glat = np.meshgrid(LON, LAT)
    dist, idx = tree.query(xyz(glat.ravel(), glon.ravel()))
    idx = idx.astype(np.int64)
    idx[dist > 2 * np.sin(np.radians(FAR) / 2)] = -1
    return idx.reshape(len(LAT), len(LON))


def regular(raw, run):
    """Un champ natif (message GRIB) sur la grille régulière : (lat, lon, valeurs[lat, lon]), NaN hors domaine."""
    v = _values(raw)
    idx = _nearest(run)
    out = np.full(idx.shape, np.nan)
    ok = idx >= 0
    out[ok] = v[idx[ok]]
    return LAT, LON, out
