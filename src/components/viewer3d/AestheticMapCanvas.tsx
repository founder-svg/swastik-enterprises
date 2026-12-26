import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Map as MapLibreMap,
  MapLayerMouseEvent,
  MapMouseEvent,
  setWorkerUrl,
  StyleSpecification,
} from 'maplibre-gl';
import {
  BookOpen,
  Crosshair,
  ExternalLink,
  Eye,
  FileText,
  Home,
  Image as ImageIcon,
  Info,
  LocateFixed,
  MapPin,
  MessageCircle,
  Navigation,
  Play,
  RotateCcw,
  Ruler,
  Search,
  Share2,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import { Instagram } from 'lucide-react';
import { Marker } from 'maplibre-gl';
import {
  autoDetectArea,
  Coordinates,
  createFallbackArea,
  DetectedArea,
  formatDistance,
  NearbyPlace,
} from '../../lib/autoDetectArea';
import { whatsappUrl } from '../../lib/contact';
import { clientProjects } from '../../lib/clientProjects';
import type { DrawnBlock, GeoCorners } from '../../lib/geoCalibration';
import { saveGeoCalibration } from '../../lib/geoCalibration';
import type { CadPreview, ClientDocument } from '../../lib/clientProjects';
import PlotFilterSheet from './PlotFilterSheet';
import PlotInspectorCard from './PlotInspectorCard';
import {
  areaInUnit,
  AreaUnit,
  BackdropMode,
  buildMeasureGeoJson,
  buildNormalizedPlots,
  buildProjectGeoJson,
  buildSelectedCadOverlay,
  cadImageCoordinates,
  cadSvgOutlinesToGeoJson,
  ColorMode,
  computeAreaHistogram,
  formatArea,
  NormalizedPlot,
  plotCentroidsFeatureCollection,
  plotsToFeatureCollection,
  siteBoundaryFeature,
  PlotStatus,
  STATUS_COLORS,
  STATUS_ORDER,
  SvgProjectPlotData,
  ViewerPlot,
  ZONE_PALETTE,
} from './plotGeometry';
import './viewer3d.css';

export type { ViewerPlot, SvgPlotData, SvgProjectPlotData } from './plotGeometry';

type AestheticMapCanvasProps = {
  projectName?: string;
  projectSlug?: string;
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
  /** Super Admin calibrated WGS84 corner quad [TL, TR, BR, BL]; wins over the auto-fitted CAD rectangle. */
  geoCorners?: GeoCorners;
  /** Admin-drawn coloured blocks (published from Admin → Map Studio), rendered as geo-referenced polygons. */
  blocks?: DrawnBlock[];
  /** Tenant project logo (Builder Admin branding); falls back to the default Swastik logo. */
  brandLogoUrl?: string;
  /** Custom parcel display labels keyed by original plot id (Super Admin text edits). */
  labelOverrides?: Record<string, string>;
  /** Admin-edited land dimensions (length/breadth m + area sq ft) keyed by original plot id. */
  dimensionOverrides?: Record<string, import('../../lib/geoCalibration').PlotDimensions>;
  /** Project WhatsApp inquiry number (tenant Builder Admin setting); defaults to platform number. */
  whatsappNumber?: string;
  /** Project Instagram handle or URL (tenant Builder Admin / platform setting); shows a floating Instagram button on the client map. */
  instagram?: string;
  /** Google Maps directions URL for this project (Admin/Builder setting); enables “Route via Google Maps”. */
  googleMapsUrl?: string;
  /** Optional plot ID to lock/focus onto (used by Customer Portal). */
  focusPlotId?: string;
  /** Optional owned plot IDs highlighted with an emerald/gold accent. */
  ownedPlotIds?: string[];
  /** Compact embedded mode for inside dashboard cards. */
  embedded?: boolean;
};

type MarkerPosition = { place: NearbyPlace; left: number; top: number; underHud?: boolean };
type HoverPreview = { plot: NormalizedPlot; x: number; y: number };
type ActivePanel = 'filters' | 'info' | 'layers' | 'gallery' | 'documents' | null;

const DEFAULT_CENTER: Coordinates = [69.634778, 23.254746];
const EMPTY_PLACES: NearbyPlace[] = [];
const EMPTY_NEARBY_FALLBACK: NearbyPlace[] = [];
const mapWorkerUrl = `${import.meta.env.BASE_URL}maplibre-gl-worker.mjs`;
setWorkerUrl(mapWorkerUrl);

const statusColorExpression = [
  'match',
  ['get', 'status'],
  'Available',
  STATUS_COLORS.Available.fill,
  'Hold',
  STATUS_COLORS.Hold.fill,
  'Reserved',
  STATUS_COLORS.Reserved.fill,
  'Sold',
  STATUS_COLORS.Sold.fill,
  '#e7d5a8',
];

const zoneColorExpression = [
  'match',
  ['get', 'zone'],
  ...Object.entries(ZONE_PALETTE).flat(),
  '#d8a46c',
];

const buildFillColorExpression = (colorMode: ColorMode) => {
  const baseColor =
    colorMode === 'status'
      ? statusColorExpression
      : colorMode === 'zones'
        ? zoneColorExpression
        : '#e7d5a8';

  return [
    'case',
    ['boolean', ['feature-state', 'dimmed'], false],
    '#334155',
    baseColor,
  ];
};

const blocksToFeatureCollection = (blocks: DrawnBlock[] = []) => ({
  type: 'FeatureCollection' as const,
  features: blocks
    .filter((b) => b.polygon && b.polygon.length >= 3)
    .map((b) => ({
      type: 'Feature' as const,
      properties: { id: b.id, name: b.name, color: b.color || '#22c55e' },
      geometry: { type: 'Polygon' as const, coordinates: [[...b.polygon, b.polygon[0]]] },
    })),
});

const blockLabelsFeatureCollection = (blocks: DrawnBlock[] = []) => ({
  type: 'FeatureCollection' as const,
  features: blocks
    .filter((b) => b.polygon && b.polygon.length >= 3)
    .map((b) => ({
      type: 'Feature' as const,
      properties: { id: b.id, name: b.name, color: b.color || '#22c55e' },
      geometry: {
        type: 'Point' as const,
        coordinates: [
          b.polygon.reduce((s, p) => s + p[0], 0) / b.polygon.length,
          b.polygon.reduce((s, p) => s + p[1], 0) / b.polygon.length,
        ] as Coordinates,
      },
    })),
});

const buildMapStyle = (
  normalizedPlots: NormalizedPlot[],
  areaUnit: AreaUnit,
  colorMode: ColorMode,
  blocks: DrawnBlock[] = [],
  labelOverrides: Record<string, string> = {},
  dimensionOverrides: Record<string, import('../../lib/geoCalibration').PlotDimensions> = {},
): StyleSpecification => ({
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    satellite: {
      type: 'raster',
      tiles: ['https://mt2.google.com/vt/lyrs=s&x={x}&y={y}&z={z}'],
      tileSize: 256,
      maxzoom: 20,
      attribution: 'Google Satellite',
    },
    plots: {
      type: 'geojson',
      data: plotsToFeatureCollection(normalizedPlots, areaUnit, labelOverrides) as never,
    },
    'plot-centroids': {
      type: 'geojson',
      data: plotCentroidsFeatureCollection(normalizedPlots, labelOverrides, dimensionOverrides, areaUnit) as never,
    },
    'admin-blocks': {
      type: 'geojson',
      data: blocksToFeatureCollection(blocks) as never,
    },
    'admin-block-labels': {
      type: 'geojson',
      data: blockLabelsFeatureCollection(blocks) as never,
    },
    'selected-cad-lines': {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    },
    'selected-cad-labels': {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    },
    'measure-lines': {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    },
    'measure-points': {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    },
    'measure-labels': {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    },
    'cad-roads-outline': {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    },
  },
  layers: [
    {
      id: 'architectural-bg',
      type: 'background',
      paint: { 'background-color': '#0f172a' },
    },
    {
      id: 'satellite',
      type: 'raster',
      source: 'satellite',
      paint: {
        'raster-opacity': 0.94,
        'raster-saturation': 0,
        'raster-brightness-max': 1,
      },
    },
    {
      id: 'plots-fill',
      type: 'fill-extrusion',
      source: 'plots',
      paint: {
        'fill-extrusion-color': buildFillColorExpression(colorMode) as never,
        'fill-extrusion-vertical-gradient': true,
        'fill-extrusion-height': [
          'case',
          ['boolean', ['feature-state', 'dimmed'], false],
          0,
          ['boolean', ['feature-state', 'selected'], false],
          6,
          ['boolean', ['feature-state', 'hover'], false],
          4.2,
          3,
        ],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': [
          'case',
          ['boolean', ['feature-state', 'dimmed'], false],
          0.22,
          ['boolean', ['feature-state', 'selected'], false],
          0.98,
          ['boolean', ['feature-state', 'hover'], false],
          0.97,
          0.96,
        ],
      },
    },
    {
      id: 'plots-border',
      type: 'line',
      source: 'plots',
      paint: {
        'line-color': [
          'case',
          ['boolean', ['feature-state', 'dimmed'], false],
          '#475569',
          ['boolean', ['feature-state', 'selected'], false],
          '#fff7ed',
          ['boolean', ['feature-state', 'hover'], false],
          '#fb923c',
          '#ffffff',
        ],
        'line-width': [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          2.2,
          ['boolean', ['feature-state', 'hover'], false],
          2,
          ['boolean', ['feature-state', 'dimmed'], false],
          0.5,
          1.25,
        ],
        'line-opacity': [
          'case',
          ['boolean', ['feature-state', 'dimmed'], false],
          0.35,
          0.92,
        ],
      },
    },
    {
      id: 'cad-roads-outline',
      type: 'line',
      source: 'cad-roads-outline',
      layout: { visibility: 'none' },
      paint: {
        'line-color': ['match', ['get', 'kind'], 'road', '#38bdf8', '#fbbf24'] as never,
        'line-width': 1.5,
        'line-opacity': 0.95,
      },
    },
    {
      id: 'admin-blocks-fill',
      type: 'fill',
      source: 'admin-blocks',
      paint: { 'fill-color': ['get', 'color'] as never, 'fill-opacity': 0.5 },
    },
    {
      id: 'admin-blocks-line',
      type: 'line',
      source: 'admin-blocks',
      paint: { 'line-color': '#ffffff', 'line-width': 1.8, 'line-opacity': 0.95 },
    },
    {
      id: 'admin-block-labels',
      type: 'symbol',
      source: 'admin-block-labels',
      minzoom: 15.5,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 15.5, 10, 19.5, 15],
        'text-allow-overlap': false,
        'text-ignore-placement': false,
      },
      paint: { 'text-color': '#ffffff', 'text-halo-color': '#0f172a', 'text-halo-width': 2 },
    },
    {
      id: 'selected-cad-outline',
      type: 'line',
      source: 'selected-cad-lines',
      filter: ['==', ['get', 'kind'], 'outline'],
      paint: {
        'line-color': '#fef3c7',
        'line-width': 2.5,
        'line-dasharray': [2.2, 1.4],
      },
    },
    {
      id: 'selected-cad-ticks',
      type: 'line',
      source: 'selected-cad-lines',
      filter: ['==', ['get', 'kind'], 'tick'],
      paint: {
        'line-color': '#fb923c',
        'line-width': 1.8,
      },
    },
    {
      id: 'plot-labels',
      type: 'symbol',
      source: 'plot-centroids',
      // Declutter: parcel labels only appear once parcels are large on screen.
      // Two-line labels: plot number on line 1, client-entered length×breadth · area on line 2.
      minzoom: 16.2,
      layout: {
        'text-field': ['coalesce', ['get', 'labelWithDims'], ['get', 'label'], ['get', 'id']],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 16.2, 9, 18, 11.5, 19.5, 14],
        'text-line-height': 1.25,
        'text-allow-overlap': false,
        'text-ignore-placement': false,
        'text-padding': 4,
      },
      paint: {
        'text-color': '#ffffff',
        'text-halo-color': '#0f172a',
        'text-halo-width': 1.8,
        'text-opacity': [
          'case',
          ['boolean', ['feature-state', 'dimmed'], false],
          0.25,
          0.96,
        ],
      },
    },
    {
      id: 'selected-cad-dimensions',
      type: 'symbol',
      source: 'selected-cad-labels',
      minzoom: 17.2,
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 17.2, 9.5, 19.5, 11.5],
        'text-rotate': ['get', 'rotation'],
        'text-rotation-alignment': 'map',
        'text-allow-overlap': false,
        'text-padding': 6,
      },
      paint: {
        'text-color': '#fef3c7',
        'text-halo-color': '#111827',
        'text-halo-width': 2,
      },
    },
    {
      id: 'measure-lines-layer',
      type: 'line',
      source: 'measure-lines',
      paint: {
        'line-color': '#fb923c',
        'line-width': 2.5,
        'line-dasharray': [2, 1.2],
      },
    },
    {
      id: 'measure-points-layer',
      type: 'circle',
      source: 'measure-points',
      paint: {
        'circle-radius': 5.5,
        'circle-color': '#ea580c',
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
      },
    },
    {
      id: 'measure-labels-layer',
      type: 'symbol',
      source: 'measure-labels',
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 11,
        'text-offset': [0, -1],
        'text-allow-overlap': true,
        'text-ignore-placement': true,
      },
      paint: {
        'text-color': '#fed7aa',
        'text-halo-color': '#111827',
        'text-halo-width': 2,
      },
    },
  ],
});

