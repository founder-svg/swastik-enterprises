import { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapLibreMap, MapMouseEvent, setWorkerUrl, StyleSpecification } from 'maplibre-gl';
import { Compass, Crosshair, Download, FileText, Filter, Gauge, LocateFixed, MapPin, Maximize2, MessageCircle, Ruler, Search, Share2, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { autoDetectArea, Coordinates, DetectedArea, formatDistance, NearbyPlace } from '../../lib/autoDetectArea';
import { whatsappUrl } from '../../lib/contact';
import './viewer3d.css';

export type ViewerPlot = {
  id: string;
  area: string;
  status: 'Available' | 'Hold' | 'Reserved' | 'Sold';
  zone: string;
  color: string;
};

type AestheticMapCanvasProps = {
  projectName?: string;
  center?: Coordinates;
  plots?: ViewerPlot[];
};

type MarkerPosition = { place: NearbyPlace; left: number; top: number };

const DEFAULT_CENTER: Coordinates = [69.634778, 23.254746];
const EMPTY_PLACES: NearbyPlace[] = [];
const mapWorkerUrl = `${import.meta.env.BASE_URL}maplibre-gl-worker.mjs`;
setWorkerUrl(mapWorkerUrl);
const zoneColors: Record<string, string> = { 'Garden edge': '#d8a46c', 'Main boulevard': '#c8aa77', 'Corner plot': '#b8a9d3', 'East sector': '#a9c58d', 'Park facing': '#d6a178', 'Clubhouse side': '#9dc1ae' };

const plotGeoJson = (plots: ViewerPlot[]) => ({
  type: 'FeatureCollection' as const,
  features: plots.map((plot, index) => {
    const x = -0.004 + (index % 3) * 0.0027;
    const y = -0.002 + Math.floor(index / 3) * 0.0026;
    return { type: 'Feature' as const, properties: { id: plot.id, status: plot.status, zone: plot.zone, color: plot.color }, geometry: { type: 'Polygon' as const, coordinates: [[[DEFAULT_CENTER[0] + x, DEFAULT_CENTER[1] + y], [DEFAULT_CENTER[0] + x + 0.0022, DEFAULT_CENTER[1] + y + 0.00025], [DEFAULT_CENTER[0] + x + 0.002, DEFAULT_CENTER[1] + y + 0.0021], [DEFAULT_CENTER[0] + x - 0.0002, DEFAULT_CENTER[1] + y + 0.0017], [DEFAULT_CENTER[0] + x, DEFAULT_CENTER[1] + y]]] } };
  }),
});

const siteContextGeoJson = {
  parks: { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [[[69.6278, 23.254], [69.631, 23.255], [69.6302, 23.257], [69.6272, 23.256], [69.6278, 23.254]]] } }] },
  roads: { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: [[69.628, 23.253], [69.631, 23.255], [69.636, 23.256], [69.640, 23.258]] } }, { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: [[69.633, 23.249], [69.633, 23.253], [69.634, 23.258], [69.637, 23.261]] } }] },
};

const statusColorExpression = ['match', ['get', 'status'], 'Available', '#22c55e', 'Hold', '#f59e0b', 'Reserved', '#3b82f6', 'Sold', '#ef4444', '#e7d5a8'];
const zoneColorExpression = ['match', ['get', 'zone'], ...Object.entries(zoneColors).flat(), '#e7d5a8'];

