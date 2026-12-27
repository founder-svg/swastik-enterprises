import type { Coordinates } from '../../lib/autoDetectArea';
import type { CadPreview } from '../../lib/clientProjects';
import { fmtDimsLabel } from '../../lib/areaUnits';
import {
  effectiveDimensions,
  type PlotDimensions as GeoPlotDimensions,
} from '../../lib/geoCalibration';
import {
  applyHomography,
  cornersToRing,
  homographyFromCorners,
  type GeoCorners,
} from '../../lib/geoCalibration';

export type PlotStatus = 'Available' | 'Hold' | 'Reserved' | 'Sold';
export type AreaUnit = 'sqft' | 'sqyd' | 'sqm' | 'acre' | 'hectare' | 'katha' | 'bigha';
export type ColorMode = 'status' | 'zones' | 'layout';
export type BackdropMode = 'satellite' | 'architectural';

export type ViewerPlot = {
  id: string;
  area: string;
  status: PlotStatus;
  zone: string;
  color: string;
};

export type SvgPlotData = {
  id: string;
  status: PlotStatus;
  center: [number, number];
  bbox: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
  points: [number, number][];
  cadDimensions?: {
    areaSqYd?: number;
    areaSqFt?: number;
    lengthM?: number;
    length2M?: number;
    breadthM?: number;
    breadth2M?: number;
    edgeMeters?: number[];
  };
};

export type SvgProjectPlotData = {
  projectName: string;
  viewBox: { x: number; y: number; w: number; h: number };
  plotCount: number;
  plots: SvgPlotData[];
};

export type PlotEdge = {
  from: Coordinates;
  to: Coordinates;
  mid: Coordinates;
  lengthMeters: number;
  textRotation: number;
};

export type NormalizedPlot = {
  featureId: number;
  id: string;
  status: PlotStatus;
  zone: string;
  orientation: string;
  ring: Coordinates[];
  center: Coordinates;
  bounds: [Coordinates, Coordinates]; // [[west, south], [east, north]]
  areaSqMeters: number;
  areaSqFt: number;
  areaSqYards: number;
  edges: PlotEdge[];
  dimensionsSummary: string;
};

export type AreaHistogramBin = {
  from: number;
  to: number;
  count: number;
  ratio: number;
};

export const STATUS_ORDER: PlotStatus[] = ['Available', 'Hold', 'Reserved', 'Sold'];

export const STATUS_COLORS: Record<PlotStatus, { fill: string; border: string; badgeBg: string; badgeText: string }> = {
  Available: { fill: '#1e88e5', border: '#64b5f6', badgeBg: '#12325b', badgeText: '#dbeafe' },
  Hold: { fill: '#f9a825', border: '#fdd835', badgeBg: '#573f00', badgeText: '#fde68a' },
  Reserved: { fill: '#9b7bd4', border: '#c4b5fd', badgeBg: '#35275a', badgeText: '#ede9fe' },
  Sold: { fill: '#e53935', border: '#ef9a9a', badgeBg: '#5c1512', badgeText: '#fecaca' },
};

export const ZONE_PALETTE: Record<string, string> = {
  'Garden edge': '#59b94c',
  'Main boulevard': '#d8a46c',
  'Corner plot': '#a88bd8',
  'East sector': '#7ec8a8',
  'Park facing': '#84cc6c',
  'Clubhouse side': '#70b5d6',
  'North Avenue': '#d8a46c',
  'Central Spine': '#7ec8a8',
  'South Enclave': '#a88bd8',
  'Perimeter Belt': '#70b5d6',
};

const SQFT_PER_SQM = 10.7639104167;
const SQYD_PER_SQM = 1.1959900463;
const SQFT_PER_ACRE = 43560;
const SQFT_PER_HECTARE = 107639.104167;
const SQFT_PER_KATHA = 720;
const SQFT_PER_BIGHA = 27225; // 20 katha (UP standard)
const METERS_PER_LAT = 110540;

const metersPerLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

