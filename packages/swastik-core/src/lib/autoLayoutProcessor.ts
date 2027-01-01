import type { GeoCorners } from './geoCalibration';
import type { TenantPlot } from './tenantStore';
import { apiUrl } from './apiBase';

export interface AutoParsedLayout {
  plots: TenantPlot[];
  sourceLabel: string;
  note: string;
  unitLabel: string;
  widthMeters: number;
  heightMeters: number;
  totalSqYd: number;
  /** Present when GeoJSON already carries WGS84 coordinates. */
  autoGeoCorners?: GeoCorners;
  autoCenter?: [number, number];
  /** Rendered image data URL when uploading PNG/JPG/PDF for optional tracing. */
  previewImageUrl?: string;
  previewImageSize?: { w: number; h: number };
  /** True when the customer uploaded a raw binary .dwg awaiting conversion. */
  needsDwgConversion?: boolean;
  rawFileName: string;
}

const SQFT_PER_SQM = 10.7639104167;
const SQYD_PER_SQFT = 1 / 9;

const shoelace = (pts: Array<[number, number]>): number => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
};

/**
 * Automatically detect whether a CAD DXF drawing uses metres, feet, cm, or mm
 * based on the median closed polygon area (Indian residential/commercial plots
 * typically fall between 45 m² and 8,000 m²).
 */
export function detectDrawingUnitScale(medianAreaUnits: number): {
  unit: 'm' | 'ft' | 'cm' | 'mm';
  toMeters: number;
  label: string;
} {
  if (!Number.isFinite(medianAreaUnits) || medianAreaUnits <= 0) {
    return { unit: 'm', toMeters: 1, label: 'Metres (assumed)' };
  }
  if (medianAreaUnits > 20_000_000) {
    return { unit: 'mm', toMeters: 0.001, label: 'Millimetres (auto-detected)' };
  }
  if (medianAreaUnits > 150_000) {
    return { unit: 'cm', toMeters: 0.01, label: 'Centimetres (auto-detected)' };
  }
  if (medianAreaUnits > 450 && medianAreaUnits <= 150_000) {
    // Could be feet² (typical 1,000–3,000 sq ft) or very large commercial m²
    const asSqMFromFt = medianAreaUnits * (0.3048 * 0.3048);
    if (asSqMFromFt >= 40 && asSqMFromFt <= 12_000) {
      return { unit: 'ft', toMeters: 0.3048, label: 'Feet (auto-detected)' };
    }
  }
  return { unit: 'm', toMeters: 1, label: 'Metres (auto-detected)' };
}

const polyEdgeLengths = (pts: Array<[number, number]>, toMeters: number): number[] => {
  const out: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    out.push(Math.hypot(x2 - x1, y2 - y1) * toMeters);
  }
  return out;
};

const uniqueName = (desired: string, used: Set<string>, fallbackIndex: number): string => {
  let base = desired.trim() || `Plot-${fallbackIndex}`;
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let n = 2;
  while (used.has(`${base}-${n}`)) n += 1;
  const finalName = `${base}-${n}`;
  used.add(finalName);
  return finalName;
};

