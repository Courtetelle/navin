"""Assemble la page de l'analyse à partir des sorties des scripts, SANS Claude : le texte est écrit par des règles fixes
à partir des chiffres (aucune donnée inventée ; ce qui manque est dit, avec un lien pour aller le voir).
Usage : python3 -I texte.py <dossier de travail> <zone_id> <version_id> '<zone json>' '<runs json>'
Écrit <dossier>/index.html et <dossier>/summary.json."""
import os, re, sys, glob, json, math, html, datetime as dt
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bin'))
from geo import dist, cap, position, reperer, repere, de_pos, axe_pos, loin, situer
import htmlunits
import heures  # heures UTC en rouge, heure locale sans sa zone (F23, Corban 12/12/2026)

PARIS = ZoneInfo('Europe/Paris'); UTC = dt.timezone.utc
J = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
JC = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.']
MO = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
ROSE = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO']
ROSE_L = ['nord', 'nord-nord-est', 'nord-est', 'est-nord-est', 'est', 'est-sud-est', 'sud-est', 'sud-sud-est', 'sud', 'sud-sud-ouest',
          'sud-ouest', 'ouest-sud-ouest', 'ouest', 'ouest-nord-ouest', 'nord-ouest', 'nord-nord-ouest']
E = html.escape


def rose(d): return ROSE[int((d % 360) / 22.5 + .5) % 16]
def rose_l(d): return ROSE_L[int((d % 360) / 22.5 + .5) % 16]
def du(d): r = rose_l(d); return ("d'" if r[0] in 'eo' else 'de ') + r
def au(d): r = rose_l(d); return ("à l'" if r[0] in 'eo' else 'au ') + r
def num(x, n=0): return f"{x:.{n}f}".replace('.', ',') if x is not None else 'n.d.'
def nb(x): return f"{x:,}".replace(',', ' ')
def ang(a, b): return abs((a - b + 540) % 360 - 180)
def utc(s): return dt.datetime.fromisoformat(s)
def paris(V): return V.replace(tzinfo=UTC).astimezone(PARIS)
def hh(t): return f"{t.hour:02d}:{t.minute:02d}"   # F3 du guide de style : « 14:00 »
def jour(V, court=False): t = paris(V); return f"{(JC if court else J)[t.weekday()]} {t.day}"
def quand(V): t = paris(V); return f"{JC[t.weekday()]} {hh(t)}"   # F3 : « sam. 14:00 » (jours de la semaine)
def run_txt(r): d = dt.datetime.strptime(r, '%Y%m%d%H'); return f"{d:%d/%m} {d:%H} UTC"


W, ZID, VID = sys.argv[1], sys.argv[2], sys.argv[3]
Z = json.loads(sys.argv[4]); RUNS = json.loads(sys.argv[5])
# Taille du cadre local, pour les titres (« ≈ 210 km » au golfe normand-breton, 11/12/2026 ; 70 km avant).
_lo0, _lo1, _la0, _la1 = Z['loc']
LOC_KM = round(max((_lo1 - _lo0) * 111.32 * math.cos(math.radians((_la0 + _la1) / 2)), (_la1 - _la0) * 110.57) / 10) * 10


def load(n):
    p = os.path.join(W, 'data', n)
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else None


NH, JET, DWD, OVL, LOC, GF = (load(n) for n in ('nh_analyse.json', 'jet_nh.json', 'dwd.json', 'dwd_overlay.json', 'local.json', 'gf_auto.json'))
ZP = (Z['lat'], Z['lon']); NAME = Z['court']
# Lieu d'observation des phrases (Corban, 13/12/2026) : « ta position (Binic, 48°36,0' N 002°49,2' W) » pour un point
# GPS, « Saint-Quay (48°39,1' N 002°49,8' W) » pour une zone ; ICI quand il est déjà dit.
GPS_PT = NAME == 'Point GPS'
POS = position(*ZP) if GPS_PT else position(*ZP, NAME)
ICI = 'ta position' if GPS_PT else NAME


def ici_de():
    return 'de ta position' if GPS_PT else ('d’' if NAME[0].lower() in 'aeiouéèêîôâ' else 'de ') + NAME
GEN = dt.datetime.now(UTC).astimezone(PARIS)
DAYS = [dt.date.fromisoformat(d) for d in LOC['days']]
SEA = LOC['type'] in ('maree', 'mer')
MANQUE = list(LOC['manque'])


def km_to_axis(L):
    best = None
    for la, lo in L:
        d = dist(ZP[0], ZP[1], la, lo)
        if best is None or d < best[0]: best = (d, la, lo)
    return best


