import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileUp,
  Loader2,
  MapPin,
  MessageCircle,
  PencilRuler,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from 'lucide-react';
import GeoCalibrationMap from '../../components/viewer3d/GeoCalibrationMap';
import type { SvgProjectPlotData } from '../../components/viewer3d/plotGeometry';
import type { GeoCorners } from '../../lib/geoCalibration';
import {
  autoProcessLayoutFile,
  type AutoParsedLayout,
} from '../../lib/autoLayoutProcessor';
import {
  computeAutoGeoCorners,
  parseGoogleMapsCoords,
  resolveGoogleMapsLink,
  type ResolvedMapLocation,
} from '../../lib/googleMapsParser';
import {
  saveBuilderLead,
  saveTenantProject,
  suggestUniqueSlug,
  type TenantPlot,
  type TenantProject,
} from '../../lib/tenantStore';
import { apiUrl } from '../../lib/apiBase';
import '../../tenant.css';

type DraftPlot = TenantPlot;

const PLANS = [
  { id: 'starter', name: 'Starter', price: 9999, blurb: '1 project · unlimited plots · WhatsApp leads' },
  { id: 'growth', name: 'Growth', price: 19999, blurb: '3 projects · gallery + brochure · priority support' },
  { id: 'premium', name: 'Premium', price: 39999, blurb: 'Unlimited projects · custom domain · dedicated support' },
] as const;

const fmtInr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const digitsOnly = (v: string) => v.replace(/\D/g, '');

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
      center: [
        p.polygonUV.reduce((s, pt) => s + pt[0], 0) / p.polygonUV.length,
        p.polygonUV.reduce((s, pt) => s + pt[1], 0) / p.polygonUV.length,
      ] as [number, number],
      bbox: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
      points: p.polygonUV,
    };
  }),
});

type PipelineStage = {
  id: string;
  label: string;
  state: 'pending' | 'running' | 'done' | 'warn';
  detail?: string;
};