export const cadImageCoordinates = (
  center: Coordinates,
  preview: CadPreview,
): [Coordinates, Coordinates, Coordinates, Coordinates] => {
  const lngMeters = metersPerLng(center[1]);
  const halfWidth = preview.widthMeters / 2;
  const halfHeight = preview.heightMeters / 2;
  const rad = ((preview.rotationDeg ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotateOffset = (mx: number, my: number): Coordinates => {
    const rx = mx * cos + my * sin;
    const ry = -mx * sin + my * cos;
    return [center[0] + rx / lngMeters, center[1] + ry / METERS_PER_LAT];
  };

  return [
    rotateOffset(-halfWidth, halfHeight),  // Top-Left
    rotateOffset(halfWidth, halfHeight),   // Top-Right
    rotateOffset(halfWidth, -halfHeight),  // Bottom-Right
    rotateOffset(-halfWidth, -halfHeight), // Bottom-Left
  ];
};

export const svgToGeo = (
  svgX: number,
  svgY: number,
  viewBox: { x: number; y: number; w: number; h: number },
  corners: GeoCorners,
  invertY = true,
): Coordinates => {
  // Resolve drawing point to normalized (u, v) in the unit square, then apply
  // the true projective homography onto the WGS84 corner quad. Unlike the old
  // bilinear lng/lat interpolation this stays exact for any pinned quad
  // (parallelogram or warped), at every zoom/pitch/bearing.
  const u = (svgX - viewBox.x) / viewBox.w;
  const rawY = invertY ? -svgY : svgY;
  const v = (rawY - viewBox.y) / viewBox.h;
  const h = homographyFromCorners(corners);
  if (h) return applyHomography(h, u, v);
  const [tl, tr, br, bl] = corners;
  const topLng = tl[0] + u * (tr[0] - tl[0]);
  const topLat = tl[1] + u * (tr[1] - tl[1]);
  const botLng = bl[0] + u * (br[0] - bl[0]);
  const botLat = bl[1] + u * (br[1] - bl[1]);
  return [
    topLng + v * (botLng - topLng),
    topLat + v * (botLat - topLat),
  ];
};

/**
 * Visual label anchor for a parcel: the area centroid when it falls inside
 * the polygon, otherwise the inside point farthest from the edges (pole of
 * inaccessibility approximation on a coarse grid) so the RF-/RI- label always
 * sits on the parcel itself.
 */
const pointInRing = (pt: Coordinates, ring: Coordinates[]): boolean => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects = yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
};

const minDistanceToRingMeters = (pt: Coordinates, ring: Coordinates[]): number => {
  let min = Infinity;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const mx = (ring[i][0] + ring[i + 1][0]) / 2;
    const my = (ring[i][1] + ring[i + 1][1]) / 2;
    min = Math.min(min, distanceMetersBetween(pt, [mx, my]));
  }
  return min;
};

export const visualLabelPoint = (ring: Coordinates[], centroid: Coordinates, bounds: [Coordinates, Coordinates]): Coordinates => {
  if (pointInRing(centroid, ring)) return centroid;
  const [[west, south], [east, north]] = bounds;
  let best: Coordinates | null = null;
  let bestScore = -1;
  const steps = 7;
  for (let i = 0; i <= steps; i += 1) {
    for (let j = 0; j <= steps; j += 1) {
      const candidate: Coordinates = [west + ((east - west) * i) / steps, south + ((north - south) * j) / steps];
      if (!pointInRing(candidate, ring)) continue;
      const score = minDistanceToRingMeters(candidate, ring);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
  }
  return best ?? centroid;
};

export const distanceMetersBetween = (a: Coordinates, b: Coordinates): number => {
  const midLat = (a[1] + b[1]) / 2;
  const dx = (b[0] - a[0]) * metersPerLng(midLat);
  const dy = (b[1] - a[1]) * METERS_PER_LAT;
  return Math.hypot(dx, dy);
};

const polygonMetrics = (ring: Coordinates[]): { areaSqMeters: number; center: Coordinates } => {
  if (ring.length < 4) {
    return { areaSqMeters: 0, center: ring[0] ?? [0, 0] };
  }
  const refLat = ring[0][1];
  const refLng = ring[0][0];
  const mLng = metersPerLng(refLat);

  const pts = ring.slice(0, -1).map(([lng, lat]) => [
    (lng - refLng) * mLng,
    (lat - refLat) * METERS_PER_LAT,
  ]);

  let signedArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const cross = x0 * y1 - x1 * y0;
    signedArea += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }

  const area = Math.abs(signedArea) / 2;
  if (area < 1e-6) {
    const avgLng = pts.reduce((sum, p) => sum + p[0], 0) / pts.length / mLng + refLng;
    const avgLat = pts.reduce((sum, p) => sum + p[1], 0) / pts.length / METERS_PER_LAT + refLat;
    return { areaSqMeters: 0, center: [avgLng, avgLat] };
  }

  const factor = 1 / (3 * signedArea);
  return {
    areaSqMeters: area,
    center: [refLng + (cx * factor) / mLng, refLat + (cy * factor) / METERS_PER_LAT],
  };
};