# ------------------------------------------------------------------ grande échelle
def grande_echelle():
    """Phrases sur l'hémisphère (jour cible de nh_analyse) et le résumé de « L'essentiel » (règles 13, 14, 15)."""
    if not NH: MANQUE.append('analyse hémisphérique : run ECMWF non lu'); return [], []
    VT = utc(NH['valid']); long_, court = [], []
    eu = lambda c: 30 <= c['lat'] <= 72 and -45 <= c['lon'] <= 35
    # une dorsale, un talweg : le genre de chaque mot, jamais deviné (règle C10 de docs/METEO.md, Corban 20/12/2026) ;
    # un axe allongé ne se triangule pas : distance et direction depuis le lieu d'observation (règle A9, Corban 20/12/2026)
    for art, nom, key in (('une', 'dorsale', 'dorsales'), ('un', 'talweg', 'talwegs')):
        ax = [(km_to_axis(L), L) for L in NH[key]]
        ax = sorted([a for a in ax if a[0]], key=lambda a: a[0][0])
        if ax and ax[0][0][0] < 800:
            d, la, lo = ax[0][0]
            p = (f"{art} <b>{nom}</b> passe {axe_pos(la, lo, *ZP, POS)}" if d >= 75
                 else f"l'axe d'{art} <b>{nom}</b> passe au-dessus {de_pos(POS)}")
            long_.append(p); court.append(p)
    D = sorted([c for c in NH['depressions'] if eu(c)], key=lambda c: dist(ZP[0], ZP[1], c['lat'], c['lon']))[:2]
    A = sorted([c for c in NH['anticyclones'] if eu(c)], key=lambda c: dist(ZP[0], ZP[1], c['lat'], c['lon']))[:1]
    at = lambda c, fem: reperer(c['lat'], c['lon'], *ZP, POS, fem)
    if D: long_.append('au sol, dépression' + ('s' if len(D) > 1 else '') + ' ' + ' ; '.join(f"{nb(c['val'])} hPa {at(c, True)}" for c in D))
    if A: long_.append(f"anticyclone {nb(A[0]['val'])} hPa {at(A[0], False)}")
    if D: court.append(f"dépression la plus proche {nb(D[0]['val'])} hPa {at(D[0], True)}")
    if A: court.append(f"anticyclone {nb(A[0]['val'])} hPa {at(A[0], False)}")
    gf = [c for c in NH['depressions_500'] if c.get('froid') and dist(ZP[0], ZP[1], c['lat'], c['lon']) < 1500]
    for c in gf:
        p = (f"<b>goutte froide</b> confirmée à 500 hPa (≈ 5 600 m) {reperer(c['lat'], c['lon'], *ZP, POS, True)} "
             f"(cœur {num(c['tcoeur'], 1)} °C, pourtour {num(c['tpourtour'], 1)} °C)")
        long_.append(p); court.append(p)
    return long_, court


# avant jets_txt(), appelé au chargement de la page (sinon NameError, analyses en échec du 14 au 18/12/2026)
def jet_ou(km, lieu, pt, fem=False):
    """Goutte froide : « à 250 km au nord-est de ta position (…), triangulée à … » ; sans le point (ancien fichier) :
    « à 250 km de ta position (…), triangulée à … »."""
    if pt: return reperer(pt[0], pt[1], *ZP, POS, fem)
    return f"à {nb(km)} km {de_pos(POS)}, {repere(lieu, fem)}"


def jet_phrase(jp, court=False):
    """Le jet le plus proche, simplement (Corban, 20/12/2026) : d'où il souffle, sa vitesse, et sa place par la distance et la
    direction depuis le lieu d'observation, sans triangulation : « jet d'ouest-sud-ouest de 81 nd à 150 km à l'est de ta
    position (Morges, 46°30,6' N 006°29,9' E) » (règle A9 de docs/METEO.md) ; court : sans le lieu d'observation, pour
    L'essentiel. Un ancien fichier sans direction ni point : « jet de 81 nd à 150 km »."""
    sens = f"jet {du(jp['du'])} de" if 'du' in jp else 'jet de'
    if 'lat' not in jp: ou = f"à {nb(jp['km'])} km" + ('' if court else f" {de_pos(POS)}")
    elif court: ou = loin(jp['lat'], jp['lon'], *ZP) or f"au-dessus {ici_de()}"
    else: ou = axe_pos(jp['lat'], jp['lon'], *ZP, POS)
    return f"{sens} {jp['kn']} nd {ou}"


def jets_txt():
    if not JET: MANQUE.append('courants-jets : run ECMWF non lu'); return [], []
    out, court = [], []
    key = NAME if any(NAME in c['points'] for c in JET['cartes']) else None
    for c in JET['cartes']:
        V = utc(c['valid'])
        if paris(V).date() not in DAYS or not key: continue
        jp = c['points'][key].get('jet_proche')
        if not jp: out.append(f"{jour(V).capitalize()} midi : aucun jet de 80 nd ou plus sur la carte."); continue
        out.append(f"{jour(V).capitalize()} midi : {jet_phrase(jp)}.")
        if jp['km'] <= 300: court.append(f"{jour(V)} : {jet_phrase(jp, True)}")
    return out, court


# ------------------------------------------------------------------ tableaux
def table(head, rows, cls=''):
    t = '<div class="tblwrap"><table' + (f' class="{cls}"' if cls else '') + '><thead><tr>' + ''.join(f'<th>{h}</th>' for h in head) + '</tr></thead><tbody>'
    t += ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>' for r in rows) + '</tbody></table></div>'
    return htmlunits.add_tfoot(t)


# ------------------------------------------------------------------ page
ge_long, ge_court = grande_echelle()
jet_long, jet_court = jets_txt()
JOURS = [j for j in LOC['jours'] if not j.get('vide')]
H = LOC['heures']; ECH = LOC['echeances']; CUR = LOC['courants']

# L'essentiel : la grande échelle seulement. Le vent, la mer, les avis et les feux du bateau sont dans le bulletin de
# NavIn et son GoNoGo (recadrage des bulletins, lot 6 : plus de doublon, plus de second juge des feux).
resume = [x for x in jet_court + ge_court][:4]
lead = ('Grande échelle : ' + ' ; '.join(resume) + '.') if resume else 'Grande échelle : ni jet, ni talweg, ni dorsale à proximité de la zone.'


def f3(s):
    """Une heure écrite par un autre script (« dimanche 13/12 à 7 h ») à la façon de NavIn (« dim. 07:00 », F3)."""
    def rep(m):
        d = JC[J.index(m.group(1).lower())]
        d = d[0].upper() + d[1:] if m.group(1)[0].isupper() else d
        return f"{d} {int(m.group(2)):02d}:{m.group(3) or '00'}"
    return re.sub(r"\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) \d{1,2}/\d{1,2}(?: à)? (\d{1,2}) h(?: (\d{2}))?", rep, s, flags=re.I)


def ratio(name):
    """Largeur sur hauteur d'une carte (fig/<name>.png), pour que sa place soit gardée avant qu'elle arrive (--ar)."""
    from PIL import Image
    for ext in ('.png', '.jpg'):
        p = os.path.join(W, 'fig', name + ext)
        if os.path.exists(p):
            w, h = Image.open(p).size
            return round(w / h, 4)
    return 1.25


