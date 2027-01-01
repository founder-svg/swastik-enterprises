// Geo-referenced calibration for CAD layouts.
//
// Every project layout (site boundary, roads drawn in the CAD raster, and
// every parcel) is anchored to the ground through four true WGS84 corner
// coordinates [lng, lat]: Top-Left, Top-Right, Bottom-Right, Bottom-Left of
// the site boundary in drawing space. Parcel vertices are mapped from SVG /
// CAD drawing units onto the Earth's surface with a projective homography
// (unit square -> corner quad), so the polygons are native MapLibre GeoJSON
// layers that stay locked to the terrain at any pan / zoom / pitch / bearing.
//
// Calibration is persisted per project (localStorage first, Supabase when
// configured) so the Super Admin "Geo-Align" panel in Map Studio can pin the
// four corners onto the real compound corners on satellite imagery and every
// Employee / Customer view then loads the exact calibrated coordinates.

import type { Coordinates } from './autoDetectArea';
import { supabaseClient } from './supabaseClient';
import { apiUrl } from './apiBase';

export type GeoCorners = [Coordinates, Coordinates, Coordinates, Coordinates]; // TL, TR, BR, BL

export type GeoCalibration = {
  corners: GeoCorners;
  updatedAt: string;
  /** Admin-drawn coloured blocks ([lng, lat] polygons) rendered on the live website viewer. */
  blocks?: DrawnBlock[];
  /** CAD parcel ids hidden by the Super Admin (excluded from admin map, baked GeoJSON and the live viewer). */
  hiddenPlotIds?: string[];
  /** Custom display labels for parcels, keyed by the original plot id/name (e.g. {"RF-071":"RF-071A"}). */
  labelOverrides?: Record<string, string>;
  /** Edited land dimensions per parcel, keyed by original plot id/name. Values are canonical: metres + sq ft. */
  dimensionOverrides?: Record<string, PlotDimensions>;
};

/** A single custom measurement row (e.g. corner length, curve length). */
export type PlotMeasurementEntry = {
  id: string;
  label: string;
  value: number;
  unit: string;
};

/** Admin-edited plot dimensions (length/breadth in metres, area in sq ft canonical). */
export type PlotDimensions = {
  lengthM: number;
  length2M?: number;
  breadthM: number;
  breadth2M?: number;
  areaSqFt: number;
  /** Optional extra measurement rows (corner lengths, curve lengths, etc.). */
  extraMeasurements?: PlotMeasurementEntry[];
};

/** Format a compact span summary supporting up to 2 lengths and 2 widths (in metres). */
export const formatPlotSpanSummary = (dims: {
  lengthM?: number;
  length2M?: number;
  breadthM?: number;
  breadth2M?: number;
}): string => {
  const l1 = dims.lengthM && dims.lengthM > 0 ? dims.lengthM : 0;
  const l2 = dims.length2M && dims.length2M > 0 ? dims.length2M : 0;
  const b1 = dims.breadthM && dims.breadthM > 0 ? dims.breadthM : 0;
  const b2 = dims.breadth2M && dims.breadth2M > 0 ? dims.breadth2M : 0;
  const lStr = l1 && l2 ? `${l1.toFixed(1)}/${l2.toFixed(1)}` : l1 ? l1.toFixed(1) : l2 ? l2.toFixed(1) : '';
  const bStr = b1 && b2 ? `${b1.toFixed(1)}/${b2.toFixed(1)}` : b1 ? b1.toFixed(1) : b2 ? b2.toFixed(1) : '';
  if (bStr && lStr) return `${bStr} × ${lStr} m`;
  if (lStr) return `${lStr} m`;
  if (bStr) return `${bStr} m`;
  return '';
};

/** Resolve effective dimensions for a plot: admin override → derived edge summary. */
export const effectiveDimensions = (
  override: PlotDimensions | undefined,
  derived: { lengthM: number; widthM: number; areaSqFt: number },
): { lengthM: number; length2M?: number; breadthM: number; breadth2M?: number; areaSqFt: number } => ({
  lengthM: override?.lengthM && override.lengthM > 0 ? override.lengthM : derived.lengthM,
  ...(override?.length2M && override.length2M > 0 ? { length2M: override.length2M } : {}),
  breadthM: override?.breadthM && override.breadthM > 0 ? override.breadthM : derived.widthM,
  ...(override?.breadth2M && override.breadth2M > 0 ? { breadth2M: override.breadth2M } : {}),
  areaSqFt: override?.areaSqFt && override.areaSqFt > 0 ? override.areaSqFt : derived.areaSqFt,
});