const simplifyEdges = (ring: Coordinates[]): PlotEdge[] => {
  const open = ring.slice(0, -1);
  if (open.length < 3) return [];

  // Deduplicate near-identical consecutive points (< 0.15m)
  const clean: Coordinates[] = [];
  for (const pt of open) {
    const prev = clean[clean.length - 1];
    if (!prev || distanceMetersBetween(prev, pt) >= 0.15) {
      clean.push(pt);
    }
  }
  if (clean.length < 3) return [];

  // Merge collinear edges (angle delta < 9 degrees) so CAD dimensions aren't fragmented
  const corners: Coordinates[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const prev = clean[(i - 1 + clean.length) % clean.length];
    const curr = clean[i];
    const next = clean[(i + 1) % clean.length];
    const v1x = (curr[0] - prev[0]) * metersPerLng(curr[1]);
    const v1y = (curr[1] - prev[1]) * METERS_PER_LAT;
    const v2x = (next[0] - curr[0]) * metersPerLng(curr[1]);
    const v2y = (next[1] - curr[1]) * METERS_PER_LAT;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    if (len1 > 0 && len2 > 0) {
      const cosAngle = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (len1 * len2)));
      if (Math.acos(cosAngle) > (9 * Math.PI) / 180) {
        corners.push(curr);
      }
    }
  }

  const vertices = corners.length >= 3 ? corners : clean;
  const edges: PlotEdge[] = [];
  for (let i = 0; i < vertices.length; i += 1) {
    const from = vertices[i];
    const to = vertices[(i + 1) % vertices.length];
    const lengthMeters = distanceMetersBetween(from, to);
    if (lengthMeters < 2.0) continue;
    const mid: Coordinates = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const dx = (to[0] - from[0]) * metersPerLng(mid[1]);
    const dy = (to[1] - from[1]) * METERS_PER_LAT;
    // Screen rotation in degrees clockwise from East; keep inside [-90, 90] so labels stay upright
    let deg = (-Math.atan2(dy, dx) * 180) / Math.PI;
    while (deg > 90) deg -= 180;
    while (deg < -90) deg += 180;
    edges.push({ from, to, mid, lengthMeters, textRotation: deg });
  }

  if (edges.length > 4) {
    return [...edges].sort((a, b) => b.lengthMeters - a.lengthMeters).slice(0, 4);
  }
  return edges;
};

const inferOrientation = (edges: PlotEdge[], ring: Coordinates[], center: Coordinates): string => {
  if (edges.length === 0) return 'N/A';
  // Use the longest edge normal pointing outward from centroid as primary frontage orientation
  const longest = edges.reduce((best, edge) => (edge.lengthMeters > best.lengthMeters ? edge : best), edges[0]);
  const dx = (longest.mid[0] - center[0]) * metersPerLng(center[1]);
  const dy = (longest.mid[1] - center[1]) * METERS_PER_LAT;
  if (Math.hypot(dx, dy) < 0.1 && ring.length > 0) return 'North-East';
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI; // 0 = East, 90 = North
  if (angle >= -22.5 && angle < 22.5) return 'East';
  if (angle >= 22.5 && angle < 67.5) return 'North-East';
  if (angle >= 67.5 && angle < 112.5) return 'North';
  if (angle >= 112.5 && angle < 157.5) return 'North-West';
  if (angle >= 157.5 || angle < -157.5) return 'West';
  if (angle >= -157.5 && angle < -112.5) return 'South-West';
  if (angle >= -112.5 && angle < -67.5) return 'South';
  return 'South-East';
};

