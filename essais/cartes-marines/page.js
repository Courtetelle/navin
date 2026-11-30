// Page d'essai : Leaflet (la carte de NavIn) + la cellule S-57 dessinée en symbologie S-52,
// plus les dangers pour un tirant d'eau donné, calculés à partir des objets de la carte.
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { S57Layer, loadFile } from '@s57-parser/leaflet';
import { ATTL, OBJL } from '@s57-parser/s57';

const params = new URLSearchParams(location.search);
const cell = params.get('cell');
const draft = Number(params.get('tirant') ?? '2.2');
const t0 = performance.now();
const buffer = await (await fetch(`cells/${cell}`)).arrayBuffer();
const t1 = performance.now();
const res = loadFile(buffer);
const t2 = performance.now();

const map = L.map('map', { zoomControl: false, preferCanvas: true });
const layer = new S57Layer(res.geojson, {
  mode: params.get('mode') ?? 'DAY_BRIGHT',
  showLabels: true,
});
const bounds = L.geoJSON(res.geojson).getBounds();
map.fitBounds(bounds);
layer.addTo(map);
const t3 = performance.now();

// Dangers pour le tirant d'eau : roches, épaves et obstructions plus hautes que (tirant d'eau),
// zones de sonde inférieure au tirant d'eau. C'est ce que le routage de NavIn pourrait éviter.
const attr = (f, code) => {
  const a = res.attributes.get(f.properties.RCID);
  return a ? a.get(code) : undefined;
};
const dangers = [];
const parClasse = {};
const note = (f, classe) => {
  dangers.push(f);
  parClasse[classe] = (parClasse[classe] ?? 0) + 1;
};
for (const f of res.geojson.features) {
  const o = f.properties.OBJL;
  if (o === OBJL.UWTROC || o === OBJL.WRECKS || o === OBJL.OBSTRN) {
    const v = Number(attr(f, ATTL.VALSOU));
    const classe =
      o === OBJL.UWTROC
        ? 'roches'
        : o === OBJL.WRECKS
          ? 'epaves'
          : 'obstructions';
    if (!Number.isFinite(v)) note(f, `${classe} sans sonde`);
    else if (v < draft) note(f, classe);
  } else if (o === OBJL.DEPARE) {
    const v = Number(attr(f, ATTL.DRVAL1));
    if (Number.isFinite(v) && v < draft) note(f, 'zones de sonde < tirant');
  }
}
map.createPane('dangers').style.zIndex = '650';
const hazard = L.geoJSON(
  { type: 'FeatureCollection', features: dangers },
  {
    pane: 'dangers',
    renderer: L.svg({ pane: 'dangers' }),
    style: { color: '#d00', weight: 1.5, fillColor: '#f00', fillOpacity: 0.3 },
    pointToLayer: (_f, ll) =>
      L.circleMarker(ll, {
        pane: 'dangers',
        radius: 5,
        color: '#d00',
        weight: 2,
        fillOpacity: 0.7,
      }),
  },
);
if (params.get('dangers') === '1') hazard.addTo(map);

window.essai = {
  nom: res.name,
  format: res.format,
  objets: res.featureCount,
  telechargement_ms: Math.round(t1 - t0),
  lecture_ms: Math.round(t2 - t1),
  premier_dessin_ms: Math.round(t3 - t2),
  dangers_tirant: dangers.length,
  dangers_par_classe: parClasse,
  tirant: draft,
  bounds: bounds.toBBoxString(),
};
window.zoomTo = (z) => {
  map.setZoom(z, { animate: false });
};
window.carte = map;
document.title = 'pret';