/** A freeform block polygon drawn by the Super Admin on the satellite map. */
export type DrawnBlock = {
  id: string;
  name: string;
  color: string;
  polygon: Coordinates[]; // open ring of [lng, lat] points (not repeated-closed)
  createdAt: string;
  updatedAt: string;
};

export const isValidBlocks = (value: unknown): value is DrawnBlock[] =>
  Array.isArray(value) &&
  value.every(
    (b) =>
      b &&
      typeof b === 'object' &&
      typeof (b as DrawnBlock).id === 'string' &&
      typeof (b as DrawnBlock).name === 'string' &&
      typeof (b as DrawnBlock).color === 'string' &&
      Array.isArray((b as DrawnBlock).polygon) &&
      (b as DrawnBlock).polygon.length >= 3 &&
      (b as DrawnBlock).polygon.every(
        (pt) =>
          Array.isArray(pt) &&
          pt.length === 2 &&
          Number.isFinite(pt[0]) &&
          Number.isFinite(pt[1]) &&
          Math.abs(pt[0]) <= 180 &&
          Math.abs(pt[1]) <= 90,
      ),
  );

/**
 * When the baked-in project quads (clientProjects.ts geoCorners) were last
 * re-calibrated against satellite imagery. Browser-local saves older than
 * this are ignored in favour of the baked quads, so a stale experimental
 * calibration can never permanently override a newer baked alignment.
 */
export const GEO_CORNERS_BAKED_AT = '2027-01-02T01:55:00.000Z';

const STORAGE_KEY = 'swastik_geo_calibrations_v1';
const SYNC_CHANNEL = 'swastik_geo_calibration_sync';

const METERS_PER_LAT = 110540;
const metersPerLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

// ---------------------------------------------------------------------------
// Homography (projective warp): unit square -> corner quad in [lng, lat]
// ---------------------------------------------------------------------------

type Homography = number[]; // 3x3 row-major, h33 = 1

const solveLinearSystem = (a: number[][], b: number[]): number[] | null => {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) {
      if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    }
    if (Math.abs(m[pivot][col]) < 1e-12) return null;
    if (pivot !== col) [m[col], m[pivot]] = [m[pivot], m[col]];
    const div = m[col][col];
    for (let j = col; j <= n; j += 1) m[col][j] /= div;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = m[r][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j += 1) m[r][j] -= factor * m[col][j];
    }
  }
  return m.map((row) => row[n]);
};

/**
 * Projective transform that maps the unit square corners
 * (0,0) TL, (1,0) TR, (1,1) BR, (0,1) BL onto the given WGS84 corner quad.
 * Falls back to null for a degenerate quad.
 */
export const homographyFromCorners = (corners: GeoCorners): Homography | null => {
  const src: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const a: number[][] = [];
  const b: number[] = [];
  corners.forEach(([x, y], i) => {
    const [u, v] = src[i];
    a.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    a.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  });
  const h = solveLinearSystem(a, b);
  if (!h) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
};

export const applyHomography = (h: Homography, u: number, v: number): Coordinates => {
  const w = h[6] * u + h[7] * v + 1;
  return [(h[0] * u + h[1] * v + h[2]) / w, (h[3] * u + h[4] * v + h[5]) / w];
};

/** Map a drawing-space point (given viewBox + normalized u/v already resolved by caller) through the corner quad. */
export const unitToGeo = (corners: GeoCorners, u: number, v: number): Coordinates => {
  const h = homographyFromCorners(corners);
  if (h) return applyHomography(h, u, v);
  return [corners[0][0] + u * (corners[1][0] - corners[0][0]), corners[0][1] + v * (corners[3][1] - corners[0][1])];
};

// ---------------------------------------------------------------------------
// Corner transforms for fine-tuning (operate in a local meters plane)
// ---------------------------------------------------------------------------