const mapStyle = (plots: ViewerPlot[]): StyleSpecification => ({
  version: 8,
  sources: {
    satellite: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, attribution: 'Esri World Imagery' },
    openfreemap: { type: 'vector', tiles: ['https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 },
    plots: { type: 'geojson', data: plotGeoJson(plots) },
    siteParks: { type: 'geojson', data: siteContextGeoJson.parks },
    siteRoads: { type: 'geojson', data: siteContextGeoJson.roads },
  },
  layers: [
    { id: 'satellite', type: 'raster', source: 'satellite', paint: { 'raster-opacity': 0.94 } },
    { id: 'transportation', type: 'line', source: 'openfreemap', 'source-layer': 'transportation', minzoom: 8, paint: { 'line-color': '#f0c987', 'line-opacity': 0.55, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 14, 3] } },
    { id: 'buildings-3d', type: 'fill-extrusion', source: 'openfreemap', 'source-layer': 'building', minzoom: 13, paint: { 'fill-extrusion-color': '#475569', 'fill-extrusion-opacity': 0.65, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 4], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0] } },
    { id: 'place-labels', type: 'symbol', source: 'openfreemap', 'source-layer': 'place', layout: { 'text-field': ['get', 'name'], 'text-size': 12, 'text-font': ['Open Sans Regular'] }, paint: { 'text-color': '#fff7ed', 'text-halo-color': '#111827', 'text-halo-width': 1.5 } },
    { id: 'road-labels', type: 'symbol', source: 'openfreemap', 'source-layer': 'transportation_name', layout: { 'text-field': ['get', 'name'], 'text-size': 10, 'symbol-placement': 'line' }, paint: { 'text-color': '#fde68a', 'text-halo-color': '#1f2937', 'text-halo-width': 1 } },
    { id: 'site-parks', type: 'fill', source: 'siteParks', paint: { 'fill-color': '#4d7c0f', 'fill-opacity': 0.82 } },
    { id: 'site-roads', type: 'line', source: 'siteRoads', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1f2937', 'line-width': 7, 'line-opacity': 0.92 } },
    { id: 'plots-fill', type: 'fill-extrusion', source: 'plots', paint: { 'fill-extrusion-color': '#e7d5a8', 'fill-extrusion-height': 2.5, 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.88 } },
    { id: 'plots-border', type: 'line', source: 'plots', paint: { 'line-color': '#ffffff', 'line-width': 1, 'line-opacity': 0.95 } },
    { id: 'plot-labels', type: 'symbol', source: 'plots', layout: { 'text-field': ['get', 'id'], 'text-size': 12, 'text-allow-overlap': true }, paint: { 'text-color': '#fff', 'text-halo-color': '#111827', 'text-halo-width': 1.5 } },
  ],
});

