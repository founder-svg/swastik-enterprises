import { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapLibreMap, MapMouseEvent, setWorkerUrl, StyleSpecification } from 'maplibre-gl';
import { Compass, Crosshair, Download, ExternalLink, FileText, Filter, Gauge, LocateFixed, MapPin, Maximize2, MessageCircle, Ruler, Search, Share2, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { autoDetectArea, Coordinates, createFallbackArea, DetectedArea, formatDistance, NearbyPlace } from '../../lib/autoDetectArea';
import { whatsappUrl } from '../../lib/contact';
import type { CadPreview, ClientDocument } from '../../lib/clientProjects';
import './viewer3d.css';

export type ViewerPlot = {
  id: string;
  area: string;
  status: 'Available' | 'Hold' | 'Reserved' | 'Sold';
  zone: string;
  color: string;
};

export type SvgPlotData = {
  id: string;
  status: 'Available' | 'Hold' | 'Reserved' | 'Sold';
  center: [number, number];
  bbox: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
  points: [number, number][];
};

export type SvgProjectPlotData = {
  projectName: string;
  viewBox: { x: number; y: number; w: number; h: number };
  plotCount: number;
  plots: SvgPlotData[];
};

type AestheticMapCanvasProps = {
  projectName?: string;
  center?: Coordinates;
  plots?: ViewerPlot[];
  locationLabel?: string;
  mapUrl?: string;
  summary?: string;
  highlights?: string[];
  nearbyFallback?: NearbyPlace[];
  cadPreview?: CadPreview;
  documents?: ClientDocument[];
  svgPlotData?: SvgProjectPlotData;
};

type MarkerPosition = { place: NearbyPlace; left: number; top: number };

const DEFAULT_CENTER: Coordinates = [69.634778, 23.254746];
const EMPTY_PLACES: NearbyPlace[] = [];
const EMPTY_NEARBY_FALLBACK: NearbyPlace[] = [];
const mapWorkerUrl = `${import.meta.env.BASE_URL}maplibre-gl-worker.mjs`;
setWorkerUrl(mapWorkerUrl);
const zoneColors: Record<string, string> = { 'Garden edge': '#d8a46c', 'Main boulevard': '#c8aa77', 'Corner plot': '#b8a9d3', 'East sector': '#a9c58d', 'Park facing': '#d6a178', 'Clubhouse side': '#9dc1ae' };

const plotGeoJson = (plots: ViewerPlot[], center: Coordinates) => ({
  type: 'FeatureCollection' as const,
  features: plots.map((plot, index) => {
    const x = -0.004 + (index % 3) * 0.0027;
    const y = -0.002 + Math.floor(index / 3) * 0.0026;
    return { type: 'Feature' as const, properties: { id: plot.id, status: plot.status, zone: plot.zone, color: plot.color }, geometry: { type: 'Polygon' as const, coordinates: [[[center[0] + x, center[1] + y], [center[0] + x + 0.0022, center[1] + y + 0.00025], [center[0] + x + 0.002, center[1] + y + 0.0021], [center[0] + x - 0.0002, center[1] + y + 0.0017], [center[0] + x, center[1] + y]]] } };
  }),
});

// Convert SVG content coordinates to geographic coordinates
// The SVG uses transform="scale(1,-1)" so content Y is flipped relative to viewBox Y
const svgToGeo = (svgX: number, svgY: number, viewBox: { x: number; y: number; w: number; h: number }, corners: [Coordinates, Coordinates, Coordinates, Coordinates]): Coordinates => {
  const [[west, north], [east], , [, south]] = corners;
  const imageX = (svgX - viewBox.x) / viewBox.w;
  const imageY = (-svgY - viewBox.y) / viewBox.h;
  const lng = west + imageX * (east - west);
  const lat = north + imageY * (south - north);
  return [lng, lat];
};

const svgPlotGeoJson = (svgData: SvgProjectPlotData, center: Coordinates, cadPreview: CadPreview) => {
  const corners = cadImageCoordinates(center, cadPreview);
  const { viewBox } = svgData;
  return {
    type: 'FeatureCollection' as const,
    features: svgData.plots.map((plot) => {
      const ring = plot.points.map(([x, y]) => svgToGeo(x, y, viewBox, corners));
      if (ring.length > 0) ring.push(ring[0]);
      return {
        type: 'Feature' as const,
        properties: { id: plot.id, status: plot.status, zone: 'Layout plot', color: '' },
        geometry: { type: 'Polygon' as const, coordinates: [ring] },
      };
    }),
  };
};

const cadImageCoordinates = (center: Coordinates, preview: CadPreview): [Coordinates, Coordinates, Coordinates, Coordinates] => {
  const longitudeMeters = 111320 * Math.cos(center[1] * Math.PI / 180);
  const halfWidth = preview.widthMeters / (2 * longitudeMeters);
  const halfHeight = preview.heightMeters / (2 * 110540);
  const west = center[0] - halfWidth;
  const east = center[0] + halfWidth;
  const north = center[1] + halfHeight;
  const south = center[1] - halfHeight;
  return [[west, north], [east, north], [east, south], [west, south]];
};

const statusColorExpression = ['match', ['get', 'status'], 'Available', '#22c55e', 'Hold', '#f59e0b', 'Reserved', '#3b82f6', 'Sold', '#ef4444', '#e7d5a8'];
const zoneColorExpression = ['match', ['get', 'zone'], ...Object.entries(zoneColors).flat(), '#e7d5a8'];

const mapStyle = (plots: ViewerPlot[], center: Coordinates, svgPlotData?: SvgProjectPlotData, cadPreview?: CadPreview): StyleSpecification => {
  const plotData = svgPlotData && cadPreview
    ? svgPlotGeoJson(svgPlotData, center, cadPreview)
    : plotGeoJson(plots, center);
  return {
  version: 8,
  sources: {
    satellite: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, attribution: 'Esri World Imagery' },
    plots: { type: 'geojson', data: plotData },
  },
  layers: [
    { id: 'satellite', type: 'raster', source: 'satellite', paint: { 'raster-opacity': 0.94 } },
    { id: 'plots-fill', type: 'fill-extrusion', source: 'plots', paint: { 'fill-extrusion-color': statusColorExpression as never, 'fill-extrusion-height': 2.5, 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.82 } },
    { id: 'plots-border', type: 'line', source: 'plots', paint: { 'line-color': '#ffffff', 'line-width': 1, 'line-opacity': 0.9 } },
    { id: 'plot-labels', type: 'symbol', source: 'plots', layout: { 'text-field': ['get', 'id'], 'text-size': 11, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#fff', 'text-halo-color': '#111827', 'text-halo-width': 1.5 } },
  ],
};
};

const addMapContext = (map: MapLibreMap) => {
  map.addSource('openfreemap', { type: 'vector', tiles: ['https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 });
  map.addLayer({ id: 'transportation', type: 'line', source: 'openfreemap', 'source-layer': 'transportation', minzoom: 8, paint: { 'line-color': '#f0c987', 'line-opacity': 0.55, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 14, 3] } }, 'plots-fill');
  map.addLayer({ id: 'buildings-3d', type: 'fill-extrusion', source: 'openfreemap', 'source-layer': 'building', minzoom: 13, paint: { 'fill-extrusion-color': '#475569', 'fill-extrusion-opacity': 0.65, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 4], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0] } }, 'plots-fill');
  map.addLayer({ id: 'place-labels', type: 'symbol', source: 'openfreemap', 'source-layer': 'place', layout: { 'text-field': ['get', 'name'], 'text-size': 12, 'text-font': ['Open Sans Regular'] }, paint: { 'text-color': '#fff7ed', 'text-halo-color': '#111827', 'text-halo-width': 1.5 } }, 'plots-fill');
  map.addLayer({ id: 'road-labels', type: 'symbol', source: 'openfreemap', 'source-layer': 'transportation_name', layout: { 'text-field': ['get', 'name'], 'text-size': 10, 'symbol-placement': 'line' }, paint: { 'text-color': '#fde68a', 'text-halo-color': '#1f2937', 'text-halo-width': 1 } }, 'plots-fill');
};

export default function AestheticMapCanvas({ projectName = 'Swastik Greens', center = DEFAULT_CENTER, plots = [], locationLabel, mapUrl, summary, highlights = [], nearbyFallback = EMPTY_NEARBY_FALLBACK, cadPreview, documents = [], svgPlotData }: AestheticMapCanvasProps) {
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const showCadLayoutRef = useRef(true);
  const measureModeRef = useRef(false);
  const measurePointsRef = useRef<Coordinates[]>([]);
  const [area, setArea] = useState<DetectedArea | null>(null);
  const [is3d, setIs3d] = useState(true);
  const [zones, setZones] = useState(false);
  const [status, setStatus] = useState(true);
  const [showNearby, setShowNearby] = useState(true);
  const [showCadLayout, setShowCadLayout] = useState(true);
  showCadLayoutRef.current = showCadLayout;
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<Coordinates[]>([]);
  const [measureDistance, setMeasureDistance] = useState<number | null>(null);
  const [markerPositions, setMarkerPositions] = useState<MarkerPosition[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<NearbyPlace | null>(null);
  const [panel, setPanel] = useState<'search' | 'info' | 'layers' | 'gallery' | 'documents' | null>(null);
  const [search, setSearch] = useState('');
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [bearing, setBearing] = useState(0);

  const places = area?.places ?? EMPTY_PLACES;
  const placesRef = useRef(places);
  placesRef.current = places;
  const allPlotIds = useMemo(() => {
    const ids: { id: string; status: string }[] = plots.map((p) => ({ id: p.id, status: p.status }));
    if (svgPlotData) {
      svgPlotData.plots.forEach((p) => ids.push({ id: p.id, status: p.status }));
    }
    return ids;
  }, [plots, svgPlotData]);
  const plotMatches = useMemo(() => allPlotIds.filter((plot) => plot.id.toLowerCase().includes(search.toLowerCase())), [allPlotIds, search]);
  const userPoint = userLocation && mapRef.current ? mapRef.current.project(userLocation) : null;
  const selectNearbyPlace = (place: NearbyPlace) => {
    setSelectedPlace(place);
    mapRef.current?.flyTo({ center: place.coordinates, zoom: 15.5, duration: 900 });
  };
  const updateMarkers = () => {
    const map = mapRef.current;
    if (!map) return;
    setMarkerPositions(placesRef.current.map((place) => { const point = map.project(place.coordinates); return { place, left: point.x, top: point.y }; }));
    setBearing(map.getBearing());
  };

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 7000);
    setArea(createFallbackArea(nearbyFallback));
    autoDetectArea(center, controller.signal, nearbyFallback).then((nextArea) => {
      window.clearTimeout(timeoutId);
      setArea(nextArea);
    }, (error: unknown) => {
      window.clearTimeout(timeoutId);
      if (!(error instanceof Error && error.name === 'AbortError')) {
        console.error('Could not load nearby map details.', error);
      }
    });
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [center, nearbyFallback]);

  useEffect(() => {
    if (!mapNode.current || mapRef.current) return undefined;
    const map = new MapLibreMap({ container: mapNode.current, style: mapStyle(plots, center, svgPlotData, cadPreview), center, zoom: cadPreview ? 16.2 : 14.8, pitch: cadPreview ? 35 : 55, bearing: -12, attributionControl: false, fadeDuration: 0 });
    mapRef.current = map;
    let disposed = false;
    let cadImage: HTMLImageElement | undefined;
    const onMove = () => updateMarkers();
    const onLoad = () => {
      if (cadPreview) {
        const corners = cadImageCoordinates(center, cadPreview);
        map.fitBounds([corners[3], corners[1]], { padding: { top: 135, bottom: 185, left: 120, right: 120 }, maxZoom: 16.4, duration: 0 });
      }
      updateMarkers();
      addMapContext(map);
      if (cadPreview) {
        const image = new Image();
        cadImage = image;
        image.onload = () => {
          if (disposed) return;
          const canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext('2d');
          if (!context) {
            console.error('Could not create a canvas for the CAD preview.');
            return;
          }
          context.drawImage(image, 0, 0);
          map.addSource('cad-layout', { type: 'canvas', canvas, coordinates: cadImageCoordinates(center, cadPreview), animate: false });
          map.addLayer({ id: 'cad-layout', type: 'raster', source: 'cad-layout', layout: { visibility: showCadLayoutRef.current ? 'visible' : 'none' }, paint: { 'raster-opacity': 0.88 } }, 'transportation');
        };
        image.onerror = () => console.error(`Could not load CAD preview asset: ${cadPreview.asset}`);
        image.src = `${import.meta.env.BASE_URL}${cadPreview.asset}`;
      }
    };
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
    map.on('load', onLoad);
    map.on('move', onMove);
    map.on('rotate', onMove);
    map.on('click', onClick);
    return () => {
      disposed = true;
      if (cadImage) {
        cadImage.onload = null;
        cadImage.onerror = null;
      }
      map.remove();
      mapRef.current = null;
    };
  }, [center, plots, cadPreview, svgPlotData]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer('cad-layout')) {
      map.setLayoutProperty('cad-layout', 'visibility', showCadLayout ? 'visible' : 'none');
    }
  }, [showCadLayout]);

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
  const resetHome = () => {
    const map = mapRef.current;
    if (!map) return;
    if (cadPreview) {
      const corners = cadImageCoordinates(center, cadPreview);
      map.fitBounds([corners[3], corners[1]], { padding: { top: 135, bottom: 185, left: 120, right: 120 }, maxZoom: 16.4, pitch: is3d ? 35 : 0, bearing: -12, duration: 1000 });
    } else {
      map.flyTo({ center, zoom: 14.8, pitch: is3d ? 55 : 0, bearing: -12, duration: 1000 });
    }
  };
  const toggleTilt = () => { const next = !is3d; setIs3d(next); mapRef.current?.easeTo({ pitch: next ? 55 : 0, duration: 700 }); };
  const locate = () => { if (!navigator.geolocation) return; navigator.geolocation.getCurrentPosition(({ coords }) => { const next: Coordinates = [coords.longitude, coords.latitude]; setUserLocation(next); mapRef.current?.flyTo({ center: next, zoom: 16, duration: 1000 }); }); };
  const share = () => navigator.clipboard?.writeText(window.location.href);

  return <main className="cinematic-viewer">
    <div ref={mapNode} className="maplibre-canvas" />
    <div className="viewer-vignette" />
    <section className="viewer-brand-hud"><img src={`${import.meta.env.BASE_URL}logo-full-hd.svg`} alt="Shreeji Estate by Swastik Enterprises" /><div><strong>{projectName}</strong><span>{locationLabel ?? area?.displayName ?? 'Detecting project area…'}</span><small>{cadPreview ? 'Indicative CAD overlay · nearby map' : area?.source === 'live' ? 'Live OpenStreetMap context' : 'Project context'}</small></div></section>
    <div className="compass-rose" style={{ transform: `rotate(${-bearing}deg)` }}><Compass size={46} /><span>N</span></div>
    <section className="viewer-brand-badge"><span>SE</span><small>ESTATE</small></section>
    <nav className="viewer-action-stack" aria-label="Map actions"><button className={measureMode ? 'active' : ''} onClick={toggleMeasure} title="Measure distance"><Ruler /></button><button onClick={toggleTilt} title="Toggle 3D and 2D tilt"><Gauge /></button><button onClick={resetHome} title="Reset home view"><Maximize2 /></button><button className={panel === 'layers' ? 'active' : ''} onClick={() => setPanel(panel === 'layers' ? null : 'layers')} title="Layer filter"><SlidersHorizontal /></button><button onClick={share} title="Share link"><Share2 /></button></nav>
    {measureMode && <div className="measure-hint"><Ruler size={14} /> Click two points to measure {measureDistance !== null && <strong>{formatDistance(measureDistance)} / {(measureDistance * 3.28084).toFixed(0)} ft</strong>}</div>}
    {measurePoints.map((point, index) => { const projected = mapRef.current?.project(point); return projected ? <span key={`${point[0]}-${point[1]}`} className="measure-point" style={{ left: projected.x, top: projected.y }}>{index + 1}</span> : null; })}
    {showNearby && markerPositions.map(({ place, left, top }) => <button key={place.id} className={`live-poi ${selectedPlace?.id === place.id ? 'selected' : ''}`} style={{ left, top }} onClick={() => selectNearbyPlace(place)}><MapPin size={16} /><span><strong>{place.name}</strong><small>{place.category} · {formatDistance(place.distanceMeters)}</small></span></button>)}
    {userPoint && <span className="user-location" style={{ left: userPoint.x, top: userPoint.y }}><LocateFixed size={18} /></span>}
    <section className="bottom-pill-cluster">
      <div className="pill-row"><button className={zones ? 'active' : ''} onClick={() => { setZones(!zones); setStatus(false); }}>Zones <span>{zones ? 'On' : 'Off'}</span></button><button className={status ? 'active' : ''} onClick={() => { setStatus(!status); setZones(false); }}>Status <span>{status ? 'On' : 'Off'}</span></button><a className="whatsapp-pill" href={whatsappUrl(`I want to inquire about ${projectName}.`)} target="_blank" rel="noreferrer"><MessageCircle size={15} /> WhatsApp — Inquire project</a></div>
      <div className="pill-row"><button onClick={() => setPanel('gallery')}><Download size={14} /> Gallery</button><button onClick={() => setPanel(panel === 'search' ? null : 'search')}><Search size={14} /> Search</button><button onClick={locate}><LocateFixed size={14} /> GPS</button></div>
      <div className="pill-row"><button onClick={() => setPanel(panel === 'documents' ? null : 'documents')}><FileText size={14} /> Project files</button><button onClick={() => setPanel(panel === 'info' ? null : 'info')}><MapPin size={14} /> {places.length > 0 ? `Nearby (${places.length})` : 'Info'}</button><a href={mapUrl ?? `https://www.google.com/maps/dir/?api=1&destination=${center[1]},${center[0]}`} target="_blank" rel="noreferrer"><Crosshair size={14} /> Google Maps</a></div>
    </section>
    {panel === 'layers' && <aside className="glass-panel layers-panel"><button className="close-panel" onClick={() => setPanel(null)}><X /></button><strong>Map layers</strong><label><input type="checkbox" checked readOnly /> Satellite terrain</label><label><input type="checkbox" checked readOnly /> Roads and highways</label>{cadPreview && <label><input type="checkbox" checked={showCadLayout} onChange={() => setShowCadLayout(!showCadLayout)} /> CAD layout overlay</label>}<label><input type="checkbox" checked={showNearby} onChange={() => setShowNearby(!showNearby)} /> Nearby POIs</label></aside>}
    {panel === 'search' && <aside className="glass-panel search-panel"><button className="close-panel" onClick={() => setPanel(null)}><X /></button><strong>Search plots</strong><input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Plot number" />{plotMatches.map((plot) => <button key={plot.id} onClick={() => { setSearch(plot.id); setPanel(null); mapRef.current?.flyTo({ center, zoom: 16 }); }}>{plot.id} · {plot.status}</button>)}</aside>}
    {panel === 'info' && <aside className="glass-panel info-panel"><button className="close-panel" onClick={() => setPanel(null)}><X /></button><strong>{projectName}</strong>{summary && <p>{summary}</p>}<small>{locationLabel ?? `${area?.village ?? 'Project area'} · ${area?.taluka ?? ''}`}</small>{cadPreview && <p className="cad-overlay-note">The CAD layout is an indicative visual overlay, not a surveyed or GPS-aligned boundary.</p>}{mapUrl && <a className="project-map-link" href={mapUrl} target="_blank" rel="noreferrer">Open the supplied map pin <ExternalLink size={12} /></a>}{highlights.length > 0 && <div className="project-highlights">{highlights.map((highlight) => <span key={highlight}>{highlight}</span>)}</div>}<strong className="nearby-panel-title">Nearby places</strong><div className="info-list">{places.slice(0, 8).map((place) => <button key={place.id} onClick={() => { selectNearbyPlace(place); setPanel(null); }}><span className="nearby-place-label"><strong>{place.name}</strong><small>{place.category}</small></span><span>{formatDistance(place.distanceMeters)}</span></button>)}</div></aside>}
    {panel === 'documents' && <aside className="glass-panel documents-panel"><button className="close-panel" onClick={() => setPanel(null)}><X /></button><strong>Project files</strong><p>Client-supplied documents are listed below. Downloads are not available until public hosting is approved.</p>{documents.length > 0 ? <div className="document-list">{documents.map((document) => <div key={document.id}><FileText size={15} /><span><strong>{document.title}</strong><small>{document.format} · {document.fileName}</small></span><small>Not published</small></div>)}</div> : <p>No project documents are available for this viewer.</p>}<small className="document-note">CAD drawings are provided as original DWG files and need compatible CAD software to view.</small></aside>}
    {panel === 'gallery' && <aside className="glass-panel gallery-panel"><button className="close-panel" onClick={() => setPanel(null)}><X /></button><strong>Project gallery</strong><div><span>Satellite context</span><span>Plot layout</span><span>Road network</span></div></aside>}
    {selectedPlace && <aside className="glass-panel poi-panel"><button className="close-panel" onClick={() => setSelectedPlace(null)}><X /></button><span className="poi-kicker">Nearby {selectedPlace.category}</span><strong>{selectedPlace.name}</strong><p>{formatDistance(selectedPlace.distanceMeters)} from {projectName}</p><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedPlace.name)}`} target="_blank" rel="noreferrer">Open turn-by-turn directions</a></aside>}
  </main>;
}