const cornersCentroid = (corners: GeoCorners): Coordinates => [
  corners.reduce((s, c) => s + c[0], 0) / 4,
  corners.reduce((s, c) => s + c[1], 0) / 4,
];

const transformCornersMeters = (
  corners: GeoCorners,
  fn: (x: number, y: number) => [number, number],
): GeoCorners => {
  const [clng, clat] = cornersCentroid(corners);
  const mLng = metersPerLng(clat);
  return corners.map(([lng, lat]) => {
    const mx = (lng - clng) * mLng;
    const my = (lat - clat) * METERS_PER_LAT;
    const [nx, ny] = fn(mx, my);
    return [clng + nx / mLng, clat + ny / METERS_PER_LAT];
  }) as GeoCorners;
};

/** Translate every corner by Δlng / Δlat degrees (fine nudge: 1e-6° ≈ 0.11 m). */
export const translateCorners = (corners: GeoCorners, dLng: number, dLat: number): GeoCorners =>
  corners.map(([lng, lat]) => [lng + dLng, lat + dLat]) as GeoCorners;

/** Rotate the whole quad clockwise (screen convention) around its centroid. */
export const rotateCorners = (corners: GeoCorners, degreesClockwise: number): GeoCorners => {
  const rad = (degreesClockwise * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return transformCornersMeters(corners, (x, y) => [x * cos + y * sin, -x * sin + y * cos]);
};

/** Scale the quad around its centroid (scaleX east-west, scaleY north-south). */
export const scaleCorners = (corners: GeoCorners, scaleX: number, scaleY: number): GeoCorners =>
  transformCornersMeters(corners, (x, y) => [x * scaleX, y * scaleY]);

/** Shear the quad (helps non-orthorectified imagery), x' = x + skewX*y. */
export const skewCorners = (corners: GeoCorners, skewX: number): GeoCorners =>
  transformCornersMeters(corners, (x, y) => [x + skewX * y, y]);

// ---------------------------------------------------------------------------
// Site boundary geometry helpers
// ---------------------------------------------------------------------------

export const cornersToRing = (corners: GeoCorners): Coordinates[] => [...corners, corners[0]];

export const cornersBounds = (corners: GeoCorners): [Coordinates, Coordinates] => {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const [lng, lat] of corners) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return [
    [west, south],
    [east, north],
  ];
};

// ---------------------------------------------------------------------------
// Persistence: localStorage (sync, always available) + Supabase (optional)
// ---------------------------------------------------------------------------

type CalibrationRecord = Record<string, GeoCalibration>;

function loadAll(): CalibrationRecord {
  if (typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as CalibrationRecord;
  } catch {
    return {};
  }
}

function broadcastCalibrationChange(projectSlug: string) {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(SYNC_CHANNEL);
      channel.postMessage({ projectSlug });
      channel.close();
    }
  } catch {
    // BroadcastChannel is a progressive enhancement.
  }
}

export function loadGeoCalibration(projectSlug: string): GeoCalibration | undefined {
  return loadAll()[projectSlug];
}

export function saveGeoCalibrationLocal(
  projectSlug: string,
  corners: GeoCorners,
  blocks?: DrawnBlock[],
  hiddenPlotIds?: string[],
  labelOverrides?: Record<string, string>,
  dimensionOverrides?: Record<string, PlotDimensions>,
): GeoCalibration {
  const existing = loadAll()[projectSlug];
  const record: GeoCalibration = {
    corners,
    updatedAt: new Date().toISOString(),
    blocks: blocks ?? existing?.blocks ?? [],
    hiddenPlotIds: hiddenPlotIds ?? existing?.hiddenPlotIds ?? [],
    labelOverrides: labelOverrides ?? existing?.labelOverrides ?? {},
    dimensionOverrides: dimensionOverrides ?? existing?.dimensionOverrides ?? {},
  };
  const all = loadAll();
  all[projectSlug] = record;
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Storage can be full/blocked; the in-session calibration still applies.
  }
  broadcastCalibrationChange(projectSlug);
  return record;
}

/**
 * Saves locally (instant, sync), then to the cloud when available:
 *  1. Netlify Functions + Blobs (`/api/geo-calibrations/:slug`) — primary.
 *  2. Supabase `geo_calibrations` table — only if env vars are configured.
 * Never throws — returns a status describing where the alignment landed.
 */
