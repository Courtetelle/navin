"""Le lieu de la zone sur TOUTES les cartes, y compris les cartes de base sans annotation, et le géoréférencement de chaque
carte pour la visionneuse de NavIn. Il suffit d'importer ce module (`import reperes`) dans un script de cartes : il complète
Figure.savefig pour poser le point sur chaque carte cartopy (GeoAxes) dont le cadre le contient.
Règle G3 du recadrage des bulletins (Corban, 3/12/2026, remplace la consigne du 9/11 sur les trois zones d'essai) : seulement
le lieu de la zone consultée, avec son nom ; NavIn pose lui-même le bateau (GPS) d'après le géoréférencement.
Géoréférencement : à côté de chaque fig/<nom>.png, fig/<nom>.geo.json donne la taille de l'image, le cadre de la carte et une
grille latitude/longitude → pixel (bilinéaire dans NavIn) sur le domaine de NavIn. Avec bbox_inches='tight', le cadre serré est
calculé ici puis passé à savefig, pour connaître exactement le décalage de l'image.
Les cartes du DWD sont reproduites sans modification et ne portent donc pas ce point (calques de dwd_overlay.py)."""
import json, os
import matplotlib.figure
# lieux des zones d'essai de Corban (20/11/2026) et décalage de leur nom ; sans zone (essai local), les trois
SITES=[('Saint-Quay',48.652,-2.831,(-0.35,-0.3,'right')),('Porquerolles',43.000,6.202,(0.35,-0.45,'left')),('Rolle',46.460,6.338,(0.35,0.45,'left'))]
if os.environ.get('ZONE'):
    _z=json.loads(os.environ['ZONE']); _d={n:o for n,_,_,o in SITES}
    SITES=[(_z['court'],float(_z['lat']),float(_z['lon']),_d.get(_z['court'],(0.35,0.3,'left')))]

def poser(ax):
    import cartopy.crs as ccrs
    if getattr(ax,'_reperes',False): return
    ax._reperes=True
    P=ccrs.PlateCarree()
    try: x0,x1,y0,y1=ax.get_extent(P)
    except Exception: x0,x1,y0,y1=-180,180,-90,90
    # échelle du décalage du texte : proportionnelle à la taille du cadre
    k=max(0.15,min(2.5,(y1-y0)/25))
    for n,la,lo,(dx,dy,ha) in SITES:
        if not (x0-1<=lo<=x1+1 and y0-1<=la<=y1+1) and (x1-x0)<300: continue
        ax.plot(lo,la,marker='o',ms=5.5,mfc='#ffd400',mec='#111',mew=1.2,transform=P,zorder=30,clip_on=True)
        t=ax.text(lo+dx*k*1.3,la+dy*k*1.3,n,fontsize=7.5,weight='bold',color='#111',ha=ha,va='center',transform=P,zorder=31,clip_on=True)
        try:
            import matplotlib.patheffects as pe; t.set_path_effects([pe.withStroke(linewidth=2.5,foreground='white')])
        except Exception: pass

# domaine de NavIn (analyse demandée de 30 à 66° N, de 10,5° W à 30° E) avec une marge
DOMAIN=(-30.0,45.0,25.0,72.0)
STEPS=40

def georef(fig,ax,fname,bbox,dpi):
    """Le géoréférencement de la carte enregistrée dans fname : taille, cadre et grille lat/lon → pixel de l'image."""
    import numpy as np, cartopy.crs as ccrs
    from PIL import Image
    P=ccrs.PlateCarree()
    w,h=Image.open(fname).size
    s=dpi/fig.dpi   # coordonnées d'affichage (dpi de la figure) → pixels de l'image enregistrée
    ox,oy=(bbox.x0*dpi,bbox.y0*dpi) if bbox is not None else (0.0,0.0)
    def px(X,Y):
        return X*s-ox, h-(Y*s-oy)
    e=ax.get_window_extent(); fx0,fy0=px(e.x0,e.y1); fx1,fy1=px(e.x1,e.y0)
    try: x0,x1,y0,y1=ax.get_extent(P)
    except Exception: x0,x1,y0,y1=DOMAIN
    lo0,lo1=max(x0-1,DOMAIN[0]),min(x1+1,DOMAIN[1]); la0,la1=max(y0-1,DOMAIN[2]),min(y1+1,DOMAIN[3])
    if lo1<=lo0 or la1<=la0: return None
    dlon=max((lo1-lo0)/STEPS,0.005); dlat=max((la1-la0)/STEPS,0.005)
    nlon=int(round((lo1-lo0)/dlon))+1; nlat=int(round((la1-la0)/dlat))+1
    LON,LAT=np.meshgrid(lo0+dlon*np.arange(nlon),la0+dlat*np.arange(nlat))
    q=ax.projection.transform_points(P,LON.ravel(),LAT.ravel())[:,:2]
    ok=np.isfinite(q).all(1)
    d=np.full(q.shape,np.nan); d[ok]=ax.transData.transform(q[ok])
    X,Y=px(d[:,0],d[:,1])
    r=lambda v: [None if not np.isfinite(t) else round(float(t),1) for t in v]
    return dict(w=w,h=h,frame=[round(float(fx0),1),round(float(fy0),1),round(float(fx1),1),round(float(fy1),1)],
                lon0=round(lo0,4),lat0=round(la0,4),dlon=round(dlon,5),dlat=round(dlat,5),nlon=nlon,nlat=nlat,x=r(X),y=r(Y))

_orig=matplotlib.figure.Figure.savefig
def _savefig(self,*a,**k):
    geo=[]
    try:
        from cartopy.mpl.geoaxes import GeoAxes
        geo=[ax for ax in self.axes if isinstance(ax,GeoAxes)]
        for ax in geo: poser(ax)
    except Exception as e: print('reperes : points non posés', e)
    fname=a[0] if a else k.get('fname')
    if not (geo and isinstance(fname,str) and fname.endswith('.png')): return _orig(self,*a,**k)
    dpi=k.get('dpi') if isinstance(k.get('dpi'),(int,float)) else self.dpi
    bbox=None
    try:
        if k.get('bbox_inches')=='tight':
            # le cadre serré, calculé comme savefig le ferait, puis donné explicitement : le décalage de l'image est connu
            import matplotlib as mpl
            self.canvas.draw()
            pad=k.get('pad_inches'); pad=mpl.rcParams['savefig.pad_inches'] if pad is None else pad
            bbox=self.get_tightbbox(self.canvas.get_renderer()).padded(pad); k['bbox_inches']=bbox
        elif k.get('bbox_inches') is not None: return _orig(self,*a,**k)
    except Exception as e: print('reperes : cadre serré non calculé', e); bbox=None; k['bbox_inches']='tight'
    res=_orig(self,*a,**k)
    if bbox is None and k.get('bbox_inches')=='tight': return res
    try:
        g=georef(self,geo[0],fname,bbox,dpi)
        if g: json.dump(g,open(fname[:-4]+'.geo.json','w'),separators=(',',':'))
    except Exception as e: print('reperes : géoréférencement non écrit', fname, e)
    return res
if not getattr(matplotlib.figure.Figure,'_reperes_patch',False):
    matplotlib.figure.Figure.savefig=_savefig; matplotlib.figure.Figure._reperes_patch=True
