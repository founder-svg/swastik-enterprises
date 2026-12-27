import { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, setWorkerUrl, type StyleSpecification } from 'maplibre-gl';
import { Circle, Download, Hexagon, MoveDiagonal, PenLine, Pencil, Plus, RotateCw, Save, Square, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { Coordinates } from '../../lib/autoDetectArea';
import {
  applyPlotStatusOverrides,
  setPlotStatusOverride,
  subscribeToInventoryChanges,
  type StoredPlotStatus,
} from '../../lib/plotStatusOverrides';
import type { CadPreview } from '../../lib/clientProjects';
import {
  cornersBounds,
  fetchGeoCalibrationFromSupabase,
  GEO_CORNERS_BAKED_AT,
  isValidBlocks,
  isValidCorners,
  isValidDimensionOverrides,
  isValidLabelOverrides,
  loadGeoCalibration,
  rotateCorners,
  saveGeoCalibration,
  scaleCorners,
  skewCorners,
  translateCorners,
  type DrawnBlock,
  type GeoCorners,
  type PlotDimensions as GeoPlotDimensions,
  type PlotMeasurementEntry,
} from '../../lib/geoCalibration';
import {
  AREA_UNITS,
  areaToSqft,
  convertArea,
  formatAreaInUnit,
  summarizeDimensions,
  type AreaUnitKey,
} from '../../lib/areaUnits';
import {
  buildNormalizedPlots,
  buildProjectGeoJson,
  cadImageCoordinates,
  distanceMetersBetween,
  plotCentroidsFeatureCollection,
  plotsToFeatureCollection,
  siteBoundaryFeature,
  STATUS_COLORS,
  type SvgProjectPlotData,
} from './plotGeometry';
import 'maplibre-gl/dist/maplibre-gl.css';

const mapWorkerUrl = `${import.meta.env.BASE_URL}maplibre-gl-worker.mjs`;
setWorkerUrl(mapWorkerUrl);

const CORNER_LABELS = ['TL — Top-Left', 'TR — Top-Right', 'BR — Bottom-Right', 'BL — Bottom-Left'] as const;

export const BLOCK_COLOR_PALETTE = [
  '#22c55e',
  '#84cc16',
  '#eab308',
  '#f97316',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#3b82f6',
  '#14b8a6',
  '#f8fafc',
] as const;

type GeoCalibrationMapProps = {
  projectSlug: string;
  projectName: string;
  center: Coordinates;
  cadPreview?: CadPreview;
  svgPlotData?: SvgProjectPlotData;
  onSaved?: (message: string) => void;
  /** Starting quad (e.g. a tenant project's saved geoCorners) — used when no geo-store record exists yet. */
  initialCorners?: GeoCorners;
  /** Starting drawn blocks when no geo-store record exists yet. */
  initialBlocks?: DrawnBlock[];
  /** Live corner updates (wizard preview / tenant portal draft state). */
  onCornersChange?: (corners: GeoCorners) => void;
  /** Live block updates (tenant portal draft state). */
  onBlocksChange?: (blocks: DrawnBlock[]) => void;
  /** Live label-override updates (tenant portal draft state). */
  onLabelOverridesChange?: (overrides: Record<string, string>) => void;
  /** Starting label overrides when no geo-store record exists yet. */
  initialLabelOverrides?: Record<string, string>;
  /** Live dimension-override updates (tenant portal draft state). */
  onDimensionOverridesChange?: (overrides: Record<string, GeoPlotDimensions>) => void;
  /** Starting dimension overrides when no geo-store record exists yet. */
  initialDimensionOverrides?: Record<string, GeoPlotDimensions>;
};

const fmtDeg = (v: number) => v.toFixed(6);

export default function GeoCalibrationMap({
  projectSlug,
  projectName,
  center,
  cadPreview,
  svgPlotData,
  onSaved,
  initialCorners,
  initialBlocks,
  onCornersChange,
  onBlocksChange,
  onLabelOverridesChange,
  initialLabelOverrides,
  onDimensionOverridesChange,
  initialDimensionOverrides,
}: GeoCalibrationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Array<Marker | null>>([]);
  const moveMarkerRef = useRef<Marker | null>(null);
  const rotateMarkerRef = useRef<Marker | null>(null);
  const handleAngleRef = useRef(Math.PI / 2); // math angle (rad) of rotate handle around centroid; PI/2 = north
  const prevMoveRef = useRef<{ lng: number; lat: number } | null>(null);
  const draggingRotateRef = useRef(false);
  const rotationDegRef = useRef(0);
  const cornersRef = useRef<GeoCorners | null>(null);

  const defaultCorners = useMemo<GeoCorners>(() => {
    const saved = loadGeoCalibration(projectSlug);
    if (saved && isValidCorners(saved.corners) && saved.updatedAt >= GEO_CORNERS_BAKED_AT) return saved.corners;
    if (initialCorners && isValidCorners(initialCorners)) return initialCorners;
    if (cadPreview?.geoCorners && isValidCorners(cadPreview.geoCorners)) return cadPreview.geoCorners;
    if (cadPreview) return cadImageCoordinates(center, cadPreview);
    return [
      [center[0] - 0.001, center[1] + 0.001],
      [center[0] + 0.001, center[1] + 0.001],
      [center[0] + 0.001, center[1] - 0.001],
      [center[0] - 0.001, center[1] - 0.001],
    ];
  }, [projectSlug, center, cadPreview]);

  const [corners, setCorners] = useState<GeoCorners>(defaultCorners);
  const [blocks, setBlocks] = useState<DrawnBlock[]>(() => {
    const saved = loadGeoCalibration(projectSlug);
    if (saved && isValidBlocks(saved.blocks)) return saved.blocks;
    return initialBlocks && isValidBlocks(initialBlocks) ? initialBlocks : [];
  });
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [hiddenPlotIds, setHiddenPlotIds] = useState<string[]>(() => {
    const saved = loadGeoCalibration(projectSlug);
    return saved && Array.isArray(saved.hiddenPlotIds)
      ? saved.hiddenPlotIds.filter((x) => typeof x === 'string')
      : [];
  });
  const [inventoryVersion, setInventoryVersion] = useState(0);
  const [labelOverrides, setLabelOverrides] = useState<Record<string, string>>(() => {
    const saved = loadGeoCalibration(projectSlug);
    if (saved && isValidLabelOverrides(saved.labelOverrides)) return saved.labelOverrides;
    return initialLabelOverrides && isValidLabelOverrides(initialLabelOverrides) ? initialLabelOverrides : {};
  });
  const [labelDraft, setLabelDraft] = useState('');
  const [dimensionOverrides, setDimensionOverrides] = useState<Record<string, GeoPlotDimensions>>(() => {
    const saved = loadGeoCalibration(projectSlug);
    if (saved && isValidDimensionOverrides(saved.dimensionOverrides)) return saved.dimensionOverrides;
    return initialDimensionOverrides && isValidDimensionOverrides(initialDimensionOverrides)
      ? initialDimensionOverrides
      : {};
  });
  const [dimLength, setDimLength] = useState('');
  const [dimLength2, setDimLength2] = useState('');
  const [dimBreadth, setDimBreadth] = useState('');
  const [dimBreadth2, setDimBreadth2] = useState('');
  const [dimArea, setDimArea] = useState('');
  const [dimUnit, setDimUnit] = useState<AreaUnitKey>('sqft');
  const [extraMeasurements, setExtraMeasurements] = useState<PlotMeasurementEntry[]>([]);
  const [dimLenUnit, setDimLenUnit] = useState<'m' | 'ft'>('m');
  const [popup, setPopup] = useState<
    | { kind: 'block'; blockId: string; x: number; y: number }
    | { kind: 'parcel'; plotId: string; x: number; y: number }
    | null
  >(null);
  const [drawMode, setDrawMode] = useState(false);
  const [drawShape, setDrawShape] = useState<'freehand' | 'polygon' | 'rectangle' | 'circle'>('freehand');
  const drawShapeRef = useRef(drawShape);
  drawShapeRef.current = drawShape;
  const [draftPoints, setDraftPoints] = useState<Coordinates[]>([]);
  const [blockColor, setBlockColor] = useState('#22c55e');
  const [step, setStep] = useState(0.000001);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  cornersRef.current = corners;
  rotationDegRef.current = rotationDeg;

  useEffect(() => {
    onCornersChange?.(corners);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corners]);

  useEffect(() => {
    onBlocksChange?.(blocks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks]);

  useEffect(() => {
    onLabelOverridesChange?.(labelOverrides);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelOverrides]);

  useEffect(() => {
    onDimensionOverridesChange?.(dimensionOverrides);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dimensionOverrides]);

  // Seed the popup text editor whenever a parcel popup opens.
  useEffect(() => {
    if (popup?.kind === 'parcel') {
      const plot = normalizedPlotsRef.current.find((p) => p.id === popup.plotId);
      const override = dimensionOverrides[popup.plotId];
      const derived = plot ? summarizeDimensions(plot.edges.map((e) => e.lengthMeters), plot.areaSqFt) : null;
      const lengthM = override?.lengthM ?? derived?.lengthM ?? 0;
      const length2M = override?.length2M ?? 0;
      const breadthM = override?.breadthM ?? derived?.widthM ?? 0;
      const breadth2M = override?.breadth2M ?? 0;
      const areaSqFt = override?.areaSqFt ?? plot?.areaSqFt ?? 0;
      setDimLength(lengthM > 0 ? String(Math.round((dimLenUnit === 'ft' ? lengthM * 3.28084 : lengthM) * 100) / 100) : '');
      setDimLength2(length2M > 0 ? String(Math.round((dimLenUnit === 'ft' ? length2M * 3.28084 : length2M) * 100) / 100) : '');
      setDimBreadth(breadthM > 0 ? String(Math.round((dimLenUnit === 'ft' ? breadthM * 3.28084 : breadthM) * 100) / 100) : '');
      setDimBreadth2(breadth2M > 0 ? String(Math.round((dimLenUnit === 'ft' ? breadth2M * 3.28084 : breadth2M) * 100) / 100) : '');
      setDimArea(areaSqFt > 0 ? String(Math.round(convertArea(areaSqFt, dimUnit) * 100) / 100) : '');
      setExtraMeasurements(Array.isArray(override?.extraMeasurements) ? override!.extraMeasurements.map((m) => ({ ...m })) : []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [popup?.kind === 'parcel' ? popup.plotId : null]);

  const centroidOf = (cs: GeoCorners): Coordinates => [
    cs.reduce((s, c) => s + c[0], 0) / 4,
    cs.reduce((s, c) => s + c[1], 0) / 4,
  ];

  // Cloud calibration (if a Super Admin previously saved one) wins on load.
  useEffect(() => {
    let alive = true;
    fetchGeoCalibrationFromSupabase(projectSlug).then((cloud) => {
      if (alive && cloud && isValidCorners(cloud.corners)) {
        setCorners(cloud.corners);
        if (isValidBlocks(cloud.blocks)) setBlocks(cloud.blocks);
        if (Array.isArray(cloud.hiddenPlotIds)) {
          setHiddenPlotIds(cloud.hiddenPlotIds.filter((x) => typeof x === 'string'));
        }
        if (isValidLabelOverrides(cloud.labelOverrides)) setLabelOverrides(cloud.labelOverrides);
        if (isValidDimensionOverrides(cloud.dimensionOverrides)) setDimensionOverrides(cloud.dimensionOverrides);
        setStatus('Loaded saved alignment from cloud storage.');
      }
    });
    return () => {
      alive = false;
    };
  }, [projectSlug]);

  // Live inventory sync (status edits from Admin inventory / other tabs)
  useEffect(() => subscribeToInventoryChanges(() => setInventoryVersion((v) => v + 1)), []);

  const effectiveSvgPlotData = useMemo<SvgProjectPlotData | undefined>(() => {
    if (!svgPlotData) return undefined;
    return {
      ...svgPlotData,
      plots: applyPlotStatusOverrides(projectSlug, svgPlotData.plots),
    };
  }, [svgPlotData, projectSlug, inventoryVersion]);

  const normalizedPlots = useMemo(() => {
    const all = buildNormalizedPlots([], center, effectiveSvgPlotData, cadPreview, corners);
    return hiddenPlotIds.length > 0 ? all.filter((p) => !hiddenPlotIds.includes(p.id)) : all;
  }, [center, effectiveSvgPlotData, cadPreview, corners, hiddenPlotIds]);
  const normalizedPlotsRef = useRef(normalizedPlots);
  normalizedPlotsRef.current = normalizedPlots;

  const parcelGeoJson = useMemo(
    () => plotsToFeatureCollection(normalizedPlots, 'sqft', labelOverrides),
    [normalizedPlots, labelOverrides],
  );
  const labelGeoJson = useMemo(
    () => plotCentroidsFeatureCollection(normalizedPlots, labelOverrides, dimensionOverrides, 'sqft'),
    [normalizedPlots, labelOverrides, dimensionOverrides],
  );
  const boundaryGeoJson = useMemo(() => siteBoundaryFeature(corners), [corners]);

  /* --- Drawn blocks (create / edit / delete, synced to the live website) --- */
  const blocksRef = useRef<DrawnBlock[]>(blocks);
  blocksRef.current = blocks;
  const draftRef = useRef<Coordinates[]>(draftPoints);
  draftRef.current = draftPoints;
  const blockColorRef = useRef(blockColor);
  blockColorRef.current = blockColor;
  const vertexMarkersRef = useRef<Marker[]>([]);

  const blocksGeoJson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: blocks.map((b) => ({
        type: 'Feature' as const,
        id: b.id,
        properties: { id: b.id, name: b.name, color: b.color },
        geometry: { type: 'Polygon' as const, coordinates: [[...b.polygon, b.polygon[0]]] },
      })),
    }),
    [blocks],
  );

  const blockLabelsGeoJson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: blocks.map((b) => {
        const cx = b.polygon.reduce((s, p) => s + p[0], 0) / b.polygon.length;
        const cy = b.polygon.reduce((s, p) => s + p[1], 0) / b.polygon.length;
        return {
          type: 'Feature' as const,
          id: b.id,
          properties: { id: b.id, name: b.name, color: b.color },
          geometry: { type: 'Point' as const, coordinates: [cx, cy] as Coordinates },
        };
      }),
    }),
    [blocks],
  );

  const draftGeoJson = useMemo(() => {
    const pts = draftPoints;
    const ring = pts.length >= 3 ? [...pts, pts[0]] : pts;
    return {
      lines: {
        type: 'FeatureCollection' as const,
        features:
          pts.length >= 2
            ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: ring } }]
            : [],
      },
      points: {
        type: 'FeatureCollection' as const,
        features: pts.map((coord, idx) => ({
          type: 'Feature' as const,
          id: idx + 1,
          properties: { index: idx + 1 },
          geometry: { type: 'Point' as const, coordinates: coord },
        })),
      },
    };
  }, [draftPoints]);

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedBlockId) ?? null,
    [blocks, selectedBlockId],
  );

  const finishBlock = (points: Coordinates[]) => {
    if (points.length < 3) {
      setStatus('Click at least 3 points on the map to form a block, then double-click (or press Finish Block).');
      return;
    }
    const now = new Date().toISOString();
    let n = blocksRef.current.length + 1;
    let name = `Block ${n}`;
    while (blocksRef.current.some((b) => b.name === name)) {
      n += 1;
      name = `Block ${n}`;
    }
    const block: DrawnBlock = {
      id: `block-${Date.now()}`,
      name,
      color: blockColorRef.current,
      polygon: points.map((p) => [...p]) as Coordinates[],
      createdAt: now,
      updatedAt: now,
    };
    setBlocks((prev) => [...prev, block]);
    setSelectedBlockId(block.id);
    setDraftPoints([]);
    setDrawMode(false);
    setStatus(`Created "${name}". Drag its white vertex dots to reshape, or pick a colour below. Press Save Alignment to publish it to the live website.`);
  };

  const updateBlock = (id: string, patch: Partial<DrawnBlock>) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...patch, updatedAt: new Date().toISOString() } : b)),
    );
  };

  const deleteBlock = (id: string) => {
    const target = blocksRef.current.find((b) => b.id === id);
    setBlocks((prev) => prev.filter((b) => b.id !== id));
    if (selectedBlockId === id) setSelectedBlockId(null);
    setStatus(`Deleted "${target?.name ?? 'block'}". Press Save Alignment to publish the change to the live website.`);
  };

  const pickBlockColor = (color: string) => {
    setBlockColor(color);
    if (selectedBlock) updateBlock(selectedBlock.id, { color });
  };

  /* --- Parcel clicks (popup actions) --- */
  const LABEL_TO_STORED: Record<string, StoredPlotStatus> = {
    Available: 'available',
    Hold: 'hold',
    Reserved: 'reserved',
    Sold: 'sold',
  };

  const changeParcelStatus = (plotId: string, label: string) => {
    const stored = LABEL_TO_STORED[label];
    if (!stored) return;
    setPlotStatusOverride(projectSlug, plotId, stored);
    setInventoryVersion((v) => v + 1);
    setStatus(`Plot ${plotId} set to ${label} — this status syncs to the live website viewer instantly.`);
  };

  const hideParcel = (plotId: string) => {
    if (!window.confirm(`Hide plot ${plotId} from the map? You can restore it anytime from Hidden plots below.`)) return;
    setHiddenPlotIds((prev) => (prev.includes(plotId) ? prev : [...prev, plotId]));
    setPopup(null);
    setStatus(`Plot ${plotId} hidden. Press Save Alignment to publish — restore anytime from “Hidden plots”.`);
  };

  const restoreParcel = (plotId: string) => {
    setHiddenPlotIds((prev) => prev.filter((id) => id !== plotId));
    setStatus(`Plot ${plotId} restored. Press Save Alignment to publish.`);
  };

  const popupBlock = popup?.kind === 'block' ? blocks.find((b) => b.id === popup.blockId) ?? null : null;
  const popupPlot = popup?.kind === 'parcel' ? normalizedPlotsRef.current.find((p) => p.id === popup.plotId) ?? null : null;

  const applyLabelEdit = (plotId: string) => {
    const trimmed = labelDraft.trim();
    setLabelOverrides((prev) => {
      const next = { ...prev };
      if (!trimmed || trimmed === plotId) delete next[plotId];
      else next[plotId] = trimmed;
      return next;
    });
    setStatus(
      trimmed && trimmed !== plotId
        ? `Plot label changed to “${trimmed}” — press Save Alignment to publish it to the live website.`
        : `Plot label restored to ${plotId}. Press Save Alignment to publish.`,
    );
  };

  const applyDimensionEdit = (plotId: string) => {
    const toMeters = (v: string) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) return 0;
      return dimLenUnit === 'ft' ? n / 3.28084 : n;
    };
    const lengthM = Math.round(toMeters(dimLength) * 100) / 100;
    const length2M = Math.round(toMeters(dimLength2) * 100) / 100;
    const breadthM = Math.round(toMeters(dimBreadth) * 100) / 100;
    const breadth2M = Math.round(toMeters(dimBreadth2) * 100) / 100;
    const areaSqFt = areaToSqft(Number(dimArea) || 0, dimUnit);
    const cleanedExtras = extraMeasurements
      .map((m) => ({ ...m, label: m.label.trim(), value: Number(m.value) }))
      .filter((m) => m.label || (Number.isFinite(m.value) && m.value > 0));
    setDimensionOverrides((prev) => {
      const next = { ...prev };
      if (lengthM <= 0 && length2M <= 0 && breadthM <= 0 && breadth2M <= 0 && areaSqFt <= 0 && cleanedExtras.length === 0) delete next[plotId];
      else next[plotId] = {
        lengthM,
        ...(length2M > 0 ? { length2M } : {}),
        breadthM,
        ...(breadth2M > 0 ? { breadth2M } : {}),
        areaSqFt,
        extraMeasurements: cleanedExtras,
      };
      return next;
    });
    setStatus(
      lengthM > 0 || breadthM > 0 || areaSqFt > 0
        ? `Dimensions saved for ${plotId}: ${lengthM || '—'} × ${breadthM || '—'} m · ${formatAreaInUnit(areaSqFt, 'sqft')} — press Save Alignment to publish to the live website.`
        : `Dimensions cleared for ${plotId} (back to CAD-measured values). Press Save Alignment to publish.`,
    );
  };

  const clearDimensionEdit = (plotId: string) => {
    setDimensionOverrides((prev) => {
      const next = { ...prev };
      delete next[plotId];
      return next;
    });
    setDimLength('');
    setDimLength2('');
    setDimBreadth('');
    setDimBreadth2('');
    setDimArea('');
    setExtraMeasurements([]);
    setStatus(`Dimensions cleared for ${plotId}. Press Save Alignment to publish.`);
  };

  // Keep draggable markers glued to programmatically changed corners (nudges),
  // and ride the move/rotate handles along with the layout.
  useEffect(() => {
    corners.forEach(([lng, lat], i) => {
      const marker = markersRef.current[i];
      if (!marker) return;
      const current = marker.getLngLat();
      if (Math.abs(current.lng - lng) > 1e-9 || Math.abs(current.lat - lat) > 1e-9) {
        marker.setLngLat([lng, lat]);
      }
    });
    const mLng = 111320 * Math.cos((corners[0][1] * Math.PI) / 180);
    const centroid = centroidOf(corners);
    const moveMarker = moveMarkerRef.current;
    if (moveMarker) {
      const cur = moveMarker.getLngLat();
      if (Math.abs(cur.lng - centroid[0]) > 1e-9 || Math.abs(cur.lat - centroid[1]) > 1e-9) {
        moveMarker.setLngLat(centroid);
      }
    }
    const rotateMarker = rotateMarkerRef.current;
    if (rotateMarker && !draggingRotateRef.current) {
      const avgDistM =
        corners.reduce((s, [lng, lat]) => s + Math.hypot((lng - centroid[0]) * mLng, (lat - centroid[1]) * 110540), 0) / 4;
      const distM = avgDistM * 0.62;
      const ang = handleAngleRef.current;
      const pos: Coordinates = [
        centroid[0] + (Math.cos(ang) * distM) / mLng,
        centroid[1] + (Math.sin(ang) * distM) / 110540,
      ];
      const cur = rotateMarker.getLngLat();
      if (Math.abs(cur.lng - pos[0]) > 1e-9 || Math.abs(cur.lat - pos[1]) > 1e-9) {
        rotateMarker.setLngLat(pos);
      }
    }
  }, [corners]);

  // Live-warp the vector layers whenever any corner moves.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    (map.getSource('cal-parcels') as { setData?: (d: unknown) => void } | undefined)?.setData?.(parcelGeoJson);
    (map.getSource('cal-labels') as { setData?: (d: unknown) => void } | undefined)?.setData?.(labelGeoJson);
    (map.getSource('cal-boundary') as { setData?: (d: unknown) => void } | undefined)?.setData?.(boundaryGeoJson);
  }, [parcelGeoJson, labelGeoJson, boundaryGeoJson, mapReady]);

  // Push drawn blocks + in-progress draft onto the map layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    (map.getSource('cal-blocks') as { setData?: (d: unknown) => void } | undefined)?.setData?.(blocksGeoJson);
    (map.getSource('cal-block-labels') as { setData?: (d: unknown) => void } | undefined)?.setData?.(blockLabelsGeoJson);
    (map.getSource('cal-draft-lines') as { setData?: (d: unknown) => void } | undefined)?.setData?.(draftGeoJson.lines);
    (map.getSource('cal-draft-points') as { setData?: (d: unknown) => void } | undefined)?.setData?.(draftGeoJson.points);
  }, [blocksGeoJson, blockLabelsGeoJson, draftGeoJson, mapReady]);

  // Drawing interactions + block picking on the demo map.
  // Modes: (a) hold LEFT-click and drag = freehand stroke (release finishes the block);
  //        (b) click-click points + double-click to finish (still supported);
  //        (c) RIGHT-click removes the last draft point while drawing, cancels a bad
  //            stroke, or deletes the drawn block under the cursor.
  const strokeRef = useRef<{
    active: boolean;
    points: Coordinates[];
    lastPx: { x: number; y: number };
    startPx: { x: number; y: number };
    movedPx: number;
  }>({ active: false, points: [], lastPx: { x: 0, y: 0 }, startPx: { x: 0, y: 0 }, movedPx: 0 });
  const suppressNextClickRef = useRef(false);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return undefined;
    if (drawMode) {
      map.doubleClickZoom.disable();
      map.getCanvas().style.cursor = 'crosshair';
    } else {
      map.doubleClickZoom.enable();
      map.getCanvas().style.cursor = '';
    }

    type Pt = { x: number; y: number };
    const onMouseDown = (e: { point: Pt; originalEvent: MouseEvent }) => {
      if (!drawMode || e.originalEvent.button !== 0) return;
      if (drawShapeRef.current === 'polygon') return; // polygon uses click-click points
      strokeRef.current = {
        active: true,
        points: [],
        lastPx: { x: e.point.x, y: e.point.y },
        startPx: { x: e.point.x, y: e.point.y },
        movedPx: 0,
      };
      map.dragPan.disable(); // hold-and-drag must draw, not pan the camera
    };
    const onMouseMove = (e: { point: Pt }) => {
      const stroke = strokeRef.current;
      if (!drawMode || !stroke.active) return;
      const shape = drawShapeRef.current;
      if (shape === 'rectangle' || shape === 'circle') {
        const fromStart = Math.hypot(e.point.x - stroke.startPx.x, e.point.y - stroke.startPx.y);
        stroke.movedPx = Math.max(stroke.movedPx, fromStart);
        const a = map.unproject(stroke.startPx as never);
        const b = map.unproject(e.point as never);
        if (shape === 'rectangle') {
          stroke.points = [
            [a.lng, a.lat],
            [b.lng, a.lat],
            [b.lng, b.lat],
            [a.lng, b.lat],
          ] as Coordinates[];
        } else {
          const radiusM = distanceMetersBetween([a.lng, a.lat], [b.lng, b.lat]);
          if (radiusM < 1) return;
          const mLngC = 111320 * Math.cos((a.lat * Math.PI) / 180);
          const pts: Coordinates[] = [];
          for (let k = 0; k < 28; k++) {
            const ang = (k / 28) * Math.PI * 2;
            pts.push([
              a.lng + (Math.cos(ang) * radiusM) / mLngC,
              a.lat + (Math.sin(ang) * radiusM) / 110540,
            ]);
          }
          stroke.points = pts;
        }
        setDraftPoints([...stroke.points]);
        return;
      }
      const fromStart = Math.hypot(e.point.x - stroke.startPx.x, e.point.y - stroke.startPx.y);
      stroke.movedPx = Math.max(stroke.movedPx, fromStart);
      const fromLast = Math.hypot(e.point.x - stroke.lastPx.x, e.point.y - stroke.lastPx.y);
      if (fromLast < 5) return;
      stroke.lastPx = { x: e.point.x, y: e.point.y };
      if (stroke.points.length === 0) {
        const startLl = map.unproject(stroke.startPx as never);
        stroke.points.push([startLl.lng, startLl.lat] as Coordinates);
      }
      const ll = map.unproject(e.point as never);
      stroke.points.push([ll.lng, ll.lat] as Coordinates);
      setDraftPoints([...stroke.points]);
    };
    const onMouseUp = (e: { point: Pt }) => {
      const stroke = strokeRef.current;
      if (!drawMode || !stroke.active) return;
      stroke.active = false;
      map.dragPan.enable();
      const shape = drawShapeRef.current;
      if (shape === 'rectangle' || shape === 'circle') {
        if (stroke.movedPx > 14 && stroke.points.length >= 3) {
          suppressNextClickRef.current = true;
          const pts = stroke.points;
          stroke.points = [];
          finishBlock(pts);
        } else if (stroke.movedPx > 14) {
          suppressNextClickRef.current = true;
          stroke.points = [];
          setDraftPoints([]);
          setStatus('Shape too small — drag a bigger outline.');
        }
        void e;
        return;
      }
      if (stroke.movedPx > 14) {
        // It was a freehand stroke, not a click: finish from the stroke points
        // (or discard if too small) and swallow the following click event.
        suppressNextClickRef.current = true;
        const pts = stroke.points;
        stroke.points = [];
        if (pts.length >= 3) {
          finishBlock(pts);
        } else {
          setDraftPoints([]);
          setStatus('That stroke was too small to form a block — drag a bigger outline, or click point-by-point.');
        }
        void e;
      }
    };
    const onContextMenu = (e: { point: Pt; originalEvent: MouseEvent }) => {
      e.originalEvent.preventDefault();
      if (drawMode) {
        const stroke = strokeRef.current;
        if (drawShapeRef.current === 'rectangle' || drawShapeRef.current === 'circle') {
          stroke.active = false;
          stroke.points = [];
          map.dragPan.enable();
          suppressNextClickRef.current = true;
          setDraftPoints([]);
          setStatus('Shape cancelled (right-click). Drag again to draw.');
          return;
        }
        if (stroke.active) {
          // Cancel the bad stroke in progress.
          stroke.active = false;
          stroke.points = [];
          map.dragPan.enable();
          suppressNextClickRef.current = true;
          setDraftPoints((prev) => prev.slice(0, -1));
          setStatus('Stroke cancelled (right-click). Click points or drag again to draw.');
          return;
        }
        // Remove the last clicked point; empty draft exits drawing on next right-click.
        setDraftPoints((prev) => {
          const next = prev.slice(0, -1);
          setStatus(next.length === 0 ? 'Draft cleared by right-click.' : `Removed last point — ${next.length} point${next.length === 1 ? '' : 's'} left. Right-click again to delete more.`);
          return next;
        });
        return;
      }
      // Not drawing: right-click deletes the drawn block under the cursor.
      if (!map.getLayer('cal-blocks-fill')) return;
      const feats = map.queryRenderedFeatures(e.point as never, { layers: ['cal-blocks-fill'] });
      const hit = feats.find((f) => typeof f.properties?.id === 'string');
      if (hit) {
        suppressNextClickRef.current = true;
        deleteBlock(String(hit.properties.id));
      }
    };

    const onMapClick = (e: { lngLat: { lng: number; lat: number }; point: { x: number; y: number } }) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      if (drawMode) {
        setDraftPoints((prev) => [...prev, [e.lngLat.lng, e.lngLat.lat] as Coordinates]);
        return;
      }
      const width = containerRef.current?.clientWidth ?? 800;
      const px = Math.min(Math.max(e.point.x, 110), Math.max(110, width - 110));
      const py = Math.max(e.point.y, 120);
      // 1) Admin-drawn block?
      if (map.getLayer('cal-blocks-fill')) {
        const blockFeats = map.queryRenderedFeatures(e.point as never, { layers: ['cal-blocks-fill'] });
        const blockHit = blockFeats.find((f) => typeof f.properties?.id === 'string');
        if (blockHit) {
          const blockId = String(blockHit.properties.id);
          setSelectedBlockId(blockId);
          setPopup({ kind: 'block', blockId, x: px, y: py });
          return;
        }
      }
      // 2) CAD parcel?
      if (map.getLayer('cal-parcels-fill')) {
        const parcelFeats = map.queryRenderedFeatures(e.point as never, { layers: ['cal-parcels-fill'] });
        const parcelHit = parcelFeats.find((f) => typeof f.properties?.id === 'string');
        if (parcelHit) {
          const plotId = String(parcelHit.properties.id);
          setSelectedBlockId(null);
          setPopup({ kind: 'parcel', plotId, x: px, y: py });
          return;
        }
      }
      setSelectedBlockId(null);
      setPopup(null);
    };
    const onDblClick = () => {
      if (!drawMode) return;
      finishBlock(draftRef.current);
    };
    const onMoveStart = () => setPopup(null);
    map.on('click', onMapClick);
    map.on('movestart', onMoveStart);
    map.on('mousedown', onMouseDown as never);
    map.on('mousemove', onMouseMove as never);
    map.on('mouseup', onMouseUp as never);
    map.on('contextmenu', onContextMenu as never);
    if (drawMode) map.on('dblclick', onDblClick);
    return () => {
      map.off('click', onMapClick);
      map.off('movestart', onMoveStart);
      map.off('mousedown', onMouseDown as never);
      map.off('mousemove', onMouseMove as never);
      map.off('mouseup', onMouseUp as never);
      map.off('contextmenu', onContextMenu as never);
      if (drawMode) map.off('dblclick', onDblClick);
      strokeRef.current.active = false;
      map.dragPan.enable();
      map.doubleClickZoom.enable();
      map.getCanvas().style.cursor = '';
    };
    // finishBlock reads latest blocks/color via refs/state at call time in this closure scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, drawMode]);

  // Vertex drag handles for the selected block (reshape by dragging dots).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedBlock) return undefined;
    const blockId = selectedBlock.id;
    const startPolygon = selectedBlock.polygon;
    vertexMarkersRef.current = startPolygon.map(([lng, lat], vi) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'geo-block-vertex';
      el.title = `Drag to reshape "${selectedBlock.name}"`;
      el.setAttribute('aria-label', `Block vertex ${vi + 1} of ${selectedBlock.name}. Drag to reshape.`);
      const marker = new Marker({ element: el, draggable: true }).setLngLat([lng, lat]).addTo(map);
      marker.on('drag', () => {
        const ll = marker.getLngLat();
        setBlocks((prev) =>
          prev.map((b) => {
            if (b.id !== blockId) return b;
            const polygon = b.polygon.map((pt, pi) => (pi === vi ? ([ll.lng, ll.lat] as Coordinates) : pt));
            return { ...b, polygon, updatedAt: new Date().toISOString() };
          }),
        );
      });
      return marker;
    });
    return () => {
      vertexMarkersRef.current.forEach((m) => m.remove());
      vertexMarkersRef.current = [];
    };
    // Recreate handles only when selection changes; drags update state without recreating.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, selectedBlockId]);

  // Initialize the satellite calibration map (remounted per project via key).
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;
    const style: StyleSpecification = {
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
        'cal-parcels': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        'cal-boundary': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        'cal-labels': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        'cal-blocks': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        'cal-block-labels': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        'cal-draft-lines': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        'cal-draft-points': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#0f172a' } },
        { id: 'sat', type: 'raster', source: 'satellite', paint: { 'raster-opacity': 0.96 } },
        {
          id: 'cal-boundary-fill',
          type: 'fill',
          source: 'cal-boundary',
          paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.04 },
        },
        {
          id: 'cal-parcels-fill',
          type: 'fill',
          source: 'cal-parcels',
          paint: {
            'fill-color': [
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
            ] as never,
            'fill-opacity': 0.55,
          },
        },
        {
          id: 'cal-parcels-line',
          type: 'line',
          source: 'cal-parcels',
          paint: { 'line-color': '#ffffff', 'line-width': 1.1, 'line-opacity': 0.9 },
        },
        {
          id: 'cal-boundary-line',
          type: 'line',
          source: 'cal-boundary',
          paint: { 'line-color': '#ffffff', 'line-width': 2.4, 'line-opacity': 0.95, 'line-dasharray': [2.4, 1.6] },
        },
        {
          id: 'cal-blocks-fill',
          type: 'fill',
          source: 'cal-blocks',
          paint: { 'fill-color': ['get', 'color'] as never, 'fill-opacity': 0.55 },
        },
        {
          id: 'cal-blocks-line',
          type: 'line',
          source: 'cal-blocks',
          paint: { 'line-color': '#ffffff', 'line-width': 1.8, 'line-opacity': 0.95 },
        },
        {
          id: 'cal-block-labels-layer',
          type: 'symbol',
          source: 'cal-block-labels',
          layout: {
            'text-field': ['get', 'name'],
            'text-font': ['Noto Sans Regular'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10, 19.5, 15],
            'text-allow-overlap': false,
            'text-ignore-placement': false,
          },
          paint: { 'text-color': '#ffffff', 'text-halo-color': '#0f172a', 'text-halo-width': 2 },
        },
        {
          id: 'cal-draft-line',
          type: 'line',
          source: 'cal-draft-lines',
          paint: { 'line-color': '#facc15', 'line-width': 2.5, 'line-dasharray': [2, 1.2] },
        },
        {
          id: 'cal-draft-points-layer',
          type: 'circle',
          source: 'cal-draft-points',
          paint: { 'circle-radius': 6, 'circle-color': '#eab308', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 },
        },
        {
          id: 'cal-labels-layer',
          type: 'symbol',
          source: 'cal-labels',
          layout: {
            'text-field': ['coalesce', ['get', 'labelWithDims'], ['get', 'label'], ['get', 'id']],
            'text-font': ['Noto Sans Regular'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 0, 9, 19.5, 13],
            'text-line-height': 1.25,
            'text-allow-overlap': false,
            'text-ignore-placement': false,
          },
          paint: {
            'text-color': '#ffffff',
            'text-halo-color': '#0f172a',
            'text-halo-width': 1.8,
          },
        },
      ],
    };
    const map = new MapLibreMap({
      container: containerRef.current,
      style,
      center,
      zoom: 17.5,
      pitch: 0,
      bearing: 0,
      attributionControl: false,
    });
    mapRef.current = map;

    const makeMarkerElement = (label: string) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'geo-cal-marker';
      el.textContent = label;
      el.title = `Drag ${label} onto the real compound corner`;
      return el;
    };

    map.on('load', () => {
      const startCorners = cornersRef.current ?? defaultCorners;
      markersRef.current = startCorners.map(([lng, lat], i) => {
        const short = CORNER_LABELS[i].split(' ')[0];
        const marker = new Marker({ element: makeMarkerElement(short), draggable: true })
          .setLngLat([lng, lat])
          .addTo(map);
        marker.on('drag', () => {
          const ll = marker.getLngLat();
          setCorners((prev) => {
            const next = [...prev] as GeoCorners;
            next[i] = [ll.lng, ll.lat];
            return next;
          });
        });
        return marker;
      });

      // Centre MOVE handle: drag it and the whole layout translates with it.
      const startCentroid = centroidOf(startCorners);
      const moveEl = document.createElement('button');
      moveEl.type = 'button';
      moveEl.className = 'geo-cal-marker geo-cal-move';
      moveEl.textContent = '✥';
      moveEl.title = 'Drag to move the whole layout (boundary, roads & plots)';
      moveEl.setAttribute('aria-label', 'Drag to move the whole layout position');
      const moveMarker = new Marker({ element: moveEl, draggable: true })
        .setLngLat(startCentroid)
        .addTo(map);
      moveMarkerRef.current = moveMarker;
      moveMarker.on('dragstart', () => {
        const c = centroidOf(cornersRef.current ?? startCorners);
        prevMoveRef.current = { lng: c[0], lat: c[1] };
      });
      moveMarker.on('drag', () => {
        const ll = moveMarker.getLngLat();
        const prev = prevMoveRef.current;
        if (!prev) return;
        const dLng = ll.lng - prev.lng;
        const dLat = ll.lat - prev.lat;
        if (dLng === 0 && dLat === 0) return;
        prevMoveRef.current = { lng: ll.lng, lat: ll.lat };
        setCorners((prevCorners) => translateCorners(prevCorners, dLng, dLat));
      });
      moveMarker.on('dragend', () => {
        prevMoveRef.current = null;
        setStatus('Layout moved by dragging the ✥ centre handle.');
      });

      // ROTATE handle: drag it around the centre and the layout rotates.
      const mLng0 = 111320 * Math.cos((startCentroid[1] * Math.PI) / 180);
      const avgDist0 =
        startCorners.reduce(
          (s, [lng, lat]) => s + Math.hypot((lng - startCentroid[0]) * mLng0, (lat - startCentroid[1]) * 110540),
          0,
        ) / 4;
      const rotateDist0 = avgDist0 * 0.62;
      const rotateStart: Coordinates = [
        startCentroid[0] + (Math.cos(handleAngleRef.current) * rotateDist0) / mLng0,
        startCentroid[1] + (Math.sin(handleAngleRef.current) * rotateDist0) / 110540,
      ];
      const rotateEl = document.createElement('button');
      rotateEl.type = 'button';
      rotateEl.className = 'geo-cal-marker geo-cal-rotate-handle';
      rotateEl.textContent = '⟳';
      rotateEl.title = 'Drag around the centre to rotate the whole layout';
      rotateEl.setAttribute('aria-label', 'Drag to rotate the layout around its centre');
      const rotateMarker = new Marker({ element: rotateEl, draggable: true })
        .setLngLat(rotateStart)
        .addTo(map);
      rotateMarkerRef.current = rotateMarker;
      const wrap180 = (d: number) => {
        let x = d;
        while (x > 180) x -= 360;
        while (x < -180) x += 360;
        return x;
      };
      rotateMarker.on('dragstart', () => {
        draggingRotateRef.current = true;
      });
      rotateMarker.on('drag', () => {
        const ll = rotateMarker.getLngLat();
        const c = centroidOf(cornersRef.current ?? startCorners);
        const vx = (ll.lng - c[0]) * (111320 * Math.cos((c[1] * Math.PI) / 180));
        const vy = (ll.lat - c[1]) * 110540;
        if (Math.hypot(vx, vy) < 1) return;
        const ang = Math.atan2(vy, vx);
        const deltaMathDeg = wrap180(((ang - handleAngleRef.current) * 180) / Math.PI);
        const clockwiseDeg = -deltaMathDeg; // rotateCorners() is clockwise-positive on a north-up map
        handleAngleRef.current = ang;
        if (Math.abs(clockwiseDeg) < 0.005) return;
        setRotationDeg((prev) => Math.round((prev + clockwiseDeg) * 100) / 100);
        setCorners((prevCorners) => rotateCorners(prevCorners, clockwiseDeg));
      });
      rotateMarker.on('dragend', () => {
        draggingRotateRef.current = false;
        setStatus(`Layout rotated by dragging ⟳ — total rotation ${rotationDegRef.current.toFixed(2)}°.`);
      });

      map.fitBounds(cornersBounds(startCorners), { padding: 90, maxZoom: 20, duration: 0 });
      setMapReady(true);
    });

    return () => {
      markersRef.current = [];
      moveMarkerRef.current = null;
      rotateMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyCorners = (next: GeoCorners, message?: string) => {
    setCorners(next);
    if (message) setStatus(message);
  };

  const nudge = (dLng: number, dLat: number) => applyCorners(translateCorners(corners, dLng, dLat));
  const rotateBy = (deg: number) => {
    handleAngleRef.current -= (deg * Math.PI) / 180;
    setRotationDeg((prev) => Math.round((prev + deg) * 100) / 100);
    applyCorners(rotateCorners(corners, deg), `Rotated ${deg > 0 ? '+' : ''}${deg.toFixed(2)}°.`);
  };
  const handleRotationSlider = (value: number) => {
    const delta = Math.round((value - rotationDeg) * 100) / 100;
    if (delta === 0) return;
    handleAngleRef.current -= (delta * Math.PI) / 180;
    setRotationDeg(value);
    applyCorners(rotateCorners(corners, delta), `Layout rotation ${value > 0 ? '+' : ''}${value.toFixed(2)}°.`);
  };
  const scaleBy = (factor: number) =>
    applyCorners(scaleCorners(corners, factor, factor), `Scaled ×${factor.toFixed(3)}.`);
  const skewBy = (amount: number) => applyCorners(skewCorners(corners, amount), `Skew ${amount > 0 ? '+' : ''}${amount.toFixed(3)}.`);

  const resetToAutoFit = () => {
    const next: GeoCorners =
      cadPreview?.geoCorners && isValidCorners(cadPreview.geoCorners)
        ? cadPreview.geoCorners
        : cadPreview
          ? cadImageCoordinates(center, cadPreview)
          : defaultCorners;
    applyCorners(next, 'Reset to calibrated / auto-fitted quad.');
    setRotationDeg(0);
    handleAngleRef.current = Math.PI / 2;
    const map = mapRef.current;
    if (map) map.fitBounds(cornersBounds(next), { padding: 90, maxZoom: 20, duration: 500 });
  };

  const handleSave = async () => {
    setSaving(true);
    setStatus('Saving alignment…');
    try {
      const baked = buildProjectGeoJson(projectName, normalizedPlots, corners);
      const result = await saveGeoCalibration(projectSlug, corners, baked, blocks, hiddenPlotIds, labelOverrides, dimensionOverrides);
      const message =
        result.cloud === 'netlify'
          ? `Alignment saved to Netlify Blobs — all views now load the calibrated coordinates (${normalizedPlots.length} parcels baked to GeoJSON).`
          : result.cloud === 'supabase'
            ? `Alignment saved to Supabase — all views now load the calibrated coordinates (${normalizedPlots.length} parcels baked to GeoJSON).`
            : result.cloud === 'not-configured'
              ? `Alignment saved locally on this device. Deploy the site (Netlify function) to publish it to all devices.`
              : `Saved locally. Cloud save failed: ${result.error ?? 'unknown error'} — check the function deploy / GEO_ADMIN_PIN.`;
      setStatus(message);
      onSaved?.(`Geo-alignment saved for ${projectName}.`);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadBaked = () => {
    const baked = buildProjectGeoJson(projectName, normalizedPlots, corners);
    const blob = new Blob([JSON.stringify(baked, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectSlug}-calibrated.geojson`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const updateCornerCoord = (idx: number, axis: 0 | 1, value: number) => {
    if (!Number.isFinite(value)) return;
    setCorners((prev) => {
      const next = [...prev] as GeoCorners;
      const c = [...next[idx]] as Coordinates;
      c[axis] = value;
      next[idx] = c;
      return next;
    });
  };

  return (
    <div className="geo-cal">
      <div className="geo-cal-mapwrap">
        <div ref={containerRef} className="geo-cal-map" aria-label={`${projectName} geo calibration satellite map`} />

        <div className="geo-drawbar" role="toolbar" aria-label="Draw blocks toolbar">
          <button
            type="button"
            className={`geo-drawbtn geo-drawbtn-main${drawMode ? ' active' : ''}`}
            aria-pressed={drawMode}
            onClick={() => {
              if (drawMode) {
                setDrawMode(false);
                setDraftPoints([]);
                setStatus('Drawing off.');
              } else {
                setDrawMode(true);
                setDraftPoints([]);
                setStatus('Draw mode ON — hold left-click & drag for freehand, or pick a shape below. Right-click removes last point / cancels.');
              }
            }}
          >
            <PenLine size={15} aria-hidden="true" /> Draw
          </button>
          <span className="geo-drawbar-sep" aria-hidden="true" />
          {([
            ['freehand', 'Freehand', PenLine],
            ['polygon', 'Polygon', Hexagon],
            ['rectangle', 'Rectangle', Square],
            ['circle', 'Circle', Circle],
          ] as const).map(([shape, label, Icon]) => (
            <button
              key={shape}
              type="button"
              className={`geo-drawbtn geo-drawshape${drawShape === shape ? ' active' : ''}`}
              aria-pressed={drawShape === shape}
              title={`${label} — hold & drag on the map`}
              onClick={() => {
                setDrawShape(shape);
                setDrawMode(true);
                setDraftPoints([]);
                setStatus(
                  shape === 'freehand'
                    ? 'Freehand: hold left-click and drag around the parcel, release to finish.'
                    : shape === 'polygon'
                      ? 'Polygon: click each corner point, double-click to finish.'
                      : shape === 'rectangle'
                        ? 'Rectangle: hold left-click at one corner and drag to the opposite corner, release to finish.'
                        : 'Circle: hold left-click at the centre and drag out to the radius, release to finish.',
                );
              }}
            >
              <Icon size={15} aria-hidden="true" /> {label}
            </button>
          ))}
          <span className="geo-drawbar-sep" aria-hidden="true" />
          {BLOCK_COLOR_PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              className={`geo-drawswatch${(selectedBlock?.color ?? blockColor) === c ? ' active' : ''}`}
              style={{ background: c }}
              title={c}
              aria-label={`Block colour ${c}`}
              onClick={() => pickBlockColor(c)}
            />
          ))}
          <input
            type="color"
            className="geo-drawcolor"
            value={selectedBlock?.color ?? blockColor}
            onChange={(e) => pickBlockColor(e.target.value)}
            title="Custom colour"
            aria-label="Custom block colour"
          />
        </div>

        {popup && popup.kind === 'block' && popupBlock && (
          <div className="geo-block-popup" style={{ left: popup.x, top: popup.y }} role="dialog" aria-label={`Block ${popupBlock.name} actions`}>
            <div className="geo-block-popup-head">
              <span className="geo-block-popup-dot" style={{ background: popupBlock.color }} aria-hidden="true" />
              <strong>{popupBlock.name}</strong>
              <button type="button" className="geo-block-popup-close" onClick={() => setPopup(null)} aria-label="Close block actions">
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            <p className="geo-block-popup-meta">Custom block · {popupBlock.polygon.length} corners · {popupBlock.color}</p>
            <label className="geo-block-popup-status">
              Block text
              <input
                type="text"
                value={popupBlock.name}
                onChange={(e) => updateBlock(popupBlock.id, { name: e.target.value })}
                aria-label="Block text label"
                className="geo-block-popup-textinput"
              />
            </label>
            <div className="geo-block-popup-actions">
              <button
                type="button"
                className="a-btn a-btn-sm a-btn-primary"
                onClick={() => {
                  setSelectedBlockId(popupBlock.id);
                  setPopup(null);
                  setStatus(`Editing “${popupBlock.name}” — drag its white vertex dots on the map to reshape, use the colour swatches below to recolour, or rename it in Blocks below.`);
                }}
              >
                <Pencil size={13} aria-hidden="true" /> Edit
              </button>
              <button
                type="button"
                className="a-btn a-btn-sm geo-cal-delete-btn"
                onClick={() => {
                  if (window.confirm(`Delete block "${popupBlock.name}"? Press Save Alignment afterwards to publish the deletion to the live website.`)) {
                    deleteBlock(popupBlock.id);
                    setPopup(null);
                  }
                }}
              >
                <Trash2 size={13} aria-hidden="true" /> Delete
              </button>
            </div>
          </div>
        )}

        {popup && popup.kind === 'parcel' && popupPlot && (
          <div className="geo-block-popup" style={{ left: popup.x, top: popup.y }} role="dialog" aria-label={`Plot ${popupPlot.id} actions`}>
            <div className="geo-block-popup-head">
              <span className="geo-block-popup-dot" style={{ background: STATUS_COLORS[popupPlot.status].fill }} aria-hidden="true" />
              <strong>{popupPlot.id}</strong>
              <button type="button" className="geo-block-popup-close" onClick={() => setPopup(null)} aria-label="Close plot actions">
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            <p className="geo-block-popup-meta">
              {popupPlot.zone} · {(() => {
                const o = dimensionOverrides[popupPlot.id];
                const area = o?.areaSqFt && o.areaSqFt > 0 ? o.areaSqFt : popupPlot.areaSqFt;
                const L = o?.lengthM && o.lengthM > 0 ? o.lengthM : summarizeDimensions(popupPlot.edges.map((e) => e.lengthMeters), area).lengthM;
                const B = o?.breadthM && o.breadthM > 0 ? o.breadthM : summarizeDimensions(popupPlot.edges.map((e) => e.lengthMeters), area).widthM;
                return `${L ? `${L.toFixed(1)} × ${B.toFixed(1)} m · ` : ''}${Math.round(area).toLocaleString('en-IN')} sq ft`;
              })()} · {popupPlot.status}
            </p>
            <div className="geo-block-popup-dims">
              <div className="geo-block-popup-dims-head">
                <strong>Land dimensions — edit</strong>
                <span>
                  <label>Len unit{' '}
                    <select value={dimLenUnit} onChange={(e) => setDimLenUnit(e.target.value as 'm' | 'ft')} aria-label="Length unit">
                      <option value="m">Metres</option>
                      <option value="ft">Feet</option>
                    </select>
                  </label>
                  <label>Area unit{' '}
                    <select value={dimUnit} onChange={(e) => setDimUnit(e.target.value as AreaUnitKey)} aria-label="Area unit">
                      {AREA_UNITS.map((u) => <option key={u.key} value={u.key}>{u.label}</option>)}
                    </select>
                  </label>
                </span>
              </div>
              <div className="geo-block-popup-dimrow">
                <label>Length 1 ({dimLenUnit === 'ft' ? 'ft' : 'm'})<input type="number" min={0} step="0.1" value={dimLength} onChange={(e) => setDimLength(e.target.value)} placeholder="—" aria-label="Plot length 1" /></label>
                <label>Length 2 ({dimLenUnit === 'ft' ? 'ft' : 'm'})<input type="number" min={0} step="0.1" value={dimLength2} onChange={(e) => setDimLength2(e.target.value)} placeholder="—" aria-label="Plot length 2" /></label>
                <label>Width 1 ({dimLenUnit === 'ft' ? 'ft' : 'm'})<input type="number" min={0} step="0.1" value={dimBreadth} onChange={(e) => setDimBreadth(e.target.value)} placeholder="—" aria-label="Plot width 1" /></label>
                <label>Width 2 ({dimLenUnit === 'ft' ? 'ft' : 'm'})<input type="number" min={0} step="0.1" value={dimBreadth2} onChange={(e) => setDimBreadth2(e.target.value)} placeholder="—" aria-label="Plot width 2" /></label>
                <label>Area ({AREA_UNITS.find((u) => u.key === dimUnit)?.short})<input type="number" min={0} step="0.01" value={dimArea} onChange={(e) => setDimArea(e.target.value)} placeholder="—" aria-label="Plot area" /></label>
              </div>
              <div className="geo-block-popup-extra">
                <div className="geo-block-popup-extra-head">
                  <strong>Extra measurements</strong>
                  <button type="button" className="a-btn a-btn-sm" onClick={() => setExtraMeasurements((prev) => [...prev, { id: 'm-' + Date.now() + '-' + Math.random().toString(36).slice(2,7), label: '', value: 0, unit: 'ft' }])}>+ Add measurement</button>
                </div>
                {extraMeasurements.length === 0 && <p className="geo-block-popup-extra-empty">Add corner/curve/side measurements as needed (label + value + unit).</p>}
                {extraMeasurements.map((m, idx) => (
                  <div className="geo-block-popup-extra-row" key={m.id}>
                    <input type="text" value={m.label} onChange={(e) => setExtraMeasurements((prev) => prev.map((x,i) => i===idx ? { ...x, label: e.target.value } : x))} placeholder="Label (e.g. Corner A-B, Curve)" aria-label="Measurement label" />
                    <input type="number" min={0} step="0.01" value={m.value || ''} onChange={(e) => setExtraMeasurements((prev) => prev.map((x,i) => i===idx ? { ...x, value: Number(e.target.value) } : x))} placeholder="Value" aria-label="Measurement value" />
                    <select value={m.unit} onChange={(e) => setExtraMeasurements((prev) => prev.map((x,i) => i===idx ? { ...x, unit: e.target.value } : x))} aria-label="Measurement unit">
                      <option value="ft">Feet</option>
                      <option value="m">Metre</option>
                      <option value="yd">Yard</option>
                      <option value="sqft">Sq.Ft</option>
                      <option value="sqyd">Sq.Yard</option>
                      <option value="sqm">Sq.M</option>
                    </select>
                    <button type="button" className="geo-block-popup-remove" onClick={() => setExtraMeasurements((prev) => prev.filter((_,i) => i!==idx))} aria-label="Remove measurement">×</button>
                  </div>
                ))}
              </div>
              <div className="geo-block-popup-actions">
                <button type="button" className="a-btn a-btn-sm a-btn-primary" onClick={() => applyDimensionEdit(popupPlot.id)}>
                  Apply dimensions
                </button>
                {dimensionOverrides[popupPlot.id] && (
                  <button type="button" className="a-btn a-btn-sm" onClick={() => clearDimensionEdit(popupPlot.id)}>
                    Clear / use CAD values
                  </button>
                )}
              </div>
            </div>
            <div className="geo-block-popup-textrow">
              <label className="geo-block-popup-status" style={{ flex: 1 }}>
                Plot No. text
                <input
                  type="text"
                  value={labelDraft}
                  onChange={(e) => setLabelDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') applyLabelEdit(popupPlot.id); }}
                  aria-label="Plot number text shown on the block"
                  className="geo-block-popup-textinput"
                  placeholder={popupPlot.id}
                />
              </label>
              <button type="button" className="a-btn a-btn-sm a-btn-primary" onClick={() => applyLabelEdit(popupPlot.id)}>
                Apply label
              </button>
            </div>
            <label className="geo-block-popup-status">
              Status
              <select
                value={popupPlot.status}
                onChange={(e) => changeParcelStatus(popupPlot.id, e.target.value)}
                aria-label={`Status of plot ${popupPlot.id}`}
              >
                {(['Available', 'Hold', 'Reserved', 'Sold'] as const).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <div className="geo-block-popup-actions">
              <button
                type="button"
                className="a-btn a-btn-sm geo-cal-delete-btn"
                onClick={() => hideParcel(popupPlot.id)}
              >
                <Trash2 size={13} aria-hidden="true" /> Hide plot
              </button>
              <button type="button" className="a-btn a-btn-sm" onClick={() => setPopup(null)}>
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="geo-cal-controls">
        <div className="geo-cal-group">
          <strong>Fine nudge (all corners)</strong>
          <label className="geo-cal-step">
            Step
            <select value={String(step)} onChange={(e) => setStep(Number(e.target.value))} aria-label="Nudge step in degrees">
              <option value="0.000001">0.000001° ≈ 0.11 m</option>
              <option value="0.000005">0.000005° ≈ 0.55 m</option>
              <option value="0.00001">0.00001° ≈ 1.1 m</option>
            </select>
          </label>
          <div className="geo-cal-btnrow">
            <button type="button" className="a-btn a-btn-sm" onClick={() => nudge(0, step)}>▲ North</button>
            <button type="button" className="a-btn a-btn-sm" onClick={() => nudge(0, -step)}>▼ South</button>
            <button type="button" className="a-btn a-btn-sm" onClick={() => nudge(-step, 0)}>◀ West</button>
            <button type="button" className="a-btn a-btn-sm" onClick={() => nudge(step, 0)}>East ▶</button>
          </div>
        </div>

        <div className="geo-cal-group">
          <strong>Rotate layout (live on satellite)</strong>
          <div className="geo-cal-rotate">
            <button type="button" className="a-btn a-btn-sm" onClick={() => rotateBy(-1)} aria-label="Rotate layout anticlockwise 1 degree">
              −1°
            </button>
            <button type="button" className="a-btn a-btn-sm" onClick={() => rotateBy(-0.05)} aria-label="Rotate layout anticlockwise 0.05 degrees">
              <RotateCw size={13} aria-hidden="true" /> −0.05°
            </button>
            <input
              type="range"
              min={-45}
              max={45}
              step={0.05}
              value={rotationDeg}
              onChange={(e) => handleRotationSlider(Number(e.target.value))}
              aria-label="Rotate map layout"
              className="geo-cal-rot-slider"
            />
            <span className="geo-cal-rot-value">{rotationDeg > 0 ? '+' : ''}{rotationDeg.toFixed(2)}°</span>
            <button type="button" className="a-btn a-btn-sm" onClick={() => rotateBy(0.05)} aria-label="Rotate layout clockwise 0.05 degrees">
              <RotateCw size={13} aria-hidden="true" /> +0.05°
            </button>
            <button type="button" className="a-btn a-btn-sm" onClick={() => rotateBy(1)} aria-label="Rotate layout clockwise 1 degree">
              +1°
            </button>
          </div>
          <p className="geo-cal-note">
            Drag the slider (or use ±0.05° / ±1° buttons) to rotate the entire layout — boundary, roads and
            every plot turn together around the site centre over the satellite image. Then fine-tune with the
            corner handles / nudge pad and press <strong>Save Alignment</strong>.
          </p>
        </div>

        <div className="geo-cal-group">
          <strong>Scale / skew</strong>
          <div className="geo-cal-btnrow">
            <button type="button" className="a-btn a-btn-sm" onClick={() => scaleBy(0.999)}>
              <ZoomOut size={13} aria-hidden="true" /> Scale −0.001
            </button>
            <button type="button" className="a-btn a-btn-sm" onClick={() => scaleBy(1.001)}>
              <ZoomIn size={13} aria-hidden="true" /> Scale +0.001
            </button>
            <button type="button" className="a-btn a-btn-sm" onClick={() => skewBy(-0.001)} title="Shear west">
              <MoveDiagonal size={13} aria-hidden="true" /> Skew −
            </button>
            <button type="button" className="a-btn a-btn-sm" onClick={() => skewBy(0.001)} title="Shear east">
              <MoveDiagonal size={13} aria-hidden="true" /> Skew +
            </button>
          </div>
        </div>

        <div className="geo-cal-group">
          <strong>Blocks — draw, colour, edit (publishes to the live website)</strong>
          <div className="geo-cal-btnrow">
            {!drawMode ? (
              <button
                type="button"
                className="a-btn a-btn-sm"
                onClick={() => {
                  setDrawMode(true);
                  setDraftPoints([]);
                  setStatus('Drawing mode: HOLD left-click and drag on the map to draw a block freehand — release to finish. Or click point-by-point and double-click. RIGHT-click removes the last point (or cancels a bad stroke).');
                }}
              >
                <Plus size={14} aria-hidden="true" /> Draw New Block
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="a-btn a-btn-primary a-btn-sm"
                  onClick={() => finishBlock(draftRef.current)}
                  disabled={draftPoints.length < 3}
                >
                  Finish Block ({draftPoints.length} pts)
                </button>
                <button
                  type="button"
                  className="a-btn a-btn-sm"
                  onClick={() => {
                    setDrawMode(false);
                    setDraftPoints([]);
                    setStatus('Drawing cancelled.');
                  }}
                >
                  Cancel Drawing
                </button>
              </>
            )}
            {selectedBlock && (
              <button type="button" className="a-btn a-btn-sm geo-cal-delete-btn" onClick={() => deleteBlock(selectedBlock.id)}>
                <Trash2 size={14} aria-hidden="true" /> Delete “{selectedBlock.name}”
              </button>
            )}
          </div>

          <div className="geo-cal-colors" role="group" aria-label="Block colour">
            <span className="geo-cal-color-label">Colour:</span>
            {BLOCK_COLOR_PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                className={`geo-cal-swatch${(selectedBlock?.color ?? blockColor) === c ? ' active' : ''}`}
                style={{ background: c }}
                title={c}
                aria-label={`Colour ${c}`}
                onClick={() => pickBlockColor(c)}
              />
            ))}
            <label className="geo-cal-custom-color" title="Custom colour">
              <input
                type="color"
                value={selectedBlock?.color ?? blockColor}
                onChange={(e) => pickBlockColor(e.target.value)}
                aria-label="Custom block colour"
              />
              <span>{selectedBlock?.color ?? blockColor}</span>
            </label>
          </div>

          {selectedBlock && (
            <label className="geo-cal-block-name">
              Edit block name:
              <input
                type="text"
                value={selectedBlock.name}
                onChange={(e) => updateBlock(selectedBlock.id, { name: e.target.value })}
                aria-label="Block name"
              />
              <span className="geo-cal-note">Drag its white vertex dots on the map to reshape.</span>
            </label>
          )}

          {blocks.length > 0 ? (
            <div className="geo-cal-blocklist" role="group" aria-label="Drawn blocks">
              {blocks.map((b) => (
                <span key={b.id} className={`geo-cal-blockchip${b.id === selectedBlockId ? ' active' : ''}`}>
                  <button
                    type="button"
                    className="geo-cal-blockchip-main"
                    onClick={() => setSelectedBlockId(b.id === selectedBlockId ? null : b.id)}
                    aria-pressed={b.id === selectedBlockId}
                  >
                    <i style={{ background: b.color }} aria-hidden="true" />
                    {b.name}
                  </button>
                  <button
                    type="button"
                    className="geo-cal-blockchip-del"
                    onClick={() => deleteBlock(b.id)}
                    aria-label={`Delete ${b.name}`}
                    title={`Delete ${b.name}`}
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="geo-cal-note">No blocks drawn yet. Press “Draw New Block”, then <strong>hold left-click and drag</strong> around any land parcel to draw it freehand (release to finish) — or click point-by-point and double-click. Wrong shape? <strong>Right-click</strong> removes the last point, and right-clicking a finished block deletes it. Pick its colour, then Save Alignment to publish it to the live website map.</p>
          )}

          {hiddenPlotIds.length > 0 && (
            <div className="geo-cal-hiddenrow">
              <span className="geo-cal-color-label">Hidden plots:</span>
              {hiddenPlotIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  className="geo-cal-blockchip-main geo-cal-hiddenchip"
                  onClick={() => restoreParcel(id)}
                  title={`Restore plot ${id}`}
                >
                  {id} <span aria-hidden="true">↩ restore</span>
                </button>
              ))}
              <button type="button" className="a-btn a-btn-sm" onClick={() => { setHiddenPlotIds([]); setStatus('All hidden plots restored. Press Save Alignment to publish.'); }}>
                Restore all
              </button>
            </div>
          )}
        </div>

        <div className="geo-cal-group">
          <strong>Corner coordinates [lng, lat]</strong>
          <div className="geo-cal-corners">
            {corners.map(([lng, lat], i) => (
              <div className="geo-cal-corner" key={CORNER_LABELS[i]}>
                <span>{CORNER_LABELS[i]}</span>
                <label>
                  Lng
                  <input
                    type="number"
                    step="0.000001"
                    value={fmtDeg(lng)}
                    onChange={(e) => updateCornerCoord(i, 0, Number(e.target.value))}
                    aria-label={`${CORNER_LABELS[i]} longitude`}
                  />
                </label>
                <label>
                  Lat
                  <input
                    type="number"
                    step="0.000001"
                    value={fmtDeg(lat)}
                    onChange={(e) => updateCornerCoord(i, 1, Number(e.target.value))}
                    aria-label={`${CORNER_LABELS[i]} latitude`}
                  />
                </label>
              </div>
            ))}
          </div>
        </div>

        <div className="geo-cal-actions">
          <button type="button" className="a-btn a-btn-sm" onClick={resetToAutoFit}>Reset to auto-fit</button>
          <button type="button" className="a-btn a-btn-sm" onClick={handleDownloadBaked}>
            <Download size={14} aria-hidden="true" /> Download baked GeoJSON
          </button>
          <button type="button" className="a-btn a-btn-primary a-btn-sm" onClick={handleSave} disabled={saving}>
            <Save size={14} aria-hidden="true" /> {saving ? 'Saving…' : 'Save Alignment'}
          </button>
        </div>
        {status && <p className="geo-cal-status" role="status">{status}</p>}
        <p className="geo-cal-note">
          Saving bakes the transformed [lng, lat] coordinates into the project GeoJSON in Netlify Blobs
          (via `/api/geo-calibrations`) and locally, so Employee and Customer views load the exact calibrated
          alignment automatically. Optionally set the `GEO_ADMIN_PIN` env var in Netlify to PIN-protect writes.
        </p>
      </div>
    </div>
  );
}