const computeBounds = (ring: Coordinates[]): [Coordinates, Coordinates] => {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const [lng, lat] of ring) {
    if (lng < west) west = lng;
    if (lng > east) east = lng;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }
  return [
    [west, south],
    [east, north],
  ];
};

const parseSqFtLabel = (label: string): number | null => {
  const match = label.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
};

const summarizeDimensions = (edges: PlotEdge[]): string => {
  if (edges.length === 0) return 'Irregular parcel';
  const sorted = [...edges].sort((a, b) => b.lengthMeters - a.lengthMeters);
  if (sorted.length === 1) return `${sorted[0].lengthMeters.toFixed(1)} m edge`;
  const primary = sorted[0].lengthMeters;
  const secondary = sorted.find((e) => Math.abs(e.lengthMeters - primary) > 0.3)?.lengthMeters ?? sorted[1].lengthMeters;
  return `${secondary.toFixed(1)} × ${primary.toFixed(1)} m`;
};

const summarizeDimensionsFromEdges = (edges: PlotEdge[]): { lengthM: number; widthM: number } => {
  const valid = edges.map((e) => e.lengthMeters).filter((n) => Number.isFinite(n) && n > 1);
  const sorted = [...valid].sort((a, b) => b - a);
  return {
    lengthM: sorted[0] ?? 0,
    widthM: sorted.find((n) => Math.abs(n - (sorted[0] ?? 0)) > 0.3) ?? sorted[1] ?? 0,
  };
};

const deriveZoneFromPosition = (plot: SvgPlotData, viewBox: { x: number; y: number; w: number; h: number }): string => {
  const relY = (-plot.center[1] - viewBox.y) / Math.max(viewBox.h, 1);
  const relX = (plot.center[0] - viewBox.x) / Math.max(viewBox.w, 1);
  if (relX < 0.16 || relX > 0.84) return 'Perimeter Belt';
  if (relY < 0.33) return 'North Avenue';
  if (relY < 0.66) return 'Central Spine';
  return 'South Enclave';
};

