"""Plans et coupes des vents régionaux, couche 3 du bulletin de NavIn (recadrage des bulletins, lot 4 ; règles H4, H7 et Q9
de Corban, 3/12/2026) : bise, joran, vaudaire et fœhn (Léman et lacs suisses) ; mistral, tramontane et vent d'est
(golfe du Lion et Provence). Reprend vents_regionaux.py (consigne permanente du 13/11/2026) avec deux changements :
- H4 : chaque vent est décrit depuis son vrai lieu d'origine (la bise vient de plus loin que Zurich). L'axe de la coupe part
  de la source de l'air, l'anticyclone qui la pousse, puis suit le couloir jusqu'à sa sortie ; jamais la ligne droite A–D.
  La dépression D est située sur le plan.
- Q9 : bise, mistral, tramontane, joran, vaudaire, vent d'est, et le fœhn.
Déclencheur : toutes les conditions du vent (écart de pression entre deux lieux, vent du modèle à un niveau, dans un secteur),
à une échéance au moins du jour, de J à J+4 ; pour chaque jour déclenché, l'échéance la plus forte. Ce sont des règles
empiriques de NavIn appliquées aux champs IFS, écrites dans la page ; rien d'autre n'est supposé.
Sorties (dossier courant) :
  fig/vent_<id>_<AAAAMMJJHH>_plan_{base,annot}.png   plan, géoréférencé par reperes.py (fig/<nom>.geo.json)
  fig/vent_<id>_<AAAAMMJJHH>_coupe_{base,annot}.png  coupe le long de l'axe, du sol à 500 hPa (≈ 5 600 m)
  data/vents.json                                     les vents de la zone, les jours déclenchés, leurs phrases à mots fixes (H7)
Usage : ZONE='<json>' RUN=<IFS AAAAMMJJHH> python3 -I bin/vents.py"""
import os, sys, json, math, datetime as dt, concurrent.futures as cf
from zoneinfo import ZoneInfo
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, eccodes
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt, matplotlib.patheffects as pe
from scipy.ndimage import gaussian_filter, minimum_filter, maximum_filter
from scipy.interpolate import RegularGridInterpolator
import featlib
import geo
from geo import situer, dist, cap
import reperes  # le lieu de la zone sur le plan et son géoréférencement (G3, lot 3c)
import heures  # heure locale sans sa zone, heures UTC en rouge (F22, 12/12/2026)

KN = 1.943844
LEVS = [1000, 925, 850, 700, 600, 500]
PARIS = ZoneInfo('Europe/Paris'); UTC = dt.timezone.utc
W3 = [pe.withStroke(linewidth=3, foreground='white')]