export type GeoCalibrationSaveResult = {
  local: GeoCalibration;
  cloud: 'netlify' | 'supabase' | 'not-configured' | 'failed';
  error?: string;
};

const GEO_PIN_SESSION_KEY = 'swastik_geo_admin_pin';

async function netlifySaveCalibration(
  projectSlug: string,
  corners: GeoCorners,
  geojson: unknown,
  updatedAt: string,
  blocks?: DrawnBlock[],
  hiddenPlotIds?: string[],
  labelOverrides?: Record<string, string>,
  dimensionOverrides?: Record<string, PlotDimensions>,
): Promise<{ ok: boolean; status: number; error?: string }> {
  const attempt = async (pin: string | null) => {
    const res = await fetch(apiUrl(`/api/geo-calibrations/${encodeURIComponent(projectSlug)}`), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(pin ? { 'x-geo-admin-pin': pin } : {}),
      },
      body: JSON.stringify({ corners, geojson: geojson ?? null, updatedAt, blocks: blocks ?? [], hiddenPlotIds: hiddenPlotIds ?? [], labelOverrides: labelOverrides ?? {}, dimensionOverrides: dimensionOverrides ?? {} }),
    });
    return res;
  };
  try {
    let storedPin: string | null = null;
    try {
      storedPin = sessionStorage.getItem(GEO_PIN_SESSION_KEY);
    } catch {}
    let res = await attempt(storedPin);
    if (res.status === 401) {
      const pin =
        typeof window !== 'undefined'
          ? window.prompt('This site’s calibration storage is PIN-protected. Enter the Geo Admin PIN:')
          : null;
      if (pin) {
        try {
          sessionStorage.setItem(GEO_PIN_SESSION_KEY, pin);
        } catch {}
        res = await attempt(pin);
      }
    }
    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    if (!isJson) return { ok: false, status: res.status, error: 'Netlify calibration API not reachable from this environment.' };
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, status: res.status, error: body?.error || `HTTP ${res.status}` };
    }
    return { ok: true, status: res.status };
  } catch (e) {
    return { ok: false, status: 0, error: e instanceof Error ? e.message : String(e) };
  }
}