export const buildNormalizedPlots = (
  plots: ViewerPlot[],
  center: Coordinates,
  svgPlotData?: SvgProjectPlotData,
  cadPreview?: CadPreview,
  geoCorners?: GeoCorners,
): NormalizedPlot[] => {
  if (svgPlotData) {
    const effectivePreview: CadPreview = cadPreview ?? {
      asset: '',
      widthMeters: Math.max(svgPlotData.viewBox.w, 60),
      heightMeters: Math.max(svgPlotData.viewBox.h, 60),
    };
    // Geo-referenced anchoring: saved Super Admin calibration corners win;
    // otherwise fall back to the auto-fitted CAD rectangle around the centre.
    const corners: GeoCorners = geoCorners ?? cadImageCoordinates(center, effectivePreview);
    const homography = homographyFromCorners(corners);
    const { viewBox } = svgPlotData;
    const sampleY = svgPlotData.plots[0]?.points[0]?.[1];
    const invertY =
      sampleY !== undefined
        ? !(sampleY >= viewBox.y - 1 && sampleY <= viewBox.y + viewBox.h + 1) &&
          -sampleY >= viewBox.y - 1 &&
          -sampleY <= viewBox.y + viewBox.h + 1
        : true;
    const toGeo = (svgX: number, svgY: number): Coordinates => {
      const u = (svgX - viewBox.x) / viewBox.w;
      const rawY = invertY ? -svgY : svgY;
      const v = (rawY - viewBox.y) / viewBox.h;
      if (homography) return applyHomography(homography, u, v);
      return svgToGeo(svgX, svgY, viewBox, corners, invertY);
    };
    const normalized: NormalizedPlot[] = [];
    svgPlotData.plots.forEach((plot) => {
      if (plot.points.length < 3) return;
      const ring = plot.points.map(([x, y]) => toGeo(x, y));
      ring.push(ring[0]);
      const { areaSqMeters, center: centroid } = polygonMetrics(ring);
      if (areaSqMeters < 0.25) return; // filter degenerate zero-area CAD artifacts
      const rawEdges = simplifyEdges(ring);
      const cad = plot.cadDimensions;
      const edges =
        cad?.edgeMeters && cad.edgeMeters.length === rawEdges.length
          ? rawEdges.map((edge, idx) => ({ ...edge, lengthMeters: cad.edgeMeters![idx] }))
          : rawEdges;
      const exactAreaSqYards = cad?.areaSqYd && cad.areaSqYd > 0 ? cad.areaSqYd : areaSqMeters * SQYD_PER_SQM;
      const exactAreaSqFt =
        cad?.areaSqFt && cad.areaSqFt > 0
          ? cad.areaSqFt
          : cad?.areaSqYd && cad.areaSqYd > 0
            ? cad.areaSqYd * 9
            : areaSqMeters * SQFT_PER_SQM;
      const exactAreaSqMeters = cad?.areaSqYd || cad?.areaSqFt ? exactAreaSqFt / SQFT_PER_SQM : areaSqMeters;
      const summary =
        cad?.lengthM && cad?.breadthM
          ? `${cad.breadthM.toFixed(1)} × ${cad.lengthM.toFixed(1)} m`
          : summarizeDimensions(edges);
      normalized.push({
        featureId: normalized.length + 1,
        id: plot.id,
        status: plot.status,
        zone: deriveZoneFromPosition(plot, viewBox),
        orientation: inferOrientation(edges, ring, centroid),
        ring,
        center: centroid,
        bounds: computeBounds(ring),
        areaSqMeters: exactAreaSqMeters,
        areaSqFt: exactAreaSqFt,
        areaSqYards: exactAreaSqYards,
        edges,
        dimensionsSummary: summary,
      });
    });
    return normalized;
  }

  return plots.map((plot, index) => {
    const parsedSqFt = parseSqFtLabel(plot.area);
    const targetAreaSqM = parsedSqFt ? parsedSqFt / SQFT_PER_SQM : 120;
    const widthM = Math.sqrt(targetAreaSqM * 0.82);
    const heightM = targetAreaSqM / widthM;
    const col = index % 3;
    const row = Math.floor(index / 3);
    const originX = (col - 1) * 20;
    const originY = (row - 0.5) * 24;
    const mLng = metersPerLng(center[1]);
    const toCoord = (mx: number, my: number): Coordinates => [
      center[0] + mx / mLng,
      center[1] + my / METERS_PER_LAT,
    ];
    const ring: Coordinates[] = [
      toCoord(originX, originY),
      toCoord(originX + widthM, originY + 0.6),
      toCoord(originX + widthM - 0.4, originY + heightM),
      toCoord(originX - 0.5, originY + heightM - 0.5),
      toCoord(originX, originY),
    ];
    const { areaSqMeters: geoArea, center: centroid } = polygonMetrics(ring);
    const areaSqMeters = parsedSqFt ? parsedSqFt / SQFT_PER_SQM : geoArea;
    const edges = simplifyEdges(ring);
    return {
      featureId: index + 1,
      id: plot.id,
      status: plot.status,
      zone: plot.zone,
      orientation: inferOrientation(edges, ring, centroid),
      ring,
      center: centroid,
      bounds: computeBounds(ring),
      areaSqMeters,
      areaSqFt: parsedSqFt ?? areaSqMeters * SQFT_PER_SQM,
      areaSqYards: areaSqMeters * SQYD_PER_SQM,
      edges,
      dimensionsSummary: summarizeDimensions(edges),
    };
  });
};