export async function parseDxfTextAuto(text: string, fileName: string): Promise<AutoParsedLayout> {
  const { DxfParser } = await import('dxf-parser');
  const dxf = new DxfParser().parseSync(text) as unknown as {
    entities?: Array<Record<string, unknown>>;
  };
  const entities = dxf?.entities ?? [];
  const polys: Array<{ pts: Array<[number, number]>; layer: string }> = [];
  const texts: Array<{ text: string; x: number; y: number }> = [];
  let roadCount = 0;

  for (const e of entities) {
    const type = String(e.type ?? '');
    const layer = String(e.layer ?? '');
    const vertsRaw = (e.vertices ?? e.points ?? []) as Array<{ x: number; y: number }>;
    const verts = vertsRaw
      .map((v) => [Number(v.x), Number(v.y)] as [number, number])
      .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));

    if ((type === 'LWPOLYLINE' || type === 'POLYLINE') && verts.length >= 3) {
      const first = verts[0];
      const last = verts[verts.length - 1];
      const sameEnds = Math.abs(first[0] - last[0]) < 1e-4 && Math.abs(first[1] - last[1]) < 1e-4;
      const closed = Boolean((e as { closed?: boolean }).closed) || sameEnds;
      const clean = sameEnds ? verts.slice(0, -1) : verts;
      if (closed && clean.length >= 3 && shoelace(clean) > 0.01) {
        polys.push({ pts: clean, layer });
      } else {
        roadCount += 1;
      }
    } else if (type === 'LINE') {
      roadCount += 1;
    } else if (type === 'TEXT' || type === 'MTEXT') {
      const rawText = String(e.text ?? e.insertText ?? '')
        .replace(/\\[A-Za-z0-9~]+;?/g, ' ')
        .replace(/[{}]/g, '')
        .trim();
      const pos = (e.position ?? e.insertionPoint ?? e.insert ?? {}) as { x?: number; y?: number };
      if (rawText && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
        texts.push({ text: rawText, x: Number(pos.x), y: Number(pos.y) });
      }
    }
  }

  if (polys.length === 0) {
    throw new Error(
      'No closed plot polylines were found in this DXF. Ensure plot boundaries are closed LWPOLYLINE shapes, or upload a PNG/JPG/PDF export instead.',
    );
  }

  // Drop giant outer site frame polygon if it wraps everything (> 45% of total bbox and much larger than median)
  const areas = polys.map((p) => shoelace(p.pts)).sort((a, b) => a - b);
  const medianRawArea = areas[Math.floor(areas.length / 2)];
  const filteredPolys =
    polys.length > 3 ? polys.filter((p) => shoelace(p.pts) <= medianRawArea * 28) : polys;
  const activePolys = filteredPolys.length > 0 ? filteredPolys : polys;

  const activeAreas = activePolys.map((p) => shoelace(p.pts)).sort((a, b) => a - b);
  const unitInfo = detectDrawingUnitScale(activeAreas[Math.floor(activeAreas.length / 2)]);
  const s = unitInfo.toMeters;

  const allX = activePolys.flatMap((p) => p.pts.map((pt) => pt[0]));
  const allY = activePolys.flatMap((p) => p.pts.map((pt) => pt[1]));
  const minX = Math.min(...allX);
  const maxX = Math.max(...allX);
  const minY = Math.min(...allY);
  const maxY = Math.max(...allY);
  const wUnits = Math.max(maxX - minX, 1e-9);
  const hUnits = Math.max(maxY - minY, 1e-9);
  const widthMeters = Math.max(wUnits * s, 20);
  const heightMeters = Math.max(hUnits * s, 20);
  const toUV = ([x, y]: [number, number]): [number, number] => [
    (x - minX) / wUnits,
    1 - (y - minY) / hUnits,
  ];

  const sorted = activePolys
    .map((p, idx) => {
      const uv = p.pts.map(toUV);
      const cxUV = uv.reduce((sum, pt) => sum + pt[0], 0) / uv.length;
      const cyUV = uv.reduce((sum, pt) => sum + pt[1], 0) / uv.length;
      const cx = p.pts.reduce((sum, pt) => sum + pt[0], 0) / p.pts.length;
      const cy = p.pts.reduce((sum, pt) => sum + pt[1], 0) / p.pts.length;
      let label = '';
      let bestDist = Infinity;
      for (const t of texts) {
        if (t.text.length > 20) continue;
        const dist = Math.hypot(t.x - cx, t.y - cy);
        if (dist < bestDist) {
          bestDist = dist;
          label = t.text;
        }
      }
      const threshold = Math.max(wUnits, hUnits) * 0.08;
      const sqm = shoelace(p.pts) * s * s;
      const areaSqFt = Math.round(sqm * SQFT_PER_SQM);
      const edges = polyEdgeLengths(p.pts, s);
      const sortedEdges = [...edges].sort((a, b) => a - b);
      const breadthM = sortedEdges[0] ? +sortedEdges[0].toFixed(2) : 0;
      const lengthM = sortedEdges[sortedEdges.length - 1] ? +sortedEdges[sortedEdges.length - 1].toFixed(2) : 0;
      return {
        idx,
        cyUV,
        cxUV,
        rawName: label && bestDist <= threshold ? label : `Plot-${idx + 1}`,
        uv,
        areaSqFt,
        lengthM,
        breadthM,
        zone: p.layer && p.layer !== '0' ? p.layer : '',
      };
    })
    .sort((a, b) => a.cyUV - b.cyUV || a.cxUV - b.cxUV);

  const usedNames = new Set<string>();
  const plots: TenantPlot[] = sorted.map((item, i) => ({
    id: `plot-${i + 1}`,
    name: uniqueName(item.rawName, usedNames, i + 1),
    status: 'Available',
    zone: item.zone,
    polygonUV: item.uv,
    areaSqFt: item.areaSqFt,
    lengthM: item.lengthM,
    breadthM: item.breadthM,
    facing: '',
    price: 0,
    buyerNote: '',
  }));

  const totalSqYd = Math.round(plots.reduce((sum, p) => sum + p.areaSqFt * SQYD_PER_SQFT, 0));

  return {
    plots,
    sourceLabel: `AutoCAD DXF · ${fileName}`,
    note: `Auto-extracted ${plots.length} closed plot polygons (${roadCount} road/line entities skipped). Detected ${unitInfo.label} → ${Math.round(widthMeters)} × ${Math.round(heightMeters)} m site (${totalSqYd.toLocaleString('en-IN')} total sq yd).`,
    unitLabel: unitInfo.label,
    widthMeters,
    heightMeters,
    totalSqYd,
    rawFileName: fileName,
  };
}

