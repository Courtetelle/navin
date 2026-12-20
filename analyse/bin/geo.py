"""Repères géographiques (consigne de Corban du 9/11/2026) : situer chaque structure décrite (talweg, dorsale, centre de
pression, goutte froide, jet...) par rapport à un lieu connu : « au-dessus de Tolède », « 500 km à l'ouest de Vigo ».
Usage en Python : from geo import situer ; situer(44.75,-20) -> 'à 800 km à l'ouest de La Corogne'
En ligne de commande : python3 -I bin/geo.py 44.75 -20"""
import math, sys
# (nom, lat, lon, préposition « au-dessus de » / « sur »). Villes, caps et îles d'Europe, d'Afrique du Nord et de l'Atlantique Nord.
P=[("Saint-Malo",48.65,-2.02),("Brest",48.39,-4.49),("Cherbourg",49.64,-1.62),("Paris",48.86,2.35),("Lyon",45.76,4.84),("Bordeaux",44.84,-0.58),
   ("Toulouse",43.60,1.44),("Marseille",43.30,5.37),("Toulon",43.10,5.93),("Hyères",43.12,6.13),("Saint-Tropez",43.27,6.64),("Nice",43.70,7.27),("Nantes",47.22,-1.55),("Lille",50.63,3.06),("Strasbourg",48.58,7.75),("Genève",46.20,6.14),
   ("Morges",46.51,6.50),("Zurich",47.37,8.54),("Milan",45.46,9.19),("Rome",41.90,12.50),("Naples",40.85,14.27),("Venise",45.44,12.33),
   ("Ajaccio",41.93,8.74),("Cagliari",39.22,9.12),("Palerme",38.12,13.36),("Vienne",48.21,16.37),("Munich",48.14,11.58),("Berlin",52.52,13.40),
   ("Hambourg",53.55,9.99),("Francfort",50.11,8.68),("Prague",50.08,14.44),("Varsovie",52.23,21.01),("Budapest",47.50,19.04),("Belgrade",44.79,20.45),
   ("Bucarest",44.43,26.10),("Athènes",37.98,23.73),("Istanbul",41.01,28.98),("Ankara",39.93,32.86),("Kiev",50.45,30.52),("Moscou",55.76,37.62),
   ("Saint-Pétersbourg",59.93,30.34),("Helsinki",60.17,24.94),("Stockholm",59.33,18.07),("Oslo",59.91,10.75),("Bergen",60.39,5.32),
   ("Trondheim",63.43,10.40),("Tromsø",69.65,18.96),("Copenhague",55.68,12.57),("Amsterdam",52.37,4.90),("Bruxelles",50.85,4.35),
   ("Londres",51.51,-0.13),("Plymouth",50.37,-4.14),("Manchester",53.48,-2.24),("Édimbourg",55.95,-3.19),("Aberdeen",57.15,-2.09),
   ("Shetland",60.30,-1.30),("Dublin",53.35,-6.26),("Cork",51.90,-8.47),("Galway",53.27,-9.05),("Reykjavik",64.15,-21.94),("îles Féroé",62.0,-6.8),
   ("Madrid",40.42,-3.70),("Tolède",39.86,-4.02),("Séville",37.39,-5.98),("Barcelone",41.39,2.17),("Valence",39.47,-0.38),("Bilbao",43.26,-2.93),
   ("Vigo",42.24,-8.72),("La Corogne",43.36,-8.41),("Lisbonne",38.72,-9.14),("Porto",41.15,-8.61),("Gibraltar",36.14,-5.35),("Palma de Majorque",39.57,2.65),
   ("Rabat",34.02,-6.84),("Casablanca",33.57,-7.59),("Alger",36.75,3.06),("Tunis",36.81,10.18),("Tripoli",32.89,13.19),("Le Caire",30.04,31.24),
   ("Açores",38.7,-27.2),("Madère",32.75,-16.95),("Canaries",28.3,-15.6),("Saint-Jean de Terre-Neuve",47.56,-52.71),("Halifax",44.65,-63.57),
   ("Boston",42.36,-71.06),("New York",40.71,-74.01),("Bermudes",32.3,-64.8),("Nuuk",64.18,-51.69),("cap Farewell (Groenland)",59.77,-43.9),
   ("Spitzberg",78.22,15.65),("Mourmansk",68.97,33.08),("Arkhangelsk",64.54,40.54),("Ekaterinbourg",56.84,60.61),("Tbilissi",41.72,44.79),
   ("Téhéran",35.69,51.39),("Bagdad",33.31,44.37),("Riyad",24.71,46.68),("Tel-Aviv",32.08,34.78),("Chypre",35.0,33.2),("Crète",35.24,24.81),
   ("Malte",35.90,14.51),("Tamanrasset",22.79,5.53),("Nouadhibou",20.94,-17.04)]