export const plotCentroidsFeatureCollection = (
  plots: NormalizedPlot[],
  labelOverrides: Record<string, string> = {},
  dimensionOverrides: Record<string, GeoPlotDimensions> = {},
  areaUnit: AreaUnit = 'sqft',
) => ({
  type: 'FeatureCollection' as const,
  features: plots.map((plot) => {
    const derived = summarizeDimensionsFromEdges(plot.edges);
    const eff = effectiveDimensions(dimensionOverrides[plot.id], {
      lengthM: derived.lengthM,
      widthM: derived.widthM,
      areaSqFt: plot.areaSqFt,
    });
    const dimsLabel = fmtDimsLabel(eff.lengthM, eff.breadthM, eff.areaSqFt, areaUnit);
    const labelText = labelOverrides[plot.id] ?? plot.id;
    return {
      type: 'Feature' as const,
      id: plot.featureId,
      properties: {
        featureId: plot.featureId,
        id: plot.id,
        label: labelText,
        dimsLabel,
        labelWithDims: dimsLabel ? `${labelText}\n${dimsLabel}` : labelText,
        status: plot.status,
        zone: plot.zone,
      },
      geometry: {
        type: 'Point' as const,
        coordinates: visualLabelPoint(plot.ring, plot.center, plot.bounds),
      },
    };
  }),
});

export const plotsToFeatureCollection = (
  plots: NormalizedPlot[],
  areaUnit: AreaUnit,
  labelOverrides: Record<string, string> = {},
) => ({
  type: 'FeatureCollection' as const,
  features: plots.map((plot) => ({
    type: 'Feature' as const,
    id: plot.featureId,
    properties: {
      featureId: plot.featureId,
      id: plot.id,
      label: labelOverrides[plot.id] ?? plot.id,
      status: plot.status,
      zone: plot.zone,
      areaLabel: formatArea(plot, areaUnit),
    },
    geometry: {
      type: 'Polygon' as const,
      coordinates: [plot.ring],
    },
  })),
});

export const siteBoundaryFeature = (corners: GeoCorners) => ({
  type: 'Feature' as const,
  properties: { kind: 'site-boundary' },
  geometry: {
    type: 'Polygon' as const,
    coordinates: [cornersToRing(corners)],
  },
});

/**
 * Baked, geo-referenced GeoJSON for a whole project: site boundary polygon +
 * every parcel as a WGS84 Polygon feature. This is what "Save Alignment"
 * persists to Supabase (`geo_calibrations.geojson`) and offers as a download.
 */
export const buildProjectGeoJson = (projectName: string, plots: NormalizedPlot[], corners: GeoCorners) => ({
  type: 'FeatureCollection' as const,
  name: projectName,
  crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } },
  features: [
    {
      ...siteBoundaryFeature(corners),
      properties: { kind: 'site-boundary', name: `${projectName} — site boundary` },
    },
    ...plots.map((plot) => ({
      type: 'Feature' as const,
      properties: {
        kind: 'parcel',
        id: plot.id,
        status: plot.status,
        zone: plot.zone,
        areaSqFt: Math.round(plot.areaSqFt),
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [plot.ring],
      },
    })),
  ],
});

