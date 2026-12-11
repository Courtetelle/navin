"""Géoréférencement des cartes DWD de surface avec fronts (ICON « tkb », +36 à +108 h) pour la visionneuse de NavIn
(règle H2, Corban 11/12/2026 : « terminer le job ») : les fronts sur les cartes annotées à l'échelle Europe, avec le lieu
consulté et le bateau posés par NavIn (G3). La carte DWD n'est pas modifiée.
Projection : stéréographique polaire nord, méridien central 10,02° E (celle des cartes « 500 hPa + pression mer » de
dwd_overlay.py), échelle et origine ajustées le 11/12/2026 sur le trait de côte d'une carte de 1 280 px (écart médian 2 px).
Le script REVÉRIFIE l'ajustement sur chaque carte (écart médian entre le trait de côte projeté et le bord des terres grises)
et n'écrit pas de géoréférencement au-delà de 3 px : la carte reste alors hors de la visionneuse.
Entrées : data/dwd.json et fig/dwd_tkb_*.jpg (dwd.py). Sorties : fig/dwd_tkb_<s>.geo.json (format de reperes.py) et
data/dwd_geo.json (carte, heure de validité, écart). Usage : python3 -I bin/dwd_geo.py (après dwd.py)."""
import datetime as dt, json, os
import numpy as np
from PIL import Image
import cartopy.crs as ccrs, cartopy.feature as cf
from scipy.ndimage import binary_erosion, distance_transform_edt

# ajustement du 11/12/2026 sur une carte de 1 280 × 910 px
FIT = dict(c=10.0187, s=1.61042847e-4, x0=813.418, y0=-174.079, w=1280)
DOMAIN = (-30.0, 45.0, 25.0, 72.0)   # celui de reperes.py
STEPS = 40
MAX_PX = 3.0
PR = ccrs.NorthPolarStereo(central_longitude=FIT['c'], true_scale_latitude=60); PC = ccrs.PlateCarree()


def params(w):
    k = w / FIT['w']
    return FIT['s'] * k, FIT['x0'] * k, FIT['y0'] * k


def ecart(img, s, x0, y0):
    """Écart médian (px) entre le trait de côte projeté et le bord des terres grises de la carte."""
    a = np.asarray(img.convert('RGB')).astype(int); h, w, _ = a.shape
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    land = (abs(r - g) < 12) & (abs(g - b) < 12) & (r > 195) & (r < 240)
    edge = land & ~binary_erosion(land, iterations=1)
    dist = distance_transform_edt(~edge)
    pts = []
    for geom in cf.COASTLINE.with_scale('110m').geometries():
        for line in getattr(geom, 'geoms', [geom]):
            xy = np.asarray(line.coords)
            for p, q in zip(xy[:-1], xy[1:]):
                n = max(2, int(np.hypot(*(q - p)) / 0.3))
                pts.extend(p + (q - p) * t for t in np.linspace(0, 1, n, endpoint=False))
    pts = np.array(pts); pts = pts[(pts[:, 1] > 25) & (pts[:, 1] < 75) & (pts[:, 0] > -70) & (pts[:, 0] < 50)]
    q = PR.transform_points(PC, pts[:, 0], pts[:, 1])[:, :2]
    u = s * q[:, 0] + x0; v = -s * q[:, 1] + y0
    ok = (u >= 5) & (u < w - 5) & (v >= 5) & (v < h - 140)   # le cartouche du DWD est en bas
    if ok.sum() < 300: return 99.0
    return float(np.median(dist[v[ok].astype(int), u[ok].astype(int)]))


def georef(w, h, s, x0, y0):
    """La grille latitude/longitude → pixel, au format de reperes.py (rangées depuis le sud)."""
    lo0, lo1, la0, la1 = DOMAIN
    dlon = (lo1 - lo0) / STEPS; dlat = (la1 - la0) / STEPS
    nlon = int(round((lo1 - lo0) / dlon)) + 1; nlat = int(round((la1 - la0) / dlat)) + 1
    LON, LAT = np.meshgrid(lo0 + dlon * np.arange(nlon), la0 + dlat * np.arange(nlat))
    q = PR.transform_points(PC, LON.ravel(), LAT.ravel())[:, :2]
    X = s * q[:, 0] + x0; Y = -s * q[:, 1] + y0
    inside = (X >= 0) & (X <= w) & (Y >= 0) & (Y <= h)
    r = lambda vals: [round(float(t), 1) if ok else None for t, ok in zip(vals, inside)]
    return dict(w=w, h=h, frame=[0.0, 0.0, float(w), float(h)], lon0=lo0, lat0=la0, dlon=round(dlon, 5),
                dlat=round(dlat, 5), nlon=nlon, nlat=nlat, x=r(X), y=r(Y))


def main():
    D = json.load(open('data/dwd.json')) if os.path.exists('data/dwd.json') else {}
    out = []
    for s_ in (36, 60, 84, 108):
        d = D.get(f'tkb_{s_}')
        if not d or not os.path.exists(d['fichier']): continue
        img = Image.open(d['fichier']); w, h = img.size
        s, x0, y0 = params(w)
        e = ecart(img, s, x0, y0)
        name = os.path.splitext(os.path.basename(d['fichier']))[0]
        run = dt.datetime.strptime(d['base'], '%Y%m%d%H%M'); valid = run + dt.timedelta(hours=s_)
        print('dwd_geo', name, valid, f'écart {e:.1f} px', flush=True)
        if e > MAX_PX: continue
        json.dump(georef(w, h, s, x0, y0), open(f'fig/{name}.geo.json', 'w'), separators=(',', ':'))
        out.append(dict(fichier=name, valid=valid.strftime('%Y-%m-%dT%H:00Z'), run=run.strftime('%Y-%m-%dT%H:00Z'),
                        ecart=round(e, 1), source=d.get('source')))
    json.dump(dict(cartes=out), open('data/dwd_geo.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