def nb(x): return f"{x:,}".replace(',', '\u202f')
DIRS=['au nord','au nord-est',"à l'est",'au sud-est','au sud','au sud-ouest',"à l'ouest",'au nord-ouest']
def dist(a,b,c,d):
    a,b,c,d=map(math.radians,(a,b,c,d))
    return 6371*2*math.asin(math.sqrt(math.sin((c-a)/2)**2+math.cos(a)*math.cos(c)*math.sin((d-b)/2)**2))
def cap(a,b,c,d):
    """Cap de (a, b) vers (c, d), en degrés : la route loxodromique, à cap constant, celle qu'on trace sur une carte marine
    et qu'on voit sur une carte, le nord en haut (Corban, 20/12/2026). Le cap initial de l'orthodromie, pris avant, disait
    « à l'ouest » de Morges un anticyclone situé à l'est des Açores, à l'ouest-sud-ouest sur la carte."""
    p1,p2=math.radians(a),math.radians(c); dl=math.radians((d-b+540)%360-180)
    dpsi=math.log(math.tan(math.pi/4+p2/2)/math.tan(math.pi/4+p1/2))
    return (math.degrees(math.atan2(dl,dpsi))+360)%360
def arrondi(d):
    """Distance arrondie, en km (Corban, 20/12/2026) : à 10 km sous 250 km, à 50 km sous 1 000 km, à 100 km au-delà, pour
    que les deux repères d'une triangulation se recoupent : « à 100 km au sud-ouest de Lille et à 130 km au
    nord-nord-ouest de Paris » (50 km près et huit directions disaient « à 150 km au nord de Paris »)."""
    r=10 if d<250 else 50 if d<1000 else 100
    return int(math.floor(d/r+.5)*r)