export default function AestheticMapCanvas({ projectName = 'Swastik Greens', center = DEFAULT_CENTER, plots = [] }: AestheticMapCanvasProps) {
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const measureModeRef = useRef(false);
  const measurePointsRef = useRef<Coordinates[]>([]);
  const [area, setArea] = useState<DetectedArea | null>(null);
  const [is3d, setIs3d] = useState(true);
  const [zones, setZones] = useState(false);
  const [status, setStatus] = useState(true);
  const [showNearby, setShowNearby] = useState(true);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<Coordinates[]>([]);
  const [measureDistance, setMeasureDistance] = useState<number | null>(null);
  const [markerPositions, setMarkerPositions] = useState<MarkerPosition[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<NearbyPlace | null>(null);
  const [panel, setPanel] = useState<'search' | 'info' | 'layers' | 'gallery' | null>(null);
  const [search, setSearch] = useState('');
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [bearing, setBearing] = useState(0);

  const places = area?.places ?? EMPTY_PLACES;
  const placesRef = useRef(places);
  placesRef.current = places;
  const plotMatches = useMemo(() => plots.filter((plot) => plot.id.toLowerCase().includes(search.toLowerCase())), [plots, search]);
  const userPoint = userLocation && mapRef.current ? mapRef.current.project(userLocation) : null;
  const updateMarkers = () => {
    const map = mapRef.current;
    if (!map) return;
    setMarkerPositions(placesRef.current.map((place) => { const point = map.project(place.coordinates); return { place, left: point.x, top: point.y }; }));
    setBearing(map.getBearing());
  };

  useEffect(() => {
    const controller = new AbortController();
    autoDetectArea(center, controller.signal).then(setArea).catch(() => setArea(null));
    return () => controller.abort();
  }, [center]);

  useEffect(() => {
    if (!mapNode.current || mapRef.current) return undefined;
    const map = new MapLibreMap({ container: mapNode.current, style: mapStyle(plots), center, zoom: 14.8, pitch: 55, bearing: -12, attributionControl: false });
    mapRef.current = map;
    const onMove = () => updateMarkers();
    const onClick = (event: MapMouseEvent) => {
      if (!measureModeRef.current) return;
      const point: Coordinates = [event.lngLat.lng, event.lngLat.lat];
      const next = [...measurePointsRef.current, point].slice(-2);
      measurePointsRef.current = next;
      setMeasurePoints(next);
      if (next.length === 2) {
        const [a, b] = next;
        const lat = ((a[1] + b[1]) / 2) * Math.PI / 180;
        const distance = Math.sqrt(((b[0] - a[0]) * 111320 * Math.cos(lat)) ** 2 + ((b[1] - a[1]) * 110540) ** 2);
        setMeasureDistance(Math.round(distance));
      }
    };
    map.on('load', updateMarkers);
    map.on('move', onMove);
    map.on('rotate', onMove);
    map.on('click', onClick);
    return () => { map.remove(); mapRef.current = null; };
  }, [center, plots]);

  useEffect(() => {
    if (mapRef.current?.loaded()) updateMarkers();
  }, [places]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    map.setPaintProperty('plots-fill', 'fill-extrusion-height', is3d ? 2.5 : 0);
    map.setPaintProperty('plots-fill', 'fill-extrusion-color', (status ? statusColorExpression : zones ? zoneColorExpression : '#e7d5a8') as never);
  }, [is3d, zones, status]);

  const toggleMeasure = () => { const next = !measureMode; setMeasureMode(next); measureModeRef.current = next; if (!next) { measurePointsRef.current = []; setMeasurePoints([]); setMeasureDistance(null); } };
  const resetHome = () => mapRef.current?.flyTo({ center, zoom: 14.8, pitch: is3d ? 55 : 0, bearing: -12, duration: 1000 });
  const toggleTilt = () => { const next = !is3d; setIs3d(next); mapRef.current?.easeTo({ pitch: next ? 55 : 0, duration: 700 }); };
  const locate = () => { if (!navigator.geolocation) return; navigator.geolocation.getCurrentPosition(({ coords }) => { const next: Coordinates = [coords.longitude, coords.latitude]; setUserLocation(next); mapRef.current?.flyTo({ center: next, zoom: 16, duration: 1000 }); }); };
  const share = () => navigator.clipboard?.writeText(window.location.href);

  return <main className="cinematic-viewer">
    <div ref={mapNode} className="maplibre-canvas" />
    <div className="viewer-vignette" />
    <section className="viewer-brand-hud"><img src={`${import.meta.env.BASE_URL}logo-full-hd.svg`} alt="Shreeji Estate by Swastik Enterprises" /><div><strong>{projectName}</strong><span>{area?.displayName ?? 'Detecting project area…'}</span><small>{area?.source === 'live' ? 'Live OpenStreetMap context' : 'Project context'}</small></div></section>
    <div className="compass-rose" style={{ transform: `rotate(${-bearing}deg)` }}><Compass size={46} /><span>N</span></div>
    <section className="viewer-brand-badge"><span>SE</span><small>ESTATE</small></section>
    <nav className="viewer-action-stack" aria-label="Map actions"><button className={measureMode ? 'active' : ''} onClick={toggleMeasure} title="Measure distance"><Ruler /></button><button onClick={toggleTilt} title="Toggle 3D and 2D tilt"><Gauge /></button><button onClick={resetHome} title="Reset home view"><Maximize2 /></button><button className={panel === 'layers' ? 'active' : ''} onClick={() => setPanel(panel === 'layers' ? null : 'layers')} title="Layer filter"><SlidersHorizontal /></button><button onClick={share} title="Share link"><Share2 /></button></nav>
    {measureMode && <div className="measure-hint"><Ruler size={14} /> Click two points to measure {measureDistance !== null && <strong>{formatDistance(measureDistance)} / {(measureDistance * 3.28084).toFixed(0)} ft</strong>}</div>}
    {measurePoints.map((point, index) => { const projected = mapRef.current?.project(point); return projected ? <span key={`${point[0]}-${point[1]}`} className="measure-point" style={{ left: projected.x, top: projected.y }}>{index + 1}</span> : null; })}
    {markerPositions.map(({ place, left, top }) => <button key={place.id} className={`live-poi ${selectedPlace?.id === place.id ? 'selected' : ''}`} style={{ left, top }} onClick={() => setSelectedPlace(place)}><MapPin size={16} /><span><strong>{place.name}</strong><small>{place.category} · {formatDistance(place.distanceMeters)}</small></span></button>)}
    {userPoint && <span className="user-location" style={{ left: userPoint.x, top: userPoint.y }}><LocateFixed size={18} /></span>}
    <section className="bottom-pill-cluster">
      <div className="pill-row"><button className={zones ? 'active' : ''} onClick={() => { setZones(!zones); setStatus(false); }}>Zones <span>{zones ? 'On' : 'Off'}</span></button><button className={status ? 'active' : ''} onClick={() => { setStatus(!status); setZones(false); }}>Status <span>{status ? 'On' : 'Off'}</span></button><a className="whatsapp-pill" href={whatsappUrl(`I want to inquire about ${projectName}.`)} target="_blank" rel="noreferrer"><MessageCircle size={15} /> WhatsApp — Inquire project</a></div>
      <div className="pill-row"><button onClick={() => setPanel('gallery')}><Download size={14} /> Gallery</button><button onClick={() => setPanel(panel === 'search' ? null : 'search')}><Search size={14} /> Search</button><button onClick={locate}><LocateFixed size={14} /> GPS</button></div>
      <div className="pill-row"><a href="/brochure.pdf" target="_blank" rel="noreferrer"><FileText size={14} /> Brochure</a><button onClick={() => setPanel(panel === 'info' ? null : 'info')}><Sparkles size={14} /> Info</button><a href={`https://www.google.com/maps/dir/?api=1&destination=${center[1]},${center[0]}`} target="_blank" rel="noreferrer"><Crosshair size={14} /> Locate</a></div>
    </section>
    {panel === 'layers' && <aside className="glass-panel layers-panel"><button className="close-panel" onClick={() => setPanel(null)}><X /></button><strong>Map layers</strong><label><input type="checkbox" checked /> Satellite terrain</label><label><input type="checkbox" checked /> Roads and highways</label><label><input type="checkbox" checked={showNearby} onChange={() => setPanel(null)} /> Nearby POIs</label></aside>}
    {panel === 'search' && <aside className="glass-panel search-panel"><button className="close-panel" onClick={() => setPanel(null)}><X /></button><strong>Search plots</strong><input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Plot number" />{plotMatches.map((plot) => <button key={plot.id} onClick={() => { setSearch(plot.id); setPanel(null); mapRef.current?.flyTo({ center, zoom: 16 }); }}>{plot.id} · {plot.status}</button>)}</aside>}
    {panel === 'info' && <aside className="glass-panel info-panel"><button className="close-panel" onClick={() => setPanel(null)}><X /></button><strong>Surrounding area</strong><p>{area?.displayName ?? 'Area detection is loading.'}</p><small>{area?.village} · {area?.taluka}</small><div className="info-list">{places.slice(0, 8).map((place) => <button key={place.id} onClick={() => { setSelectedPlace(place); setPanel(null); }}>{place.name}<span>{formatDistance(place.distanceMeters)}</span></button>)}</div></aside>}
    {panel === 'gallery' && <aside className="glass-panel gallery-panel"><button className="close-panel" onClick={() => setPanel(null)}><X /></button><strong>Project gallery</strong><div><span>Satellite context</span><span>Plot layout</span><span>Road network</span></div></aside>}
    {selectedPlace && <aside className="glass-panel poi-panel"><button className="close-panel" onClick={() => setSelectedPlace(null)}><X /></button><span className="poi-kicker">Nearby {selectedPlace.category}</span><strong>{selectedPlace.name}</strong><p>{formatDistance(selectedPlace.distanceMeters)} from {projectName}</p><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedPlace.name)}`} target="_blank" rel="noreferrer">Open turn-by-turn directions</a></aside>}
  </main>;
}