const addMapContext = (map: MapLibreMap) => {
  if (map.getSource('openfreemap')) return;
  map.addSource('openfreemap', {
    type: 'vector',
    tiles: ['https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf'],
    minzoom: 0,
    maxzoom: 14,
  });
  map.addLayer(
    {
      id: 'transportation',
      type: 'line',
      source: 'openfreemap',
      'source-layer': 'transportation',
      minzoom: 8,
      paint: {
        'line-color': '#f0c987',
        'line-opacity': 0.55,
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 14, 3],
      },
    },
    'plots-fill',
  );
  map.addLayer(
    {
      id: 'buildings-3d',
      type: 'fill-extrusion',
      source: 'openfreemap',
      'source-layer': 'building',
      minzoom: 13,
      paint: {
        'fill-extrusion-color': '#475569',
        'fill-extrusion-opacity': 0.65,
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 4],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
      },
    },
    'plots-fill',
  );
  map.addLayer(
    {
      id: 'place-labels',
      type: 'symbol',
      source: 'openfreemap',
      'source-layer': 'place',
      layout: {
        'text-field': ['get', 'name'],
        'text-size': 12,
        'text-font': ['Noto Sans Regular'],
      },
      paint: {
        'text-color': '#fff7ed',
        'text-halo-color': '#111827',
        'text-halo-width': 1.5,
      },
    },
    'plots-fill',
  );
  map.addLayer(
    {
      id: 'road-labels',
      type: 'symbol',
      source: 'openfreemap',
      'source-layer': 'transportation_name',
      layout: {
        'text-field': ['get', 'name'],
        'text-size': 10,
        'text-font': ['Noto Sans Regular'],
        'symbol-placement': 'line',
      },
      paint: {
        'text-color': '#fde68a',
        'text-halo-color': '#1f2937',
        'text-halo-width': 1,
      },
    },
    'plots-fill',
  );
};

type FitProjectOptions = {
  center: Coordinates;
  cadPreview?: CadPreview;
  geoCorners?: GeoCorners;
  plots: NormalizedPlot[];
  is3d: boolean;
  animate: boolean;
  reducedMotion: boolean;
};

const fitProjectExtent = (map: MapLibreMap, options: FitProjectOptions) => {
  const { center, cadPreview, geoCorners, plots, is3d, animate, reducedMotion } = options;
  const compact = window.innerWidth <= 720;
  const duration = animate && !reducedMotion ? 750 : 0;
  const padding = compact
    ? { top: 96, bottom: 156, left: 44, right: 44 }
    : { top: 108, bottom: 152, left: 96, right: 96 };

  // Fit flat first (pitch distorts fitBounds and can crop edges, especially on
  // portrait phones), then settle into the 3D tilt around the fitted centre.
  // Zoom must go well past 18: a ~200 m site only fills a desktop screen near z20.
  const settlePitch = (bearing: number) => {
    if (!is3d) return;
    let settled = false;
    const applyPitch = () => {
      if (settled) return;
      settled = true;
      map.easeTo({
        pitch: 34,
        bearing,
        duration: reducedMotion ? 0 : 550,
      });
    };
    map.once('moveend', applyPitch);
    window.setTimeout(applyPitch, duration + 250);
  };

  if (plots.length > 0) {
    let west = Infinity;
    let south = Infinity;
    let east = -Infinity;
    let north = -Infinity;
    for (const plot of plots) {
      const [[plotWest, plotSouth], [plotEast, plotNorth]] = plot.bounds;
      west = Math.min(west, plotWest);
      south = Math.min(south, plotSouth);
      east = Math.max(east, plotEast);
      north = Math.max(north, plotNorth);
    }
    const rotateForWidth = cadPreview ? cadPreview.heightMeters / Math.max(cadPreview.widthMeters, 1) >= 2.1 : false;
    const bearing = rotateForWidth ? 90 : 0;
    map.fitBounds([[west, south], [east, north]], {
      padding,
      maxZoom: 20.5,
      pitch: 0,
      bearing,
      duration,
    });
    settlePitch(bearing);
    return;
  }

  if (cadPreview || geoCorners) {
    const corners = geoCorners ?? cadImageCoordinates(center, cadPreview!);
    let west = Infinity;
    let south = Infinity;
    let east = -Infinity;
    let north = -Infinity;
    for (const [lng, lat] of corners) {
      west = Math.min(west, lng);
      south = Math.min(south, lat);
      east = Math.max(east, lng);
      north = Math.max(north, lat);
    }
    // Long, narrow farm layouts read better when their long axis is horizontal.
    const rotateForWidth = cadPreview ? cadPreview.heightMeters / Math.max(cadPreview.widthMeters, 1) >= 2.1 : false;
    const bearing = rotateForWidth ? 90 : 0;
    map.fitBounds([[west, south], [east, north]], {
      padding,
      maxZoom: 20,
      pitch: 0,
      bearing,
      duration,
    });
    settlePitch(bearing);
    return;
  }

  map.flyTo({
    center,
    zoom: 14.8,
    pitch: is3d ? 42 : 0,
    bearing: 0,
    duration,
  });
};