def dir16(c):
    """« au nord-nord-ouest » : une des seize directions (DIRS16) pour un cap en degrés."""
    return DIRS16[int(((c+11.25)%360)//22.5)]
DE={"Açores":"des Açores","Canaries":"des Canaries","Bermudes":"des Bermudes","Shetland":"des Shetland","îles Féroé":"des îles Féroé",
    "Spitzberg":"du Spitzberg","Crète":"de la Crète","Le Caire":"du Caire","cap Farewell (Groenland)":"du cap Farewell (Groenland)","Halifax":"d'Halifax"}
def de(n):
    if n in DE: return DE[n]
    if n.startswith('le '): return 'du '+n[3:]
    if n.startswith('cap '): return 'du '+n
    return ("d'" if n[0].lower() in 'aeiouéèêîôâ' else 'de ')+n
def situer(lat,lon,lieux=None):
    """Phrase courte : « au-dessus de Tolède » (< 30 km) sinon « à 500 km à l'ouest de Vigo et à 600 km au nord-ouest de
    Porto » (le second repère sert à trianguler, Corban 13/12/2026). Distances par arrondi() et seize directions par cap(),
    comme le lieu d'observation (reperer), pour que les deux repères se recoupent (Corban, 20/12/2026)."""
    L=sorted(((dist(la,lo,lat,lon),n,la,lo) for n,la,lo in (lieux or P)))
    d,n,la,lo=L[0]
    if d<30: return 'au-dessus '+de(n)
    txt=f"à {nb(arrondi(d))} km {dir16(cap(la,lo,lat,lon))} {de(n)}"
    if lieux is None:   # second repère pour trianguler (Corban, 13/12/2026) : « … et à 800 km à l'ouest de Porto »
        E=[q for q in P if (d<400 or (35<=q[1]<=72 and -10<=q[2]<=40)) and q[0]!=n]
        d2,n2,la2,lo2=min((dist(la,lo,lat,lon),q,la,lo) for q,la,lo in E)
        if d2<=max(1.6*d,d+200) and d2<=1500:
            txt+=f" et à {nb(arrondi(d2))} km {dir16(cap(la2,lo2,lat,lon))} {de(n2)}"
    return txt

# Repérage général (Corban, 13/12/2026) : la position par rapport au lieu d'observation d'abord, puis la triangulation :
# « Anticyclone 1029 hPa à 2 100 km à l'ouest-sud-ouest de ta position (Binic, 48°36,0' N 002°49,0' W), triangulé à
# 700 km à l'ouest de Lisbonne et à 800 km à l'ouest de Porto ».
DIRS16=['au nord','au nord-nord-est','au nord-est',"à l'est-nord-est","à l'est","à l'est-sud-est",'au sud-est','au sud-sud-est',
        'au sud','au sud-sud-ouest','au sud-ouest',"à l'ouest-sud-ouest","à l'ouest","à l'ouest-nord-ouest",'au nord-ouest','au nord-nord-ouest']
def dms(lat,lon):
    """48.652, -2.83 -> « 48°39,1' N 002°49,8' W » (comme zones.dms et NavIn)."""
    def one(v,w):
        a=abs(v); d=int(a); m=(a-d)*60
        if round(m,1)>=60: d+=1; m=0
        return f"{d:0{w}d}°{m:04.1f}'".replace('.',',')
    return f"{one(lat,2)} {'N' if lat>=0 else 'S'} {one(lon,3)} {'E' if lon>=0 else 'W'}"
def position(lat,lon,nom=None):
    """Le lieu d'observation : « ta position (Binic, 48°36,0' N 002°49,0' W) » pour un point GPS (le lieu connu le plus
    proche à 5 km au plus, sinon les coordonnées seules) ; « Saint-Quay (48°39,1' N 002°49,8' W) » pour une zone."""
    if nom: return f"{nom} ({dms(lat,lon)})"
    d,n=min((dist(la,lo,lat,lon),n) for n,la,lo in LOCAUX+P)
    return f"ta position ({n}, {dms(lat,lon)})" if d<=5 else f"ta position ({dms(lat,lon)})"
def de_pos(pos):
    return 'de '+pos if pos.startswith('ta position') else de(pos)
def reperer(lat,lon,plat,plon,pos,fem=False):
    """« à 2 100 km à l'ouest-sud-ouest de <pos>, triangulé à 700 km à l'ouest de Lisbonne et à 800 km à l'ouest de
    Porto » ; « au-dessus de <pos> » à moins de 5 km ; fem : « triangulée » (dépression, goutte froide)."""
    d=dist(plat,plon,lat,lon)
    if d<5: return 'au-dessus '+de_pos(pos)
    head=f"à {nb(arrondi(d))} km {dir16(cap(plat,plon,lat,lon))} {de_pos(pos)}"
    return head+', '+repere(situer(lat,lon),fem)
def loin(lat,lon,plat,plon):
    """« à 150 km à l'est » : distance arrondie et direction (seize directions) de (plat, plon) à (lat, lon) ; None à moins
    de 5 km."""
    d=dist(plat,plon,lat,lon)
    if d<5: return None
    return f"à {nb(arrondi(d))} km {dir16(cap(plat,plon,lat,lon))}"
def axe_pos(lat,lon,plat,plon,pos):
    """Talweg, dorsale ou courant-jet (Corban, 20/12/2026) : une structure allongée ne se triangule pas ; seulement la
    distance et la direction (seize directions, comme reperer) de <pos> au point le plus proche : « à 250 km à
    l'ouest-sud-ouest de <pos> » ; « au-dessus de <pos> » à moins de 5 km."""
    d=loin(lat,lon,plat,plon)
    return 'au-dessus '+de_pos(pos) if d is None else d+' '+de_pos(pos)
def repere(lieu,fem=False):
    """Le repère d'une structure après sa position : « triangulé à … et à … », « situé à … », « au-dessus de Tolède »."""
    lieu=lieu.replace(', soit ',' et à ')
    if lieu.startswith('au-dessus'): return lieu
    return ('triangulée ' if fem else 'triangulé ')+lieu if ' et à ' in lieu else ('située ' if fem else 'situé ')+lieu

if __name__=='__main__': print(situer(float(sys.argv[1]),float(sys.argv[2])))

# Repères de l'échelle locale (≈ 70 km) : à 60 km près, « au-dessus de Saint-Malo » ne dit rien dans la baie.
LOCAUX=[("Saint-Quay-Portrieux",48.652,-2.831),("Bréhat",48.85,-3.0),("Paimpol",48.78,-3.05),("Binic",48.60,-2.82),("Saint-Brieuc",48.53,-2.76),
        ("Erquy",48.63,-2.47),("cap Fréhel",48.685,-2.32),("le Grand Léjon",48.742,-2.658),("Plouha",48.68,-2.93),("Saint-Cast",48.63,-2.25),
        ("Porquerolles",43.00,6.20),("Port-Cros",43.01,6.39),("l'île du Levant",43.03,6.47),("Giens",43.04,6.13),("Hyères",43.12,6.13),
        ("Toulon",43.10,5.93),("Saint-Mandrier",43.08,5.93),("Le Lavandou",43.14,6.37),("cap Bénat",43.09,6.36),("Sanary",43.12,5.80),
        ("Rolle",46.46,6.34),("Nyon",46.38,6.24),("Morges",46.51,6.50),("Lausanne",46.51,6.63),("Thonon",46.37,6.48),("Évian",46.40,6.59),
        ("Yvoire",46.37,6.33),("Genève",46.20,6.15)]
def situer_local(lat,lon):
    L=sorted(((dist(la,lo,lat,lon),n,la,lo) for n,la,lo in LOCAUX)); d,n,la,lo=L[0]
    if d>40: return situer(lat,lon)
    if d<3: return 'près '+de(n)
    return f"à {int(round(d/5)*5) or 3} km {DIRS[int(((cap(la,lo,lat,lon)+22.5)%360)//45)]} {de(n)}"