def ctl(name, groups):
    """Les boutons d'une carte : au-dessus d'elle sur le téléphone, dans la colonne de gauche sur un écran couché."""
    return f'<div class="ctl"><div class="name">{E(name)}</div>{"".join(groups)}</div>'


def group(aria, buttons, cols='', label=''):
    lab = f'<span class="lab">{E(label)}</span>' if label else ''
    return f'<div class="btns{" " + cols if cols else ""}" role="group" aria-label="{E(aria)}">{lab}{buttons}</div>'


def choices(items):
    """Boutons de choix (B2) : le premier allumé. items = [(data-v, libellé, autres attributs)]."""
    return ''.join(f'<button type="button" data-v="{E(v)}"{more} aria-pressed="{"true" if i == 0 else "false"}">{E(l)}</button>'
                   for i, (v, l, more) in enumerate(items))


ANN = lambda k: f'<button type="button" data-ann="{k}" aria-pressed="true">Annotations</button>'

parts = []
coord = Z.get('coord') or ''
title = f"Analyse {Z['nom']}"
# Retour à NavIn, toujours visible (A5 ; H5 du guide de style : l'icône de retour et le nom de l'écran où il ramène).
# Sur un écran couché, il tient le haut de la colonne de gauche, au-dessus des boutons de la carte à l'écran.
BACK_ICON = ('<svg viewBox="0 0 30 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" '
             'stroke-linejoin="round"><path d="M17 3H8a6 6 0 0 0-6 6v22a6 6 0 0 0 6 6h9"/><path d="M11 20h17m-6-6 6 6-6 6"/></g></svg>')
SIDE = f'<aside class="side"><a class="back-app" id="back-app" href="../../../../" aria-label="Revenir à NavIn, Prévisions">{BACK_ICON}<span>Prévisions</span></a></aside>'
# La version se choisit dans NavIn (Prévisions › Situation › Analyse complète), la taille du texte dans Paramétrages
# (concision, choix de Corban du 12/12/2026) : la page dit seulement sa version.
parts.append(f"""<header>
  <div class="eyebrow">{E(Z['eyebrow'])} · {E(coord)}</div>
  <h1>{E(title)}, de l'hémisphère au local</h1>
  <p class="meta">Version du {J[GEN.weekday()]} {'1er' if GEN.day == 1 else GEN.day} {MO[GEN.month - 1]} {GEN.year} · {hh(GEN)}, pour {', '.join(jour(dt.datetime(d.year, d.month, d.day, 12), True) for d in DAYS)}. Runs : ECMWF IFS {run_txt(RUNS['ifs'])}, DWD ICON-EU {run_txt(RUNS['icon'])}{', EWAM ' + run_txt(RUNS['ewam']) if SEA else ''}.</p>
  <p class="meta">Touchez une carte pour l'ouvrir en plein écran, puis glissez-la à gauche ou à droite pour passer d'un jour à l'autre.</p>
</header>""")

parts.append(f"""<section aria-labelledby="h-ess">
  <h2 id="h-ess">L'essentiel</h2>
  <div class="lead">
    <p>{lead}</p>
    <p class="meta">Le vent, la mer, les avis et les feux du bateau sont dans le bulletin de NavIn (Prévisions) et son GoNoGo ; cette analyse en montre les causes, de l'hémisphère au local.</p>
  </div>
</section>""")

# Numéros des échelles, à la suite, sans trou quand une section manque (jets, DWD, courants…)
NUM = iter(range(1, 20))

# 1. Hémisphère : la situation, jours J à J+4, Annotations ; les courants-jets ont leur propre section juste dessous
# (Corban, 20/12/2026 : plus de bouton à bascule entre la situation et les jets, comme les Cartes annotées depuis le 13/12)
if NH:
    VT = utc(NH['valid'])
    # J (fig/nh_*.png) puis J+1 à J+4 (fig/nh_<AAAAMMJJHH>_*.png, NH_TAG de run.py)
    NH_DAYS = [('', VT)] + [
        (t, dt.datetime.strptime(t, '%Y%m%d%H'))
        for t in sorted(re.fullmatch(r'nh_(\d{10})_base\.png', os.path.basename(f)).group(1)
                        for f in glob.glob(os.path.join(W, 'fig', 'nh_*_base.png'))
                        if re.fullmatch(r'nh_(\d{10})_base\.png', os.path.basename(f)))]
    days = [(t, jour(V, True).capitalize(), '') for t, V in NH_DAYS]
    parts.append(f"""<section aria-labelledby="h-nh">
  <h2 id="h-nh">{next(NUM)}. Hémisphère Nord <span class="scale">≈ 10 000 km</span></h2>
  <div class="lead">
    <p>{jour(VT).capitalize()} midi : {'; '.join(ge_long) if ge_long else 'aucune structure marquée près de la zone'}.</p>
  </div>
  <figure class="fig" data-fig="nh">
    {ctl('Hémisphère Nord', [group('Jour', choices(days), 'two'), group('Carte', ANN('nh'))])}
    <div class="map" data-zoom style="--ar:{ratio('nh_annot')}"><img class="base" src="fig/nh_annot.webp" alt="Géopotentiel 500 hPa, pression mer et température 850 hPa sur l'hémisphère Nord"></div>
    <figcaption>ECMWF IFS 0,25°, run {utc(NH['run']):%d/%m %H} UTC +{NH['step']} h, {quand(VT)}. 500 hPa (≈ 5 600 m) en noir (dam), pression mer en blanc (hPa), 850 hPa (≈ 1 500 m) en couleurs (°C). Annotations détectées automatiquement : talwegs, dorsales, A, D, gouttes froides (cœur froid confirmé).</figcaption>
  </figure>
</section>""")