export const buildSelectedCadOverlay = (plot: NormalizedPlot | null) => {
  if (!plot) {
    return {
      lines: { type: 'FeatureCollection' as const, features: [] },
      labels: { type: 'FeatureCollection' as const, features: [] },
    };
  }

  const lineFeatures: Array<{
    type: 'Feature';
    properties: { kind: 'outline' | 'tick' };
    geometry: { type: 'LineString'; coordinates: Coordinates[] };
  }> = [
    {
      type: 'Feature',
      properties: { kind: 'outline' },
      geometry: { type: 'LineString', coordinates: plot.ring },
    },
  ];

  // Add subtle survey '+' corner ticks at up to 12 vertices
  const step = Math.max(1, Math.floor((plot.ring.length - 1) / 12));
  for (let i = 0; i < plot.ring.length - 1; i += step) {
    const [lng, lat] = plot.ring[i];
    const dLng = 0.75 / metersPerLng(lat);
    const dLat = 0.75 / METERS_PER_LAT;
    lineFeatures.push(
      {
        type: 'Feature',
        properties: { kind: 'tick' },
        geometry: {
          type: 'LineString',
          coordinates: [
            [lng - dLng, lat],
            [lng + dLng, lat],
          ],
        },
      },
      {
        type: 'Feature',
        properties: { kind: 'tick' },
        geometry: {
          type: 'LineString',
          coordinates: [
            [lng, lat - dLat],
            [lng, lat + dLat],
          ],
        },
      },
    );
  }

  const labelFeatures = plot.edges.map((edge, idx) => {
    // Offset edge dimension label slightly outward from polygon centroid
    const vx = (edge.mid[0] - plot.center[0]) * metersPerLng(edge.mid[1]);
    const vy = (edge.mid[1] - plot.center[1]) * METERS_PER_LAT;
    const len = Math.hypot(vx, vy) || 1;
    const offsetMeters = 1.1;
    const labelCoord: Coordinates = [
      edge.mid[0] + ((vx / len) * offsetMeters) / metersPerLng(edge.mid[1]),
      edge.mid[1] + ((vy / len) * offsetMeters) / METERS_PER_LAT,
    ];
    return {
      type: 'Feature' as const,
      id: idx + 1,
      properties: {
        label: `${Number(edge.lengthMeters.toFixed(2))} m`,
        rotation: edge.textRotation,
      },
      geometry: {
        type: 'Point' as const,
        coordinates: labelCoord,
      },
    };
  });

  return {
    lines: { type: 'FeatureCollection' as const, features: lineFeatures },
    labels: { type: 'FeatureCollection' as const, features: labelFeatures },
  };
};

export const buildMeasureGeoJson = (points: Coordinates[]) => {
  const lineFeatures =
    points.length >= 2
      ? [
          {
            type: 'Feature' as const,
            properties: {},
            geometry: { type: 'LineString' as const, coordinates: points },
          },
        ]
      : [];

  const pointFeatures = points.map((coord, idx) => ({
    type: 'Feature' as const,
    properties: { index: String(idx + 1) },
    geometry: { type: 'Point' as const, coordinates: coord },
  }));

  const segmentLabelFeatures = [];
  let totalMeters = 0;
  for (let i = 1; i < points.length; i += 1) {
    const d = distanceMetersBetween(points[i - 1], points[i]);
    totalMeters += d;
    const mid: Coordinates = [(points[i - 1][0] + points[i][0]) / 2, (points[i - 1][1] + points[i][1]) / 2];
    const label = d >= 1000 ? `${(d / 1000).toFixed(2)} km` : `${Math.round(d)} m · ${Math.round(d * 3.28084)} ft`;
    segmentLabelFeatures.push({
      type: 'Feature' as const,
      properties: { label },
      geometry: { type: 'Point' as const, coordinates: mid },
    });
  }

  return {
    lines: { type: 'FeatureCollection' as const, features: lineFeatures },
    points: { type: 'FeatureCollection' as const, features: pointFeatures },
    labels: { type: 'FeatureCollection' as const, features: segmentLabelFeatures },
    totalMeters: Math.round(totalMeters),
  };
};

export const areaInUnit = (plot: NormalizedPlot, unit: AreaUnit): number => {
  if (unit === 'sqft') return plot.areaSqFt;
  if (unit === 'sqyd') return plot.areaSqFt / 9;
  if (unit === 'sqm') return plot.areaSqMeters;
  if (unit === 'acre') return plot.areaSqFt / SQFT_PER_ACRE;
  if (unit === 'hectare') return plot.areaSqFt / SQFT_PER_HECTARE;
  if (unit === 'katha') return plot.areaSqFt / SQFT_PER_KATHA;
  return plot.areaSqFt / SQFT_PER_BIGHA;
};

export const unitSuffix = (unit: AreaUnit): string => {
  if (unit === 'sqft') return 'sq ft';
  if (unit === 'sqyd') return 'sq yd';
  if (unit === 'sqm') return 'm²';
  if (unit === 'acre') return 'acre';
  if (unit === 'hectare') return 'ha';
  if (unit === 'katha') return 'katha';
  return 'bigha';
};