async function netlifyFetchCalibration(projectSlug: string): Promise<GeoCalibration | undefined> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? window.setTimeout(() => controller.abort(), 2500) : undefined;
  try {
    const res = await fetch(apiUrl(`/api/geo-calibrations/${encodeURIComponent(projectSlug)}`), {
      signal: controller?.signal,
    });
    if (!res.ok) return undefined;
    if (!(res.headers.get('content-type') || '').includes('application/json')) return undefined;
    const data = (await res.json()) as { corners?: GeoCorners; updatedAt?: string; blocks?: unknown; hiddenPlotIds?: unknown; labelOverrides?: unknown; dimensionOverrides?: unknown };
    if (!data?.corners) return undefined;
    const corners = data.corners as GeoCorners;
    if (!Array.isArray(corners) || corners.length !== 4) return undefined;
    return {
      corners,
      updatedAt: data.updatedAt || new Date().toISOString(),
      blocks: isValidBlocks(data.blocks) ? data.blocks : [],
      hiddenPlotIds: Array.isArray(data.hiddenPlotIds)
        ? (data.hiddenPlotIds.filter((x) => typeof x === 'string') as string[])
        : [],
      labelOverrides: isValidLabelOverrides(data.labelOverrides) ? data.labelOverrides : {},
      dimensionOverrides: isValidDimensionOverrides(data.dimensionOverrides) ? data.dimensionOverrides : {},
    };
  } catch {
    return undefined;
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

export async function saveGeoCalibration(
  projectSlug: string,
  corners: GeoCorners,
  bakedGeoJson?: unknown,
  blocks?: DrawnBlock[],
  hiddenPlotIds?: string[],
  labelOverrides?: Record<string, string>,
  dimensionOverrides?: Record<string, PlotDimensions>,
): Promise<GeoCalibrationSaveResult> {
  const local = saveGeoCalibrationLocal(projectSlug, corners, blocks, hiddenPlotIds, labelOverrides, dimensionOverrides);

  const netlify = await netlifySaveCalibration(projectSlug, corners, bakedGeoJson, local.updatedAt, local.blocks, local.hiddenPlotIds, local.labelOverrides, local.dimensionOverrides);
  if (netlify.ok) return { local, cloud: 'netlify' };

  if (!supabaseClient) {
    // 404/405/HTML responses mean the function isn't deployed in this environment (e.g. local dev).
    return { local, cloud: 'not-configured', error: netlify.error };
  }
  try {
    const { error } = await supabaseClient
      .from('geo_calibrations')
      .upsert(
        {
          project_slug: projectSlug,
          corners: corners as unknown,
          geojson: bakedGeoJson ?? null,
          updated_at: local.updatedAt,
        },
        { onConflict: 'project_slug' },
      );
    if (error) return { local, cloud: 'failed', error: error.message };
    return { local, cloud: 'supabase' };
  } catch (e) {
    return { local, cloud: 'failed', error: e instanceof Error ? e.message : String(e) };
  }
}

/** Fetch the cloud calibration (Netlify Blobs first, then Supabase) so server-saved alignments load everywhere. */
export async function fetchGeoCalibrationFromSupabase(projectSlug: string): Promise<GeoCalibration | undefined> {
  const netlify = await netlifyFetchCalibration(projectSlug);
  if (netlify) return netlify;
  if (!supabaseClient) return undefined;
  try {
    const { data, error } = await supabaseClient
      .from('geo_calibrations')
      .select('corners, updated_at')
      .eq('project_slug', projectSlug)
      .maybeSingle();
    if (error || !data?.corners) return undefined;
    const corners = data.corners as GeoCorners;
    if (!Array.isArray(corners) || corners.length !== 4) return undefined;
    return { corners, updatedAt: (data.updated_at as string) || new Date().toISOString() };
  } catch {
    return undefined;
  }
}

/**
 * Subscribe to calibration changes from other tabs / components.
 * Returns an unsubscribe function.
 */
export function subscribeToGeoCalibrationChanges(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);
  let channel: BroadcastChannel | undefined;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(SYNC_CHANNEL);
      channel.onmessage = () => onChange();
    } catch {
      channel = undefined;
    }
  }
  return () => {
    window.removeEventListener('storage', onStorage);
    channel?.close();
  };
}

export const isValidLabelOverrides = (value: unknown): value is Record<string, string> =>
  !!value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.values(value as Record<string, unknown>).every((v) => typeof v === 'string');

const isValidMeasurementEntries = (value: unknown): value is PlotMeasurementEntry[] =>
  Array.isArray(value) &&
  value.every(
    (m) =>
      !!m &&
      typeof m === 'object' &&
      typeof (m as PlotMeasurementEntry).id === 'string' &&
      typeof (m as PlotMeasurementEntry).label === 'string' &&
      Number.isFinite((m as PlotMeasurementEntry).value) &&
      typeof (m as PlotMeasurementEntry).unit === 'string',
  );

export const isValidDimensionOverrides = (value: unknown): value is Record<string, PlotDimensions> =>
  !!value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.values(value as Record<string, unknown>).every((v) => {
    if (!v || typeof v !== 'object') return false;
    const d = v as PlotDimensions;
    const baseOk =
      Number.isFinite(d.lengthM) &&
      Number.isFinite(d.breadthM) &&
      Number.isFinite(d.areaSqFt) &&
      d.lengthM >= 0 &&
      d.breadthM >= 0 &&
      d.areaSqFt >= 0 &&
      (d.length2M === undefined || (Number.isFinite(d.length2M) && d.length2M >= 0)) &&
      (d.breadth2M === undefined || (Number.isFinite(d.breadth2M) && d.breadth2M >= 0));
    if (!baseOk) return false;
    if (d.extraMeasurements === undefined) return true;
    return isValidMeasurementEntries(d.extraMeasurements);
  });

export const isValidCorners = (corners: unknown): corners is GeoCorners =>
  Array.isArray(corners) &&
  corners.length === 4 &&
  corners.every(
    (c) =>
      Array.isArray(c) &&
      c.length === 2 &&
      Number.isFinite(c[0]) &&
      Number.isFinite(c[1]) &&
      Math.abs(c[0]) <= 180 &&
      Math.abs(c[1]) <= 90,
  );
