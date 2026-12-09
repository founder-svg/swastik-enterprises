import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Copy, FileUp, MapPin, MessageCircle, PencilRuler, Search, ShieldCheck } from 'lucide-react';
import GeoCalibrationMap from '../../components/viewer3d/GeoCalibrationMap';
import type { SvgProjectPlotData } from '../../components/viewer3d/plotGeometry';
import type { GeoCorners } from '../../lib/geoCalibration';
import {
  saveBuilderLead,
  saveTenantProject,
  suggestUniqueSlug,
  type BuilderLead,
  type TenantPlot,
  type TenantProject,
} from '../../lib/tenantStore';
import '../../tenant.css';

type DraftPlot = TenantPlot;

const PLANS = [
  { id: 'starter', name: 'Starter', price: 9999, blurb: '1 project · unlimited plots · WhatsApp leads' },
  { id: 'growth', name: 'Growth', price: 19999, blurb: '3 projects · gallery + brochure · priority support' },
  { id: 'premium', name: 'Premium', price: 39999, blurb: 'Unlimited projects · custom domain · dedicated support' },
] as const;

const fmtInr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const digitsOnly = (v: string) => v.replace(/\D/g, '');

const shoelace = (pts: Array<[number, number]>): number => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
};

/** Convert normalized tenant plots into the viewer's SvgProjectPlotData shape (unit-square drawing space). */
export const tenantPlotsToSvgData = (projectName: string, plots: TenantPlot[]): SvgProjectPlotData => ({
  projectName,
  viewBox: { x: 0, y: 0, w: 1, h: 1 },
  plotCount: plots.length,
  plots: plots.map((p) => {
    const us = p.polygonUV.map((pt) => pt[0]);
    const vs = p.polygonUV.map((pt) => pt[1]);
    const minX = Math.min(...us), maxX = Math.max(...us);
    const minY = Math.min(...vs), maxY = Math.max(...vs);
    return {
      id: p.name,
      status: p.status,
      center: [p.polygonUV.reduce((s, pt) => s + pt[0], 0) / p.polygonUV.length, p.polygonUV.reduce((s, pt) => s + pt[1], 0) / p.polygonUV.length] as [number, number],
      bbox: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
      points: p.polygonUV,
    };
  }),
});

interface ParsedStep1 {
  plots: DraftPlot[];
  sourceLabel: string;
  note: string;
}