async function parseGeoJsonAuto(file: File): Promise<AutoParsedLayout> {
  const data = JSON.parse(await file.text()) as {
    features?: Array<{ properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }>;
    geometries?: Array<{ type?: string; coordinates?: unknown }>;
  };
  const feats = data.features ?? (data.geometries ?? []).map((g) => ({ geometry: g, properties: {} }));
  const rawPolys: Array<{ ring: Array<[number, number]>; props: Record<string, unknown> }> = [];

  for (const f of feats) {
    const g = f.geometry;
    if (!g) continue;
    if (g.type === 'Polygon') {
      const ring = (g.coordinates as Array<Array<[number, number]>>)?.[0];
      if (ring?.length >= 3) rawPolys.push({ ring: ring.slice(0, -1), props: f.properties ?? {} });
    } else if (g.type === 'MultiPolygon') {
      for (const poly of (g.coordinates as Array<Array<Array<[number, number]>>>) ?? []) {
        const ring = poly?.[0];
        if (ring?.length >= 3) rawPolys.push({ ring: ring.slice(0, -1), props: f.properties ?? {} });
      }
    }
  }
  if (rawPolys.length === 0) throw new Error('No Polygon/MultiPolygon features found in this GeoJSON.');

  const xs = rawPolys.flatMap((p) => p.ring.map((pt) => pt[0]));
  const ys = rawPolys.flatMap((p) => p.ring.map((pt) => pt[1]));
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = Math.max(maxX - minX, 1e-12);
  const h = Math.max(maxY - minY, 1e-12);
  const isWgs84 =
    Math.max(Math.abs(minX), Math.abs(maxX)) <= 180 &&
    Math.max(Math.abs(minY), Math.abs(maxY)) <= 90 &&
    w < 5;
  const mPerDegLng = 111320 * Math.cos((((minY + maxY) / 2) * Math.PI) / 180);
  const widthMeters = isWgs84 ? w * mPerDegLng : w;
  const heightMeters = isWgs84 ? h * 110540 : h;

  const used = new Set<string>();
  const plots: TenantPlot[] = rawPolys.map((p, i) => {
    const uv: Array<[number, number]> = p.ring.map(([x, y]) => [(x - minX) / w, 1 - (y - minY) / h]);
    const sqm = isWgs84
      ? shoelace(p.ring.map(([x, y]) => [x * mPerDegLng, y * 110540]))
      : shoelace(p.ring);
    const statusRaw = String(p.props.status ?? 'Available');
    const status = (['Available', 'Hold', 'Reserved', 'Sold'].includes(statusRaw)
      ? statusRaw
      : 'Available') as TenantPlot['status'];
    return {
      id: `plot-${i + 1}`,
      name: uniqueName(String(p.props.name ?? p.props.id ?? p.props.plotNumber ?? `Plot-${i + 1}`), used, i + 1),
      status,
      zone: String(p.props.zone ?? ''),
      polygonUV: uv,
      areaSqFt: Math.round(sqm * SQFT_PER_SQM),
      facing: String(p.props.facing ?? ''),
      price: Number(p.props.price ?? 0) || 0,
      buyerNote: '',
    };
  });

  const totalSqYd = Math.round(plots.reduce((sum, p) => sum + p.areaSqFt * SQYD_PER_SQFT, 0));

  return {
    plots,
    sourceLabel: `GeoJSON · ${file.name}`,
    note: isWgs84
      ? `Auto-extracted ${plots.length} GPS-referenced plots (${Math.round(widthMeters)} × ${Math.round(heightMeters)} m) — satellite location auto-locked from file!`
      : `Auto-extracted ${plots.length} plots from GeoJSON (${totalSqYd.toLocaleString('en-IN')} total sq yd).`,
    unitLabel: isWgs84 ? 'WGS84 GPS' : 'Metres',
    widthMeters,
    heightMeters,
    totalSqYd,
    ...(isWgs84
      ? {
          autoCenter: [(minX + maxX) / 2, (minY + maxY) / 2] as [number, number],
          autoGeoCorners: [
            [minX, maxY],
            [maxX, maxY],
            [maxX, minY],
            [minX, minY],
          ] as GeoCorners,
        }
      : {}),
    rawFileName: file.name,
  };
}