# ---------------------------------------------------------------- les vents (Q9) et leur déclencheur
LAC = (45.6, 48.2, 5.4, 10.6)    # Léman, Plateau suisse et lacs du nord des Alpes
PROV = (41.5, 44.7, 2.5, 8.5)    # golfe du Lion, Provence et Côte d'Azur
VENTS = {
 'bise': dict(nom='Bise', article="la bise", fem=True, zone=LAC, secteur_zone=(20, 100), froid=True,
   cond=[('dp', (47.46, 8.55, 'Zurich'), (46.24, 6.10, 'Genève'), 2.0, 4.0),
         ('vent', 'sfc', [(46.45, 6.50, 'au large de Morges'), (46.30, 6.25, 'sur le Petit-Lac')], (20, 100), 8, 18)],
   boxA=(46, 68, -15, 35), boxD=(34, 47, -10, 25), extent=(-2, 16, 42.5, 55),
   couloir=[(47.65, 9.35, 'lac de Constance'), (47.37, 8.54, 'Zurich'), (46.95, 7.45, 'Berne'), (46.51, 6.50, 'Morges'),
            (46.20, 6.14, 'Genève')],
   nom_couloir='le Plateau suisse, entre le Jura et les Alpes',
   massifs=[('Jura', 47.2, 6.9), ('Alpes', 46.55, 8.3), ('Forêt-Noire', 48.3, 8.05, 'left'), ('Vosges', 48.3, 7.15, 'right')],
   mecanisme=("air froid et dense de basse altitude, venu du nord-est, piégé sous une inversion entre le Jura et les Alpes : "
              "il est canalisé sur le Plateau et accélère vers Genève, où le couloir se resserre")),
 'joran': dict(nom='Joran', article="le joran", fem=False, zone=LAC, secteur_zone=(280, 360), froid=True, chute=True,
   cond=[('vent', 850, [(46.62, 6.20, 'au-dessus du Jura vaudois')], (290, 360), 15, 25),
         ('dp', (47.24, 6.02, 'Besançon'), (46.24, 6.10, 'Genève'), 1.0, 3.0)],
   boxA=(36, 56, -25, 8), boxD=(45, 64, 4, 32), extent=(-2, 14, 42.5, 52),
   couloir=[(47.09, 5.49, 'Dole'), (46.75, 5.91, 'Champagnole'), (46.55, 6.25, 'col du Marchairuz'), (46.40, 6.42, 'Léman')],
   nom_couloir='la crête du Jura, puis la pente qui plonge sur le Léman',
   massifs=[('Jura', 46.75, 6.15), ('Alpes', 46.2, 7.6), ('Vosges', 48.1, 7.0)],
   mecanisme=("air froid du nord-ouest, souvent derrière un front froid, qui franchit la crête du Jura puis plonge sur le Léman : "
              "vent de chute, qui arrive d'un coup et forcit près de la rive suisse")),
 'vaudaire': dict(nom='Vaudaire', article="la vaudaire", fem=True, zone=LAC, secteur_zone=(100, 200), froid=False, chute=True,
   cond=[('dp', (45.07, 7.69, 'Turin'), (46.24, 6.10, 'Genève'), 4.0, 8.0),
         ('vent', 700, [(45.87, 7.17, 'au-dessus du Grand-Saint-Bernard')], (120, 250), 15, 30)],
   boxA=(36, 52, 6, 30), boxD=(38, 60, -25, 8), extent=(2, 13, 43, 49.5),
   couloir=[(45.47, 7.88, 'Ivrée'), (45.74, 7.32, 'Aoste'), (45.87, 7.17, 'Grand-Saint-Bernard'), (46.10, 7.07, 'Martigny'),
            (46.22, 7.00, 'Saint-Maurice'), (46.40, 6.93, 'Villeneuve'), (46.44, 6.82, 'Haut-Lac')],
   nom_couloir='le col du Grand-Saint-Bernard, puis la vallée du Rhône de Martigny au Haut-Lac',
   massifs=[('Alpes valaisannes', 46.1, 7.45, 'left'), ('Mont Blanc', 45.83, 6.8, 'right'), ('plaine du Pô', 45.1, 8.6)],
   mecanisme=("fœhn du sud : l'air de la plaine du Pô monte sur le versant italien et y perd son humidité, franchit les Alpes, "
              "puis redescend la vallée du Rhône en se réchauffant ; il débouche sur le Haut-Lac, chaud, sec et en rafales")),
 'foehn': dict(nom='Fœhn', article="le fœhn", fem=False, zone=LAC, secteur_zone=(100, 220), froid=False, chute=True,
   cond=[('dp', (46.00, 8.96, 'Lugano'), (47.46, 8.55, 'Zurich'), 4.0, 8.0),
         ('vent', 700, [(46.56, 8.57, 'au-dessus du Gothard')], (140, 250), 15, 30)],
   boxA=(36, 52, 6, 30), boxD=(38, 60, -25, 8), extent=(3, 14, 43, 50),
   couloir=[(45.46, 9.19, 'Milan'), (46.00, 8.96, 'Lugano'), (46.19, 9.02, 'Bellinzone'), (46.56, 8.57, 'Gothard'),
            (46.88, 8.64, 'Altdorf'), (47.05, 8.31, 'Lucerne'), (47.37, 8.54, 'Zurich')],
   nom_couloir="le col du Gothard, puis la vallée de la Reuss jusqu'aux lacs de Lucerne et de Zurich",
   massifs=[('Alpes', 46.45, 9.6), ('Jura', 47.0, 6.6), ('plaine du Pô', 45.15, 9.6)],
   mecanisme=("air de la plaine du Pô poussé contre les Alpes : il monte, se refroidit et perd son humidité en pluie sur le versant "
              "sud, franchit la crête puis redescend les vallées du nord en se réchauffant ; vent chaud, sec et en rafales")),
 'mistral': dict(nom='Mistral', article="le mistral", fem=False, zone=PROV, secteur_zone=(270, 360), froid=True,
   cond=[('dp', (45.73, 5.08, 'Lyon'), (43.44, 5.22, 'Marignane'), 3.0, 6.0),
         ('vent', 'sfc', [(43.00, 5.90, 'au large de Toulon'), (42.90, 4.90, "à l'est du golfe du Lion")], (270, 360), 15, 28)],
   boxA=(40, 58, -25, 8), boxD=(36, 48, 6, 22), extent=(-8, 14, 38, 52),
   couloir=[(46.20, 4.85, 'Mâcon'), (45.76, 4.84, 'Lyon'), (44.93, 4.89, 'Valence'), (44.56, 4.75, 'Montélimar'),
            (43.95, 4.81, 'Avignon'), (43.44, 5.22, 'Marignane'), (42.80, 5.40, 'golfe du Lion')],
   nom_couloir='la vallée du Rhône, entre le Massif central et les Alpes',
   massifs=[('Massif central', 45.2, 3.2), ('Alpes', 45.0, 6.6), ('Cévennes', 44.2, 3.75), ('Pyrénées', 42.7, 0.8)],
   mecanisme=("air froid et sec du nord-ouest, entre l'anticyclone à l'ouest et les basses pressions à l'est, souvent une dépression "
              "du golfe de Gênes : il est canalisé "
              "entre le Massif central et les Alpes, accélère en descendant la vallée du Rhône et s'étale en éventail sur la mer")),
 'tramontane': dict(nom='Tramontane', article="la tramontane", fem=True, zone=PROV, secteur_zone=(270, 360), froid=True,
   cond=[('dp', (43.63, 1.37, 'Toulouse'), (42.74, 2.87, 'Perpignan'), 3.0, 6.0),
         ('vent', 'sfc', [(43.00, 3.30, 'au large de Leucate'), (42.60, 3.40, "à l'ouest du golfe du Lion")], (270, 350), 15, 28)],
   boxA=(40, 58, -25, 6), boxD=(36, 48, 4, 22), extent=(-8, 12, 38, 50),
   couloir=[(43.95, 0.60, 'Auch'), (43.60, 1.44, 'Toulouse'), (43.32, 1.95, 'seuil de Lauragais'), (43.21, 2.35, 'Carcassonne'),
            (43.18, 3.00, 'Narbonne'), (42.85, 3.60, 'golfe du Lion')],
   nom_couloir='le seuil de Lauragais, entre les Pyrénées et le Massif central',
   massifs=[('Pyrénées', 42.75, 1.3), ('Montagne Noire', 43.45, 2.25), ('Massif central', 44.6, 3.0)],
   mecanisme=("air froid de l'ouest ou du nord-ouest canalisé par le seuil de Lauragais, entre les Pyrénées et le Massif central, "
              "qui accélère en descendant vers le Roussillon et la mer")),
 'vent-est': dict(nom="Vent d'est", article="le vent d'est", fem=False, zone=PROV, secteur_zone=(40, 140), froid=False,
   cond=[('dp', (44.40, 8.93, 'Gênes'), (43.30, 5.37, 'Marseille'), 1.0, 4.0),
         ('vent', 'sfc', [(42.96, 6.20, 'au sud de Porquerolles'), (43.15, 6.80, 'au large de Saint-Tropez')], (40, 140), 15, 25)],
   boxA=(40, 58, 5, 32), boxD=(30, 46, -15, 8), extent=(-4, 16, 37, 49),
   couloir=[(44.40, 8.93, 'Gênes'), (43.70, 7.27, 'Nice'), (43.10, 6.55, 'Saint-Tropez'), (42.98, 6.20, 'Porquerolles'),
            (43.00, 5.75, 'Toulon')],
   nom_couloir="la côte, de la mer Ligure aux îles d'Hyères, au pied des Alpes du Sud",
   massifs=[('Alpes du Sud', 44.25, 6.9), ('Maures', 43.28, 6.35), ('Apennins', 44.4, 9.9)],
   mecanisme=("air humide de la mer Ligure, poussé par les hautes pressions de l'Italie ou de l'Europe centrale vers une dépression "
              "d'Espagne ou du golfe du Lion : il longe la côte au pied des Alpes du Sud et des Maures")),
}