export default function OnboardingPage() {
  const [searchParams] = useSearchParams();
  const inviteId = searchParams.get('invite') || '';
  const invitedPaid = searchParams.get('paid') === '1';

  const [parsed, setParsed] = useState<AutoParsedLayout | null>(null);
  const [parsingFile, setParsingFile] = useState(false);
  const [parseError, setParseError] = useState('');
  const [draftPoints, setDraftPoints] = useState<Array<[number, number]>>([]);
  const [drawnPlots, setDrawnPlots] = useState<DraftPlot[]>([]);
  const [fileName, setFileName] = useState('');

  const [mapsInput, setMapsInput] = useState('');
  const [resolvingMap, setResolvingMap] = useState(false);
  const [resolvedMap, setResolvedMap] = useState<ResolvedMapLocation | null>(null);
  const [mapError, setMapError] = useState('');

  const [builder, setBuilder] = useState(() => ({
    name: searchParams.get('name') || '',
    company: searchParams.get('company') || '',
    mobile: searchParams.get('phone') || '',
    email: searchParams.get('email') || '',
  }));
  const [projectForm, setProjectForm] = useState(() => ({
    name: searchParams.get('project') || '',
    city: searchParams.get('city') || '',
  }));
  const [planId, setPlanId] = useState<(typeof PLANS)[number]['id']>(() => {
    const p = searchParams.get('plan');
    return p === 'starter' || p === 'growth' || p === 'premium' ? p : 'growth';
  });

  const [formError, setFormError] = useState('');
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [provisioned, setProvisioned] = useState<{
    slug: string;
    pin: string;
    corners: GeoCorners;
    center: [number, number];
    needsDwgConversion?: boolean;
  } | null>(null);
  const [showFineTune, setShowFineTune] = useState(false);
  const [fineTunedCorners, setFineTunedCorners] = useState<GeoCorners | null>(null);
  const [savingTune, setSavingTune] = useState(false);
  const [copied, setCopied] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);

  const plots = useMemo(() => {
    const base = parsed?.plots ?? [];
    return drawnPlots.length > 0 ? [...base, ...drawnPlots] : base;
  }, [parsed, drawnPlots]);

  const fakeSvgData = useMemo<SvgProjectPlotData | undefined>(() => {
    if (plots.length === 0) return undefined;
    return tenantPlotsToSvgData(projectForm.name || 'My Project', plots);
  }, [plots, projectForm.name]);

  // Instant auto-detect when user pastes a full Google Maps URL or raw lat,lng
  useEffect(() => {
    const direct = parseGoogleMapsCoords(mapsInput);
    if (direct) {
      setMapError('');
      setResolvedMap({
        lng: direct[0],
        lat: direct[1],
        resolvedUrl: mapsInput.trim().startsWith('http')
          ? mapsInput.trim()
          : `https://www.google.com/maps/search/?api=1&query=${direct[1]},${direct[0]}`,
        source: mapsInput.trim().startsWith('http') ? 'url' : 'coords',
      });
    }
  }, [mapsInput]);

  useEffect(() => () => {
    if (parsed?.previewImageUrl?.startsWith('blob:')) URL.revokeObjectURL(parsed.previewImageUrl);
  }, [parsed?.previewImageUrl]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setParseError('');
    setParsingFile(true);
    setDraftPoints([]);
    setDrawnPlots([]);
    try {
      const result = await autoProcessLayoutFile(file);
      setParsed(result);
      // Auto-suggest project name from filename if empty
      if (!projectForm.name.trim()) {
        const cleanName = file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ')
          .replace(/\b(model|final|sub|drawing|layout)\b/gi, '')
          .trim();
        if (cleanName.length >= 3) {
          setProjectForm((prev) => ({ ...prev, name: cleanName.replace(/\b\w/g, (c) => c.toUpperCase()) }));
        }
      }
      // If GeoJSON already contains GPS coordinates, auto-lock location immediately!
      if (result.autoCenter) {
        setResolvedMap({
          lng: result.autoCenter[0],
          lat: result.autoCenter[1],
          resolvedUrl: `https://www.google.com/maps/search/?api=1&query=${result.autoCenter[1]},${result.autoCenter[0]}`,
          source: 'coords',
        });
        setMapsInput(`${result.autoCenter[1].toFixed(6)}, ${result.autoCenter[0].toFixed(6)}`);
      }
    } catch (e) {
      setParseError(e instanceof Error ? e.message : 'Could not process that file.');
      setParsed(null);
    } finally {
      setParsingFile(false);
    }
  };

  const handleResolveMap = async () => {
    setMapError('');
    setResolvingMap(true);
    try {
      const res = await resolveGoogleMapsLink(mapsInput);
      setResolvedMap(res);
    } catch (e) {
      setMapError(e instanceof Error ? e.message : 'Could not resolve Google Maps link.');
    } finally {
      setResolvingMap(false);
    }
  };

  const onImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!parsed?.previewImageUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const u = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const v = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setDraftPoints((prev) => [...prev, [u, v]]);
  };

  const finishDrawnPlot = () => {
    if (draftPoints.length < 3) return;
    const idx = plots.length + 1;
    setDrawnPlots((prev) => [
      ...prev,
      {
        id: `drawn-${Date.now()}`,
        name: `Plot-${idx}`,
        status: 'Available',
        zone: '',
        polygonUV: draftPoints.map((p) => [...p]) as Array<[number, number]>,
        areaSqFt: 0,
        facing: '',
        price: 0,
        buyerNote: '',
      },
    ]);
    setDraftPoints([]);
  };

  const updateStage = (id: string, state: PipelineStage['state'], detail?: string) => {
    setStages((prev) => prev.map((s) => (s.id === id ? { ...s, state, ...(detail ? { detail } : {}) } : s)));
  };

  const runAutoSetup = async () => {
    setFormError('');
    if (!builder.name.trim()) return setFormError('Please enter your full name.');
    if (digitsOnly(builder.mobile).length < 10) return setFormError('Please enter a valid 10-digit WhatsApp mobile number.');
    if (!projectForm.name.trim()) return setFormError('Please enter your project name.');
    if (!mapsInput.trim() && !resolvedMap && !parsed?.autoCenter) {
      return setFormError('Please paste your Google Maps location link (or latitude, longitude).');
    }

    setRunningPipeline(true);
    setStages([
      { id: 'geo', label: 'Resolving Google Maps GPS pin', state: 'running' },
      { id: 'cad', label: 'Processing layout & plot dimensions (Sq.Yd / Sq.Ft)', state: 'pending' },
      { id: 'anchor', label: 'Auto-anchoring layout onto satellite imagery', state: 'pending' },
      { id: 'publish', label: 'Creating live 3D Viewer, Admin Portal & PIN', state: 'pending' },
    ]);

    try {
      // 1. Resolve Google Maps GPS
      let loc = resolvedMap;
      if (!loc) {
        loc = await resolveGoogleMapsLink(mapsInput);
        setResolvedMap(loc);
      }
      updateStage('geo', 'done', `${loc.lat.toFixed(6)}, ${loc.lng.toFixed(6)}`);

      // 2. Summarize layout / plots
      updateStage('cad', 'running');
      await new Promise((r) => setTimeout(r, 350));
      const siteW = parsed?.widthMeters ?? 180;
      const siteH = parsed?.heightMeters ?? 180;
      if (plots.length > 0) {
        updateStage(
          'cad',
          'done',
          `${plots.length} plots ready · ${parsed?.unitLabel ?? 'Detected'} · ${Math.round(siteW)} × ${Math.round(siteH)} m`,
        );
      } else if (parsed?.needsDwgConversion) {
        updateStage('cad', 'warn', `Binary .dwg queued for conversion (${parsed.rawFileName})`);
      } else {
        updateStage('cad', 'done', `Map shell ready (${fileName || 'add plots anytime in Admin'})`);
      }

      // 3. Auto-anchor onto satellite imagery
      updateStage('anchor', 'running');
      await new Promise((r) => setTimeout(r, 300));
      const center: [number, number] = [loc.lng, loc.lat];
      const corners: GeoCorners =
        parsed?.autoGeoCorners ?? computeAutoGeoCorners(center, siteW, siteH, 0);
      setFineTunedCorners(corners);
      updateStage('anchor', 'done', `Centered on ${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`);

      // 4. Provision tenant project + Admin PIN
      updateStage('publish', 'running');
      const slug = suggestUniqueSlug(projectForm.name);
      const pin = String(Math.floor(100000 + Math.random() * 900000));
      const now = new Date().toISOString();
      const plan = PLANS.find((p) => p.id === planId) ?? PLANS[1];
      const project: TenantProject = {
        slug,
        createdAt: now,
        updatedAt: now,
        active: true,
        builder: {
          name: builder.name.trim(),
          company: builder.company.trim(),
          mobile: builder.mobile.trim(),
          email: builder.email.trim(),
        },
        project: {
          name: projectForm.name.trim(),
          city: projectForm.city.trim() || `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`,
          tagline: parsed?.needsDwgConversion ? 'DWG queued for plot extraction' : `${plots.length} plots · Interactive 3D Map`,
          summary: `${projectForm.name.trim()} interactive satellite plot layout created automatically via Swastik Auto-Setup.`,
          logoUrl: '',
          whatsapp: digitsOnly(builder.mobile),
          instagram: '',
          googleMapsUrl: loc.resolvedUrl,
        },
        geoCorners: corners,
        plots,
        zones: [],
        blocks: [],
        hiddenPlotIds: [],
        media: { gallery: [], brochure: null },
        payment: {
          status: invitedPaid ? 'paid' : 'demo-paid',
          plan: plan.id,
          amount: plan.price,
          paidAt: now,
        },
        pin,
      };
      await saveTenantProject(project);
      await saveBuilderLead({
        id: inviteId || `lead-${Date.now()}`,
        name: builder.name.trim(),
        company: builder.company.trim(),
        mobile: builder.mobile.trim(),
        email: builder.email.trim(),
        projectName: projectForm.name.trim(),
        city: projectForm.city.trim(),
        slug,
        paymentStatus: invitedPaid ? 'paid' : 'demo-paid',
        plan: plan.id,
        createdAt: now,
      });

      // Notify invite tracker if opened from Admin's Auto-Setup Link
      if (inviteId) {
        try {
          await fetch(apiUrl('/api/auto-invites'), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              id: inviteId,
              name: builder.name.trim(),
              company: builder.company.trim(),
              phone: builder.mobile.trim(),
              email: builder.email.trim(),
              projectName: projectForm.name.trim(),
              city: projectForm.city.trim(),
              plan: plan.id,
              paid: invitedPaid,
              status: parsed?.needsDwgConversion ? 'dwg-queued' : 'live',
              projectSlug: slug,
              setupUrl: typeof window !== 'undefined' ? window.location.href : '',
            }),
          });
        } catch {
          // Offline / GH_TOKEN pending — local provisioning still succeeds cleanly
        }
      }

      updateStage('publish', 'done', `Live at /p/${slug}`);
      setProvisioned({
        slug,
        pin,
        corners,
        center,
        needsDwgConversion: parsed?.needsDwgConversion,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Auto-setup failed. Please check your inputs.';
      setFormError(msg);
      setStages((prev) =>
        prev.map((s) => (s.state === 'running' ? { ...s, state: 'warn', detail: msg } : s)),
      );
    } finally {
      setRunningPipeline(false);
    }
  };

  const saveFineTuned = async () => {
    if (!provisioned || !fineTunedCorners) return;
    setSavingTune(true);
    try {
      const savedList = JSON.parse(window.localStorage.getItem('swastik_tenant_projects_v1') || '{}') as Record<string, TenantProject>;
      const existing = savedList[provisioned.slug];
      if (existing) {
        await saveTenantProject({ ...existing, geoCorners: fineTunedCorners, updatedAt: new Date().toISOString() });
      }
      setProvisioned((prev) => (prev ? { ...prev, corners: fineTunedCorners } : prev));
      setShowFineTune(false);
    } finally {
      setSavingTune(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const publicLink = provisioned ? `${origin}/p/${provisioned.slug}` : '';
  const adminLink = provisioned ? `${origin}/p/${provisioned.slug}/admin` : '';
  const whatsappShare = provisioned
    ? `https://wa.me/${digitsOnly(builder.mobile)}?text=${encodeURIComponent(
        `Your Swastik 3D project map is LIVE!\nProject: ${projectForm.name}\nPublic Viewer: ${publicLink}\nBuilder Admin: ${adminLink}\nAdmin PIN: ${provisioned.pin}${
          provisioned.needsDwgConversion ? `\n\nNote: Raw .dwg (${fileName}) is queued for CAD plot extraction.` : ''
        }`,
      )}`
    : '';

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(''), 1600);
    } catch {}
  };

  return (
    <div className="tenant-shell">
      <header className="tenant-topbar">
        <Link to="/" className="tenant-brand">
          <strong>SWASTIK</strong>
          <small>Auto-Setup Studio</small>
        </Link>
        <div className="tenant-topbar-links">
          <Link to="/">Website</Link>
          <Link to="/admin/auto-setup">Send Setup Link</Link>
        </div>
      </header>

      <main className="tenant-main">
        <div className="tenant-hero">
          <span className="tenant-kicker">
            <Sparkles size={13} /> Automated 3D Map Creation
          </span>
          <h1>
            Upload once. Your <em>3D satellite map</em> builds itself.
          </h1>
          <p>
            Drop your AutoCAD DXF, PDF, GeoJSON, PNG/JPG, or DWG file and paste your Google Maps pin — Swastik
            automatically extracts plots, calculates Sq.Yd / Sq.Ft dimensions, pins it onto satellite imagery, and
            publishes your live map &amp; Admin Portal.
          </p>
        </div>

        {inviteId && (
          <div className="tenant-note" style={{ borderColor: 'rgba(34,197,94,0.5)', background: 'rgba(20,83,45,0.28)' }}>
            <strong style={{ color: '#86efac' }}>
              <CheckCircle2 size={14} style={{ display: 'inline', marginRight: 6 }} />
              Verified Invite {inviteId} {invitedPaid ? '· Payment Confirmed' : ''}
            </strong>
            <p style={{ margin: '4px 0 0' }}>
              Welcome{builder.name ? `, ${builder.name}` : ''}! Your details are pre-filled. Just drop your layout file
              and Google Maps link below to launch automatically.
            </p>
          </div>
        )}

        {!provisioned && (
          <>
            {/* 1. Layout File Upload */}
            <section className="tenant-card">
              <h2>
                <FileUp size={18} /> 1. Upload your layout file (DXF · PDF · GeoJSON · PNG/JPG · DWG)
              </h2>
              <p className="tenant-muted">
                <strong>.DXF</strong> &amp; <strong>.GeoJSON</strong> extract all plots, labels &amp; Sq.Yd
                automatically in seconds. <strong>.PDF</strong> renders page 1 automatically for quick tracing.{' '}
                <strong>.DWG</strong> runs through the auto-conversion hook when enabled (or queues cleanly with your
                live map shell).
              </p>
              <div
                className="tenant-dropzone"
                role="button"
                tabIndex={0}
                onClick={() => fileRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') fileRef.current?.click();
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFile(e.dataTransfer.files?.[0]);
                }}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept=".dxf,.dwg,.pdf,.geojson,.json,.png,.jpg,.jpeg,.webp"
                  hidden
                  onChange={(e) => {
                    void handleFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                {parsingFile ? <Loader2 size={26} className="animate-spin" /> : <FileUp size={26} aria-hidden="true" />}
                <strong>{parsingFile ? 'Analyzing layout file…' : 'Drop layout file or click to browse'}</strong>
                <span>{fileName || 'DXF · PDF · DWG · GeoJSON · PNG/JPG'}</span>
              </div>

              {parseError && <p className="tenant-error" role="alert">{parseError}</p>}

              {parsed && (
                <div className="tenant-note" role="status">
                  <strong>{parsed.sourceLabel}</strong>
                  <p>{parsed.note}</p>
                  <p>
                    <strong>
                      {plots.length} plot{plots.length === 1 ? '' : 's'} detected
                    </strong>{' '}
                    · Units: {parsed.unitLabel} · Site: {Math.round(parsed.widthMeters)} × {Math.round(parsed.heightMeters)} m
                    {parsed.totalSqYd > 0 ? ` · ${parsed.totalSqYd.toLocaleString('en-IN')} total sq yd` : ''}
                  </p>
                </div>
              )}

              {parsed?.previewImageUrl && (
                <div className="tenant-drawwrap">
                  <div className="tenant-drawtoolbar">
                    <span>
                      <PencilRuler size={14} aria-hidden="true" />{' '}
                      {draftPoints.length === 0
                        ? 'Optional: tap plot corners to trace plots now (or skip & add later in Admin)'
                        : `${draftPoints.length} points — click Finish Plot`}
                    </span>
                    <span>
                      <button
                        type="button"
                        className="a-btn a-btn-sm"
                        onClick={() => setDraftPoints((p) => p.slice(0, -1))}
                        disabled={draftPoints.length === 0}
                      >
                        Undo
                      </button>{' '}
                      <button
                        type="button"
                        className="a-btn a-btn-sm a-btn-primary"
                        onClick={finishDrawnPlot}
                        disabled={draftPoints.length < 3}
                      >
                        Finish Plot
                      </button>
                    </span>
                  </div>
                  <div className="tenant-drawarea" onClick={onImageClick} role="button" aria-label="Trace plot corners">
                    <img src={parsed.previewImageUrl} alt="Uploaded layout preview" />
                    <svg className="tenant-drawsvg" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
                      {draftPoints.length >= 2 && (
                        <polyline
                          points={[...draftPoints, ...(draftPoints.length >= 3 ? [draftPoints[0]] : [])]
                            .map(([x, y]) => `${x},${y}`)
                            .join(' ')}
                          fill={draftPoints.length >= 3 ? 'rgba(34,197,94,0.35)' : 'none'}
                          stroke="#eab308"
                          strokeWidth={0.006}
                          vectorEffect="non-scaling-stroke"
                        />
                      )}
                    </svg>
                    {draftPoints.map(([x, y], i) => (
                      <span key={i} className="tenant-drawdot" style={{ left: `${x * 100}%`, top: `${y * 100}%` }} />
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 2. Google Maps Location */}
            <section className="tenant-card">
              <h2>
                <MapPin size={18} /> 2. Paste your Google Maps location
              </h2>
              <p className="tenant-muted">
                Paste a <strong>maps.app.goo.gl/...</strong> share link, a full Google Maps URL, or exact{' '}
                <strong>latitude, longitude</strong> (e.g. <code>23.033882, 70.062070</code>). We automatically center
                and size your map onto the satellite imagery.
              </p>
              <div className="tenant-searchrow">
                <label className="tenant-search" style={{ flex: 1 }}>
                  <MapPin size={15} aria-hidden="true" />
                  <input
                    type="text"
                    value={mapsInput}
                    onChange={(e) => setMapsInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleResolveMap();
                    }}
                    placeholder="https://maps.app.goo.gl/...  or  23.033882, 70.062070"
                    aria-label="Google Maps location link or coordinates"
                  />
                </label>
                <button
                  type="button"
                  className="a-btn"
                  onClick={() => void handleResolveMap()}
                  disabled={resolvingMap || !mapsInput.trim()}
                >
                  {resolvingMap ? 'Detecting…' : 'Detect Pin'}
                </button>
              </div>
              {mapError && <p className="tenant-error" role="alert">{mapError}</p>}
              {resolvedMap && (
                <div className="tenant-note" style={{ borderColor: 'rgba(34,197,94,0.45)' }}>
                  <strong style={{ color: '#86efac' }}>
                    <Check size={14} style={{ display: 'inline', marginRight: 5 }} />
                    GPS Pin Locked: {resolvedMap.lat.toFixed(6)}, {resolvedMap.lng.toFixed(6)}
                  </strong>
                  <p style={{ margin: '3px 0 0' }}>
                    Source: {resolvedMap.source === 'worker' ? 'Google Maps short link' : resolvedMap.source === 'url' ? 'Google Maps URL' : 'Direct coordinates'}
                  </p>
                </div>
              )}
            </section>

            {/* 3. Details + Instant Auto-Setup */}
            <section className="tenant-card">
              <h2>
                <Zap size={18} /> 3. Project details &amp; launch
              </h2>
              {formError && <p className="tenant-error" role="alert">{formError}</p>}
              <div className="tenant-formgrid">
                <label>
                  Full Name *
                  <input
                    value={builder.name}
                    onChange={(e) => setBuilder({ ...builder, name: e.target.value })}
                    placeholder="e.g. Bharatbhai Patel"
                  />
                </label>
                <label>
                  Agency / Company Name
                  <input
                    value={builder.company}
                    onChange={(e) => setBuilder({ ...builder, company: e.target.value })}
                    placeholder="e.g. Anjani Developers"
                  />
                </label>
                <label>
                  WhatsApp Number *
                  <input
                    value={builder.mobile}
                    onChange={(e) => setBuilder({ ...builder, mobile: e.target.value })}
                    placeholder="e.g. 98765 43210"
                    inputMode="tel"
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    value={builder.email}
                    onChange={(e) => setBuilder({ ...builder, email: e.target.value })}
                    placeholder="you@company.com"
                  />
                </label>
                <label>
                  Project Name *
                  <input
                    value={projectForm.name}
                    onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                    placeholder="e.g. Riva Residency"
                  />
                </label>
                <label>
                  City / Location
                  <input
                    value={projectForm.city}
                    onChange={(e) => setProjectForm({ ...projectForm, city: e.target.value })}
                    placeholder="e.g. Shinay, Gandhidham"
                  />
                </label>
              </div>

              {!invitedPaid && (
                <div className="tenant-plans" style={{ marginTop: 14 }}>
                  {PLANS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`tenant-plan${planId === p.id ? ' active' : ''}`}
                      onClick={() => setPlanId(p.id)}
                      aria-pressed={planId === p.id}
                    >
                      <strong>{p.name}</strong>
                      <span className="tenant-plan-price">
                        {fmtInr(p.price)}
                        <small>/year</small>
                      </span>
                      <span className="tenant-muted">{p.blurb}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="tenant-actions" style={{ marginTop: 16 }}>
                <button
                  type="button"
                  className="a-btn a-btn-primary"
                  disabled={runningPipeline}
                  onClick={() => void runAutoSetup()}
                >
                  {runningPipeline ? (
                    <>
                      <Loader2 size={15} className="animate-spin" /> Building your 3D map…
                    </>
                  ) : (
                    <>
                      <Zap size={15} /> Auto-Setup My 3D Map <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </div>

              {stages.length > 0 && (
                <div className="tenant-note" style={{ marginTop: 14 }}>
                  <strong>Automation Pipeline</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                    {stages.map((st) => (
                      <div key={st.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                        {st.state === 'done' ? (
                          <CheckCircle2 size={16} color="#4ade80" />
                        ) : st.state === 'running' ? (
                          <Loader2 size={16} color="#fb923c" className="animate-spin" />
                        ) : st.state === 'warn' ? (
                          <span style={{ color: '#fbbf24', fontWeight: 800 }}>!</span>
                        ) : (
                          <span style={{ width: 16, textAlign: 'center', opacity: 0.4 }}>•</span>
                        )}
                        <span>
                          <strong>{st.label}</strong>
                          {st.detail ? <small style={{ marginLeft: 8, opacity: 0.75 }}>{st.detail}</small> : null}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {provisioned && (
          <section className="tenant-card tenant-success">
            <span className="tenant-success-badge">
              <Check size={18} /> AUTO-SETUP LIVE
            </span>
            <h2>Your 3D map is ready, {builder.name.split(' ')[0]}!</h2>
            <p className="tenant-muted">
              Centered automatically on{' '}
              <strong>
                {provisioned.center[1].toFixed(6)}, {provisioned.center[0].toFixed(6)}
              </strong>
              {plots.length > 0 ? ` with ${plots.length} interactive plots.` : '.'}
              {provisioned.needsDwgConversion
                ? ' Your raw .dwg is queued for conversion — or re-upload as .dxf anytime.'
                : ''}
            </p>

            <div className="tenant-linkcard">
              <div>
                <small>Public Client 3D Viewer</small>
                <a href={publicLink} target="_blank" rel="noreferrer">
                  {publicLink}
                </a>
              </div>
              <button type="button" className="a-btn a-btn-sm" onClick={() => void copyText('public', publicLink)}>
                <Copy size={13} /> {copied === 'public' ? 'Copied!' : 'Copy'}
              </button>
            </div>

            <div className="tenant-linkcard">
              <div>
                <small>Builder Admin Portal</small>
                <a href={adminLink} target="_blank" rel="noreferrer">
                  {adminLink}
                </a>
                <small className="tenant-pin">
                  Admin PIN: <strong>{provisioned.pin}</strong>{' '}
                  <button type="button" className="tenant-copy-pin" onClick={() => void copyText('pin', provisioned.pin)}>
                    {copied === 'pin' ? 'Copied!' : 'Copy PIN'}
                  </button>
                </small>
              </div>
              <button
                type="button"
                className="a-btn a-btn-sm"
                onClick={() => void copyText('admin', `${adminLink}\nPIN: ${provisioned.pin}`)}
              >
                <Copy size={13} /> {copied === 'admin' ? 'Copied!' : 'Copy'}
              </button>
            </div>

            <div className="tenant-actions" style={{ flexWrap: 'wrap' }}>
              <a className="a-btn a-btn-primary" href={whatsappShare} target="_blank" rel="noreferrer">
                <MessageCircle size={15} /> Send links on WhatsApp
              </a>
              <Link className="a-btn" to={`/p/${provisioned.slug}`}>
                Open Live 3D Map →
              </Link>
              <Link className="a-btn" to={`/p/${provisioned.slug}/admin`}>
                Open Builder Admin →
              </Link>
              <button type="button" className="a-btn" onClick={() => setShowFineTune((v) => !v)}>
                <SlidersHorizontal size={14} /> {showFineTune ? 'Hide Satellite Fine-Tune' : 'Optional: Fine-Tune Corners'}
              </button>
            </div>

            {showFineTune && (
              <div style={{ marginTop: 18 }}>
                <GeoCalibrationMap
                  projectSlug={provisioned.slug}
                  projectName={projectForm.name || 'My Project'}
                  center={provisioned.center}
                  cadPreview={{
                    asset: '',
                    widthMeters: parsed?.widthMeters ?? 180,
                    heightMeters: parsed?.heightMeters ?? 180,
                    rotationDeg: 0,
                  }}
                  svgPlotData={fakeSvgData}
                  initialCorners={fineTunedCorners ?? provisioned.corners}
                  onCornersChange={(c) => setFineTunedCorners(c)}
                />
                <div className="tenant-actions" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="a-btn a-btn-primary"
                    disabled={savingTune}
                    onClick={() => void saveFineTuned()}
                  >
                    {savingTune ? 'Saving alignment…' : 'Save Fine-Tuned Alignment'}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="tenant-footer">
        <span>Swastik Enterprises · Automated 3D Plot Platform</span>
        <span className="tenant-footer-links">
          <Link to="/">Website</Link>
          <Link to="/super-admin">Super Admin</Link>
        </span>
      </footer>
    </div>
  );
}