# 2. Courants-jets : leur texte et leur carte, avec leurs propres jours (une carte par jour, à 12 UTC, sans annotations)
JET_DAYS = [(f"fig/jet_nh_{c['k']}_base.webp", jour(utc(c['valid']), True).capitalize()) for c in (JET['cartes'] if JET else [])
            if os.path.exists(os.path.join(W, 'fig', f"jet_nh_{c['k']}_base.png"))]
if JET_DAYS:
    parts.append(f"""<section aria-labelledby="h-jet">
  <h2 id="h-jet">{next(NUM)}. Courants-jets <span class="scale">≈ 10 000 km</span></h2>
  <div class="lead">
    <p>{' '.join(jet_long) if jet_long else f'Vent à 250 hPa (≈ 10 400 m) non lu au-dessus {ici_de()} pour les jours étudiés : la carte reste à lire.'}</p>
  </div>
  <figure class="fig" data-fig="jet" data-kind="set">
    {ctl('Courants-jets', [group('Jour', choices([(str(i), l, f' data-src="{src}"') for i, (src, l) in enumerate(JET_DAYS)]), 'two')])}
    <div class="map" data-zoom style="--ar:{ratio('jet_nh_0_base')}"><img class="base" src="{JET_DAYS[0][0]}" alt="Vent à 250 hPa et géopotentiel 500 hPa sur l'hémisphère Nord" loading="lazy"></div>
    <figcaption>ECMWF IFS 0,25°, run {utc(JET['run']):%d/%m %H} UTC, chaque jour à 12 UTC. Vent à 250 hPa (≈ 10 400 m) en couleurs (nd), flèches dans le sens du vent dès 70 nd, 500 hPa (≈ 5 600 m) en traits (dam) ; × : vent le plus fort sur l'Atlantique Nord et l'Europe.</figcaption>
  </figure>
</section>""")

# 2. DWD : cartes avec fronts (une image par bouton) ; 500 hPa et pression mer, une échéance (une rangée de l'image) à la fois,
# les deux cartes de la rangée l'une sous l'autre, chacune sur toute la largeur (Corban, 24/12/2026)
if DWD:
    btn = []
    for k, lab in (('ana_eu', 'Analyse'), ('tkb_36', None), ('tkb_60', None), ('tkb_84', None)):
        d = DWD.get(k)
        if not d: continue
        b = dt.datetime.strptime(d['base'], '%Y%m%d%H%M')
        V = b + dt.timedelta(hours=int(k.split('_')[1]) if k.startswith('tkb') else 0)
        btn.append((f"fig/{os.path.basename(d['fichier']).replace('.jpg', '.webp')}", (f"Analyse {quand(V)}" if lab else f"Prévue {quand(V)}")))
    figs = ''
    if btn:
        figs += f"""<figure class="fig" data-fig="dwd" data-kind="set">
    {ctl('Fronts (DWD)', [group('Cartes DWD avec fronts', choices([(str(i), l, f' data-src="{s}"') for i, (s, l) in enumerate(btn)]))])}
    <div class="map" data-zoom style="--ar:{ratio(os.path.splitext(os.path.basename(btn[0][0]))[0])}"><img class="base" src="{btn[0][0]}" alt="Carte DWD de pression et fronts" loading="lazy"></div>
    <figcaption>Cartes officielles du DWD, non modifiées : fronts, anticyclones (H) et dépressions (T) tracés par le service météo allemand ; analyse de surface et prévisions ICON. Pression en hPa. © Deutscher Wetterdienst.</figcaption>
  </figure>"""
    for key in ('htp_036072',):
        o = (OVL or {}).get(key); d = DWD.get(key)
        if not d: continue
        img = f"fig/{os.path.basename(d['fichier']).replace('.jpg', '.webp')}"
        hs = [f3(h) for h in (o or {}).get('heures', [])] or ['+36 h', '+48 h', '+60 h', '+72 h']
        rows = len(hs)
        run_dwd = f"{dt.datetime.strptime(d['base'], '%Y%m%d%H%M'):%d/%m à %H} UTC"
        if o and o.get('calque'):
            layers = (f'<img src="{img.replace(".webp", "_rep.webp")}" alt=""><img data-in="htp-jet" src="{img.replace(".webp", "_jet.webp")}" alt="" hidden>'
                      f'<img data-in="htp-ann" src="{img.replace(".webp", "_ann.webp")}" alt=""><img data-in="htp-leg" src="{img.replace(".webp", "_leg.webp")}" alt="">')
            calques = group('Calques sur les cartes DWD', '<button type="button" data-layer="htp-ann" aria-pressed="true">Annotations</button>'
                            '<button type="button" data-layer="htp-jet" aria-pressed="false">Courants-jets 250 hPa</button>'
                            '<button type="button" data-layer="htp-leg" data-inverse aria-pressed="false">Légendes DWD d\'origine</button>')
            dwd_cap = (f"DWD ICON, run du {run_dwd} : 500 hPa (≈ 5 600 m, dam) en haut et pression mer (hPa) dessous. Les légendes en clair (jour et heure calculés depuis le run) "
                   "recouvrent les légendes allemandes ; le bouton « Légendes DWD d'origine » les montre. Calques : le lieu de la zone ; « Annotations » montre ou masque les éléments "
                   f"détectés sur ECMWF IFS (run {utc(o['run_ifs']):%d/%m %H} UTC) aux mêmes heures ; « Courants-jets 250 hPa » ajoute le vent à 250 hPa (≈ 10 400 m) d'IFS aux mêmes heures : "
                   "isotaches 80 nd (jaune), 100 nd (orange), 120 nd (rouge) et 140 nd (bordeaux), flèches dans le sens du vent.")
        else:
            layers, calques = '', ''
            dwd_cap = f"DWD ICON, run du {run_dwd} : 500 hPa (≈ 5 600 m, dam) en haut et pression mer (hPa) dessous. Calques non posés (mise en page DWD changée ou échéances IFS absentes)."
        ar = round(ratio(os.path.splitext(os.path.basename(d['fichier']))[0]) * rows / 2, 4)
        cartes = '\n    '.join(
            f'<div class="map rows" data-zoom style="--ar:{ar};--rows:{rows};--row:0;--col:{col}"><img src="{img}" alt="Carte DWD : {alt}" loading="lazy">{layers}</div>'
            for col, alt in enumerate(('géopotentiel et température à 500 hPa', 'pression au niveau de la mer')))
        figs += f"""
  <figure class="fig" data-fig="htp" data-kind="rows">
    <h3>500 hPa et pression mer</h3>
    {ctl('500 hPa et pression mer', [group('Échéance', choices([(str(i), h, '') for i, h in enumerate(hs)]), label='Échéance')] + ([calques] if calques else []))}
    {cartes}
    <figcaption>{dwd_cap}</figcaption>
  </figure>"""
    parts.append(f"""<section aria-labelledby="h-eu">
  <h2 id="h-eu">{next(NUM)}. Atlantique et Europe <span class="scale">≈ 3 000 km</span></h2>
  {figs}
</section>""")
else:
    MANQUE.append('cartes officielles du DWD : serveur opendata.dwd.de non lu')