/**
 * Render page 1 of a PDF layout in-browser using pdf.js loaded lazily from CDN
 * (keeps the main bundle small while supporting direct PDF uploads automatically).
 */
async function renderPdfPage1ToDataUrl(file: File): Promise<{ url: string; w: number; h: number }> {
  const buf = await file.arrayBuffer();
  const pdfjsUrl = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
  const pdfjsModule = (await import(/* @vite-ignore */ pdfjsUrl)) as {
    GlobalWorkerOptions: { workerSrc: string };
    getDocument: (opts: { data: ArrayBuffer }) => { promise: Promise<{ getPage: (n: number) => Promise<{ getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void> } }> }> };
  };
  pdfjsModule.GlobalWorkerOptions.workerSrc =
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
  const pdf = await pdfjsModule.getDocument({ data: buf }).promise;
  const page = await pdf.getPage(1);
  const baseVp = page.getViewport({ scale: 1 });
  const scale = Math.min(2.4, Math.max(1.2, 1800 / Math.max(baseVp.width, baseVp.height)));
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas for PDF rendering.');
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return { url: canvas.toDataURL('image/png'), w: canvas.width, h: canvas.height };
}

/**
 * Master auto-processor for DXF, GeoJSON, PDF, PNG/JPG/WEBP, and binary DWG files.
 */
export async function autoProcessLayoutFile(file: File): Promise<AutoParsedLayout> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (ext === 'dxf') {
    const text = await file.text();
    return parseDxfTextAuto(text, file.name);
  }

  if (ext === 'geojson' || ext === 'json') {
    return parseGeoJsonAuto(file);
  }

  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    const url = URL.createObjectURL(file);
    return {
      plots: [],
      sourceLabel: `Layout Image · ${file.name}`,
      note: 'Image ready — tap plot corners below to trace plots, or continue to pin the site on satellite and add plots later in Builder Admin.',
      unitLabel: 'Image',
      widthMeters: 160,
      heightMeters: 160,
      totalSqYd: 0,
      previewImageUrl: url,
      rawFileName: file.name,
    };
  }

  if (ext === 'pdf') {
    try {
      const rendered = await renderPdfPage1ToDataUrl(file);
      return {
        plots: [],
        sourceLabel: `PDF Layout · ${file.name}`,
        note: 'PDF page 1 converted to high-res canvas automatically! Trace your plots below or continue straight to auto-create your map shell and share the PDF.',
        unitLabel: 'PDF Page 1',
        widthMeters: 180,
        heightMeters: 180 * (rendered.h / Math.max(rendered.w, 1)),
        totalSqYd: 0,
        previewImageUrl: rendered.url,
        previewImageSize: { w: rendered.w, h: rendered.h },
        rawFileName: file.name,
      };
    } catch {
      return {
        plots: [],
        sourceLabel: `PDF Layout · ${file.name}`,
        note: 'PDF received and queued. Offline PDF renderer unavailable — you can still auto-create your live map pinned to Google Maps and finalize plot polygons from Builder Admin (or re-upload as DXF/PNG for instant polygon extraction).',
        unitLabel: 'PDF (queued)',
        widthMeters: 180,
        heightMeters: 180,
        totalSqYd: 0,
        rawFileName: file.name,
      };
    }
  }

  if (ext === 'dwg') {
    // Attempt server-side DWG -> DXF auto-conversion if configured on Cloudflare Worker
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(apiUrl('/api/convert-dwg'), { method: 'POST', body: fd });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; dxfText?: string };
        if (data?.ok && data.dxfText) {
          return parseDxfTextAuto(data.dxfText, file.name);
        }
      }
    } catch {
      // Converter webhook not configured or offline — fall through cleanly to queued auto-setup
    }

    return {
      plots: [],
      sourceLabel: `AutoCAD DWG · ${file.name}`,
      note: 'Binary .dwg received! For instant zero-wait plot extraction in your browser, save as .dxf in AutoCAD (File → Save As → DXF). Or click Auto-Setup now to immediately create your live satellite map + Admin Portal and auto-queue the .dwg for conversion.',
      unitLabel: 'DWG (auto-queued)',
      widthMeters: 180,
      heightMeters: 180,
      totalSqYd: 0,
      needsDwgConversion: true,
      rawFileName: file.name,
    };
  }

  throw new Error('Unsupported file format. Please upload .dxf, .dwg, .pdf, .geojson, .png, or .jpg.');
}
