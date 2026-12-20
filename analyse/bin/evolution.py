"""Évolution des centres d'action sur 24 h, pour la « Situation générale et évolution » du bulletin de NavIn, façon BMS
(Corban, 20/12/2026 : « il faudrait te rapprocher de ces prévisions de BMS », règle K8 de docs/METEO.md).
Pression au niveau de la mer du run IFS de l'analyse (RUN, miroir ouvert de l'ECMWF), toutes les 6 h, de l'échéance la plus
proche de maintenant à 24 h plus tard ; dépressions et anticyclones détectés sur une grille de 0,5° (extrêmes de la pression
lissée), sur l'Europe et l'Atlantique proche.
Sortie : data/evolution.json, {run, steps: [{step, valid, D: [{lat, lon, hpa}], A: [...]}]}. texte.py en suit les centres
proches de la zone. Usage : RUN=AAAAMMJJHH python3 -I bin/evolution.py"""
import os, json, time, datetime as dt, urllib.request
import numpy as np, eccodes
from scipy.ndimage import minimum_filter, maximum_filter, gaussian_filter

B = 'https://storage.googleapis.com/ecmwf-open-data/'
EVERY_H = 6          # une position toutes les 6 h, comme les cartes du BMS
SPAN_H = 24          # sur 24 h : la journée et la nuit du bulletin
BOX = dict(lat=(25, 72), lon=(-50, 40))
LIMITS = dict(D=1015, A=1020)


def get(url, rng=None):
    for i in range(6):
        try:
            rq = urllib.request.Request(url)
            if rng: rq.add_header('Range', 'bytes=%d-%d' % rng)
            with urllib.request.urlopen(rq, timeout=60) as r: return r.read()
        except Exception as e:
            if getattr(e, 'code', None) == 404: return None
            time.sleep(min(2 * 1.6 ** i, 20))
    return None


def msl(run, step):
    """La pression mer (hPa) du run à une échéance, grille 0,25° (lat 90 → -90, lon -180 → 180), ou None."""
    base = f"{B}{run:%Y%m%d}/{run:%H}z/ifs/0p25/oper/{run:%Y%m%d%H}0000-{step}h-oper-fc"
    idx = get(base + '.index')
    if idx is None: return None
    for line in idx.decode().splitlines():
        j = json.loads(line)
        if j['param'] == 'msl':
            g = get(base + '.grib2', (j['_offset'], j['_offset'] + j['_length'] - 1))
            if g is None: return None
            h = eccodes.codes_new_from_message(g)
            ni, nj = eccodes.codes_get(h, 'Ni'), eccodes.codes_get(h, 'Nj')
            v = eccodes.codes_get_values(h).reshape(nj, ni) / 100
            eccodes.codes_release(h)
            return v
    return None


LAT = 90 - 0.25 * np.arange(721)
LON = -180 + 0.25 * np.arange(1440)


def centres(m):
    """Dépressions et anticyclones de la boîte : extrêmes de la pression lissée sur 0,5°, valeur lue sur la grille fine."""
    M = gaussian_filter(m[::2, ::2], 1.0, mode=('nearest', 'wrap'))
    la, lo = LAT[::2], LON[::2]
    out = dict(D=[], A=[])
    for kind, f in (('D', minimum_filter), ('A', maximum_filter)):
        G = f(M, size=13, mode=('nearest', 'wrap'))
        for y, x in zip(*np.where(M == G)):
            if not (BOX['lat'][0] <= la[y] <= BOX['lat'][1] and BOX['lon'][0] <= lo[x] <= BOX['lon'][1]): continue
            if (M[y, x] < LIMITS['D']) if kind == 'D' else (M[y, x] > LIMITS['A']):
                out[kind].append(dict(lat=float(la[y]), lon=float(lo[x]), hpa=int(round(float(m[y * 2, x * 2])))))
    return out


def main():
    run = dt.datetime.strptime(os.environ['RUN'], '%Y%m%d%H')
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    s0 = max(0, int(round((now - run).total_seconds() / 3600 / 3)) * 3)
    steps = []
    for s in range(s0, s0 + SPAN_H + 1, EVERY_H):
        m = msl(run, s)
        if m is None: break
        c = centres(m)
        steps.append(dict(step=s, valid=(run + dt.timedelta(hours=s)).isoformat(), D=c['D'], A=c['A']))
    os.makedirs('data', exist_ok=True)
    json.dump(dict(run=run.strftime('%Y%m%d%H'), steps=steps), open('data/evolution.json', 'w'), ensure_ascii=False)
    print('evolution', len(steps), 'échéances')


if __name__ == '__main__': main()