# 3. Régional
R = [e for e in ECH if e.get('regional')]
if R:
    txt = []
    for e in R:
        r = e['regional']; V = utc(e['valid'])
        C = sorted(r['centres'], key=lambda c: dist(ZP[0], ZP[1], c['lat'], c['lon']))[:2]
        s = f"{quand(V).capitalize()} : au-dessus {ici_de()}, vent {du(r['zone_du'])} {r['zone_kn']} nd, pression {nb(r['zone_hpa'])} hPa"
        if r.get('part_18') is not None:
            s += f" ; sur le cadre, {round(100 * r['part_18'])} % de la surface en eau au-dessus de 18 nd, {round(100 * r['part_25'])} % au-dessus de 25 nd"
        s += f" ; le plus fort {r['vent_max_kn']} nd {r['vent_max_ou']}"
        if C: s += ' ; ' + ', '.join(f"{'dépression' if c['type'] == 'D' else 'anticyclone'} {nb(c['hpa'])} hPa {c['ou']}" for c in C)
        txt.append(s + '.')
    reg_nom = Z['reg_nom'][0].upper() + Z['reg_nom'][1:]
    parts.append(f"""<section aria-labelledby="h-reg">
  <h2 id="h-reg">{next(NUM)}. {E(reg_nom)} <span class="scale">≈ 1 000 km</span></h2>
  <div class="lead"><p>{' '.join(txt)} Annotations : trait orange 18 nd, rouge 25 nd, violet pointillé rafales 35 nd.</p></div>
  <figure class="fig" data-fig="reg">
    {ctl(reg_nom, [group('Jour', choices([(e['tag'], quand(utc(e['valid'])), '') for e in R])), group('Carte', ANN('reg'))])}
    <div class="map" data-zoom style="--ar:{ratio(f"reg_{R[0]['tag']}_annot")}"><img class="base" src="fig/reg_{R[0]['tag']}_annot.webp" alt="Vent moyen à 10 m et pression mer" loading="lazy"></div>
    <figcaption>ECMWF IFS 0,25°, run {run_txt(RUNS['ifs'])}. Vent moyen à 10 m en nd (couleurs et barbules), pression mer en hPa. Seuils et maximum calculés sur l'eau.</figcaption>
  </figure>
</section>""")

# 4. Local
Lc = [e for e in ECH if e.get('local')]
if Lc:
    txt = []
    for e in Lc:
        l = e['local']; V = utc(e['valid'])
        s = f"{quand(V).capitalize()} : vent de {l['vent_kn'][0]} à {l['vent_kn'][1]} nd" + (f", rafales jusqu'à {l['rafales_max_kn']} nd" if l.get('rafales_max_kn') else '')
        s += f" (le plus fort {l['vent_max_ou']})"
        if l.get('hs_m'): s += f", Hs de {num(l['hs_m'][0], 1)} à {num(l['hs_m'][1], 1)} m (la plus forte {l['hs_max_ou']})"
        txt.append(s + '.')
    alerts = []
    for e in Lc:
        r = e.get('regional'); V = utc(e['valid']); h = next((x for x in H if x['valid'] == e['valid']), None)
        if r and h and (abs(r['zone_kn'] - h['vent_kn']) >= 8 or (ang(r['zone_du'], h['vent_du']) >= 60 and max(r['zone_kn'], h['vent_kn']) >= 10)):
            alerts.append(f"{quand(V).capitalize()} : ECMWF donne {r['zone_kn']} nd du {rose(r['zone_du'])} sur la zone, ICON-EU {h['vent_kn']} nd du {rose(h['vent_du'])} au point de référence.")
    al = (f'<div class="note alert"><h3>Les modèles ne sont pas d\'accord</h3><p>{" ".join(alerts)} À revoir au prochain run et avec le bulletin en cours.</p></div>' if alerts else '')
    bassin = Z['bassin'][0].upper() + Z['bassin'][1:]
    parts.append(f"""<section aria-labelledby="h-loc">
  <h2 id="h-loc">{next(NUM)}. {E(bassin)} <span class="scale">≈ {LOC_KM} km</span></h2>
  <div class="lead"><p>{' '.join(txt)}</p>{al}</div>
  <figure class="fig" data-fig="loc">
    {ctl(bassin, [group('Jour', choices([(e['tag'], quand(utc(e['valid'])), '') for e in Lc])), group('Carte', ANN('loc'))])}
    <div class="map" data-zoom style="--ar:{ratio(f"loc_{Lc[0]['tag']}_annot")}"><img class="base" src="fig/loc_{Lc[0]['tag']}_annot.webp" alt="Vent{' et vagues' if SEA else ''} à l'échelle locale" loading="lazy"></div>
    <figcaption>{'Vagues DWD EWAM 0,05° (Hs en m, flèches dans le sens de propagation), run ' + run_txt(RUNS['ewam']) + '. ' if SEA else 'Vent moyen en couleurs (nd). '}Vent DWD ICON-EU 6,5 km (barbules, nd), run {run_txt(RUNS['icon'])}, sur l'eau seulement.{' Le modèle ICON-EU (6,5 km) lisse les effets du relief autour du lac : pour le détail, voir les modèles ICON-CH de MétéoSuisse.' if LOC['type'] == 'lac' else ''}</figcaption>
  </figure>
</section>""")