export default function OnboardingPage() {
  const [step, setStep] = useState(1);
  const [parseResult, setParseResult] = useState<ParsedStep1 | null>(null);
  const [parseError, setParseError] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageSize, setImageSize] = useState<{ w: number; h: number } | null>(null);
  const [draftPoints, setDraftPoints] = useState<Array<[number, number]>>([]);
  const [skipPlots, setSkipPlots] = useState(false);
  const [fileName, setFileName] = useState('');

  const [searchText, setSearchText] = useState('');
  const [center, setCenter] = useState<[number, number]>([70.062175, 23.033689]);
  const [searching, setSearching] = useState(false);
  const [geoCorners, setGeoCorners] = useState<GeoCorners | null>(null);

  const [builder, setBuilder] = useState({ name: '', company: '', mobile: '', email: '' });
  const [projectForm, setProjectForm] = useState({ name: '', city: '' });
  const [formError, setFormError] = useState('');

  const [planId, setPlanId] = useState<(typeof PLANS)[number]['id']>('growth');
  const [bypassPayment, setBypassPayment] = useState(true);
  const [provisioned, setProvisioned] = useState<{ slug: string; pin: string } | null>(null);
  const [provisionError, setProvisionError] = useState('');
  const [copied, setCopied] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);

  const plots = parseResult?.plots ?? [];
  const aspect = useMemo(() => {
    if (plots.length === 0) return 1;
    return 1;
  }, [plots.length]);

  const fakeSvgData = useMemo<SvgProjectPlotData | undefined>(() => {
    if (plots.length === 0) return undefined;
    return tenantPlotsToSvgData(projectForm.name || 'My Project', plots);
  }, [plots, projectForm.name]);

  useEffect(() => () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  /* ---------------- Step 1: file parsing ---------------- */

  const nextPlotName = (existing: DraftPlot[]) => {
    let n = existing.length + 1;
    let name = `Plot-${n}`;
    while (existing.some((p) => p.name === name)) {
      n += 1;
      name = `Plot-${n}`;
    }
    return name;
  };

  const parseDxf = async (file: File): Promise<ParsedStep1> => {
    const { DxfParser } = await import('dxf-parser');
    const text = await file.text();
    const dxf = new DxfParser().parseSync(text) as unknown as {
      entities?: Array<Record<string, unknown>>;
    };
    const entities = dxf.entities ?? [];
    const polys: Array<{ pts: Array<[number, number]>; closed: boolean }> = [];
    const texts: Array<{ text: string; x: number; y: number }> = [];
    let roadCount = 0;
    for (const e of entities) {
      const type = String(e.type ?? '');
      const vertsRaw = (e.vertices ?? e.points ?? []) as Array<{ x: number; y: number }>;
      const verts = vertsRaw.map((v) => [Number(v.x), Number(v.y)] as [number, number]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
      if ((type === 'LWPOLYLINE' || type === 'POLYLINE') && verts.length >= 3) {
        const first = verts[0];
        const last = verts[verts.length - 1];
        const sameEnds = Math.abs(first[0] - last[0]) < 1e-6 && Math.abs(first[1] - last[1]) < 1e-6;
        const closed = Boolean((e as { closed?: boolean }).closed) || sameEnds;
        if (closed) polys.push({ pts: sameEnds ? verts.slice(0, -1) : verts, closed });
        else roadCount += 1;
      } else if (type === 'LINE') {
        roadCount += 1;
      } else if (type === 'TEXT' || type === 'MTEXT') {
        const t = String(e.text ?? e.insertText ?? '').trim();
        const pos = ((e.position ?? e.insertionPoint ?? e.insert) ?? {}) as { x?: number; y?: number };
        if (t && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
          texts.push({ text: t.replace(/\\[A-Za-z0-9]+;/g, '').trim(), x: Number(pos.x), y: Number(pos.y) });
        }
      }
    }
    if (polys.length === 0) {
      throw new Error('No closed polygons found in this DXF. Make sure plot boundaries are closed polylines — or upload the layout as a PNG/JPG and draw the plots in the next screen element below.');
    }
    const allX = polys.flatMap((p) => p.pts.map((pt) => pt[0]));
    const allY = polys.flatMap((p) => p.pts.map((pt) => pt[1]));
    const minX = Math.min(...allX), maxX = Math.max(...allX);
    const minY = Math.min(...allY), maxY = Math.max(...allY);
    const w = Math.max(maxX - minX, 1e-9), h = Math.max(maxY - minY, 1e-9);
    const toUV = ([x, y]: [number, number]): [number, number] => [(x - minX) / w, 1 - (y - minY) / h];
    const draft: DraftPlot[] = polys.map((p, i) => {
      const uv = p.pts.map(toUV);
      const cx = uv.reduce((s, pt) => s + pt[0], 0) / uv.length;
      const cy = uv.reduce((s, pt) => s + pt[1], 0) / uv.length;
      // nearest DXF text to centroid (in drawing units) becomes the plot label when close
      const centroidXY: [number, number] = [
        p.pts.reduce((s, pt) => s + pt[0], 0) / p.pts.length,
        p.pts.reduce((s, pt) => s + pt[1], 0) / p.pts.length,
      ];
      let label = '';
      let bestD = Infinity;
      for (const t of texts) {
        const d = Math.hypot(t.x - centroidXY[0], t.y - centroidXY[1]);
        if (d < bestD) { bestD = d; label = t.text; }
      }
      const threshold = Math.max(w, h) * 0.08;
      return {
        _sortY: cy,
        _sortX: cx,
        plot: {
          id: `plot-${i + 1}`,
          name: label && bestD <= threshold ? label : `Plot-${i + 1}`,
          status: 'Available',
          zone: '',
          polygonUV: uv,
          areaSqFt: Math.round(shoelace(p.pts) * 10.7639),
          facing: '',
          price: 0,
          buyerNote: '',
        } as DraftPlot,
      };
    }).sort((a, b) => a._sortY - b._sortY || a._sortX - b._sortX).map((x) => x.plot);
    // de-duplicate names after sort
    const seen = new Set<string>();
    draft.forEach((p) => {
      if (seen.has(p.name)) p.name = nextPlotName(draft.filter((q) => seen.has(q.name) || q === p));
      seen.add(p.name);
    });
    return {
      plots: draft,
      sourceLabel: `DXF · ${file.name}`,
      note: `Extracted ${draft.length} closed plot polygons${roadCount ? ` and ${roadCount} road/line entities ignored` : ''} from DXF. Areas assume drawing units are metres — you can correct them later in Builder Admin. Labels taken from TEXT entities near each plot where found.`,
    };
  };

  const parseGeoJson = async (file: File): Promise<ParsedStep1> => {
    const data = JSON.parse(await file.text()) as {
      type?: string;
      features?: Array<{ properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }>;
      geometries?: Array<{ type?: string; coordinates?: unknown }>;
    };
    const feats = data.features ?? (data.geometries ?? []).map((g) => ({ geometry: g, properties: {} }));
    const rawPolys: Array<{ ring: Array<[number, number]>; props: Record<string, unknown> }> = [];
    for (const f of feats) {
      const g = f.geometry;
      if (!g) continue;
      if (g.type === 'Polygon') {
        const ring = (g.coordinates as Array<Array<[number, number]>>)[0];
        if (ring?.length >= 3) rawPolys.push({ ring: ring.slice(0, -1), props: f.properties ?? {} });
      } else if (g.type === 'MultiPolygon') {
        for (const poly of g.coordinates as Array<Array<Array<[number, number]>>>) {
          const ring = poly[0];
          if (ring?.length >= 3) rawPolys.push({ ring: ring.slice(0, -1), props: f.properties ?? {} });
        }
      }
    }
    if (rawPolys.length === 0) throw new Error('No Polygon/MultiPolygon plot features found in this GeoJSON.');
    const xs = rawPolys.flatMap((p) => p.ring.map((pt) => pt[0]));
    const ys = rawPolys.flatMap((p) => p.ring.map((pt) => pt[1]));
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const w = Math.max(maxX - minX, 1e-12), h = Math.max(maxY - minY, 1e-12);
    const looksLikeDegrees = Math.max(Math.abs(minX), Math.abs(maxX)) <= 180 && Math.max(Math.abs(minY), Math.abs(maxY)) <= 90 && w < 10;
    const mPerDegLng = 111320 * Math.cos((((minY + maxY) / 2) * Math.PI) / 180);
    const draft: DraftPlot[] = rawPolys.map((p, i) => {
      const uv: Array<[number, number]> = p.ring.map(([x, y]) => [(x - minX) / w, 1 - (y - minY) / h] as [number, number]);
      const areaSqFt = looksLikeDegrees
        ? Math.round(shoelace(p.ring.map(([x, y]) => [x * mPerDegLng, y * 110540] as [number, number])) * 10.7639)
        : Math.round(shoelace(p.ring) * 10.7639);
      const statusRaw = String(p.props.status ?? 'Available');
      const status = (['Available', 'Hold', 'Reserved', 'Sold'].includes(statusRaw) ? statusRaw : 'Available') as TenantPlot['status'];
      return {
        id: `plot-${i + 1}`,
        name: String(p.props.name ?? p.props.id ?? p.props.plotNumber ?? `Plot-${i + 1}`),
        status,
        zone: String(p.props.zone ?? ''),
        polygonUV: uv,
        areaSqFt,
        facing: String(p.props.facing ?? ''),
        price: Number(p.props.price ?? 0) || 0,
        buyerNote: '',
      };
    });
    return {
      plots: draft,
      sourceLabel: `GeoJSON · ${file.name}`,
      note: `Extracted ${draft.length} parcel polygons from GeoJSON (normalized to the site extent). Coordinates recognized as ${looksLikeDegrees ? 'WGS84 degrees' : 'projected/metre units'} for area estimation.`,
    };
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setParseError('');
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    try {
      if (ext === 'dxf') {
        setParseResult(await parseDxf(file));
      } else if (ext === 'geojson' || ext === 'json') {
        setParseResult(await parseGeoJson(file));
      } else if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
        if (imageUrl) URL.revokeObjectURL(imageUrl);
        setImageUrl(URL.createObjectURL(file));
        setDraftPoints([]);
        setParseResult({ plots: [], sourceLabel: `Image · ${file.name}`, note: 'Image loaded — click around each plot boundary on the drawing below, then press Finish Plot. Repeat for every plot.' });
      } else if (ext === 'dwg') {
        setParseError('DWG files can’t be parsed directly in the browser. In AutoCAD, use File → Save As → DXF (ASCII), then upload the .dxf here — or export the layout page as a high-resolution PNG/JPG and draw plots on it below.');
      } else if (ext === 'pdf') {
        setParseError('PDF parsing isn’t supported in-browser yet. Please upload a high-resolution PNG/JPG export of the layout page (250–300 DPI works best) and draw the plots on it, or provide the DXF/GeoJSON instead.');
      } else {
        setParseError('Unsupported file type. Upload .dxf, .geojson, .json, .png, .jpg, .dwg or .pdf.');
      }
    } catch (e) {
      setParseError(e instanceof Error ? e.message : 'Could not parse that file.');
    }
  };

  const onImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!imageUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const u = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const v = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setDraftPoints((prev) => [...prev, [u, v] as [number, number]]);
  };

  const finishDrawnPlot = () => {
    if (draftPoints.length < 3) return;
    setParseResult((prev) => {
      const existing = prev?.plots ?? [];
      const plot: DraftPlot = {
        id: `plot-${Date.now()}`,
        name: nextPlotName(existing),
        status: 'Available',
        zone: '',
        polygonUV: draftPoints.map((p) => [...p]) as Array<[number, number]>,
        areaSqFt: 0,
        facing: '',
        price: 0,
        buyerNote: '',
      };
      return {
        plots: [...existing, plot],
        sourceLabel: prev?.sourceLabel ?? 'Image drawing',
        note: prev?.note ?? '',
      };
    });
    setDraftPoints([]);
  };

  /* ---------------- Step 2: location search ---------------- */

  const searchLocation = async () => {
    const q = searchText.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, {
        headers: { 'Accept': 'application/json' },
      });
      const data = (await res.json()) as Array<{ lon: string; lat: string; display_name?: string }>;
      if (data?.[0]) {
        setCenter([Number(data[0].lon), Number(data[0].lat)]);
        setGeoCorners(null);
      } else {
        setFormError(`Could not find “${q}”. Try a nearby city/village name, or enter coordinates manually below.`);
      }
    } catch {
      setFormError('Location search failed (network). Enter coordinates manually below.');
    } finally {
      setSearching(false);
    }
  };

  /* ---------------- Step 3 -> 4: save lead/draft, provision ---------------- */

  const validateBuilder = (): string => {
    if (!builder.name.trim()) return 'Please enter your full name.';
    if (digitsOnly(builder.mobile).length < 10) return 'Please enter a valid 10-digit WhatsApp mobile number.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(builder.email.trim())) return 'Please enter a valid email address.';
    if (!projectForm.name.trim()) return 'Please enter your project name.';
    if (!projectForm.city.trim()) return 'Please enter your project city / location.';
    return '';
  };

  const goToPayment = async () => {
    const err = validateBuilder();
    setFormError(err);
    if (err) return;
    const slug = suggestUniqueSlug(projectForm.name);
    const now = new Date().toISOString();
    const draft: TenantProject = {
      slug,
      createdAt: now,
      updatedAt: now,
      active: false,
      builder: { name: builder.name.trim(), company: builder.company.trim(), mobile: builder.mobile.trim(), email: builder.email.trim() },
      project: {
        name: projectForm.name.trim(),
        city: projectForm.city.trim(),
        tagline: '',
        summary: '',
        logoUrl: '',
        whatsapp: digitsOnly(builder.mobile),
        instagram: '',
      },
      geoCorners: geoCorners,
      plots,
      zones: [],
      blocks: [],
      hiddenPlotIds: [],
      media: { gallery: [], brochure: null },
      payment: { status: 'pending' },
    };
    await saveTenantProject(draft);
    await saveBuilderLead({
      id: `lead-${Date.now()}`,
      name: builder.name.trim(),
      company: builder.company.trim(),
      mobile: builder.mobile.trim(),
      email: builder.email.trim(),
      projectName: projectForm.name.trim(),
      city: projectForm.city.trim(),
      slug,
      paymentStatus: 'pending',
      plan: planId,
      createdAt: now,
    });
    setStep(4);
  };

  const provision = async () => {
    setProvisionError('');
    const pin = String(Math.floor(100000 + Math.random() * 900000));
    const slug = suggestUniqueSlug(projectForm.name);
    const now = new Date().toISOString();
    const plan = PLANS.find((p) => p.id === planId) ?? PLANS[1];
    const project: TenantProject = {
      slug,
      createdAt: now,
      updatedAt: now,
      active: true,
      builder: { name: builder.name.trim(), company: builder.company.trim(), mobile: builder.mobile.trim(), email: builder.email.trim() },
      project: {
        name: projectForm.name.trim(),
        city: projectForm.city.trim(),
        tagline: '',
        summary: '',
        logoUrl: '',
        whatsapp: digitsOnly(builder.mobile),
        instagram: '',
      },
      geoCorners: geoCorners,
      plots,
      zones: [],
      blocks: [],
      hiddenPlotIds: [],
      media: { gallery: [], brochure: null },
      payment: { status: bypassPayment ? 'demo-paid' : 'paid', plan: plan.id, amount: plan.price, paidAt: now },
      pin,
    };
    const res = await saveTenantProject(project);
    if (res.cloud === 'netlify') {
      setProvisioned({ slug, pin });
    } else if (res.local.slug === slug) {
      // Local save succeeded — still provision so the flow works offline; cloud sync happens on next save from Admin.
      setProvisioned({ slug, pin });
    } else {
      setProvisionError(res.error ?? 'Provisioning failed. Please try again.');
    }
    await saveBuilderLead({
      id: `lead-${Date.now()}`,
      name: builder.name.trim(),
      company: builder.company.trim(),
      mobile: builder.mobile.trim(),
      email: builder.email.trim(),
      projectName: projectForm.name.trim(),
      city: projectForm.city.trim(),
      slug,
      paymentStatus: bypassPayment ? 'demo-paid' : 'paid',
      plan: plan.id,
      createdAt: now,
    });
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const publicLink = provisioned ? `${origin}/p/${provisioned.slug}` : '';
  const adminLink = provisioned ? `${origin}/p/${provisioned.slug}/admin` : '';
  const whatsappShare = provisioned
    ? `https://wa.me/${digitsOnly(builder.mobile)}?text=${encodeURIComponent(
        `Your Swastik 3D project is live!\nPublic viewer: ${publicLink}\nBuilder Admin: ${adminLink}\nAdmin PIN: ${provisioned.pin}`,
      )}`
    : '';

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(''), 1600);
    } catch {}
  };

  const stepDefs = ['Upload Layout', 'Pin on Satellite', 'Your Details', 'Payment & Go Live'] as const;

  return (
    <div className="tenant-shell">
      <header className="tenant-topbar">
        <Link to="/" className="tenant-brand"><strong>SWASTIK</strong><small>Builder Onboarding</small></Link>
        <div className="tenant-topbar-links">
          <Link to="/">Website</Link>
          <Link to="/super-admin">Super Admin</Link>
        </div>
      </header>

      <main className="tenant-main">
        <div className="tenant-hero">
          <span className="tenant-kicker">Self-serve for builders &amp; developers</span>
          <h1>Launch your project’s <em>3D plot viewer</em> in 4 steps</h1>
          <p>Upload a layout, pin it on satellite imagery, add your details — and go live instantly with your own public viewer link and Builder Admin PIN. No developer needed.</p>
        </div>

        <ol className="tenant-steps" aria-label="Onboarding progress">
          {stepDefs.map((label, i) => (
            <li key={label} className={step === i + 1 ? 'active' : step > i + 1 ? 'done' : ''}>
              <span>{step > i + 1 ? <Check size={15} /> : i + 1}</span>
              <small>{label}</small>
            </li>
          ))}
        </ol>

        {step === 1 && (
          <section className="tenant-card">
            <h2><FileUp size={18} /> Step 1 — Upload your layout</h2>
            <p className="tenant-muted">
              AutoCAD <strong>DXF</strong> (parsed instantly into plot polygons), <strong>GeoJSON/JSON</strong>, or a high-res site
              layout <strong>PNG/JPG</strong> you’ll draw plots on below. DWG/PDF: export from AutoCAD as DXF or PNG first
              (File → Save As → DXF; or export PDF page at 300 DPI) — guidance appears if you pick those files.
            </p>
            <div
              className="tenant-dropzone"
              role="button"
              tabIndex={0}
              onClick={() => fileRef.current?.click()}
              onKeyDown={(e) => { if (e.key === 'Enter') fileRef.current?.click(); }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); void handleFile(e.dataTransfer.files?.[0]); }}
            >
              <input ref={fileRef} type="file" accept=".dxf,.dwg,.geojson,.json,.png,.jpg,.jpeg,.webp,.pdf" hidden onChange={(e) => { void handleFile(e.target.files?.[0]); e.target.value = ''; }} />
              <FileUp size={26} aria-hidden="true" />
              <strong>Drop a layout file or click to browse</strong>
              <span>{fileName || 'DXF · GeoJSON · PNG/JPG · DWG · PDF'}</span>
            </div>
            {parseError && <p className="tenant-error" role="alert">{parseError}</p>}
            {parseResult && (
              <div className="tenant-note" role="status">
                <strong>{parseResult.sourceLabel}</strong>
                <p>{parseResult.note}</p>
                <p><strong>{plots.length} plot{plots.length === 1 ? '' : 's'} ready.</strong> {plots.slice(0, 8).map((p) => p.name).join(' · ')}{plots.length > 8 ? ' …' : ''}</p>
              </div>
            )}

            {imageUrl && (
              <div className="tenant-drawwrap">
                <div className="tenant-drawtoolbar">
                  <span><PencilRuler size={14} aria-hidden="true" /> {draftPoints.length === 0 ? 'Click around a plot boundary on the image…' : `${draftPoints.length} points — keep clicking, then Finish Plot`}</span>
                  <span>
                    <button type="button" className="a-btn a-btn-sm" onClick={() => setDraftPoints((p) => p.slice(0, -1))} disabled={draftPoints.length === 0}>Undo point</button>{' '}
                    <button type="button" className="a-btn a-btn-sm a-btn-primary" onClick={finishDrawnPlot} disabled={draftPoints.length < 3}>Finish Plot</button>{' '}
                    <button type="button" className="a-btn a-btn-sm" onClick={() => setDraftPoints([])} disabled={draftPoints.length === 0}>Clear draft</button>
                  </span>
                </div>
                <div className="tenant-drawarea" onClick={onImageClick} role="button" aria-label="Click to add plot boundary points on the layout image">
                  <img src={imageUrl} alt="Uploaded layout drawing canvas" onLoad={(e) => setImageSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
                  <svg className="tenant-drawsvg" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
                    {draftPoints.length >= 2 && (
                      <polyline
                        points={[...draftPoints, ...(draftPoints.length >= 3 ? [draftPoints[0]] : [])].map(([x, y]) => `${x},${y}`).join(' ')}
                        fill={draftPoints.length >= 3 ? 'rgba(34,197,94,0.35)' : 'none'}
                        stroke="#eab308"
                        strokeWidth={0.006}
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </svg>
                  {draftPoints.map(([x, y], i) => (
                    <span key={i} className="tenant-drawdot" style={{ left: `${x * 100}%`, top: `${y * 100}%` }} aria-hidden="true" />
                  ))}
                </div>
                {imageSize && <p className="tenant-muted">Image {imageSize.w}×{imageSize.h}px — drawn plots already counted above. Draw as many as you need.</p>}
              </div>
            )}

            {plots.length > 0 && (
              <div className="tenant-plotchips" aria-label="Extracted plots">
                {plots.slice(0, 40).map((p) => (
                  <span key={p.id} className="tenant-chip">
                    {p.name}
                    <button
                      type="button"
                      aria-label={`Remove ${p.name}`}
                      onClick={() => setParseResult((prev) => prev ? { ...prev, plots: prev.plots.filter((q) => q.id !== p.id) } : prev)}
                    >×</button>
                  </span>
                ))}
                {plots.length > 40 && <span className="tenant-chip">+{plots.length - 40} more</span>}
              </div>
            )}

            <label className="tenant-check">
              <input type="checkbox" checked={skipPlots} onChange={(e) => setSkipPlots(e.target.checked)} />
              I’ll add plots later from my Builder Admin panel
            </label>

            <div className="tenant-actions">
              <button type="button" className="a-btn a-btn-primary" disabled={plots.length === 0 && !skipPlots} onClick={() => { setFormError(''); setStep(2); }}>
                Continue to Satellite Pinning <ArrowRight size={15} />
              </button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="tenant-card">
            <h2><MapPin size={18} /> Step 2 — Pin your layout on satellite</h2>
            <p className="tenant-muted">
              Search your site’s city/village (or type coordinates), then drag the <strong>4 corner handles</strong> onto your
              real land boundaries. Use the ✥ centre handle to move the whole layout and ⟳ to rotate it by dragging.
              Your plots preview live over the satellite — when the dashed boundary hugs your compound walls, continue.
            </p>
            <div className="tenant-searchrow">
              <label className="tenant-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void searchLocation(); }}
                  placeholder="e.g. Shinay, Gandhidham · or Anjar, Kutch"
                  aria-label="Search location"
                />
              </label>
              <button type="button" className="a-btn" onClick={() => void searchLocation()} disabled={searching}>{searching ? 'Searching…' : 'Search'}</button>
              <label className="tenant-coord">Lng <input type="number" step="0.000001" value={center[0]} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) { setCenter([v, center[1]]); setGeoCorners(null); } }} aria-label="Centre longitude" /></label>
              <label className="tenant-coord">Lat <input type="number" step="0.000001" value={center[1]} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) { setCenter([center[0], v]); setGeoCorners(null); } }} aria-label="Centre latitude" /></label>
            </div>
            {formError && step === 2 && <p className="tenant-error" role="alert">{formError}</p>}
            <GeoCalibrationMap
              key={`onboard-${center[0]}-${center[1]}`}
              projectSlug="onboarding-draft"
              projectName={projectForm.name || 'My Project'}
              center={center}
              cadPreview={{ asset: '', widthMeters: 220, heightMeters: 220 * Math.max(aspect, 0.4), rotationDeg: 0 }}
              svgPlotData={fakeSvgData}
              initialCorners={geoCorners ?? undefined}
              onCornersChange={(c) => setGeoCorners(c)}
            />
            <div className="tenant-actions">
              <button type="button" className="a-btn" onClick={() => setStep(1)}><ArrowLeft size={15} /> Back</button>
              <button type="button" className="a-btn a-btn-primary" disabled={!geoCorners} onClick={() => { setFormError(''); setStep(3); }}>
                Continue — Corners Pinned <ArrowRight size={15} />
              </button>
            </div>
            {!geoCorners && <p className="tenant-muted">Move any corner handle once to lock in your pin points, then Continue.</p>}
          </section>
        )}

        {step === 3 && (
          <section className="tenant-card">
            <h2>Step 3 — Your details</h2>
            <p className="tenant-muted">We save this lead + your draft project immediately (even before payment), so nothing is ever lost.</p>
            {formError && <p className="tenant-error" role="alert">{formError}</p>}
            <div className="tenant-formgrid">
              <label>Full Name *<input value={builder.name} onChange={(e) => setBuilder({ ...builder, name: e.target.value })} placeholder="e.g. Bharatbhai Patel" /></label>
              <label>Company / Firm Name<input value={builder.company} onChange={(e) => setBuilder({ ...builder, company: e.target.value })} placeholder="e.g. Swastik Enterprises" /></label>
              <label>Mobile Number (WhatsApp) *<input value={builder.mobile} onChange={(e) => setBuilder({ ...builder, mobile: e.target.value })} placeholder="e.g. 98765 43210" inputMode="tel" /></label>
              <label>Email *<input type="email" value={builder.email} onChange={(e) => setBuilder({ ...builder, email: e.target.value })} placeholder="you@company.com" /></label>
              <label>Project Name *<input value={projectForm.name} onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })} placeholder="e.g. Riva Farms" /></label>
              <label>Project City / Location *<input value={projectForm.city} onChange={(e) => setProjectForm({ ...projectForm, city: e.target.value })} placeholder="e.g. Anjar, Kutch" /></label>
            </div>
            <div className="tenant-actions">
              <button type="button" className="a-btn" onClick={() => setStep(2)}><ArrowLeft size={15} /> Back</button>
              <button type="button" className="a-btn a-btn-primary" onClick={() => void goToPayment()}>Save &amp; Continue to Payment <ArrowRight size={15} /></button>
            </div>
          </section>
        )}

        {step === 4 && !provisioned && (
          <section className="tenant-card">
            <h2><ShieldCheck size={18} /> Step 4 — Payment &amp; instant provisioning</h2>
            <div className="tenant-plans">
              {PLANS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`tenant-plan${planId === p.id ? ' active' : ''}`}
                  onClick={() => setPlanId(p.id)}
                  aria-pressed={planId === p.id}
                >
                  <strong>{p.name}</strong>
                  <span className="tenant-plan-price">{fmtInr(p.price)}<small>/year</small></span>
                  <span className="tenant-muted">{p.blurb}</span>
                </button>
              ))}
            </div>
            <label className="tenant-check tenant-bypass">
              <input type="checkbox" checked={bypassPayment} onChange={(e) => setBypassPayment(e.target.checked)} />
              <span><strong>Demo / Bypass Payment (Super Admin Test)</strong> — provision instantly without charging. Turn off in production once Razorpay/Stripe keys are configured.</span>
            </label>
            {!bypassPayment && (
              <p className="tenant-note">
                Live checkout isn’t wired yet: add your <strong>Razorpay Key ID</strong> (or Stripe publishable key) to the site
                environment to enable real payments here. Until then, use the Demo Bypass toggle above to go live.
              </p>
            )}
            {provisionError && <p className="tenant-error" role="alert">{provisionError}</p>}
            <div className="tenant-actions">
              <button type="button" className="a-btn" onClick={() => setStep(3)}><ArrowLeft size={15} /> Back</button>
              <button type="button" className="a-btn a-btn-primary" onClick={() => void provision()}>
                {bypassPayment ? 'Provision My Live Project →' : `Pay ${fmtInr((PLANS.find((p) => p.id === planId) ?? PLANS[1]).price)} & Go Live →`}
              </button>
            </div>
          </section>
        )}

        {provisioned && (
          <section className="tenant-card tenant-success">
            <span className="tenant-success-badge"><Check size={18} /> LIVE</span>
            <h2>Your 3D project viewer is ready, {builder.name.split(' ')[0]}!</h2>
            <p className="tenant-muted">Share these links with your sales team and buyers. Keep the Admin PIN private.</p>
            <div className="tenant-linkcard">
              <div>
                <small>Public Client 3D Viewer</small>
                <a href={publicLink} target="_blank" rel="noreferrer">{publicLink}</a>
              </div>
              <button type="button" className="a-btn a-btn-sm" onClick={() => void copyText('public', publicLink)}><Copy size={13} /> {copied === 'public' ? 'Copied!' : 'Copy'}</button>
            </div>
            <div className="tenant-linkcard">
              <div>
                <small>Builder Admin Portal</small>
                <a href={adminLink} target="_blank" rel="noreferrer">{adminLink}</a>
                <small className="tenant-pin">Admin PIN: <strong>{provisioned.pin}</strong> <button type="button" className="tenant-copy-pin" onClick={() => void copyText('pin', provisioned.pin)}>{copied === 'pin' ? 'Copied!' : 'Copy PIN'}</button></small>
              </div>
              <button type="button" className="a-btn a-btn-sm" onClick={() => void copyText('admin', `${adminLink}\nPIN: ${provisioned.pin}`)}><Copy size={13} /> {copied === 'admin' ? 'Copied!' : 'Copy'}</button>
            </div>
            <div className="tenant-actions">
              <a className="a-btn a-btn-primary" href={whatsappShare} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Send my links on WhatsApp</a>
              <Link className="a-btn" to={`/p/${provisioned.slug}`}>Open my viewer →</Link>
              <Link className="a-btn" to={`/p/${provisioned.slug}/admin`}>Open Builder Admin →</Link>
            </div>
          </section>
        )}
      </main>

      <footer className="tenant-footer">
        <span>Swastik Enterprises · Self-serve builder platform</span>
        <span className="tenant-footer-links">
          <Link to="/">Website</Link>
          <Link to="/super-admin">Super Admin</Link>
        </span>
      </footer>
    </div>
  );
}