export const formatArea = (plot: NormalizedPlot, unit: AreaUnit): string => {
  const val = areaInUnit(plot, unit);
  const formatted =
    val >= 100
      ? Math.round(val).toLocaleString('en-IN')
      : val >= 10
        ? val.toFixed(1)
        : val.toFixed(2).replace(/0$/, '');
  return `${formatted} ${unitSuffix(unit)}`;
};

export const formatNumericArea = (value: number, unit: AreaUnit): string => {
  const formatted =
    value >= 100
      ? Math.round(value).toLocaleString('en-IN')
      : value >= 10
        ? value.toFixed(1)
        : value.toFixed(2).replace(/0$/, '');
  return `${formatted} ${unitSuffix(unit)}`;
};

export const computeAreaHistogram = (
  plots: NormalizedPlot[],
  unit: AreaUnit,
  binCount = 24,
): { min: number; max: number; bins: AreaHistogramBin[] } => {
  if (plots.length === 0) {
    return { min: 0, max: 0, bins: [] };
  }
  const values = plots.map((p) => areaInUnit(p, unit));
  const min = Math.floor(Math.min(...values));
  const max = Math.ceil(Math.max(...values));
  const span = Math.max(max - min, 1);
  const step = span / binCount;
  const counts = new Array<number>(binCount).fill(0);

  for (const val of values) {
    const idx = Math.min(binCount - 1, Math.max(0, Math.floor((val - min) / step)));
    counts[idx] += 1;
  }
  const maxCount = Math.max(...counts, 1);
  const bins: AreaHistogramBin[] = counts.map((count, idx) => ({
    from: min + idx * step,
    to: min + (idx + 1) * step,
    count,
    ratio: count / maxCount,
  }));

  return { min, max, bins };
};

/**
 * Parse <rect> road & amenity boxes from a CAD SVG string and project them
 * onto WGS84 via the exact same 3x3 projective homography used for parcels.
 * Used in calibration mode so road fills are transparent with sharp 1.5px outlines.
 */
export const cadSvgOutlinesToGeoJson = (svgText: string, corners: GeoCorners) => {
  const homography = homographyFromCorners(corners);
  if (!homography || !svgText) {
    return { type: 'FeatureCollection' as const, features: [] };
  }
  const vbMatch = svgText.match(/viewBox=["']([^"']+)["']/i);
  const vbParts = vbMatch ? vbMatch[1].trim().split(/[\s,]+/).map(Number) : [0, 0, 100, 100];
  const [vx, vy, vw, vh] = vbParts.length === 4 && vbParts.every(Number.isFinite) ? vbParts : [0, 0, 100, 100];
  const project = (px: number, py: number): Coordinates =>
    applyHomography(homography, (px - vx) / (vw || 1), (py - vy) / (vh || 1));

  const features: Array<{
    type: 'Feature';
    properties: { kind: string };
    geometry: { type: 'LineString'; coordinates: Coordinates[] };
  }> = [];

  const rectRe = /<rect\b([^>]*)\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = rectRe.exec(svgText)) !== null) {
    const attrs = match[1];
    const numAttr = (name: string): number | null => {
      const m = attrs.match(new RegExp(`\\b${name}=["']([^"']+)["']`, 'i'));
      return m && Number.isFinite(Number(m[1])) ? Number(m[1]) : null;
    };
    const x = numAttr('x') ?? 0;
    const y = numAttr('y') ?? 0;
    const width = numAttr('width');
    const height = numAttr('height');
    if (width === null || height === null || width <= 0 || height <= 0) continue;
    // Skip outer full-frame background rect (covered by site-boundary dashed line)
    if (width >= vw - 0.5 && height >= vh - 0.5) continue;

    const isRoad = /fill=["']#334155["']/i.test(attrs);
    const tl = project(x, y);
    const tr = project(x + width, y);
    const br = project(x + width, y + height);
    const bl = project(x, y + height);
    features.push({
      type: 'Feature',
      properties: { kind: isRoad ? 'road' : 'amenity' },
      geometry: { type: 'LineString', coordinates: [tl, tr, br, bl, tl] },
    });
  }

  return { type: 'FeatureCollection' as const, features };
};