# 5. Courants
if CUR and CUR['pics']:
    pk = [p for p in CUR['pics'] if p.get('tag')]
    rows = []
    for p in CUR['pics']:
        V = utc(p['t']); ef = ''
        if p.get('vent_kn') is not None:
            a = ang((p['vent_du'] + 180) % 360, p['vers'])
            ef = 'vent contre courant' if a > 135 else 'vent et courant dans le même sens' if a < 45 else 'courant de travers au vent'
        rows.append([quand(V), p['phase'], f"{num(p['kn'], 1)} · {rose(p['vers'])} ({p['vers']}°)",
                     f"{p['vent_kn']} · {rose(p['vent_du'])}" if p.get('vent_kn') is not None else 'n.d.', ef])
    rv = ', '.join(f"{quand(utc(r['t']))} (début du {r['debut']})" for r in CUR['renverses'])
    fig_cur = (f"""<figure class="fig" data-fig="cur">
    {ctl('Courants', [group('Moment', choices([(p['tag'], f"{quand(utc(p['t']))}, {p['phase']}", '') for p in pk])), group('Carte', ANN('cur'))])}
    <div class="map" data-zoom style="--ar:{ratio(f"cur_{pk[0]['tag']}_annot")}"><img class="base" src="fig/cur_{pk[0]['tag']}_annot.webp" alt="Courants de surface" loading="lazy"></div>
    <figcaption>Copernicus Marine IBI 0,027° (marée et météo), champ instantané au quart d'heure. Vitesse en nd, flèches dans le sens du courant. Annotations : vitesse aux points et, en rouge, vent ICON-EU contre le courant (écart de plus de 135°, courant d'au moins 0,5 nd, vent d'au moins 8 nd). Phase flot / jusant d'après la hauteur d'eau du modèle. Les heures de pleine et basse mer restent à lire dans l'annuaire du SHOM.</figcaption>
  </figure>""" if pk else '')
    parts.append(f"""<section aria-labelledby="h-cur">
  <h2 id="h-cur">{next(NUM)}. Courants <span class="scale">≈ {LOC_KM} km</span></h2>
  <div class="lead">
    <p>Au point « {E(CUR['point'])} », le flot porte {au(CUR['flot_vers'])} ({CUR['flot_vers']}°), le jusant {au(CUR['jusant_vers'])} ({CUR['jusant_vers']}°). Renverses de jour : {rv or 'aucune entre 06:00 et 21:00'}.</p>
    {table(['Moment', 'Phase', 'Courant au point (nd, vers)', 'Vent ICON-EU (nd, du)', 'Effet'], rows)}
  </div>
  {fig_cur}
</section>""")

# 6. Système toutes les 3 h : jour, heure et couches (les boutons d'heure suffisent, plus de ◀ ▶ : concision)
if H:
    SYSJ = json.dumps([dict(t=h['tag'], q=quand(utc(h['valid'])), d=jour(utc(h['valid']), True), h=hh(paris(utc(h['valid']))), l=h['couches'], e=h['evenements']) for h in H], ensure_ascii=False)
    lay = [('vent', 'Vent')] + ([('vagues', 'Vagues')] if SEA else []) + ([('courants', 'Courants'), ('annot', 'Annotations')] if CUR else [])
    legend = ['vent en barbules noires'] + (['vagues en flèches bleues'] if SEA else []) + (['courants en flèches violettes'] if CUR else [])
    parts.append(f"""<section aria-labelledby="h-sys">
  <h2 id="h-sys">{next(NUM)}. Vent{', vagues' if SEA else ''}{' et courants' if CUR else ''} ensemble, toutes les 3 h <span class="scale">≈ {LOC_KM} km</span></h2>
  <div class="lead"><p>Une carte toutes les 3 heures de jour{', plus une à chaque renverse de courant' if CUR else ''} ; les changements de vent importants (8 nd ou plus, ou 45° ou plus) sont signalés par •. Le vent est montré au départ : ajoutez les autres couches une à une.</p></div>
  <figure class="fig" data-fig="sys" data-kind="sys">
    <div class="ctl"><div class="name">Toutes les 3 h</div>
      <div class="btns two" role="group" aria-label="Jour" id="sys-days"></div>
      <div class="btns three" role="group" aria-label="Heure" id="sys-hours"><span class="lab">Heure (• : changement)</span></div>
      <div class="btns two" role="group" aria-label="Couches">{''.join(f'<button type="button" data-sys-layer="{k}" aria-pressed="{"true" if k == "vent" else "false"}">{l}</button>' for k, l in lay)}</div>
    </div>
    <div class="map" data-zoom style="--ar:{ratio('sys_fond')}"><img src="fig/sys_fond.webp" alt="Fond de carte" loading="lazy">{''.join(f'<img data-sys="{k}" src="" alt=""{"" if k == "vent" else " hidden"}>' for k, _ in lay)}</div>
    <p class="meta" id="sys-label"></p>
    <figcaption>Vent DWD ICON-EU 6,5 km{' et vagues DWD EWAM 0,05°' if SEA else ''}{', courants Copernicus Marine IBI 0,027° (champ instantané)' if CUR else ''} : {', '.join(legend)}. Flèches de vagues dans le sens de propagation, plus longues quand Hs est plus grande ; flèches de courant dans le sens du courant, plus longues quand il est plus fort.{' Annotations : en rouge, vent contre courant (écart de plus de 135°, courant d’au moins 0,5 nd, vent d’au moins 8 nd) ; en orange, vagues contre courant (Hs d’au moins 0,5 m).' if CUR else ''}</figcaption>
  </figure>
  <script type="application/json" id="sys-data">{SYSJ}</script>
</section>""")