export default function AestheticMapCanvas({
  projectName = 'Swastik Greens',
  projectSlug,
  center = DEFAULT_CENTER,
  plots = [],
  locationLabel,
  mapUrl,
  summary,
  highlights = [],
  nearbyFallback = EMPTY_NEARBY_FALLBACK,
  cadPreview,
  documents = [],
  svgPlotData,
  geoCorners,
  blocks = [],
  brandLogoUrl,
  labelOverrides = {},
  whatsappNumber,
  dimensionOverrides = {},
  instagram,
  googleMapsUrl,
  focusPlotId,
  ownedPlotIds,
  embedded = false,
}: AestheticMapCanvasProps) {
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const showCadLayoutRef = useRef(true);
  const measureModeRef = useRef(false);
  const measurePointsRef = useRef<Coordinates[]>([]);
  const hoveredFeatureIdRef = useRef<number | null>(null);
  const selectedFeatureIdRef = useRef<number | null>(null);
  const matchingFeatureIdsRef = useRef<Set<number>>(new Set());
  const prefersReducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const [area, setArea] = useState<DetectedArea | null>(null);
  const [is3d, setIs3d] = useState(true);
  const [colorMode, setColorMode] = useState<ColorMode>('status');
  const [backdropMode, setBackdropMode] = useState<BackdropMode>('satellite');
  const [showLegend, setShowLegend] = useState(() => typeof window === 'undefined' || window.innerWidth > 720);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const presentingRef = useRef(false);
  const presentIndexRef = useRef(0);
  const presentAutoStartedRef = useRef(false);
  const [showNearby, setShowNearby] = useState(true);
  const [showCadLayout, setShowCadLayout] = useState(true);
  showCadLayoutRef.current = showCadLayout;

  const [areaUnit, setAreaUnit] = useState<AreaUnit>('sqft');
  const [selectedStatuses, setSelectedStatuses] = useState<PlotStatus[]>([]);
  const [selectedZones, setSelectedZones] = useState<string[]>([]);
  const [areaRange, setAreaRange] = useState<[number, number]>([0, 0]);
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);
  const [hoverPreview, setHoverPreview] = useState<HoverPreview | null>(null);

  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<Coordinates[]>([]);
  const [markerPositions, setMarkerPositions] = useState<MarkerPosition[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<NearbyPlace | null>(null);
  const [panel, setPanel] = useState<ActivePanel>(null);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchActiveIndex, setSearchActiveIndex] = useState(0);
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [bearing, setBearing] = useState(0);
  const [shareCopied, setShareCopied] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  /* --- 4-Corner Pin & Warp calibration (on-canvas) --- */
  const [calibrateOn, setCalibrateOn] = useState(false);
  const [calCorners, setCalCorners] = useState<GeoCorners | null>(null);
  const [activeCorner, setActiveCorner] = useState(0);
  const [calStatus, setCalStatus] = useState('');
  const [calSaving, setCalSaving] = useState(false);
  const [cadSvgText, setCadSvgText] = useState<string>('');
  const calMarkersRef = useRef<Marker[]>([]);
  const calDefaultRef = useRef<GeoCorners | undefined>(undefined);
  const CAL_CORNER_SHORT = ['TL', 'TR', 'BR', 'BL'] as const;
  const CAL_CORNER_LABELS = ['TL (Top-Left)', 'TR (Top-Right)', 'BR (Bottom-Right)', 'BL (Bottom-Left)'] as const;
  const CAL_NUDGE_METERS = 0.2; // 0.2 m micro-nudge per tap

  const normalizedPlots = useMemo(
    () => buildNormalizedPlots(plots, center, svgPlotData, cadPreview, geoCorners),
    [plots, center, svgPlotData, cadPreview, geoCorners],
  );
  const canCalibrate = Boolean(cadPreview || normalizedPlots.length > 0);

  // Single source of truth for the site quad: saved calibration if present,
  // otherwise the legacy auto-fitted CAD rectangle around the project centre.
  const effectiveCorners = useMemo<GeoCorners | undefined>(
    () =>
      geoCorners ??
      cadPreview?.geoCorners ??
      (cadPreview ? cadImageCoordinates(center, cadPreview) : undefined),
    [geoCorners, cadPreview, center],
  );

  // While calibrating, every parcel vertex is re-warped through the working
  // corner quad (homography). Outside calibration this equals normalizedPlots.
  const displayCorners: GeoCorners | undefined = calibrateOn && calCorners ? calCorners : effectiveCorners;
  const displayPlots = useMemo(
    () =>
      displayCorners
        ? buildNormalizedPlots(plots, center, svgPlotData, cadPreview, displayCorners)
        : normalizedPlots,
    [displayCorners, plots, center, svgPlotData, cadPreview, normalizedPlots],
  );

  // Apply admin-edited dimensions (length/breadth frontage + area) over CAD-derived values for display.
  const displayPlotsWithDims = useMemo(() => {
    if (Object.keys(dimensionOverrides).length === 0) return displayPlots;
    return displayPlots.map((p) => {
      const o = dimensionOverrides[p.id];
      if (!o) return p;
      const areaSqFt = o.areaSqFt > 0 ? o.areaSqFt : p.areaSqFt;
      const areaSqMeters = areaSqFt / 10.7639104167;
      return {
        ...p,
        areaSqFt,
        areaSqMeters,
        areaSqYards: areaSqFt / 9,
        dimensionsSummary:
          o.lengthM > 0 && o.breadthM > 0
            ? `${o.breadthM.toFixed(1)} × ${o.lengthM.toFixed(1)} m`
            : o.lengthM > 0
              ? `${o.lengthM.toFixed(1)} m`
              : p.dimensionsSummary,
      };
    });
  }, [displayPlots, dimensionOverrides]);

  const initialPlotsRef = useRef(normalizedPlots);
  initialPlotsRef.current = normalizedPlots;

  useEffect(() => {
    let alive = true;
    const asset = cadPreview?.asset;
    if (!asset || !asset.toLowerCase().endsWith('.svg')) {
      setCadSvgText('');
      return undefined;
    }
    fetch(`${import.meta.env.BASE_URL}${asset}`)
      .then((res) => (res.ok ? res.text() : ''))
      .then((text) => {
        if (alive) setCadSvgText(text);
      })
      .catch(() => {
        if (alive) setCadSvgText('');
      });
    return () => {
      alive = false;
    };
  }, [cadPreview?.asset]);

  const startCalibration = useCallback(() => {
    const seed: GeoCorners =
      effectiveCorners ?? [
        [center[0] - 0.001, center[1] + 0.001],
        [center[0] + 0.001, center[1] + 0.001],
        [center[0] + 0.001, center[1] - 0.001],
        [center[0] - 0.001, center[1] - 0.001],
      ];
    calDefaultRef.current = effectiveCorners;
    setCalCorners(seed.map((c) => [...c]) as GeoCorners);
    setActiveCorner(0);
    setCalStatus('Drag TL / TR / BR / BL onto the real compound corners. Parcels are at 18% opacity and roads are wireframe outlines.');
    setCalibrateOn(true);
    setSelectedPlotId(null);
    setPanel(null);
    setMeasureMode(false);
    measureModeRef.current = false;
    mapRef.current?.easeTo({ pitch: 0, duration: prefersReducedMotion ? 0 : 350 });
    setLiveAnnouncement('Map calibration mode on. Drag TL, TR, BR, BL handles to align the layout to satellite imagery.');
  }, [effectiveCorners, center, prefersReducedMotion]);

  const exitCalibration = useCallback(() => {
    setCalibrateOn(false);
    setCalCorners(null);
    setCalStatus('');
    setLiveAnnouncement('Map calibration mode off.');
  }, []);

  const nudgeActiveCorner = useCallback(
    (dxMeters: number, dyMeters: number) => {
      setCalCorners((prev) => {
        if (!prev) return prev;
        const next = [...prev] as GeoCorners;
        const [lng, lat] = next[activeCorner];
        const dLat = dyMeters / 111320;
        const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
        const dLng = dxMeters / (111320 * cosLat);
        next[activeCorner] = [lng + dLng, lat + dLat];
        return next;
      });
    },
    [activeCorner],
  );

  const resetCalibration = useCallback(() => {
    const fallback = calDefaultRef.current ?? effectiveCorners;
    if (fallback) setCalCorners(fallback.map((c) => [...c]) as GeoCorners);
    setCalStatus('Reset to the previously saved / auto-fitted quad.');
  }, [effectiveCorners]);

  const saveCalibration = useCallback(async () => {
    if (!calCorners || !displayCorners) return;
    setCalSaving(true);
    try {
      const slug =
        projectSlug ??
        projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const baked = buildProjectGeoJson(projectName, displayPlotsWithDims, calCorners);
      const result = await saveGeoCalibration(slug, calCorners, baked);
      const msg =
        result.cloud === 'netlify'
          ? `Saved to Netlify Blobs — ${displayPlots.length} parcels baked to GeoJSON. All views will load this alignment.`
          : result.cloud === 'supabase'
            ? `Saved to Supabase — ${displayPlots.length} parcels baked to GeoJSON. All views will load this alignment.`
            : result.cloud === 'not-configured'
              ? 'Saved locally on this device. Publish the Netlify function (deploy this site) to share the alignment to every device.'
              : `Saved locally. Cloud save failed: ${result.error ?? 'unknown error'}`;
      setCalStatus(msg);
      setLiveAnnouncement('Calibrated coordinates saved.');
    } finally {
      setCalSaving(false);
    }
  }, [calCorners, displayCorners, displayPlots, projectName, projectSlug]);

  const plotByFeatureId = useMemo(() => {
    const map = new Map<number, NormalizedPlot>();
    normalizedPlots.forEach((p) => map.set(p.featureId, p));
    return map;
  }, [normalizedPlots]);

  const plotById = useMemo(() => {
    const map = new Map<string, NormalizedPlot>();
    normalizedPlots.forEach((p) => map.set(p.id, p));
    return map;
  }, [normalizedPlots]);

  const statusCounts = useMemo(() => {
    const counts: Record<PlotStatus, number> = { Available: 0, Hold: 0, Reserved: 0, Sold: 0 };
    normalizedPlots.forEach((p) => {
      counts[p.status] += 1;
    });
    return counts;
  }, [normalizedPlots]);

  const availableZones = useMemo(
    () => Array.from(new Set(normalizedPlots.map((p) => p.zone))),
    [normalizedPlots],
  );

  const { min: minAreaBound, max: maxAreaBound, bins: areaHistogram } = useMemo(
    () => computeAreaHistogram(normalizedPlots, areaUnit, 24),
    [normalizedPlots, areaUnit],
  );

  // Sync areaRange bounds whenever dataset or display unit changes
  useEffect(() => {
    setAreaRange([minAreaBound, maxAreaBound]);
  }, [minAreaBound, maxAreaBound]);

  // Reset per-project UI state when switching projects
  useEffect(() => {
    setSelectedStatuses([]);
    setSelectedZones([]);
    setSearch('');
    setHoverPreview(null);
    setMeasureMode(false);
    measureModeRef.current = false;
    setMeasurePoints([]);
    measurePointsRef.current = [];
    const requestedPlotId =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('plot') : null;
    if (requestedPlotId && plotById.has(requestedPlotId)) {
      setSelectedPlotId(requestedPlotId);
    } else {
      setSelectedPlotId(null);
    }
  }, [projectName, plotById]);

  const matchingPlots = useMemo(() => {
    const hasAreaConstraint = maxAreaBound > minAreaBound;
    return normalizedPlots.filter((plot) => {
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(plot.status)) return false;
      if (selectedZones.length > 0 && !selectedZones.includes(plot.zone)) return false;
      if (hasAreaConstraint) {
        const val = areaInUnit(plot, areaUnit);
        if (val < areaRange[0] - 0.5 || val > areaRange[1] + 0.5) return false;
      }
      return true;
    });
  }, [normalizedPlots, selectedStatuses, selectedZones, areaUnit, areaRange, minAreaBound, maxAreaBound]);

  const matchingFeatureIds = useMemo(() => {
    const set = new Set<number>();
    matchingPlots.forEach((p) => set.add(p.featureId));
    return set;
  }, [matchingPlots]);
  matchingFeatureIdsRef.current = matchingFeatureIds;

  const hasActiveFilters = useMemo(() => {
    const areaModified =
      maxAreaBound > minAreaBound && (areaRange[0] > minAreaBound + 1 || areaRange[1] < maxAreaBound - 1);
    return selectedStatuses.length > 0 || selectedZones.length > 0 || areaModified;
  }, [selectedStatuses, selectedZones, areaRange, minAreaBound, maxAreaBound]);

  const selectedPlot = useMemo(
    () => (selectedPlotId ? plotById.get(selectedPlotId) ?? null : null),
    [selectedPlotId, plotById],
  );

  const searchMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = matchingPlots.length > 0 ? matchingPlots : normalizedPlots;
    if (!q) return base.slice(0, 40);
    return base
      .filter(
        (plot) =>
          plot.id.toLowerCase().includes(q) ||
          plot.zone.toLowerCase().includes(q) ||
          plot.status.toLowerCase().includes(q),
      )
      .slice(0, 40);
  }, [matchingPlots, normalizedPlots, search]);

  useEffect(() => {
    setSearchActiveIndex(0);
  }, [search, panel]);

  const places = area?.places ?? EMPTY_PLACES;
  const placesRef = useRef(places);
  placesRef.current = places;

  const updateMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const compact = typeof window !== 'undefined' && window.innerWidth <= 720;
    setMarkerPositions(
      placesRef.current.map((place) => {
        const point = map.project(place.coordinates);
        // Keep floating callouts clear of the top project header card:
        // desktop HUD occupies ~x<450/y<92, mobile HUD + compass ~x<340/y<52 and x<110/y<104.
        const underHud = compact
          ? (point.y < 54 && point.x < 350) || (point.y < 104 && point.x < 112)
          : point.y < 92 && point.x < 455;
        return { place, left: point.x, top: point.y, underHud };
      }),
    );
    setBearing(map.getBearing());
  }, []);

  const focusPlot = useCallback(
    (plot: NormalizedPlot) => {
      const map = mapRef.current;
      if (!map) return;
      const isCompact = window.innerWidth <= 720;
      map.fitBounds(plot.bounds, {
        padding: isCompact
          ? { top: 110, bottom: 260, left: 48, right: 48 }
          : { top: 120, bottom: 150, left: 360, right: 140 },
        maxZoom: 20.2,
        pitch: is3d ? 38 : 0,
        duration: prefersReducedMotion ? 0 : 750,
      });
    },
    [is3d, prefersReducedMotion],
  );

  const selectPlot = useCallback(
    (plot: NormalizedPlot | null, shouldFocus = true) => {
      setSelectedPlotId(plot ? plot.id : null);
      setHoverPreview(null);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (plot) {
          url.searchParams.set('plot', plot.id);
          setLiveAnnouncement(`Selected plot ${plot.id}, ${plot.status}, ${formatArea(plot, areaUnit)}`);
        } else {
          url.searchParams.delete('plot');
          setLiveAnnouncement('Plot selection cleared');
        }
        window.history.replaceState({}, '', url.toString());
      }
      if (plot && shouldFocus) {
        focusPlot(plot);
      }
    },
    [areaUnit, focusPlot],
  );

  const selectPlotRef = useRef(selectPlot);
  selectPlotRef.current = selectPlot;
  const plotByFeatureIdRef = useRef(plotByFeatureId);
  plotByFeatureIdRef.current = plotByFeatureId;

  const stepSelectedPlot = useCallback(
    (direction: -1 | 1) => {
      const list = matchingPlots.length > 0 ? matchingPlots : normalizedPlots;
      if (list.length === 0) return;
      const idx = selectedPlot ? list.findIndex((p) => p.id === selectedPlot.id) : -1;
      const nextIdx = idx === -1 ? 0 : (idx + direction + list.length) % list.length;
      selectPlot(list[nextIdx], true);
    },
    [matchingPlots, normalizedPlots, selectedPlot, selectPlot],
  );

  const selectNearbyPlace = (place: NearbyPlace) => {
    setSelectedPlace(place);
    mapRef.current?.flyTo({
      center: place.coordinates,
      zoom: 15.5,
      duration: prefersReducedMotion ? 0 : 850,
    });
  };

  // Detect surrounding POIs
  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 7000);
    setArea(createFallbackArea(nearbyFallback));
    autoDetectArea(center, controller.signal, nearbyFallback).then(
      (nextArea) => {
        window.clearTimeout(timeoutId);
        setArea(nextArea);
      },
      (error: unknown) => {
        window.clearTimeout(timeoutId);
        if (!(error instanceof Error && error.name === 'AbortError')) {
          console.error('Could not load nearby map details.', error);
        }
      },
    );
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [center, nearbyFallback]);

  // Initialize MapLibre GL map instance
  useEffect(() => {
    if (!mapNode.current || mapRef.current) return undefined;
    const map = new MapLibreMap({
      container: mapNode.current,
      style: buildMapStyle(normalizedPlots, areaUnit, colorMode, blocks, labelOverrides, dimensionOverrides),
      center,
      zoom: cadPreview ? 16.2 : 14.8,
      pitch: cadPreview ? 32 : 52,
      bearing: -12,
      attributionControl: false,
      fadeDuration: 0,
    });
    mapRef.current = map;
    let disposed = false;
    let cadImage: HTMLImageElement | undefined;

    const clearHover = () => {
      if (hoveredFeatureIdRef.current !== null && map.getSource('plots')) {
        map.setFeatureState({ source: 'plots', id: hoveredFeatureIdRef.current }, { hover: false });
        hoveredFeatureIdRef.current = null;
      }
      map.getCanvas().style.cursor = measureModeRef.current ? 'crosshair' : '';
      setHoverPreview(null);
    };

    const onMove = () => updateMarkers();

    const onMouseMove = (event: MapLayerMouseEvent) => {
      if (measureModeRef.current) {
        clearHover();
        return;
      }
      const feature = event.features?.find((f) => {
        const fid = Number(f.id ?? f.properties?.featureId);
        return Number.isFinite(fid) && matchingFeatureIdsRef.current.has(fid);
      });
      if (!feature) {
        clearHover();
        return;
      }
      const fid = Number(feature.id ?? feature.properties?.featureId);
      if (hoveredFeatureIdRef.current !== fid) {
        if (hoveredFeatureIdRef.current !== null) {
          map.setFeatureState({ source: 'plots', id: hoveredFeatureIdRef.current }, { hover: false });
        }
        hoveredFeatureIdRef.current = fid;
        map.setFeatureState({ source: 'plots', id: fid }, { hover: true });
      }
      map.getCanvas().style.cursor = 'pointer';
      const hovered = plotByFeatureIdRef.current.get(fid);
      if (hovered && event.originalEvent instanceof MouseEvent) {
        setHoverPreview({ plot: hovered, x: event.point.x, y: event.point.y });
      }
    };

    const onLoad = () => {
      setMapReady(true);
      fitProjectExtent(map, {
        center,
        cadPreview,
        geoCorners: effectiveCorners,
        plots: normalizedPlots,
        is3d,
        animate: false,
        reducedMotion: prefersReducedMotion,
      });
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
          map.addSource('cad-layout', {
            type: 'canvas',
            canvas,
            // Geo-referenced: the CAD raster (roads, amenities, boundary art)
            // is warped onto the same calibrated WGS84 quad as the parcels.
            coordinates: effectiveCorners ?? cadImageCoordinates(center, cadPreview),
            animate: false,
          });
          map.addLayer(
            {
              id: 'cad-layout',
              type: 'raster',
              source: 'cad-layout',
              layout: { visibility: showCadLayoutRef.current ? 'visible' : 'none' },
              paint: { 'raster-opacity': 0.92 },
            },
            'transportation',
          );
        };
        image.onerror = () => console.error(`Could not load CAD preview asset: ${cadPreview.asset}`);
        image.src = `${import.meta.env.BASE_URL}${cadPreview.asset}`;
      }

      // Site boundary outline (calibrated WGS84 quad) so the project parcel
      // reads clearly against neighbouring schemes on satellite.
      if (effectiveCorners && !map.getSource('site-boundary')) {
        map.addSource('site-boundary', {
          type: 'geojson',
          data: siteBoundaryFeature(effectiveCorners) as never,
        });
        map.addLayer(
          {
            id: 'site-boundary-fill',
            type: 'fill',
            source: 'site-boundary',
            paint: {
              'fill-color': '#ffffff',
              'fill-opacity': 0.05,
            },
          },
          'plots-fill',
        );
        map.addLayer(
          {
            id: 'site-boundary',
            type: 'line',
            source: 'site-boundary',
            paint: {
              'line-color': '#ffffff',
              'line-width': 2.2,
              'line-opacity': 0.95,
              'line-dasharray': [2.4, 1.6],
            },
          },
          'plots-fill',
        );
      }

      // Apply initial URL or prop plot focus if present
      const initialPlotId = focusPlotId ?? new URLSearchParams(window.location.search).get('plot');
      if (initialPlotId) {
        const match = Array.from(plotByFeatureIdRef.current.values()).find((p) => p.id === initialPlotId);
        if (match) {
          window.setTimeout(() => selectPlotRef.current(match, true), 160);
        }
      }
    };

    const onClick = (event: MapMouseEvent) => {
      if (measureModeRef.current) {
        const point: Coordinates = [event.lngLat.lng, event.lngLat.lat];
        const next = [...measurePointsRef.current, point];
        measurePointsRef.current = next;
        setMeasurePoints(next);
        return;
      }

      if (!map.getLayer('plots-fill')) return;
      const features = map.queryRenderedFeatures(event.point, { layers: ['plots-fill'] });
      const clickedFeature = features.find((f) => {
        const fid = Number(f.id ?? f.properties?.featureId);
        return Number.isFinite(fid) && matchingFeatureIdsRef.current.has(fid);
      });

      if (clickedFeature) {
        const fid = Number(clickedFeature.id ?? clickedFeature.properties?.featureId);
        const plot = plotByFeatureIdRef.current.get(fid);
        if (plot) {
          selectPlotRef.current(plot, true);
          return;
        }
      }
      selectPlotRef.current(null, false);
    };

    const onError = () => {
      if (!map.loaded()) setMapError(true);
    };

    map.on('load', onLoad);
    map.on('error', onError);
    map.on('move', onMove);
    map.on('rotate', onMove);
    map.on('zoom', onMove);
    map.on('pitch', onMove);
    map.on('moveend', onMove);
    map.on('mousemove', 'plots-fill', onMouseMove);
    map.on('mouseleave', 'plots-fill', clearHover);
    map.on('click', onClick);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && mapNode.current
        ? new ResizeObserver(() => {
            if (!disposed) map.resize();
          })
        : null;
    if (resizeObserver && mapNode.current) {
      resizeObserver.observe(mapNode.current);
    }

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      if (cadImage) {
        cadImage.onload = null;
        cadImage.onerror = null;
      }
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center, cadPreview?.asset, updateMarkers]);

  // Sync CAD overlay visibility
  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer('cad-layout')) {
      map.setLayoutProperty(
        'cad-layout',
        'visibility',
        showCadLayout && !calibrateOn ? 'visible' : 'none',
      );
    }
    if (map?.getLayer('cad-roads-outline')) {
      map.setLayoutProperty(
        'cad-roads-outline',
        'visibility',
        calibrateOn ? 'visible' : 'none',
      );
    }
  }, [showCadLayout, calibrateOn]);

  // Sync nearby marker projections
  useEffect(() => {
    if (mapRef.current?.loaded()) updateMarkers();
  }, [places, updateMarkers]);

  // Sync 3D extrusion, color mode, and focus-dimming backdrop
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const isDimmedFocus = Boolean(selectedPlot);

    map.setPaintProperty('plots-fill', 'fill-extrusion-color', buildFillColorExpression(colorMode) as never);
    map.setPaintProperty(
      'plots-fill',
      'fill-extrusion-height',
      calibrateOn
        ? 0
        : is3d
          ? [
              'case',
              ['boolean', ['feature-state', 'dimmed'], false],
              0,
              ['boolean', ['feature-state', 'selected'], false],
              6,
              ['boolean', ['feature-state', 'hover'], false],
              4.2,
              3,
            ]
          : 0,
    );
    if (calibrateOn) {
      // Calibration: flat 2D parcels at 0.18 opacity + crisp 1.5px outlines and transparent road fills
      // so real compound walls, dirt tracks, and neighboring roofs on satellite imagery are crystal clear.
      map.setPaintProperty('plots-fill', 'fill-extrusion-opacity', 0.18);
      map.setPaintProperty('plots-border', 'line-width', 1.5);
      map.setPaintProperty('plots-border', 'line-opacity', 0.96);
    } else {
      map.setPaintProperty('plots-fill', 'fill-extrusion-opacity', [
        'case',
        ['boolean', ['feature-state', 'dimmed'], false],
        0.2,
        ['boolean', ['feature-state', 'selected'], false],
        0.98,
        ['boolean', ['feature-state', 'hover'], false],
        0.97,
        isDimmedFocus ? 0.62 : 0.96,
      ]);
      map.setPaintProperty('plots-border', 'line-width', [
        'case',
        ['boolean', ['feature-state', 'selected'], false],
        2.2,
        ['boolean', ['feature-state', 'hover'], false],
        2,
        ['boolean', ['feature-state', 'dimmed'], false],
        0.5,
        1.25,
      ]);
      map.setPaintProperty('plots-border', 'line-opacity', [
        'case',
        ['boolean', ['feature-state', 'dimmed'], false],
        0.35,
        0.92,
      ]);
    }

    if (backdropMode === 'architectural') {
      map.setPaintProperty('satellite', 'raster-opacity', 0.24);
      map.setPaintProperty('satellite', 'raster-saturation', -1);
      map.setPaintProperty('satellite', 'raster-brightness-max', 0.55);
    } else if (isDimmedFocus) {
      map.setPaintProperty('satellite', 'raster-opacity', 0.68);
      map.setPaintProperty('satellite', 'raster-saturation', -0.78);
      map.setPaintProperty('satellite', 'raster-brightness-max', 0.66);
    } else {
      map.setPaintProperty('satellite', 'raster-opacity', 0.94);
      map.setPaintProperty('satellite', 'raster-saturation', 0);
      map.setPaintProperty('satellite', 'raster-brightness-max', 1);
    }
  }, [is3d, colorMode, backdropMode, selectedPlot, calibrateOn]);

  // --- Calibration: create/remove the 4 draggable corner handles ---
  useEffect(() => {
    const map = mapRef.current;
    if (!calibrateOn || !mapReady || !map || !calCorners) return undefined;
    const seed = calCorners;
    calMarkersRef.current = seed.map(([lng, lat], i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'geo-cal-handle';
      el.textContent = CAL_CORNER_SHORT[i];
      el.title = `${CAL_CORNER_LABELS[i]} — drag onto the real compound corner`;
      el.setAttribute('aria-label', `Corner ${CAL_CORNER_LABELS[i]}. Drag to calibrate.`);
      el.addEventListener('pointerdown', () => setActiveCorner(i));
      const marker = new Marker({ element: el, draggable: true }).setLngLat([lng, lat]).addTo(map);
      marker.on('drag', () => {
        const ll = marker.getLngLat(); // map.unproject under the hood
        setActiveCorner(i);
        setCalCorners((prev) => {
          if (!prev) return prev;
          const next = [...prev] as GeoCorners;
          next[i] = [ll.lng, ll.lat];
          return next;
        });
      });
      return marker;
    });
    return () => {
      calMarkersRef.current.forEach((m) => m.remove());
      calMarkersRef.current = [];
    };
    // Markers are created once per calibration session; positions sync below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calibrateOn, mapReady]);

  // Keep handles glued to programmatic corner changes (nudge pad / reset),
  // and reflect the active corner visually.
  useEffect(() => {
    if (!calibrateOn || !calCorners) return;
    calCorners.forEach(([lng, lat], i) => {
      const marker = calMarkersRef.current[i];
      if (!marker) return;
      const current = marker.getLngLat();
      if (Math.abs(current.lng - lng) > 1e-9 || Math.abs(current.lat - lat) > 1e-9) {
        marker.setLngLat([lng, lat]);
      }
      const el = marker.getElement();
      el.classList.toggle('active', i === activeCorner);
    });
  }, [calibrateOn, calCorners, activeCorner]);

  // Live warp: push homography-warped parcels, boundary and CAD raster onto
  // the map sources on every corner move (no map recreation while dragging).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !displayCorners) return;
    const applyWarp = () => {
      (map.getSource('plots') as { setData?: (d: unknown) => void } | undefined)?.setData?.(
        plotsToFeatureCollection(displayPlotsWithDims, areaUnit, labelOverrides),
      );
      (map.getSource('plot-centroids') as { setData?: (d: unknown) => void } | undefined)?.setData?.(
        plotCentroidsFeatureCollection(displayPlotsWithDims, labelOverrides, dimensionOverrides, areaUnit),
      );
      (map.getSource('site-boundary') as { setData?: (d: unknown) => void } | undefined)?.setData?.(
        siteBoundaryFeature(displayCorners),
      );
      const cadSrc = map.getSource('cad-layout') as { setCoordinates?: (c: GeoCorners) => void } | undefined;
      cadSrc?.setCoordinates?.(displayCorners);
      if (cadSvgText) {
        (map.getSource('cad-roads-outline') as { setData?: (d: unknown) => void } | undefined)?.setData?.(
          cadSvgOutlinesToGeoJson(cadSvgText, displayCorners),
        );
      }
    };
    if (map.isStyleLoaded()) applyWarp();
    else map.once('idle', applyWarp);
  }, [displayPlotsWithDims, displayCorners, mapReady, areaUnit, cadSvgText, labelOverrides, dimensionOverrides]);

  // Sync admin-drawn blocks (absolute [lng, lat] polygons, independent of the corner warp).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const applyBlocks = () => {
      (map.getSource('admin-blocks') as { setData?: (d: unknown) => void } | undefined)?.setData?.(
        blocksToFeatureCollection(blocks),
      );
      (map.getSource('admin-block-labels') as { setData?: (d: unknown) => void } | undefined)?.setData?.(
        blockLabelsFeatureCollection(blocks),
      );
    };
    if (map.isStyleLoaded()) applyBlocks();
    else map.once('idle', applyBlocks);
  }, [blocks, mapReady]);

  // Sync WebGL featureState for filtered (dimmed) and selected plots in O(N) without rebuilding geometry
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyStates = () => {
      if (!map.getSource('plots')) return;
      const hasCentroids = Boolean(map.getSource('plot-centroids'));
      const nextSelectedId = selectedPlot?.featureId ?? null;
      if (selectedFeatureIdRef.current !== null && selectedFeatureIdRef.current !== nextSelectedId) {
        map.setFeatureState({ source: 'plots', id: selectedFeatureIdRef.current }, { selected: false });
      }
      normalizedPlots.forEach((plot) => {
        const isDimmed = !matchingFeatureIds.has(plot.featureId);
        const isSelected = plot.featureId === nextSelectedId;
        map.setFeatureState({ source: 'plots', id: plot.featureId }, { dimmed: isDimmed, selected: isSelected });
        if (hasCentroids) {
          map.setFeatureState({ source: 'plot-centroids', id: plot.featureId }, { dimmed: isDimmed });
        }
      });
      selectedFeatureIdRef.current = nextSelectedId;
    };

    if (map.isStyleLoaded()) {
      applyStates();
    } else {
      map.once('idle', applyStates);
    }
  }, [normalizedPlots, matchingFeatureIds, selectedPlot]);

  // Sync CAD outline, corner ticks, and upright edge dimension labels for the selected plot
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const overlay = buildSelectedCadOverlay(selectedPlot);
    const applyOverlay = () => {
      const lineSrc = map.getSource('selected-cad-lines') as { setData?: (d: unknown) => void } | undefined;
      const labelSrc = map.getSource('selected-cad-labels') as { setData?: (d: unknown) => void } | undefined;
      lineSrc?.setData?.(overlay.lines);
      labelSrc?.setData?.(overlay.labels);
    };
    if (map.isStyleLoaded()) {
      applyOverlay();
    } else {
      map.once('idle', applyOverlay);
    }
  }, [selectedPlot]);

  // Sync multi-point measure GeoJSON
  const measureGeo = useMemo(() => buildMeasureGeoJson(measurePoints), [measurePoints]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const applyMeasure = () => {
      (map.getSource('measure-lines') as { setData?: (d: unknown) => void } | undefined)?.setData?.(measureGeo.lines);
      (map.getSource('measure-points') as { setData?: (d: unknown) => void } | undefined)?.setData?.(measureGeo.points);
      (map.getSource('measure-labels') as { setData?: (d: unknown) => void } | undefined)?.setData?.(measureGeo.labels);
    };
    if (map.isStyleLoaded()) {
      applyMeasure();
    } else {
      map.once('idle', applyMeasure);
    }
  }, [measureGeo]);

  // Sync body class when mobile sheet/panel is open so floating ContactActions FABs do not overlap
  useEffect(() => {
    const hasOpenSheet = Boolean(panel || selectedPlot);
    document.body.classList.toggle('viewer-sheet-open', hasOpenSheet);
    return () => {
      document.body.classList.remove('viewer-sheet-open');
    };
  }, [panel, selectedPlot]);

  // Keyboard shortcuts & Escape accessibility handling
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;

      if (event.key === 'Escape') {
        if (inInput) {
          (target as HTMLElement).blur();
          setSearchOpen(false);
          return;
        }
        if (presentingRef.current) {
          presentingRef.current = false;
          setPresenting(false);
          return;
        }
        if (panel) {
          setPanel(null);
        } else if (measureModeRef.current) {
          setMeasureMode(false);
          measureModeRef.current = false;
          measurePointsRef.current = [];
          setMeasurePoints([]);
        } else if (selectedPlot) {
          selectPlot(null, false);
        } else if (selectedPlace) {
          setSelectedPlace(null);
        }
        return;
      }

      if (inInput) return;

      if (event.key === 'f' || event.key === 'F') {
        setPanel((prev) => (prev === 'filters' ? null : 'filters'));
      } else if (event.key === 'm' || event.key === 'M') {
        setMeasureMode((prev) => {
          const next = !prev;
          measureModeRef.current = next;
          if (!next) {
            measurePointsRef.current = [];
            setMeasurePoints([]);
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [panel, selectedPlot, selectedPlace, selectPlot]);

  const toggleMeasure = () => {
    const next = !measureMode;
    setMeasureMode(next);
    measureModeRef.current = next;
    if (mapRef.current) {
      mapRef.current.getCanvas().style.cursor = next ? 'crosshair' : '';
    }
    if (!next) {
      measurePointsRef.current = [];
      setMeasurePoints([]);
    }
  };

  const undoMeasurePoint = () => {
    const next = measurePointsRef.current.slice(0, -1);
    measurePointsRef.current = next;
    setMeasurePoints(next);
  };

  const clearMeasurePoints = () => {
    measurePointsRef.current = [];
    setMeasurePoints([]);
  };

  const resetHome = () => {
    const map = mapRef.current;
    if (!map) return;
    fitProjectExtent(map, {
      center,
      cadPreview,
      geoCorners: effectiveCorners,
      plots: normalizedPlots,
      is3d,
      animate: true,
      reducedMotion: prefersReducedMotion,
    });
  };

  // Guided demo tour ("Present") — walks the client through available plots.
  const tourPlots = useMemo(() => {
    const available = normalizedPlots.filter((plot) => plot.status === 'Available');
    return available.length > 0 ? available : normalizedPlots;
  }, [normalizedPlots]);

  const stopPresenting = useCallback(() => {
    presentingRef.current = false;
    setPresenting(false);
  }, []);

  const presentStep = useCallback(
    (index: number) => {
      const map = mapRef.current;
      if (!map || tourPlots.length === 0) return;
      const plot = tourPlots[index % tourPlots.length];
      presentIndexRef.current = index;
      if (!prefersReducedMotion) {
        map.easeTo({ bearing: -10 + (index % 5) * 5, pitch: is3d ? 34 : 0, duration: 700 });
      }
      selectPlot(plot, true);
    },
    [tourPlots, selectPlot, is3d, prefersReducedMotion],
  );

  const startPresenting = useCallback(() => {
    if (tourPlots.length === 0 || !mapRef.current) return;
    presentingRef.current = true;
    setPresenting(true);
    presentIndexRef.current = 0;
    setPanel(null);
    resetHome();
  }, [tourPlots, resetHome]);

  useEffect(() => {
    if (!presenting) return undefined;
    let alive = true;
    let timer = 0;
    const tick = (index: number, delay: number) => {
      timer = window.setTimeout(() => {
        if (!alive || !presentingRef.current) return;
        presentStep(index);
        tick(index + 1, 3400);
      }, delay);
    };
    tick(0, prefersReducedMotion ? 600 : 1700);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [presenting, presentStep, prefersReducedMotion]);

  // Deep-link a self-playing demo: /viewer/<slug>?present=1
  useEffect(() => {
    if (!mapReady || presenting || presentAutoStartedRef.current) return;
    if (tourPlots.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('present') === '1' || params.has('present')) {
      presentAutoStartedRef.current = true;
      startPresenting();
    }
  }, [mapReady, presenting, tourPlots, startPresenting]);

  const handleMapPointerDown = (event: ReactPointerEvent) => {
    if (!presentingRef.current) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('.maplibregl-canvas-container') || target === mapNode.current?.firstElementChild) {
      stopPresenting();
    }
  };

  const resetNorth = () => {
    mapRef.current?.easeTo({ bearing: 0, duration: prefersReducedMotion ? 0 : 450 });
  };

  const toggleTilt = () => {
    const next = !is3d;
    setIs3d(next);
    mapRef.current?.easeTo({
      pitch: next ? (selectedPlot ? 38 : 52) : 0,
      duration: prefersReducedMotion ? 0 : 600,
    });
  };

  const locate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const next: Coordinates = [coords.longitude, coords.latitude];
      setUserLocation(next);
      mapRef.current?.flyTo({ center: next, zoom: 16, duration: prefersReducedMotion ? 0 : 900 });
    });
  };

  const share = () => {
    navigator.clipboard?.writeText(window.location.href);
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 1800);
  };

  const toggleStatusFilter = (statusKey: PlotStatus) => {
    setSelectedStatuses((prev) =>
      prev.includes(statusKey) ? prev.filter((item) => item !== statusKey) : [...prev, statusKey],
    );
  };

  const toggleZoneFilter = (zone: string) => {
    setSelectedZones((prev) =>
      prev.includes(zone) ? prev.filter((item) => item !== zone) : [...prev, zone],
    );
  };

  const resetAllFilters = () => {
    setSelectedStatuses([]);
    setSelectedZones([]);
    setAreaRange([minAreaBound, maxAreaBound]);
  };

  const userPoint = userLocation && mapRef.current ? mapRef.current.project(userLocation) : null;
  const availableCount = statusCounts.Available;
  const statusModeOn = colorMode === 'status';
  const modalPanel = panel === 'info' || panel === 'gallery' || panel === 'documents' || panel === 'layers';
  const ctaMessage = selectedPlot
    ? `Hi, I am interested in Plot ${selectedPlot.id} (${selectedPlot.status}, ${formatArea(selectedPlot, areaUnit)}) at ${projectName}.`
    : `I want to inquire about ${projectName}.`;
  const whatsappHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber.replace(/\D/g, '').replace(/^0/, '91')}?text=${encodeURIComponent(ctaMessage)}`
    : whatsappUrl(ctaMessage);
  const instagramHref = instagram
    ? instagram.startsWith('http')
      ? instagram
      : `https://instagram.com/${instagram.replace(/^@/, '')}`
    : null;
  const mapsHref =
    googleMapsUrl || mapUrl || `https://www.google.com/maps/dir/?api=1&destination=${center[1]},${center[0]}`;
  const toggleStatusMode = () => {
    if (statusModeOn) {
      setColorMode('layout');
    } else {
      setColorMode('status');
      setShowLegend(true);
    }
  };
  const pickSearchPlot = (plot: NormalizedPlot) => {
    selectPlot(plot, true);
    setSearch('');
    setSearchOpen(false);
  };

  return (
    <main
      className={`cinematic-viewer${embedded ? ' is-embedded' : ''}`}
      onPointerDownCapture={handleMapPointerDown}
    >
      <div
        ref={mapNode}
        className="maplibre-canvas"
        role="application"
        aria-label={`${projectName} interactive plot map`}
      />
      <div className="viewer-vignette" aria-hidden="true" />
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* Loading / error overlay so the demo never opens on a blank map */}
      {(!mapReady || mapError) && (
        <div className="viewer-loader" role="status">
          {mapError && !mapReady ? (
            <>
              <strong>The 3D map could not load</strong>
              <small>Check your internet connection — satellite tiles need data.</small>
              <button type="button" onClick={() => window.location.reload()}>
                Retry
              </button>
            </>
          ) : (
            <>
              <span className="loader-ring" aria-hidden="true" />
              <strong>{projectName}</strong>
              <small>Loading satellite &amp; 3D plots…</small>
            </>
          )}
        </div>
      )}

      {/* Top-Left Brand (reference: plain bold title + quiet subline) */}
      <section className="viewer-brand" aria-label="Project overview">
        <strong>{projectName}</strong>
        <span>
          {locationLabel ?? area?.displayName ?? 'Detecting project area…'}
          {normalizedPlots.length > 0
            ? ` · ${normalizedPlots.length} plots · ${availableCount} available`
            : cadPreview
              ? ' · CAD commercial layout'
              : ''}
        </span>
      </section>

      {/* Compass widget — top-left below brand, rotates with bearing */}
      <button
        type="button"
        className="viewer-compass"
        onClick={resetNorth}
        aria-label="Reset map orientation to North"
        title="Reset North"
      >
        <span className="viewer-compass-dial" style={{ transform: `rotate(${-bearing}deg)` }}>
          <span className="vc-cardinal vc-n">N</span>
          <span className="vc-cardinal vc-e">E</span>
          <span className="vc-cardinal vc-s">S</span>
          <span className="vc-cardinal vc-w">W</span>
          <span className="vc-needle">
            <i className="vc-needle-n" />
            <i className="vc-needle-s" />
            <i className="vc-pivot" />
          </span>
        </span>
      </button>

      {/* Top-Right circular brand / website button */}
      <div className="viewer-top-right">
        <Link
          to="/"
          className="viewer-top-btn"
          aria-label="Swastik Enterprises main website"
          title="Swastik Enterprises"
        >
          <img src={`${import.meta.env.BASE_URL}swastik-logo.png`} alt="" />
          <span className="viewer-top-tooltip">Swastik Enterprises</span>
        </Link>
      </div>

      {canCalibrate && (
        <button
          type="button"
          className={`geo-cal-trigger${calibrateOn ? ' active' : ''}`}
          aria-pressed={calibrateOn}
          onClick={() => (calibrateOn ? exitCalibration() : startCalibration())}
        >
          <Crosshair size={15} aria-hidden="true" />
          <span>{calibrateOn ? 'Calibrating…' : 'Calibrate Map'}</span>
        </button>
      )}

      {/* Right-Edge Circular Tool Stack (reference: pairs of round buttons) */}
      <nav className="viewer-action-stack" aria-label="Map actions">
        <div className="viewer-stack-row">
          {normalizedPlots.length > 0 && (
            <button
              type="button"
              className={panel === 'filters' ? 'active' : ''}
              aria-expanded={panel === 'filters'}
              onClick={() => setPanel(panel === 'filters' ? null : 'filters')}
              aria-label="Open plot filters"
              title="Filters (F)"
            >
              <SlidersHorizontal aria-hidden="true" />
              {hasActiveFilters && <span className="action-badge-dot" aria-hidden="true" />}
            </button>
          )}
          <button
            type="button"
            className={is3d ? 'active' : ''}
            aria-pressed={is3d}
            onClick={toggleTilt}
            aria-label={is3d ? 'Switch to 2D top-down view' : 'Switch to 3D tilted view'}
            title={is3d ? 'Switch to 2D view' : 'Switch to 3D view'}
          >
            <span className="viewer-tool-glyph">{is3d ? '2D' : '3D'}</span>
          </button>
        </div>

        <div className="viewer-stack-row">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="viewer-whatsapp-btn"
            aria-label="Chat on WhatsApp"
            title="Chat on WhatsApp"
          >
            <MessageCircle aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={resetHome}
            aria-label="Reset view to full project extent"
            title="Reset view"
          >
            <Home aria-hidden="true" />
          </button>
        </div>

        <div className="viewer-stack-row">
          {instagramHref && (
            <a
              href={instagramHref}
              target="_blank"
              rel="noreferrer"
              aria-label="Open project Instagram"
              title="Instagram"
            >
              <Instagram aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            className={shareCopied ? 'active' : ''}
            onClick={share}
            aria-label="Copy shareable viewer link"
            title={shareCopied ? 'Link copied!' : 'Share'}
          >
            {shareCopied ? <span className="viewer-tool-glyph">✓</span> : <Share2 aria-hidden="true" />}
          </button>
        </div>

        <div className="viewer-stack-row">
          <button
            type="button"
            className={measureMode ? 'active' : ''}
            aria-pressed={measureMode}
            onClick={toggleMeasure}
            aria-label="Measure distance on map"
            title="Measure distance (M)"
          >
            <Ruler aria-hidden="true" />
          </button>
          <button
            type="button"
            className={panel === 'layers' ? 'active' : ''}
            aria-expanded={panel === 'layers'}
            onClick={() => setPanel(panel === 'layers' ? null : 'layers')}
            aria-label="Toggle map layers and backdrop"
            title="Map layers"
          >
            <Eye aria-hidden="true" />
          </button>
        </div>

        {(normalizedPlots.length > 0 || canCalibrate) && (
          <div className="viewer-stack-row">
            {normalizedPlots.length > 0 && (
              <button
                type="button"
                className={presenting ? 'active' : ''}
                aria-pressed={presenting}
                onClick={() => (presenting ? stopPresenting() : startPresenting())}
                aria-label={presenting ? 'Stop guided demo tour' : 'Play guided demo tour'}
                title={presenting ? 'Stop demo' : 'Present demo tour'}
              >
                {presenting ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
              </button>
            )}
            {canCalibrate && (
              <button
                type="button"
                className={calibrateOn ? 'active' : ''}
                aria-pressed={calibrateOn}
                onClick={() => (calibrateOn ? exitCalibration() : startCalibration())}
                aria-label="Calibrate Map — 4-corner pin and warp"
                title="Calibrate Map — align layout to satellite"
              >
                <Crosshair aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </nav>

      {/* Multi-Point CAD Ruler HUD */}
      {measureMode && (
        <div className="measure-hint" role="status">
          <Ruler size={14} aria-hidden="true" />
          <span>
            {measurePoints.length === 0
              ? 'Click map points to measure'
              : measurePoints.length === 1
                ? 'Click next point to measure segment'
                : (
                  <>
                    Total{' '}
                    <strong>
                      {formatDistance(measureGeo.totalMeters)} /{' '}
                      {Math.round(measureGeo.totalMeters * 3.28084)} ft
                    </strong>
                  </>
                )}
          </span>
          {measurePoints.length > 0 && (
            <button type="button" className="measure-chip-btn" onClick={undoMeasurePoint}>
              Undo
            </button>
          )}
          {measurePoints.length > 0 && (
            <button type="button" className="measure-chip-btn" onClick={clearMeasurePoints}>
              <RotateCcw size={11} aria-hidden="true" /> Clear
            </button>
          )}
          <button
            type="button"
            className="measure-chip-btn"
            onClick={toggleMeasure}
            aria-label="Exit measurement mode"
          >
            Done
          </button>
        </div>
      )}

      {/* Guided demo caption */}
      {presenting && selectedPlot && (
        <div className="present-caption" role="status">
          <span
            className="tooltip-dot"
            style={{ background: STATUS_COLORS[selectedPlot.status].fill }}
            aria-hidden="true"
          />
          <span>
            <strong>{selectedPlot.id}</strong>
            <small>
              {selectedPlot.status} · {formatArea(selectedPlot, areaUnit)} ·{' '}
              {(presentIndexRef.current % tourPlots.length) + 1}/{tourPlots.length}
            </small>
          </span>
          <button type="button" onClick={stopPresenting} aria-label="Stop demo tour">
            <X size={13} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Intro caption before the first tour step lands */}
      {presenting && !selectedPlot && (
        <div className="present-caption" role="status">
          <span>
            <strong>{projectName}</strong>
            <small>Guided tour · {tourPlots.length} plots</small>
          </span>
          <button type="button" onClick={stopPresenting} aria-label="Stop demo tour">
            <X size={13} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Nearby POIs — kept as-is, restyled dark neutral */}
      {showNearby &&
        !calibrateOn &&
        markerPositions.map(({ place, left, top, underHud }) => (
          <button
            type="button"
            key={place.id}
            className={`live-poi ${selectedPlace?.id === place.id ? 'selected' : ''} ${
              selectedPlot ? 'muted-poi' : ''
            } ${underHud ? 'poi-under-hud' : ''}`}
            style={{ left, top }}
            onClick={() => selectNearbyPlace(place)}
            aria-label={`${place.name}, ${place.category}, ${formatDistance(place.distanceMeters)} away`}
          >
            <MapPin size={16} aria-hidden="true" />
            <span>
              <strong>{place.name}</strong>
              <small>
                {place.category} · {formatDistance(place.distanceMeters)}
              </small>
            </span>
          </button>
        ))}

      {userPoint && (
        <span
          className="user-location"
          style={{ left: userPoint.x, top: userPoint.y }}
          aria-label="Your GPS location"
        >
          <LocateFixed size={18} aria-hidden="true" />
        </span>
      )}

      {/* 4-Corner Pin & Warp calibration bar */}
      {calibrateOn && calCorners && (
        <div className="geo-cal-bar" role="dialog" aria-label="Map calibration controls">
          <div className="geo-cal-bar-head">
            <strong>Calibrate Map — Pin &amp; Warp</strong>
            <span>Drag TL, TR, BR, BL onto compound corners · 18% parcel fill · wireframe roads</span>
          </div>

          <div className="geo-cal-cornersel" role="group" aria-label="Active corner">
            {CAL_CORNER_LABELS.map((label, i) => (
              <button
                key={label}
                type="button"
                className={i === activeCorner ? 'active' : ''}
                aria-pressed={i === activeCorner}
                onClick={() => setActiveCorner(i)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="geo-cal-nudge">
            <div className="geo-cal-pad" role="group" aria-label="0.2m micro-nudge active corner">
              <button
                type="button"
                onClick={() => nudgeActiveCorner(0, CAL_NUDGE_METERS)}
                aria-label="Nudge corner north 0.2m"
              >
                ↑
              </button>
              <span className="geo-cal-pad-mid">
                <button
                  type="button"
                  onClick={() => nudgeActiveCorner(-CAL_NUDGE_METERS, 0)}
                  aria-label="Nudge corner west 0.2m"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => nudgeActiveCorner(0, -CAL_NUDGE_METERS)}
                  aria-label="Nudge corner south 0.2m"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => nudgeActiveCorner(CAL_NUDGE_METERS, 0)}
                  aria-label="Nudge corner east 0.2m"
                >
                  →
                </button>
              </span>
              <span className="geo-cal-step-label">0.2 m / step</span>
            </div>
            <p className="geo-cal-coords">
              {CAL_CORNER_SHORT[activeCorner]} Live:{' '}
              <span>
                {calCorners[activeCorner][0].toFixed(6)}, {calCorners[activeCorner][1].toFixed(6)}
              </span>
            </p>
          </div>

          <div className="geo-cal-bar-actions">
            <button type="button" onClick={resetCalibration}>
              Reset to Default
            </button>
            <button type="button" className="geo-cal-save" onClick={saveCalibration} disabled={calSaving}>
              {calSaving ? 'Saving…' : 'Save to Cloud'}
            </button>
            <button type="button" onClick={exitCalibration}>
              Done
            </button>
          </div>

          {calStatus && (
            <p className="geo-cal-bar-status" role="status">
              {calStatus}
            </p>
          )}
        </div>
      )}

      {/* Hover Micro-Tooltip (Desktop Pointer) */}
      {hoverPreview && !measureMode && (
        <div
          className="plot-hover-tooltip"
          style={{
            left: Math.min(
              hoverPreview.x + 14,
              (typeof window !== 'undefined' ? window.innerWidth : 1200) - 210,
            ),
            top: Math.max(hoverPreview.y - 44, 16),
          }}
          role="tooltip"
        >
          <span
            className="tooltip-dot"
            style={{ background: STATUS_COLORS[hoverPreview.plot.status].fill }}
            aria-hidden="true"
          />
          <div>
            <strong>{hoverPreview.plot.id}</strong>
            <small>
              {hoverPreview.plot.status} · {formatArea(hoverPreview.plot, areaUnit)}
            </small>
          </div>
        </div>
      )}

      {/* Selected Plot Architectural Inspector Card */}
      {selectedPlot && (
        <PlotInspectorCard
          projectName={projectName}
          plot={selectedPlot}
          areaUnit={areaUnit}
          onChangeAreaUnit={setAreaUnit}
          onClose={() => selectPlot(null, false)}
          onFocusPlot={focusPlot}
          onStepPlot={stepSelectedPlot}
          hasMultiplePlots={normalizedPlots.length > 1}
          isCadIndicative={Boolean(cadPreview)}
          whatsappNumber={whatsappNumber}
          dimensionOverrides={dimensionOverrides}
        />
      )}

      {/* Bottom-Right Dock — reference layout: status row + strict 3×2 action grid */}
      <section className="viewer-dock" aria-label="Viewer controls">
        <div className="viewer-status-row">
          <div className="viewer-status-area">
            {statusModeOn && showLegend && normalizedPlots.length > 0 && (
              <div className="viewer-status-legend" role="group" aria-label="Availability legend">
                {STATUS_ORDER.map((statusKey) => {
                  const active = selectedStatuses.includes(statusKey);
                  return (
                    <button
                      key={statusKey}
                      type="button"
                      className={`viewer-legend-item ${active ? 'active' : ''}`}
                      aria-pressed={active}
                      onClick={() => toggleStatusFilter(statusKey)}
                      title={`Filter by ${statusKey}`}
                    >
                      <span
                        className="viewer-legend-dot"
                        style={{ background: STATUS_COLORS[statusKey].fill }}
                        aria-hidden="true"
                      />
                      <span className="viewer-legend-name">{statusKey}</span>
                      <b>{statusCounts[statusKey]}</b>
                    </button>
                  );
                })}
              </div>
            )}
            {normalizedPlots.length > 0 && (
              <button
                type="button"
                className="viewer-status-toggle"
                aria-pressed={statusModeOn}
                onClick={toggleStatusMode}
                title="Toggle availability status colouring"
              >
                <span>Status</span>
                <span className="viewer-status-switch" aria-hidden="true">
                  <span className="viewer-status-knob" />
                </span>
              </button>
            )}
            {normalizedPlots.length > 0 && (
              <div className="viewer-color-seg" role="group" aria-label="Plot colouring mode">
                <button
                  type="button"
                  className={colorMode === 'zones' ? 'active' : ''}
                  aria-pressed={colorMode === 'zones'}
                  onClick={() => setColorMode('zones')}
                >
                  Zones
                </button>
                <button
                  type="button"
                  className={colorMode === 'layout' ? 'active' : ''}
                  aria-pressed={colorMode === 'layout'}
                  onClick={() => setColorMode('layout')}
                >
                  Clean
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="viewer-action-grid">
          <button
            type="button"
            className={`viewer-grid-btn ${panel === 'gallery' ? 'is-active' : ''}`}
            onClick={() => setPanel(panel === 'gallery' ? null : 'gallery')}
            title="Gallery"
          >
            <ImageIcon aria-hidden="true" />
            <span>Gallery</span>
          </button>

          <div className={`viewer-grid-btn viewer-search-pill ${searchOpen ? 'is-open' : ''}`} title="Search plot">
            <Search aria-hidden="true" />
            <input
              type="text"
              className="viewer-search-input"
              placeholder="Search"
              aria-label="Search plot by number, zone or status"
              autoComplete="off"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => window.setTimeout(() => setSearchOpen(false), 160)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setSearchActiveIndex((prev) => Math.min(prev + 1, Math.max(0, searchMatches.length - 1)));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setSearchActiveIndex((prev) => Math.max(prev - 1, 0));
                } else if (e.key === 'Enter' && searchMatches[searchActiveIndex]) {
                  e.preventDefault();
                  pickSearchPlot(searchMatches[searchActiveIndex]);
                  (e.target as HTMLInputElement).blur();
                } else if (e.key === 'Escape') {
                  setSearchOpen(false);
                  (e.target as HTMLInputElement).blur();
                }
              }}
            />
            {searchOpen && search.trim().length > 0 && (
              <div className="viewer-search-dropdown" role="listbox" aria-label="Matching plots">
                {searchMatches.length === 0 ? (
                  <p className="viewer-search-empty">No plots match “{search}”.</p>
                ) : (
                  searchMatches.slice(0, 8).map((plot, index) => (
                    <button
                      key={plot.id}
                      type="button"
                      role="option"
                      aria-selected={selectedPlot?.id === plot.id}
                      className={`viewer-search-item ${index === searchActiveIndex ? 'is-active' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        pickSearchPlot(plot);
                        (document.activeElement as HTMLElement | null)?.blur();
                      }}
                    >
                      <i style={{ background: STATUS_COLORS[plot.status].fill }} aria-hidden="true" />
                      <span>
                        <strong>{plot.id}</strong>
                        <small>
                          {plot.zone} · {plot.status}
                        </small>
                      </span>
                      <b>{formatArea(plot, areaUnit)}</b>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <Link to="/" className="viewer-grid-btn viewer-grid-link" title="Swastik Enterprises">
            <img src={`${import.meta.env.BASE_URL}swastik-logo.png`} alt="" className="viewer-grid-logo" />
            <span>Shreeji</span>
          </Link>

          <button
            type="button"
            className={`viewer-grid-btn ${panel === 'documents' ? 'is-active' : ''}`}
            onClick={() => setPanel(panel === 'documents' ? null : 'documents')}
            title="Project brochure & files"
          >
            <BookOpen aria-hidden="true" />
            <span>Brochure</span>
          </button>

          <button
            type="button"
            className={`viewer-grid-btn ${panel === 'info' ? 'is-active' : ''}`}
            onClick={() => setPanel(panel === 'info' ? null : 'info')}
            title={`Project info & nearby places${places.length > 0 ? ` (${places.length})` : ''}`}
          >
            <Info aria-hidden="true" />
            <span>Info</span>
          </button>

          <button
            type="button"
            className={`viewer-grid-btn ${userLocation ? 'is-active' : ''}`}
            onClick={locate}
            title="Locate me on the map"
          >
            <Navigation aria-hidden="true" />
            <span>Locate</span>
          </button>
        </div>
      </section>

      {/* Filter Studio Panel */}
      {panel === 'filters' && normalizedPlots.length > 0 && (
        <PlotFilterSheet
          totalCount={normalizedPlots.length}
          matchCount={matchingPlots.length}
          unit={areaUnit}
          onChangeUnit={setAreaUnit}
          minBound={minAreaBound}
          maxBound={maxAreaBound}
          areaRange={areaRange}
          onChangeAreaRange={setAreaRange}
          histogram={areaHistogram}
          selectedStatuses={selectedStatuses}
          onToggleStatus={toggleStatusFilter}
          statusCounts={statusCounts}
          availableZones={availableZones}
          selectedZones={selectedZones}
          onToggleZone={toggleZoneFilter}
          hasActiveFilters={hasActiveFilters}
          onReset={resetAllFilters}
          onClose={() => setPanel(null)}
        />
      )}

      {/* Reference-style modal for Info / Layers / Brochure / Gallery */}
      {modalPanel && (
        <div className="viewer-modal-backdrop" onClick={() => setPanel(null)}>
          <div
            className="viewer-modal"
            role="dialog"
            aria-modal="true"
            aria-label={
              panel === 'info'
                ? `${projectName} info and nearby places`
                : panel === 'layers'
                  ? 'Map layers'
                  : panel === 'documents'
                    ? 'Project brochure and files'
                    : 'Project gallery'
            }
            onClick={(event) => event.stopPropagation()}
          >
            <div className="viewer-modal-head">
              <h2>
                {panel === 'info'
                  ? `${projectName} — Info & Nearby`
                  : panel === 'layers'
                    ? 'Map layers & backdrop'
                    : panel === 'documents'
                      ? 'Brochure & project files'
                      : 'Gallery'}
              </h2>
              <button type="button" className="viewer-modal-close" onClick={() => setPanel(null)}>
                Close
              </button>
            </div>
            <div className="viewer-modal-body">
              {panel === 'layers' && (
                <div className="vm-layers">
                  <div className="backdrop-switch" role="group" aria-label="Backdrop style">
                    <button
                      type="button"
                      className={backdropMode === 'satellite' ? 'active' : ''}
                      aria-pressed={backdropMode === 'satellite'}
                      onClick={() => setBackdropMode('satellite')}
                    >
                      Satellite terrain
                    </button>
                    <button
                      type="button"
                      className={backdropMode === 'architectural' ? 'active' : ''}
                      aria-pressed={backdropMode === 'architectural'}
                      onClick={() => setBackdropMode('architectural')}
                    >
                      Architectural dark
                    </button>
                  </div>
                  {cadPreview && (
                    <label>
                      <input
                        type="checkbox"
                        checked={showCadLayout}
                        onChange={() => setShowCadLayout(!showCadLayout)}
                      />
                      CAD layout overlay
                    </label>
                  )}
                  <label>
                    <input
                      type="checkbox"
                      checked={showNearby}
                      onChange={() => setShowNearby(!showNearby)}
                    />
                    Nearby POIs ({places.length})
                  </label>
                  {normalizedPlots.length > 0 && (
                    <label>
                      <input
                        type="checkbox"
                        checked={showLegend}
                        onChange={() => setShowLegend(!showLegend)}
                      />
                      Show colour legend on map
                    </label>
                  )}
                </div>
              )}

              {panel === 'info' && (
                <div className="vm-info-grid">
                  <div className="vm-info-main">
                    {summary && <p className="vm-lead">{summary}</p>}
                    <p className="vm-location">
                      <MapPin size={14} aria-hidden="true" />
                      <span>
                        {locationLabel ?? `${area?.village ?? 'Project area'} · ${area?.taluka ?? ''}`}
                      </span>
                    </p>
                    {cadPreview && (
                      <p className="cad-overlay-note">
                        The CAD layout is an indicative visual overlay, not a surveyed or GPS-aligned
                        boundary.
                      </p>
                    )}
                    {highlights.length > 0 && (
                      <div className="project-highlights">
                        {highlights.map((highlight) => (
                          <span key={highlight}>{highlight}</span>
                        ))}
                      </div>
                    )}
                    <div className="vm-info-actions">
                      <a className="vm-link-btn" href={mapsHref} target="_blank" rel="noreferrer">
                        <Navigation size={14} aria-hidden="true" /> Open in Google Maps
                      </a>
                      {mapUrl && (
                        <a className="vm-link-btn" href={mapUrl} target="_blank" rel="noreferrer">
                          <ExternalLink size={14} aria-hidden="true" /> Supplied map pin
                        </a>
                      )}
                    </div>

                    <strong className="nearby-panel-title">Switch project</strong>
                    <div className="viewer-project-switcher">
                      {clientProjects.map((item) => (
                        <Link
                          key={item.slug}
                          to={`/viewer/${item.slug}`}
                          className={item.name === projectName ? 'is-current' : ''}
                          onClick={() => setPanel(null)}
                        >
                          <span>{item.name}</span>
                          <small>{item.category}</small>
                        </Link>
                      ))}
                    </div>
                    <div className="viewer-panel-footer-links">
                      <Link to="/" onClick={() => setPanel(null)}>
                        Main website
                      </Link>
                      <Link to="/admin" onClick={() => setPanel(null)}>
                        Admin workspace
                      </Link>
                    </div>
                  </div>

                  <div className="vm-info-nearby">
                    <strong className="nearby-panel-title">
                      Nearby places
                      {places.length > 0 && <span className="vm-nearby-count">{places.length}</span>}
                    </strong>
                    {places.length === 0 ? (
                      <p className="vm-muted">Detecting nearby landmarks, roads and amenities…</p>
                    ) : (
                      <div className="info-list">
                        {places.slice(0, 14).map((place) => (
                          <button
                            type="button"
                            key={place.id}
                            onClick={() => {
                              selectNearbyPlace(place);
                              setPanel(null);
                            }}
                          >
                            <span className="nearby-place-label">
                              <strong>{place.name}</strong>
                              <small>{place.category}</small>
                            </span>
                            <span>{formatDistance(place.distanceMeters)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {panel === 'documents' && (
                <div className="vm-docs">
                  <p>Client-supplied documents and brochure for this project.</p>
                  {documents.length > 0 ? (
                    <div className="document-list">
                      {documents.map((document) => (
                        <div key={document.id}>
                          <FileText size={15} aria-hidden="true" />
                          <span>
                            <strong>{document.title}</strong>
                            <small>
                              {document.format} · {document.fileName}
                            </small>
                          </span>
                          <small>Not published</small>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="vm-muted">No project documents are available for this viewer yet.</p>
                  )}
                  <small className="document-note">
                    CAD drawings are provided as original DWG files and need compatible CAD software to
                    view.
                  </small>
                </div>
              )}

              {panel === 'gallery' && (
                <div className="gallery-grid">
                  <span className="is-featured">Satellite context</span>
                  <span>Plot layout</span>
                  <span>Road network</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Selected Nearby POI Detail */}
      {selectedPlace && (
        <aside className="viewer-poi-panel" role="region" aria-label={selectedPlace.name}>
          <button
            type="button"
            className="viewer-poi-close"
            onClick={() => setSelectedPlace(null)}
            aria-label="Close nearby place detail"
          >
            <X size={16} />
          </button>
          <span className="poi-kicker">Nearby {selectedPlace.category}</span>
          <strong>{selectedPlace.name}</strong>
          <p>
            {formatDistance(selectedPlace.distanceMeters)} from {projectName}
          </p>
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${selectedPlace.coordinates[1]},${selectedPlace.coordinates[0]}`}
            target="_blank"
            rel="noreferrer"
          >
            Open turn-by-turn directions
          </a>
        </aside>
      )}
    </main>
  );
}