# ---------------------------------------------------------------- mots
ROSE = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO']
def rose(d): return ROSE[int(((d + 11.25) % 360) // 22.5)]
def fr(x, n=0): return f"{x:.{n}f}".replace('.', ',').replace('-', '−')
def signe(x, n=1): return ('+' if x >= 0 else '') + fr(x, n)
def milliers(x): return f"{int(round(x)):,}".replace(',', ' ')
def m50(x): return milliers(round(x / 50) * 50)
J = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
def paris(t): return t.replace(tzinfo=UTC).astimezone(PARIS)
def quand(t): return heures.local(t)   # « sam. 12/12 14:00 » (F3, F22)
def dans_secteur(d, sec):
    a, b = sec
    return (a <= d <= b) if a <= b else (d >= a or d <= b)
def direction(u, v): return (270 - math.degrees(math.atan2(v, u))) % 360
def accord(V, m, f): return f if V['fem'] else m

# ---------------------------------------------------------------- téléchargement (miroir GCS du run ouvert ECMWF)
LAT = 90 - np.arange(721) * 0.25
LON = -180 + np.arange(1440) * 0.25

def _decode(g):
    h = eccodes.codes_new_from_message(g)
    a = eccodes.codes_get_values(h).reshape(eccodes.codes_get(h, 'Nj'), eccodes.codes_get(h, 'Ni')); eccodes.codes_release(h)
    return a

def telecharger(run, step, keys):
    """Les champs `keys` ((param, niveau ou 'sfc'), …) d'une échéance, ou None si elle n'est pas publiée."""
    url = featlib.idx_url(run, step)
    idx = featlib._get(url)
    if idx is None: return None
    jobs = []
    for L in idx.decode().splitlines():
        j = json.loads(L); k = (j['param'], j.get('levelist', 'sfc'))
        if k in keys: jobs.append((k, j['_offset'], j['_length']))
    with cf.ThreadPoolExecutor(8) as ex:
        res = list(ex.map(lambda q: (q[0], featlib._get(url.replace('.index', '.grib2'), (q[1], q[1] + q[2] - 1))), jobs))
    out = {f"{k[0]}{'' if k[1] == 'sfc' else k[1]}": _decode(g) for k, g in res if g}
    return out if len(out) == len(keys) else None

def interp(field, pts):
    f = RegularGridInterpolator((LAT[::-1], LON), field[::-1], bounds_error=False)
    return f(np.array(pts))

# ---------------------------------------------------------------- déclencheur
def niveau(lev): return 'à 10 m' if lev == 'sfc' else f'à {lev} hPa'

def evaluer(V, F):
    """Chaque condition du vent à une échéance : sa valeur, atteinte ou non ; le vent est déclenché si toutes le sont."""
    res, score = [], []
    for c in V['cond']:
        if c[0] == 'dp':
            _, a, b, smin, sfort = c
            pa, pb = interp(F['msl'], [a[:2], b[:2]]) / 100
            d = float(pa - pb)
            res.append(dict(kind='dp', de=a[2], a=b[2], hpa=round(d, 2), seuil=smin, fort=sfort, ok=d >= smin, tres=d >= sfort))
            score.append(d / smin)
        else:
            _, lev, pts, sec, vmin, vfort = c
            ku, kv = ('10u', '10v') if lev == 'sfc' else (f'u{lev}', f'v{lev}')
            best = None
            for la, lo, ou in pts:
                u, v = float(interp(F[ku], [(la, lo)])[0]), float(interp(F[kv], [(la, lo)])[0])
                o = dict(ou=ou, lat=la, lon=lo, kn=math.hypot(u, v) * KN, dir=direction(u, v))
                o['ok'] = o['kn'] >= vmin and dans_secteur(o['dir'], sec)
                if best is None or (o['ok'], o['kn']) > (best['ok'], best['kn']): best = o
            res.append(dict(kind='vent', niveau=lev, ou=best['ou'], lat=best['lat'], lon=best['lon'], kn=round(best['kn'], 1),
                            dir=round(best['dir']), secteur=list(sec), seuil=vmin, fort=vfort, ok=best['ok'], tres=best['ok'] and best['kn'] >= vfort))
            score.append(best['kn'] / vmin if best['ok'] else 0)
    ok = all(r['ok'] for r in res)
    return dict(conds=res, declenche=ok, fort=ok and any(r['tres'] for r in res), score=float(np.mean(score)))

def regle(V):
    """La règle du vent, en mots fixes."""
    out = []
    for c in V['cond']:
        if c[0] == 'dp': out.append(f"{c[1][2]} − {c[2][2]} ≥ +{fr(c[3])} hPa")
        else:
            lieux = ' ou '.join(p[2] for p in c[2])
            out.append(f"vent du modèle {niveau(c[1])} {lieux} de {c[3][0]} à {c[3][1]}°, ≥ {c[4]} nd")
    return ' et '.join(out)

# ---------------------------------------------------------------- centres d'action
def centres(F, V, sortie):
    """A (la source de l'air) et D : centres FERMÉS (extremums locaux de la pression mer lissée) dans leurs boîtes, A le plus
    proche du début du couloir, D le plus proche de la sortie ; à défaut, le maximum ou le minimum de la boîte (« en bord de zone »)."""
    m = gaussian_filter(F['msl'] / 100, 2)
    def choisir(b, fn, sign, la0, lo0):
        i = np.where((LAT >= b[0]) & (LAT <= b[1]))[0]; j = np.where((LON >= b[2]) & (LON <= b[3]))[0]
        sub = m[np.ix_(i, j)]; ext = fn(m, size=13)[np.ix_(i, j)]
        cand = [(dist(LAT[i[a]], LON[j[c]], la0, lo0), a, c) for a, c in zip(*np.where(sub == ext))
                if 2 <= a < len(i) - 2 and 2 <= c < len(j) - 2 and sign * (sub[a, c] - 1013) > 0]
        if cand: _, a, c = min(cand); ferme = True
        else: a, c = np.unravel_index(np.argmax(sign * sub), sub.shape); ferme = False
        la, lo = float(LAT[i[a]]), float(LON[j[c]])
        return dict(lat=la, lon=lo, hpa=float(sub[a, c]), ferme=ferme, ou=situer(la, lo))
    A = choisir(V['boxA'], maximum_filter, 1, V['couloir'][0][0], V['couloir'][0][1])
    D = choisir(V['boxD'], minimum_filter, -1, sortie[0], sortie[1])
    return A, D

# ---------------------------------------------------------------- axe (H4) : la source A, puis le couloir jusqu'à la sortie
def gc(la1, lo1, la2, lo2, n):
    """n points sur le grand cercle de (la1, lo1) à (la2, lo2)."""
    p1, l1, p2, l2 = map(math.radians, (la1, lo1, la2, lo2))
    v1 = np.array([math.cos(p1) * math.cos(l1), math.cos(p1) * math.sin(l1), math.sin(p1)])
    v2 = np.array([math.cos(p2) * math.cos(l2), math.cos(p2) * math.sin(l2), math.sin(p2)])
    om = math.acos(max(-1, min(1, float(v1 @ v2))))
    if om < 1e-9: return np.array([(la1, lo1)] * n)
    f = np.linspace(0, 1, n)[:, None]
    v = (np.sin((1 - f) * om) * v1 + np.sin(f * om) * v2) / math.sin(om)
    return np.column_stack([np.degrees(np.arcsin(v[:, 2])), np.degrees(np.arctan2(v[:, 1], v[:, 0]))])

def noeuds(A, V):
    """L'axe de la coupe (H4) : la source A, puis le couloir jusqu'à sa sortie. Le couloir commence au point le plus proche de A
    quand A est déjà au-dessus du couloir (pas de retour en arrière). Quand A est loin, la coupe commence sur la route de A, à
    max(300 km, deux fois la longueur du couloir) du couloir, pour que le couloir garde sa place sur la coupe ; le plan trace
    toute la route depuis A. Retourne les nœuds et la distance de A au début de la coupe (0 si la coupe part de A)."""
    co = V['couloir']
    k = min(range(len(co) - 1), key=lambda q: dist(A['lat'], A['lon'], co[q][0], co[q][1]))
    if k and dist(A['lat'], A['lon'], co[k][0], co[k][1]) >= dist(co[0][0], co[0][1], co[k][0], co[k][1]): k = 0
    co = list(co[k:])
    long_co = sum(dist(*co[q][:2], *co[q + 1][:2]) for q in range(len(co) - 1))
    ap = dist(A['lat'], A['lon'], co[0][0], co[0][1]); ap_max = max(300.0, 2 * long_co)
    if ap <= ap_max: return [(A['lat'], A['lon'], 'A')] + co, 0.0
    g = gc(co[0][0], co[0][1], A['lat'], A['lon'], 400)
    q = int(round(ap_max / ap * 399))
    return [(float(g[q, 0]), float(g[q, 1]), 'vers A')] + co, ap - ap_max

def axe(nodes, N):
    """N points régulièrement espacés le long de la ligne brisée des nœuds ; latitude, longitude, distance depuis A (km)."""
    seg = [dist(*nodes[k][:2], *nodes[k + 1][:2]) for k in range(len(nodes) - 1)]
    L = sum(seg); s = np.linspace(0, L, N); cum = np.concatenate([[0], np.cumsum(seg)])
    lat = np.empty(N); lon = np.empty(N)
    for k in range(len(seg)):
        m = (s >= cum[k] - 1e-6) & (s <= cum[k + 1] + 1e-6)
        g = gc(*nodes[k][:2], *nodes[k + 1][:2], 400); f = (s[m] - cum[k]) / max(seg[k], 1e-6)
        idx = np.clip((f * 399).round().astype(int), 0, 399); lat[m] = g[idx, 0]; lon[m] = g[idx, 1]
    return lat, lon, s, L, cum

# ---------------------------------------------------------------- plan
def _carte(ext):
    """La figure du plan, à la forme du cadre : 9,4 pouces de carte au plus en largeur, 7,6 en hauteur ; 0,8 pouce en haut
    pour les titres et 0,95 en bas pour l'échelle des couleurs."""
    import cartopy.crs as ccrs
    proj = ccrs.LambertConformal(central_longitude=(ext[0] + ext[1]) / 2, central_latitude=(ext[2] + ext[3]) / 2,
                                 standard_parallels=(ext[2] + 3, ext[3] - 3))
    fig = plt.figure(figsize=(9.6, 9.2), dpi=110)
    ax = fig.add_axes([0, 0, 1, 1], projection=proj)
    ax.set_extent(ext, ccrs.PlateCarree())
    x0, x1 = ax.get_xlim(); y0, y1 = ax.get_ylim(); r = (y1 - y0) / (x1 - x0)
    aw, ah = 9.4, 9.4 * r
    if ah > 7.6: aw, ah = 7.6 / r, 7.6
    W, H = max(aw + 0.2, 7.2), ah + 1.75
    fig.set_size_inches(W, H)
    ax.set_position([(W - aw) / 2 / W, 0.95 / H, aw / W, ah / H])
    return fig, ax

def plan(name, V, F, Zs, A, D, ev, nodes, avant, titre):
    import cartopy.crs as ccrs, cartopy.feature as cfe
    P = ccrs.PlateCarree(); e0 = V['extent']
    # le cadre s'élargit pour montrer A et D, sans dépasser 1,6 fois le cadre du vent (24° sur 16° au moins) ; au-delà, une
    # flèche au bord du plan dit où est le centre (le texte le situe par un lieu)
    w0, h0 = max(1.6 * (e0[1] - e0[0]), 24), max(1.6 * (e0[3] - e0[2]), 16)
    ext, loin = list(e0), []
    for c_ in (A, D):
        t_ = [min(ext[0], c_['lon'] - 3), max(ext[1], c_['lon'] + 3), min(ext[2], c_['lat'] - 2.5), max(ext[3], c_['lat'] + 2.5)]
        if t_[1] - t_[0] <= w0 and t_[3] - t_[2] <= h0: ext = t_
        else: loin.append(c_)
    ext = tuple(ext)
    i = (LAT >= ext[2] - 4) & (LAT <= ext[3] + 4); j = (LON >= ext[0] - 6) & (LON <= ext[1] + 6)
    la, lo = LAT[i], LON[j]
    msl = gaussian_filter(F['msl'][np.ix_(i, j)] / 100, 1.2)
    sp = np.hypot(F['10u'], F['10v'])[np.ix_(i, j)] * KN
    oro = np.clip(Zs[np.ix_(i, j)] / 9.80665, 0, None)
    fig, ax = _carte(ext)
    # --- carte de base : relief du modèle, vent à 10 m, isobares (IFS seul)
    ax.contourf(lo, la, oro, levels=[200, 500, 1000, 1500, 2000, 3000], colors=['#e8e2d4', '#d9cfb8', '#c6b796', '#b09d78', '#957f5b'],
                transform=P, zorder=1, extend='max')
    cs = ax.contourf(lo, la, sp, levels=[10, 15, 20, 25, 30, 35, 40, 50], cmap='YlOrRd', alpha=0.55, transform=P, zorder=2, extend='max')
    c = ax.contour(lo, la, msl, levels=np.arange(950, 1056, 2), colors='#203040', linewidths=0.8, transform=P, zorder=3)
    ax.clabel(c, fmt='%d', fontsize=7.5)
    ax.add_feature(cfe.COASTLINE.with_scale('50m'), lw=0.6, zorder=4)
    ax.add_feature(cfe.BORDERS.with_scale('50m'), lw=0.4, ls=':', zorder=4)
    ax.add_feature(cfe.LAKES.with_scale('10m'), fc='#cfe3f0', ec='#5b7c99', lw=0.4, zorder=4)
    sk = max(4, int(round((ext[1] - ext[0]) / 3.2)))
    uu = F['10u'][np.ix_(i, j)][::sk, ::sk] * KN; vv = F['10v'][np.ix_(i, j)][::sk, ::sk] * KN
    ax.barbs(lo[::sk], la[::sk], uu, vv, length=4.8, lw=0.5, color='#333', transform=P, zorder=5)
    W, H = fig.get_size_inches()
    heures.ligne(fig, 0.1 / W, 1 - 0.12 / H, titre, fontsize=10.5, weight='bold', va='top')
    fig.text(0.1 / W, 1 - 0.42 / H, 'Vent moyen à 10 m (nd, couleurs et barbules) · pression au niveau de la mer (hPa, traits) · relief du modèle (beige)',
             fontsize=8.5, va='top')
    cax = fig.add_axes([0.2, 0.46 / H, 0.6, 0.14 / H]); cb = fig.colorbar(cs, cax=cax, orientation='horizontal')
    cb.set_label('Vent moyen à 10 m (nd)', fontsize=8.5); cb.ax.tick_params(labelsize=8)
    fig.savefig(f'fig/{name}_plan_base.png')
    # --- annotations, sur la même figure (même géométrie, même géoréférencement)
    tr = P._as_mpl_transform(ax)
    for c_, col, lab in ((A, '#1f4fb4', 'A'), (D, '#c0262d', 'D')):
        if c_ in loin:   # hors du plan : flèche au bord, vers le centre
            mid = ((ext[2] + ext[3]) / 2, (ext[0] + ext[1]) / 2)
            g = gc(mid[0], mid[1], c_['lat'], c_['lon'], 300)
            inside = [q for q in g if ext[0] + 1.2 <= q[1] <= ext[1] - 1.2 and ext[2] + 1.0 <= q[0] <= ext[3] - 1.0]
            e_, b_ = inside[-1], inside[max(len(inside) - 25, 0)]
            ax.annotate('', xy=(e_[1], e_[0]), xytext=(b_[1], b_[0]), xycoords=tr, textcoords=tr,
                        arrowprops=dict(arrowstyle='-|>', color=col, lw=3, mutation_scale=22), zorder=20)
            ax.text(b_[1], b_[0], f"{lab} {c_['hpa']:.0f} hPa\n(hors du plan)", color=col, fontsize=9.5, weight='bold', ha='center',
                    va='center', transform=P, zorder=21, path_effects=W3, clip_on=True)
            continue
        ax.text(c_['lon'], c_['lat'], lab, color=col, fontsize=28, weight='bold', ha='center', va='center', transform=P, zorder=20,
                path_effects=W3, clip_on=True)
        ax.text(c_['lon'] + 1.0, c_['lat'] + 0.5, f"{c_['hpa']:.0f} hPa", color=col, fontsize=10, weight='bold', ha='left', va='bottom',
                transform=P, zorder=20, path_effects=W3, clip_on=True)
    cl = [q[1] for q in V['couloir']]; ca = [q[0] for q in V['couloir']]
    ax.plot(cl, ca, color='#0a7d6b', lw=10, alpha=0.35, solid_capstyle='round', transform=P, zorder=12)
    la_x, lo_x, s_x, L_x, _ = axe(nodes, 300)
    if avant:   # la route depuis A, hors de la coupe
        g = gc(A['lat'], A['lon'], nodes[0][0], nodes[0][1], 200)
        ax.plot(g[:, 1], g[:, 0], color='#6b2f8f', lw=2, ls=(0, (4, 3)), transform=P, zorder=15)
    ax.plot(lo_x, la_x, color='#6b2f8f', lw=2.6, transform=P, zorder=15)
    ax.annotate('', xy=(lo_x[-1], la_x[-1]), xytext=(lo_x[-6], la_x[-6]), xycoords=tr, textcoords=tr,
                arrowprops=dict(arrowstyle='-|>', color='#6b2f8f', lw=2.6, mutation_scale=20), zorder=15)
    step = 100 if L_x < 600 else 250 if L_x < 1500 else 500
    for km in np.arange(step, L_x - step / 3, step):   # graduations de l'axe de la coupe, km depuis A
        k_ = int(np.argmin(np.abs(s_x - km)))
        ax.plot(lo_x[k_], la_x[k_], 'o', ms=4.5, color='#6b2f8f', transform=P, zorder=16)
        ax.text(lo_x[k_], la_x[k_] + 0.25, f"{milliers(km)} km", color='#6b2f8f', fontsize=8, ha='center', va='bottom', transform=P,
                zorder=16, path_effects=W3, clip_on=True)
    for n_, la_, lo_, *ha in V['massifs']:
        ax.text(lo_, la_, n_, color='#6d5534', fontsize=9, style='italic', ha=ha[0] if ha else 'center', va='center', transform=P,
                zorder=19, path_effects=W3, clip_on=True)
    for r in ev['conds']:   # les lieux du déclencheur
        if r['kind'] == 'dp':
            for nm in (r['de'], r['a']):
                q = next(x for c_ in V['cond'] if c_[0] == 'dp' for x in c_[1:3] if x[2] == nm)
                ax.plot(q[1], q[0], 's', ms=6, mfc='white', mec='#6b2f8f', mew=1.6, transform=P, zorder=22)
        else:
            a_ = math.radians(r['dir'])
            ax.annotate('', xy=(r['lon'], r['lat']), xytext=(r['lon'] - 1.3 * math.sin(a_), r['lat'] - 1.0 * math.cos(a_)),
                        xycoords=tr, textcoords=tr, arrowprops=dict(arrowstyle='-|>', color='#8a1c12', lw=2.4, mutation_scale=18), zorder=22)
            ax.text(r['lon'], r['lat'] - 0.45, f"{rose(r['dir'])} {r['kn']:.0f} nd {niveau(r['niveau'])}", color='#8a1c12', fontsize=9,
                    weight='bold', ha='center', va='top', transform=P, zorder=22, path_effects=W3, clip_on=True)
    dp = next((r for r in ev['conds'] if r['kind'] == 'dp'), None)
    leg = [f"Couloir (vert) : {V['nom_couloir']}",
           (f"Axe de la coupe (violet, km) : de la source A au couloir, puis jusqu'à la sortie ({milliers(L_x)} km)" if not avant else
            f"Axe de la coupe (violet, km) : {milliers(L_x)} km jusqu'à la sortie ; pointillé : route depuis A, {milliers(avant)} km de plus")]
    if dp: leg.append(f"Écart de pression {dp['de']} − {dp['a']} (carrés) : {signe(dp['hpa'])} hPa")
    leg.append(f"Écart A − D : {fr(A['hpa'] - D['hpa'])} hPa")
    ax.text(0.01, 0.01, '\n'.join(leg), transform=ax.transAxes, fontsize=8.5, ha='left', va='bottom', zorder=25, color='#222',
            bbox=dict(boxstyle='round,pad=0.4', fc='white', ec='#888', alpha=0.92))
    fig.savefig(f'fig/{name}_plan_annot.png'); plt.close(fig)

# ---------------------------------------------------------------- coupe
def coupe(name, V, F, Zs, nodes, titre):
    """Coupe le long de l'axe (H4), du sol à 500 hPa : vent dans le sens de l'axe, θ, humidité, relief ; annotations : sommet de
    la couche froide (vents froids), vent maximal (sous le vent de la crête pour un vent de chute), air qui monte et qui descend."""
    lee = V.get('chute', False)
    N = 140
    lat, lon, s, L, cum_n = axe(nodes, N)
    xy = list(zip(lat, lon))
    # repères sous l'axe : la source, les lieux du couloir, puis les villes de geo.py à moins de 100 km de l'axe
    rep = {nodes[0][2]: 0.0}
    for k, q in enumerate(nodes[1:], 1): rep.setdefault(q[2], float(cum_n[k]))
    for n, la_, lo_ in geo.P:
        d_ = [dist(la_, lo_, a_, o_) for a_, o_ in xy]; k = int(np.argmin(d_))
        if d_[k] < 100 and 0.04 * L < s[k] < 0.96 * L and n not in rep: rep[n] = float(s[k])
    reps = []
    for n, x in sorted(rep.items(), key=lambda q: q[1]):
        if n in [q[2] for q in nodes] or all(abs(x - y) > 0.07 * L for _, y in reps): reps.append((n, x))
    clean = []
    for n, x in reps:   # les nœuds d'abord ; un repère trop proche d'un nœud s'efface
        if clean and abs(x - clean[-1][1]) < 0.035 * L:
            if n in [q[2] for q in nodes]: clean[-1] = (n, x)
            continue
        clean.append((n, x))
    hd = np.array([cap(lat[max(k - 1, 0)], lon[max(k - 1, 0)], lat[min(k + 1, N - 1)], lon[min(k + 1, N - 1)]) for k in range(N)])
    ex, ey = np.sin(np.radians(hd)), np.cos(np.radians(hd))
    zs = np.clip(interp(Zs, xy) / 9.80665, 0, None)
    H = np.array([interp(F[f'gh{p}'], xy) for p in LEVS])
    T = np.array([interp(F[f't{p}'], xy) for p in LEVS])
    U = np.array([interp(F[f'u{p}'], xy) for p in LEVS]); Vv = np.array([interp(F[f'v{p}'], xy) for p in LEVS])
    Wp = np.array([interp(F[f'w{p}'], xy) for p in LEVS]); R = np.array([interp(F[f'r{p}'], xy) for p in LEVS])
    TH = T * (1000 / np.array(LEVS)[:, None]) ** 0.2857
    AL = (U * ex + Vv * ey) * KN                 # > 0 : vent dans le sens de l'axe, de la source vers la sortie
    mslp = interp(F['msl'], xy) / 100
    u10, v10 = interp(F['10u'], xy), interp(F['10v'], xy); al10 = (u10 * ex + v10 * ey) * KN
    zg = np.arange(0, 6001, 50)
    G, GT, GW, GR = (np.full((len(zg), N), np.nan) for _ in range(4))
    for k in range(N):
        up = H[:, k] > zs[k] + 10
        hz = np.concatenate([[zs[k] + 10], H[:, k][up]])
        m = zg >= zs[k]
        G[m, k] = np.interp(zg[m], hz, np.concatenate([[al10[k]], AL[:, k][up]]))
        GT[m, k] = np.interp(zg[m], hz, np.concatenate([[np.interp(zs[k] + 10, H[:, k], TH[:, k])], TH[:, k][up]]))
        GW[m, k] = np.interp(zg[m], hz, np.concatenate([[0], Wp[:, k][up]]))
        GR[m, k] = np.interp(zg[m], hz, np.concatenate([[np.interp(zs[k] + 10, H[:, k], R[:, k])], R[:, k][up]]))
    inv = np.full(N, np.nan); zi = None
    if V['froid']:
        # sommet de la couche froide : la couche la plus stable (gradient de θ > 6 K/km), suivie d'une colonne à l'autre
        cands, first = [], []
        for k in range(N):
            okz = (zg > zs[k] + 100) & (zg < max(zs[k] + 1500, 2500))
            g = np.where(okz, np.gradient(GT[:, k], zg), np.nan)
            loc = [zg[q] for q in range(1, len(zg) - 1) if okz[q] and g[q] > 0.006 and g[q] >= np.nanmax(g[max(q - 3, 0):q + 4])]
            cands.append(loc); first.append(zg[np.nanargmax(g)] if np.nanmax(np.nan_to_num(g, nan=-1)) > 0.006 else np.nan)
        if np.isfinite(first).any():
            zref = np.nanmedian(first)
            raw = np.array([min(c_, key=lambda z: abs(z - zref)) if c_ else np.nan for c_ in cands])
            for k in range(N):
                w_ = raw[max(0, k - 7):k + 8]
                if np.isfinite(w_).sum() >= 8: inv[k] = np.nanmedian(w_)
            if np.isfinite(inv).any(): zi = float(np.nanmedian(inv))
    crest = int(np.argmax(zs))
    top = zs + 1000 if lee else np.where(np.isfinite(inv), inv + 300, zs + (1500 if not V['froid'] else 2000))
    cols = np.arange(N)[None, :] >= (crest if lee else 0)   # vent de chute : le vent maximal sous le vent de la crête
    Gm = np.where((zg[:, None] < top[None, :]) & (zg[:, None] >= zs[None, :]) & cols, G, np.nan)
    kz, kx = np.unravel_index(np.nanargmax(Gm), Gm.shape)
    vmax = dict(kn=float(Gm[kz, kx]), z=float(zg[kz]), sol=float(zs[kx]), km=float(s[kx]), ou=situer(lat[kx], lon[kx]))
    zp = {p: float(np.nanmean(H[i])) for i, p in enumerate(LEVS)}
    lowz = (zg[:, None] < np.minimum(zs[None, :] + 2500, 4500))
    sub_d = np.where(lowz & (np.arange(N)[None, :] > (crest if lee else N // 4)), GW, np.nan)
    sub_a = np.where(lowz & (np.arange(N)[None, :] < crest) & (np.arange(N)[None, :] > N // 10), -GW, np.nan)
    desc = asc = None
    if (V['froid'] or lee) and np.isfinite(sub_d).any() and np.nanmax(sub_d) > 0.3:
        a_, b_ = np.unravel_index(np.nanargmax(sub_d), sub_d.shape)
        desc = dict(km=float(s[b_]), z=float(zg[a_]), pa_s=float(sub_d[a_, b_]), ou=situer(lat[b_], lon[b_]))
    if lee and not V['froid'] and np.isfinite(sub_a).any() and np.nanmax(sub_a) > 0.3:
        a_, b_ = np.unravel_index(np.nanargmax(sub_a), sub_a.shape)
        asc = dict(km=float(s[b_]), z=float(zg[a_]), pa_s=float(sub_a[a_, b_]), ou=situer(lat[b_], lon[b_]))
    # --- coupe de base
    fig = plt.figure(figsize=(10, 6.8), dpi=110)
    ax = fig.add_axes([0.085, 0.19, 0.70, 0.56]); ax.set_xlim(0, L); ax.set_ylim(0, 6000)
    lv = [-40, -30, -20, -10, -5, 0, 5, 10, 15, 20, 25, 30, 40, 50, 60]
    cs = ax.contourf(s, zg, G, levels=lv, cmap='RdBu_r', extend='both')
    ax.contourf(s, zg, GR, levels=[90, 101], colors='none', hatches=['...'], zorder=2)
    ct = ax.contour(s, zg, GT, levels=np.arange(260, 336, 2), colors='#333', linewidths=0.6)
    ax.clabel(ct, fmt='%d K', fontsize=7, inline_spacing=2)
    ax.fill_between(s, 0, zs, color='#8c7a5b', zorder=5)
    axp = fig.add_axes([0.085, 0.78, 0.70, 0.11], sharex=ax); axp.plot(s, mslp, color='#6b2f8f', lw=1.8)
    axp.set_ylabel('Pression mer\n(hPa)', fontsize=7.5); axp.tick_params(labelsize=7.5, labelbottom=False); axp.grid(alpha=0.3)
    heures.ligne(fig, 0.02, 0.975, titre, fontsize=10.5, weight='bold', va='top')
    ax.set_xticks([x for _, x in clean]); ax.set_xticklabels([n for n, _ in clean], rotation=35, ha='right', fontsize=8)
    ax.set_xlabel(f"Axe de la source A à la sortie du couloir : 0 à {milliers(L)} km" if nodes[0][2] == 'A' else
                  f"Axe sur la route de A, puis le couloir jusqu'à sa sortie : 0 à {milliers(L)} km", fontsize=8.5)
    ax.set_ylabel('Altitude au-dessus de la mer (m)', fontsize=8.5); ax.tick_params(labelsize=8)
    ax2 = ax.twinx(); ax2.set_ylim(0, 6000)
    ax2.set_yticks([zp[p] for p in LEVS]); ax2.set_yticklabels([f"{p} hPa (≈ {m50(zp[p])} m)" for p in LEVS], fontsize=8)
    cax = fig.add_axes([0.085, 0.045, 0.70, 0.022]); cb = fig.colorbar(cs, cax=cax, orientation='horizontal')
    cb.set_label("Vent dans le sens de l'axe (nd) : rouge = de la source vers la sortie, bleu = en sens contraire ; "
                 "traits = température potentielle θ (K) ; points = air saturé (≥ 90 %) ; brun = relief du modèle", fontsize=7.5)
    cb.ax.tick_params(labelsize=7.5)
    fig.savefig(f'fig/{name}_coupe_base.png')
    # --- annotations, sur la même figure
    if zi is not None:
        ax.plot(s, inv, color='#0a49a8', lw=2.6, ls='--', zorder=10)
        k0 = N // 5
        ax.text(s[k0], (inv[k0] if np.isfinite(inv[k0]) else zi) + 150, f"sommet de la couche froide ≈ {m50(zi)} m", color='#0a49a8',
                fontsize=9, weight='bold', ha='center', va='bottom', path_effects=W3, zorder=11)
        ep = np.where(np.isfinite(inv), inv - zs, -1); ep[:N // 3] = -1; ep[-N // 6:] = -1
        kc = int(np.argmax(ep)); zc = max(650.0, (zs[kc] + (inv[kc] if np.isfinite(inv[kc]) else zi)) / 2)
        ax.text(s[kc], zc, 'couche froide et dense', color='#0a3a80', fontsize=9, ha='center', va='center', path_effects=W3, zorder=11)
        ax.text(s[int(N * 0.3)], min(5200, np.nanmax(inv) + 1500), "air plus doux au-dessus : il coiffe la couche froide\net force le vent à passer par le couloir",
                color='#7a3c00', fontsize=8.5, ha='center', va='bottom', path_effects=W3, zorder=11)
    ax.plot(vmax['km'], vmax['z'], marker='*', ms=16, mfc='#d01818', mec='white', zorder=12)
    kx_ = int(np.argmin(np.abs(s - vmax['km']))); dessous = vmax['z'] - zs[kx_] > 600
    ax.text(min(max(vmax['km'], L * 0.1), L * 0.9), vmax['z'] + (-250 if dessous else 250),
            f"vent maximal {vmax['kn']:.0f} nd\nà ≈ {m50(vmax['z'])} m", color='#a01010', fontsize=9, weight='bold', ha='center',
            va='top' if dessous else 'bottom', path_effects=W3, zorder=12)
    if desc:
        ax.annotate('air qui descend\net se réchauffe', xy=(desc['km'], desc['z']), xytext=(desc['km'], min(5400, desc['z'] + 1700)),
                    arrowprops=dict(arrowstyle='-|>', color='#7a3c00', lw=2), color='#7a3c00', fontsize=8.5, ha='center',
                    path_effects=W3, zorder=12)
    if asc:
        ax.annotate("air qui monte, se refroidit\net perd son humidité", xy=(asc['km'], asc['z']), xytext=(asc['km'], min(5400, asc['z'] + 1700)),
                    arrowprops=dict(arrowstyle='-|>', color='#0a5a3a', lw=2), color='#0a5a3a', fontsize=8.5, ha='center',
                    path_effects=W3, zorder=12)
    ax.annotate('', xy=(L * 0.97, 110), xytext=(L * 0.03, 110), arrowprops=dict(arrowstyle='-|>', color='#6b2f8f', lw=2.2, alpha=0.8), zorder=9)
    ax.text(L * 0.5, 140, "de la source A vers la sortie du couloir" if nodes[0][2] == 'A' else "de A vers la sortie du couloir", color='#6b2f8f', fontsize=8, ha='center', va='bottom', path_effects=W3, zorder=12)
    fig.savefig(f'fig/{name}_coupe_annot.png'); plt.close(fig)
    return dict(couche_froide_m=None if zi is None else round(zi / 50) * 50, vmax=vmax, descente=desc, montee=asc, longueur_km=float(L),
                reperes=[n for n, _ in clean], dp_axe=float(mslp[0] - mslp[-1]), crete_m=float(zs[crest]), crete_ou=situer(lat[crest], lon[crest]))

# ---------------------------------------------------------------- phrases à mots fixes (H7)
def phrases(V, ev, A, D, c, nodes, avant, run, st, Z, F):
    nom = V['nom']; out = []
    conds = []
    for r in ev['conds']:
        if r['kind'] == 'dp':
            conds.append(f"{r['de']} − {r['a']} : {signe(r['hpa'])} hPa (seuil +{fr(r['seuil'])} ; {accord(V, 'fort', 'forte')} dès +{fr(r['fort'])})")
        else:
            lev = r['niveau']
            alt = '' if lev == 'sfc' else f" (≈ {m50(float(interp(F[f'gh{lev}'], [(r['lat'], r['lon'])])[0]))} m)"
            conds.append(f"vent du modèle {niveau(lev)}{alt} {r['ou']} : {rose(r['dir'])} {r['kn']:.0f} nd (seuil {r['seuil']} nd)")
    out.append('Déclenché : ' + ' ; '.join(conds) + '.')
    srce = 'anticyclone' if A['ferme'] else 'hautes pressions (en bord de zone)'
    out.append(f"Source de l'air : {srce} {A['hpa']:.0f} hPa, {A['ou']}.")
    dep = 'Dépression' if D['ferme'] else 'Basses pressions (en bord de zone)'
    out.append(f"{dep} {D['hpa']:.0f} hPa, {D['ou']} ; écart avec la source : {fr(A['hpa'] - D['hpa'])} hPa.")
    chemin = ' → '.join(['A'] + [q[2] for q in nodes[1:]])
    debut = '' if not avant else f" ; elle commence sur la route de A, à {milliers(round(avant / 10) * 10)} km de A"
    out.append(f"Couloir : {V['nom_couloir']} ; axe de la coupe : {chemin} ({milliers(c['longueur_km'])} km{debut}).")
    cz = []
    if c['couche_froide_m']: cz.append(f"la couche froide s'arrête vers {milliers(c['couche_froide_m'])} m, sous une couche très stable")
    if c['montee']: cz.append(f"l'air monte {c['montee']['ou']}")
    if c['descente']: cz.append(f"l'air descend {c['descente']['ou']}")
    vm = c['vmax']; haut = 'près de la surface' if vm['z'] - vm['sol'] <= 100 else f"vers {m50(vm['z'])} m"
    cz.append(f"le vent le plus fort de la coupe, {vm['kn']:.0f} nd {haut}, souffle {vm['ou']}")
    out.append(f"Sur la coupe, la pression mer baisse de {fr(c['dp_axe'])} hPa jusqu'à la sortie ; " + ' ; '.join(cz) + '.')
    out.append(f"Mécanisme : {V['mecanisme']}.")
    notes = [f"ECMWF IFS 0,25° (≈ 25 km), run du {run:%d/%m %H} UTC, +{st} h : relief lissé, plus bas que le vrai ; le vent des "
             "couloirs étroits est sous-estimé : l'intensité à retenir est celle du bulletin.",
             f"Règle de NavIn sur les champs IFS : {regle(V)}. Elle ne remplace pas les avis officiels."]
    ex = V['couloir'][-1]; d = dist(Z['lat'], Z['lon'], ex[0], ex[1])
    if d > 120: notes.insert(0, f"Pour information : la sortie du couloir ({ex[2]}) est à {int(round(d / 10) * 10)} km de {Z['court']}.")
    inten = accord(V, 'fort', 'forte') if ev['fort'] else accord(V, 'modéré', 'modérée')
    return f"{nom} {inten}", out, notes

# ---------------------------------------------------------------- échéances
def echeances(run, now):
    """Les heures de J à J+4 (heure de Paris) : toutes les 3 h jusqu'à J+1, puis toutes les 6 h ; chacune avec le run qui la donne
    (un run de 06 ou 18 UTC s'arrête à +90 h : au-delà, le run de 00 ou 12 UTC d'avant)."""
    d0 = paris(now).date()
    fin = dt.datetime(d0.year, d0.month, d0.day, tzinfo=PARIS) + dt.timedelta(days=5)
    t = now.replace(minute=0, second=0, microsecond=0)
    t = t - dt.timedelta(hours=t.hour % 3)
    out = []
    while t.replace(tzinfo=UTC) < fin:
        tl = paris(t)
        if (tl.date() - d0).days <= 1 or t.hour % 6 == 0:
            for r in (run, run - dt.timedelta(hours=6)) if run.hour in (6, 18) else (run,):
                st = int((t - r).total_seconds() // 3600)
                if 0 <= st <= (144 if r.hour in (0, 12) else 90) and st % 3 == 0:
                    out.append((r, st, t)); break
        t += dt.timedelta(hours=3)
    return out

# ---------------------------------------------------------------- main
def main():
    Z = json.loads(os.environ['ZONE'])
    run = dt.datetime.strptime(os.environ['RUN'], '%Y%m%d%H')
    now = dt.datetime.now(UTC).replace(tzinfo=None)
    if os.environ.get('NOW'): now = dt.datetime.strptime(os.environ['NOW'], '%Y%m%d%H')
    mine = {k: V for k, V in VENTS.items() if V['zone'][0] <= Z['lat'] <= V['zone'][1] and V['zone'][2] <= Z['lon'] <= V['zone'][3]}
    out = dict(run=run.strftime('%Y%m%d%H'),
               winds=[dict(id=k, name=V['nom'], sector=list(V['secteur_zone']), rule=regle(V),
                           none=f"Pas de plan et coupe ce jour-là : la règle de NavIn pour {V['article']} n'est pas atteinte dans le modèle IFS ({regle(V)}).")
                      for k, V in mine.items()],
               vents=[], manque=[])
    os.makedirs('data', exist_ok=True); os.makedirs('fig', exist_ok=True)
    if not mine:
        json.dump(out, open('data/vents.json', 'w'), ensure_ascii=False, indent=1); print('aucun vent régional pour cette zone'); return
    keys = {('msl', 'sfc'), ('10u', 'sfc'), ('10v', 'sfc')}
    for V in mine.values():
        for c in V['cond']:
            if c[0] == 'vent' and c[1] != 'sfc': keys |= {('u', str(c[1])), ('v', str(c[1]))}
    when = echeances(run, now)
    FS = {}
    with cf.ThreadPoolExecutor(3) as ex:
        for (r, st, t), F in zip(when, ex.map(lambda q: telecharger(q[0], q[1], keys), when)):
            if F: FS[(r, st)] = (t, F)
            else: out['manque'].append(f"IFS run {r:%d/%m %H} UTC +{st} h absent")
    Zs = None
    up = {(v, str(p)) for v in ('gh', 't', 'u', 'v', 'w', 'r') for p in LEVS}
    UP = {}
    for vid, V in mine.items():
        days = {}
        for (r, st), (t, F) in sorted(FS.items(), key=lambda q: q[1][0]):
            e = evaluer(V, F)
            if e['declenche']:
                d = paris(t).date().isoformat()
                if d not in days or e['score'] > days[d][3]['score']: days[d] = (r, st, t, e)
        print(vid, 'déclenché' if days else 'non déclenché', sorted(days))
        for d, (r, st, t, e) in sorted(days.items()):
            if Zs is None:
                z0 = telecharger(run, 0, {('z', 'sfc')})
                if not z0: out['manque'].append('relief IFS absent'); break
                Zs = z0['z']
            if (r, st) not in UP: UP[(r, st)] = telecharger(r, st, up)
            if not UP[(r, st)]: out['manque'].append(f"IFS run {r:%d/%m %H} UTC +{st} h : niveaux d'altitude absents"); continue
            F = dict(FS[(r, st)][1]); F.update(UP[(r, st)])
            sortie = V['couloir'][-1]
            A, D = centres(F, V, sortie)
            nodes, avant = noeuds(A, V)
            tag = f'{t:%Y%m%d%H}'; name = f'vent_{vid}_{tag}'
            head = f"{V['nom']} · ECMWF IFS 0,25°, run {r:%d/%m %H} UTC, +{st} h · {quand(t)}"
            try:
                plan(name, V, F, Zs, A, D, e, nodes, avant, f"{head} · plan")
                c = coupe(name, V, F, Zs, nodes, f"{head} · coupe de la source à la sortie du couloir")
            except Exception as err:   # une figure en échec ne bloque pas les autres
                print('échec', name, err); out['manque'].append(f"{V['nom']} {quand(t)} : figure non faite ({err})"); plt.close('all'); continue
            title, lines, notes = phrases(V, e, A, D, c, nodes, avant, r, st, Z, F)
            out['vents'].append(dict(id=vid, name=V['nom'], sector=list(V['secteur_zone']), valid=f'{t:%Y-%m-%dT%H}:00Z', strong=e['fort'],
                                     run=f'{r:%Y%m%d%H}', step=st, plan=f'fig/{name}_plan', coupe=f'fig/{name}_coupe',
                                     title=title, lines=lines, notes=notes,
                                     A=A, D=D, conds=e['conds'], coupe_info=c))
    json.dump(out, open('data/vents.json', 'w'), ensure_ascii=False, indent=1, default=float)
    print('ok', len(out['vents']), 'plans et coupes')

if __name__ == '__main__': main()