# goutte froide
if GF and GF.get('section'):
    G = [g for g in GF['echeances'] if g['zone'] in (NAME, Z['court'])]
    if G:
        g = max(G, key=lambda x: x['niveau'])
        pair = os.path.exists(os.path.join(W, 'fig', 'gf_pair.png'))
        parts.append(f"""<section aria-labelledby="h-gf">
  <h2 id="h-gf">Goutte froide</h2>
  <div class="lead"><div class="note alert"><p>Goutte froide confirmée à 500 hPa (≈ 5 600 m) {jet_ou(g['km'], g['lieu'], g.get('centre'), True)}, {quand(utc(g['valid']))} : cœur {num(g['tcoeur'], 1)} °C contre {num(g['tpourtour'], 1)} °C autour, géopotentiel {g['z500_dam']} dam. Déplacement : {num(g['deplacement_kn'], 1) + ' nd' if g['deplacement_kn'] is not None else 'non suivi'}. Niveau d'alerte {g['niveau']} sur 3.</p></div></div>
  {f'<figure class="fig" data-fig="gf"><div class="map" data-zoom style="--ar:{ratio("gf_pair")}"><img class="base" src="fig/gf_pair.webp" alt="Goutte froide : pression au sol et 500 hPa côte à côte" loading="lazy"></div><figcaption>À gauche, pression au niveau de la mer (hPa) ; à droite, 500 hPa (≈ 5 600 m) : géopotentiel (dam) et température (°C). D : centre au sol ; GF : cœur de la goutte froide, pour voir le décalage. ECMWF IFS.</figcaption></figure>' if pair else ''}
</section>""")

# ce qui manque
lk = '<li><b>Heures et hauteurs de marée officielles</b> : <a href="https://maree.shom.fr/" target="_blank" rel="noopener">annuaire des marées du SHOM</a>.</li>' if LOC['type'] == 'maree' else ''
bms = ('<li><b>Bulletin côtier et BMS en cours</b> : ils ne sont pas lus par ce générateur, consultez-les sur <a href="https://meteofrance.com/meteo-marine" target="_blank" rel="noopener">Météo-France marine</a>.</li>'
       if LOC['type'] != 'lac' else '<li><b>Avis de vent fort et prévisions locales du Léman</b> : <a href="https://www.meteoswiss.admin.ch/" target="_blank" rel="noopener">MétéoSuisse</a>.</li>')
mq = ''.join(f'<li>{E(m[0].upper() + m[1:])}.</li>' for m in sorted(set(MANQUE)))
parts.append(f"""<section aria-labelledby="h-src">
  <h2 id="h-src">Ce qui manque et sources</h2>
  <div class="lead">
    <ul>{lk}{bms}{mq}</ul>
    <div class="src"><span>Sources : ECMWF open data (IFS 0,25°), DWD opendata (ICON-EU, {'EWAM, ' if SEA else ''}cartes officielles){', Copernicus Marine Service (IBI, courants)' if CUR else ''}. Cartes, chiffres et texte produits automatiquement par les scripts de NAVIn, avec des règles fixes, sans IA ; Open-Meteo n'est pas utilisé.</span></div>
  </div>
</section>""")

# Le lieu d'observation et ses coordonnées se disent une fois, dans l'en-tête de la page (Corban, 20/12/2026 ; F25 du
# guide de style) : dans le texte, « ta position » ou le nom de la zone. summary.json garde les phrases entières, NavIn
# ne laisse les coordonnées qu'à la première (positionOnce de src/model/positionWords.ts).
parts = parts[:1] + [p.replace(POS, ICI).replace(E(POS), E(ICI)) for p in parts[1:]]

CSS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'style.css'), encoding='utf-8').read()
JS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'page.js'), encoding='utf-8').read()
doc = f"""<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>{E(title)}</title>
<style>
{CSS}
</style>
</head>
<body>
{SIDE}
<div class="wrap" data-zone="{E(ZID)}" data-version="{E(VID)}">
{chr(10).join(parts)}
</div>
<div id="zoom" hidden role="dialog" aria-label="Carte en plein écran"></div>
<script>
{JS}
</script>
</body>
</html>
"""
open(os.path.join(W, 'index.html'), 'w', encoding='utf-8').write(heures.html(doc))   # heures UTC en rouge (F23)


def phrase(s):
    """Une ligne de « L'essentiel » en texte simple pour NavIn : sans balises, majuscule, point final."""
    s = html.unescape(re.sub(r'<[^>]+>', '', s)).strip()
    return (s[0].upper() + s[1:] + ('' if s.endswith('.') else '.')) if s else s


def jets_proches():
    """Hémisphère, pour le bloc Situation de NavIn : le jet de chaque jour étudié, s'il passe à moins de 300 km (règle 15)."""
    out = []
    key = NAME if JET and any(NAME in c['points'] for c in JET['cartes']) else None
    for c in (JET['cartes'] if key else []):
        V = utc(c['valid']); jp = c['points'][key].get('jet_proche')
        if paris(V).date() not in DAYS or not jp or jp['km'] > 300: continue
        out.append(f"{jour(V, True).capitalize()} midi : {jet_phrase(jp).replace('jet', 'courant-jet', 1)}.")
    return out


def centres():
    """Les dépressions et anticyclones au sol les plus proches (Europe et Atlantique proche), pour la couche « pourquoi »."""
    if not NH: return []
    eu = lambda c: 30 <= c['lat'] <= 72 and -45 <= c['lon'] <= 35
    out = []
    for kind, key, n in (('D', 'depressions', 3), ('A', 'anticyclones', 2)):
        near = sorted([c for c in NH[key] if eu(c)], key=lambda c: dist(ZP[0], ZP[1], c['lat'], c['lon']))[:n]
        out += [dict(type=kind, hpa=c['val'], lieu=c['lieu'], lat=round(c['lat'], 2), lon=round(c['lon'], 2),
                     km=int(round(dist(ZP[0], ZP[1], c['lat'], c['lon']) / 10) * 10)) for c in near]
    return out


def gouttes():
    """Les gouttes froides confirmées (cœur froid, gf_auto.py) à moins de 1 500 km de la zone, à 12 UTC de chaque jour,
    avec le niveau d'alerte de Corban : NavIn en fait un avis seulement si elles déclenchent quelque chose dans sa
    prévision (règle B4 des bulletins, lot 7)."""
    return [dict(valid=g['valid'], lat=round(g['centre'][0], 2), lon=round(g['centre'][1], 2), km=g['km'], lieu=g['lieu'],
                 niveau=g['niveau']) for g in (GF or {}).get('echeances', []) if g['zone'] in (NAME, Z['court'])]


# Situation générale et évolution, façon BMS (Corban, 20/12/2026 ; règle K8 de docs/METEO.md) : la dépression et
# l'anticyclone les plus proches, suivis toutes les 6 h sur 24 h (evolution.py), chaque position repérée depuis le lieu
# d'observation puis triangulée (A9), un seul repère pour les positions prévues ; NavIn écrit la phrase avec ses heures.
EVOL = load('evolution.json')
SUIVI_KM = 450        # un centre ne fait pas plus de 450 km en 6 h ; au-delà, c'est un autre centre
LOIN_KM = dict(D=2500, A=3500)
VERS = ['le nord', 'le nord-est', "l'est", 'le sud-est', 'le sud', 'le sud-ouest', "l'ouest", 'le nord-ouest']


def suivre(kind, start, steps):
    """La trajectoire d'un centre d'échéance en échéance : le centre du même type le plus proche à moins de SUIVI_KM."""
    path = [start]
    for st in steps:
        c = path[-1]
        near = [x for x in st[kind] if dist(c['lat'], c['lon'], x['lat'], x['lon']) <= SUIVI_KM]
        if not near: break
        path.append(dict(min(near, key=lambda x: dist(c['lat'], c['lon'], x['lat'], x['lon'])), valid=st['valid']))
    return path


def mouvement(kind, path):
    """« se décalant vers le sud-est en se comblant », « quasi stationnaire, se renforçant » (mots du Guide marine)."""
    a, b = path[0], path[-1]
    km = dist(a['lat'], a['lon'], b['lat'], b['lon'])
    h = (utc(b['valid']) - utc(a['valid'])).total_seconds() / 3600
    dp = b['hpa'] - a['hpa']
    if kind == 'D': trend = 'se comblant' if dp >= 3 else 'se creusant' if dp <= -3 else ''
    else: trend = 'se renforçant' if dp >= 3 else "s'affaiblissant" if dp <= -3 else ''
    if h <= 0 or km < 150 * h / 12:
        return 'quasi stationnaire' + (f', {trend}' if trend else '')
    vers = VERS[int(((cap(a['lat'], a['lon'], b['lat'], b['lon']) + 22.5) % 360) // 45)]
    return f"se décalant vers {vers}" + (f' en {trend}' if trend else '')


def evolution():
    """Les centres suivis, pour NavIn : chaque échéance avec sa pression, sa position repérée depuis le lieu d'observation
    et triangulée (« ou »), et un seul repère (« lieu ») pour la dire en prévision."""
    if not EVOL or not EVOL.get('steps'):
        MANQUE.append('évolution des centres d’action : run ECMWF non lu'); return []
    first, later = EVOL['steps'][0], EVOL['steps'][1:]
    out = []
    for kind in ('D', 'A'):
        near = sorted(first[kind], key=lambda c: dist(ZP[0], ZP[1], c['lat'], c['lon']))
        if not near or dist(ZP[0], ZP[1], near[0]['lat'], near[0]['lon']) > LOIN_KM[kind]: continue
        path = suivre(kind, dict(near[0], valid=first['valid']), later)
        out.append(dict(type=kind, mouvement=mouvement(kind, path), fin=len(path) < len(later) + 1,
                        suivi=[dict(valid=c['valid'], hpa=c['hpa'], lat=round(c['lat'], 2), lon=round(c['lon'], 2),
                                    ou=reperer(c['lat'], c['lon'], *ZP, POS, kind == 'D'),
                                    lieu=situer(c['lat'], c['lon']).split(' et à ')[0]) for c in path]))
    return out


# Bloc Situation de NavIn (recadrage des bulletins, lot 3) : une ligne par échelle, seulement si elle explique le temps
# de la zone (A4, règles 13 à 15) ; les échelles région et zone sont écrites par NavIn.
# `altitude` (talweg ou dorsale, goutte froide) et `evolution` (centres suivis) : la situation façon BMS (K8, K10) ;
# `europe` reste pour les versions de NavIn d'avant le 20/12/2026.
SITUATION = dict(valid=NH['valid'] if NH else None, run=RUNS.get('ifs'), hemisphere=jets_proches(),
                 europe=[phrase(x) for x in ge_court],
                 altitude=[phrase(x) for x in ge_court if not x.startswith(('dépression la plus proche', 'anticyclone '))],
                 evolution=evolution(), centres=centres(), gouttes=gouttes())
summary = dict(id=VID, zone=ZID, at=GEN.isoformat(timespec='minutes'), label=f"{GEN.day:02d}/{GEN.month:02d} {hh(GEN)}",
               runs=RUNS, jours=[dict(date=j['date'], feu=j['feu'], vent_kn=j['vent_kn'], rafales_kn=j['rafales_kn'], hs_m=j.get('hs_m')) for j in JOURS],
               type=LOC['type'], nom=Z['nom'], situation=SITUATION)
json.dump(summary, open(os.path.join(W, 'summary.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('page ok', len(doc))
