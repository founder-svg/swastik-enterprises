import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import CompanyBranding from '../../components/shared/CompanyBranding';
import { ArrowLeft, Copy, Eye, EyeOff, Lock, Plus, Save, Trash2 } from 'lucide-react';
import GeoCalibrationMap from '../../components/viewer3d/GeoCalibrationMap';
import type { Coordinates } from '../../lib/autoDetectArea';
import { tenantPlotsToSvgData } from './OnboardingPage';
import {
  fetchCloudTenant,
  loadLocalTenant,
  saveTenantProject,
  tenantCentroid,
  verifyTenantPinCloud,
  type TenantPlot,
  type TenantProject,
} from '../../lib/tenantStore';
import { BLOCK_COLOR_PALETTE } from '../../components/viewer3d/GeoCalibrationMap';
import { AREA_UNITS, areaToSqft, convertArea, formatAreaInUnit, type AreaUnitKey } from '../../lib/areaUnits';
import '../../tenant.css';

const STATUSES = ['Available', 'Hold', 'Reserved', 'Sold'] as const;
const FACINGS = ['', 'North', 'North-East', 'East', 'South-East', 'South', 'South-West', 'West', 'North-West'];

const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });

export default function BuilderAdminPage() {
  const { slug = '' } = useParams();
  const [draft, setDraft] = useState<TenantProject | null>(() => loadLocalTenant(slug) ?? null);
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try { return sessionStorage.getItem(`swastik_tenant_admin_${slug}`) === '1'; } catch { return false; }
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [zoneName, setZoneName] = useState('');
  const [zoneColor, setZoneColor] = useState('#3b82f6');
  const [areaUnit, setAreaUnit] = useState<AreaUnitKey>('sqft');
  const galleryRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  const brochureRef = useRef<HTMLInputElement>(null);

  // Cloud refresh (merge keeps local PIN, which public reads strip)
  useEffect(() => {
    let alive = true;
    fetchCloudTenant(slug).then((cloud) => {
      if (!alive || !cloud) return;
      setDraft((prev) => {
        if (!prev) return cloud;
        return cloud.updatedAt >= prev.updatedAt ? { ...cloud, pin: prev.pin ?? cloud.pin } : prev;
      });
    });
    return () => { alive = false; };
  }, [slug]);

  const svgData = useMemo(
    () => (draft ? tenantPlotsToSvgData(draft.project.name, draft.plots) : undefined),
    [draft],
  );

  const center = useMemo<Coordinates>(
    () => tenantCentroid(draft?.geoCorners) ?? ([70.062175, 23.033689] as Coordinates),
    [draft?.geoCorners],
  );

  if (!draft) {
    // Might still be loading from cloud on first paint — loadLocalTenant is sync, so a miss here is a real miss only after fetch settles.
    return (
      <div className="tenant-shell">
        <main className="tenant-main">
          <section className="tenant-card tenant-pin-lock">
            <h2>Project not found</h2>
            <p className="tenant-muted">No project “{slug}” exists yet on this device or in the cloud. If you just onboarded, make sure you’re on the same browser/site where you created it — or start a new project.</p>
            <div className="tenant-actions" style={{ justifyContent: 'center' }}>
              <Link className="a-btn a-btn-primary" to="/onboard">Create your project →</Link>
              <Link className="a-btn" to="/">Back to website</Link>
            </div>
          </section>
        </main>
      </div>
    );
  }

  const verifyPin = async () => {
    setPinError('');
    const pin = pinInput.trim();
    if (!pin) { setPinError('Enter your Admin PIN.'); return; }
    const cloudOk = await verifyTenantPinCloud(slug, pin);
    const localOk = Boolean(draft.pin && pin === draft.pin);
    if (cloudOk || localOk) {
      try { sessionStorage.setItem(`swastik_tenant_admin_${slug}`, '1'); } catch {}
      setUnlocked(true);
      setStatus('Welcome back — you’re editing as Builder Admin.');
    } else {
      setPinError('Incorrect PIN. Check the PIN shown after onboarding (or saved in your WhatsApp message).');
    }
  };

  const patchProject = (patch: Partial<TenantProject['project']>) =>
    setDraft((d) => (d ? { ...d, project: { ...d.project, ...patch } } : d));
  const patchBuilder = (patch: Partial<TenantProject['builder']>) =>
    setDraft((d) => (d ? { ...d, builder: { ...d.builder, ...patch } } : d));

  const patchPlot = (id: string, patch: Partial<TenantPlot>) =>
    setDraft((d) => (d ? { ...d, plots: d.plots.map((p) => (p.id === id ? { ...p, ...patch } : p)) } : d));

  const addPlot = () => {
    if (!draft) return;
    const n = draft.plots.length + 1;
    const plot: TenantPlot = {
      id: `plot-${Date.now()}`,
      name: `Plot-${n}`,
      status: 'Available',
      zone: draft.zones[0]?.name ?? '',
      polygonUV: [[0.44, 0.44], [0.56, 0.44], [0.56, 0.56], [0.44, 0.56]],
      areaSqFt: 0,
      facing: '',
      price: 0,
      buyerNote: '',
    };
    setDraft({ ...draft, plots: [...draft.plots, plot] });
    setStatus(`Added ${plot.name}. Drag/reshape it via Blocks on the demo map below, or edit its details in the table.`);
  };

  const saveAll = async () => {
    if (!draft) return;
    setSaving(true);
    const res = await saveTenantProject(draft);
    setSaving(false);
    setStatus(
      res.cloud === 'netlify'
        ? 'Saved & published — the live website viewer now shows your changes.'
        : 'Saved on this device. Cloud publish unavailable right now (will retry on next Save from the Netlify site).',
    );
  };

  const onLogo = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) { setStatus('Logo is larger than 1.5 MB — please use a smaller image.'); return; }
    patchProject({ logoUrl: await fileToDataUrl(file) });
  };

  const onGallery = async (files: FileList | null) => {
    if (!files?.length || !draft) return;
    const items = [];
    for (const file of Array.from(files)) {
      if (file.size > 2 * 1024 * 1024) { setStatus(`Skipped ${file.name} (over 2 MB).`); continue; }
      items.push({ id: `gal-${Date.now()}-${items.length}`, title: file.name.replace(/\.[^.]+$/, ''), url: await fileToDataUrl(file) });
    }
    if (items.length) setDraft({ ...draft, media: { ...draft.media, gallery: [...draft.media.gallery, ...items] } });
  };

  const onBrochure = async (file: File | undefined) => {
    if (!file || !draft) return;
    if (file.size > 8 * 1024 * 1024) { setStatus('Brochure is larger than 8 MB.'); return; }
    const url = await fileToDataUrl(file);
    setDraft({ ...draft, media: { ...draft.media, brochure: { name: file.name, url } } });
  };

  const moveGallery = (idx: number, dir: -1 | 1) => {
    if (!draft) return;
    const next = [...draft.media.gallery];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    setDraft({ ...draft, media: { ...draft.media, gallery: next } });
  };

  if (!unlocked) {
    return (
      <div className="tenant-shell">
        <header className="tenant-topbar">
          <Link to="/" className="tenant-brand"><strong>SWASTIK</strong><small>Builder Admin</small></Link>
          <div className="tenant-topbar-links">
            <Link to={`/p/${slug}`}>Public viewer</Link>
            <Link to="/">Website</Link>
          </div>
        </header>
        <main className="tenant-main">
          <section className="tenant-card tenant-pin-lock">
            <Lock size={30} aria-hidden="true" style={{ color: '#fbbf24' }} />
            <h2>{draft.project.name} — Builder Admin</h2>
            <p className="tenant-muted">Enter your 6-digit Admin PIN (shown when your project was provisioned and sent to your WhatsApp) to manage branding, plots, media and map alignment.</p>
            {pinError && <p className="tenant-error" role="alert">{pinError}</p>}
            <form onSubmit={(e) => { e.preventDefault(); void verifyPin(); }}>
              <input
                className="tenant-pin-input"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="••••••"
                aria-label="Builder Admin PIN"
                autoFocus
              />
              <button type="submit" className="a-btn a-btn-primary">Unlock Admin Portal</button>
            </form>
            <p className="tenant-muted">Forgot it? The PIN was on the success screen and in your WhatsApp links message after onboarding.</p>
          </section>
        </main>
      </div>
    );
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const publicLink = `${origin}/p/${slug}`;

  return (
    <div className="tenant-shell">
      <header className="tenant-topbar">
        <Link to="/" className="tenant-brand"><strong>SWASTIK</strong><small>Builder Admin</small></Link>
        <div className="tenant-topbar-links">
          <a href={publicLink} target="_blank" rel="noreferrer">Public viewer ↗</a>
          <button
            type="button"
            className="a-btn a-btn-sm"
            onClick={() => { try { sessionStorage.removeItem(`swastik_tenant_admin_${slug}`); } catch {} setUnlocked(false); }}
          >
            <EyeOff size={13} aria-hidden="true" /> Lock
          </button>
        </div>
      </header>

      <main className="tenant-main">
        <section className="tenant-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h2>{draft.project.name}</h2>
              <p className="tenant-muted">{draft.builder.company || draft.builder.name} · {draft.project.city} · <span className={`tenant-badge ${draft.active ? 'on' : 'off'}`}>{draft.active ? 'LIVE' : 'INACTIVE'}</span> · Payment: {draft.payment.status}</p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a className="a-btn a-btn-sm" href={publicLink} target="_blank" rel="noreferrer"><Eye size={13} aria-hidden="true" /> View live site</a>
              <button type="button" className="a-btn a-btn-sm" onClick={() => void navigator.clipboard?.writeText(publicLink)}><Copy size={13} aria-hidden="true" /> Copy link</button>
              <button type="button" className="a-btn a-btn-primary a-btn-sm" onClick={() => void saveAll()} disabled={saving}><Save size={13} aria-hidden="true" /> {saving ? 'Saving…' : 'Save All Changes'}</button>
            </div>
          </div>
          {status && <p className="geo-cal-status" role="status">{status}</p>}
          {!draft.active && <p className="tenant-note">This project is currently <strong>inactive</strong> — its public viewer shows an unavailable message. Toggle it live below.</p>}
        </section>

        <section className="tenant-card tenant-section">
          <h2>Branding &amp; Contact</h2>
          <div className="tenant-formgrid">
            <label className="tenant-field">Project Name<input value={draft.project.name} onChange={(e) => patchProject({ name: e.target.value })} /></label>
            <label className="tenant-field">Tagline / Location<input value={draft.project.tagline} onChange={(e) => patchProject({ tagline: e.target.value })} placeholder="e.g. Farm villas near Mathak Highway" /></label>
            <label className="tenant-field">City / Location<input value={draft.project.city} onChange={(e) => patchProject({ city: e.target.value })} /></label>
            <label className="tenant-field">WhatsApp Inquiry Number<input value={draft.project.whatsapp} onChange={(e) => patchProject({ whatsapp: e.target.value })} placeholder="10-digit mobile with WhatsApp" inputMode="tel" /></label>
            <label className="tenant-field">Instagram Handle / Link<input value={draft.project.instagram} onChange={(e) => patchProject({ instagram: e.target.value })} placeholder="@yourbuilder or instagram.com/…" /></label>
            <label className="tenant-field">Google Maps Location Link<input value={draft.project.googleMapsUrl ?? ''} onChange={(e) => patchProject({ googleMapsUrl: e.target.value })} placeholder="Paste Google Maps share link — visitors tap “Google Maps” to route here" /></label>
            <label className="tenant-field">Builder Contact (for portal record)<input value={draft.builder.mobile} onChange={(e) => patchBuilder({ mobile: e.target.value })} /></label>
          </div>
          <label className="tenant-field">Project Summary (shown in viewer)<textarea rows={3} value={draft.project.summary} onChange={(e) => patchProject({ summary: e.target.value })} placeholder="One or two lines buyers see under your project name…" /></label>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            {draft.project.logoUrl ? (
              <img src={draft.project.logoUrl} alt="Project logo" style={{ height: 52, borderRadius: 10, background: '#fff', padding: 6, objectFit: 'contain' }} />
            ) : (
              <span className="tenant-muted">No logo yet — viewers show the project name.</span>
            )}
            <button type="button" className="a-btn a-btn-sm" onClick={() => logoRef.current?.click()}>Upload / Replace Logo</button>
            {draft.project.logoUrl && (
              <button type="button" className="a-btn a-btn-sm" onClick={() => patchProject({ logoUrl: '' })}>Remove logo</button>
            )}
            <input ref={logoRef} type="file" accept="image/*" hidden onChange={(e) => { void onLogo(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <label className="tenant-check">
            <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} />
            <span><strong>Project live</strong> — uncheck to temporarily take the public viewer offline (then Save).</span>
          </label>
        </section>

        <section className="tenant-card tenant-section">
          <h2>Live Plot &amp; Inventory</h2>
          <p className="tenant-muted">Click any coloured plot on the demo map in the calibration section below to pop up its actions, or edit rows here. Status changes sync to the live viewer instantly; Save publishes everything.</p>
          <label className="a-area-unit-label" style={{ maxWidth: 220 }}>
            Area unit for this table
            <select className="tenant-field" value={areaUnit} onChange={(e) => setAreaUnit(e.target.value as AreaUnitKey)} aria-label="Area unit" style={{ background: '#0a101d', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 9, color: '#fff', padding: '8px 10px', fontSize: 13 }}>
              {AREA_UNITS.map((u) => <option key={u.key} value={u.key}>{u.label} ({u.short})</option>)}
            </select>
          </label>
          <div className="tenant-tablewrap">
            <table className="tenant-table">
              <thead><tr><th>Plot</th><th>Status</th><th>Zone</th><th>{`Area (${AREA_UNITS.find((u) => u.key === areaUnit)?.label})`}</th><th>Length 1 &amp; 2 (m)</th><th>Width 1 &amp; 2 (m)</th><th>Facing</th><th>Price ₹</th><th>Buyer / Note (private)</th><th /></tr></thead>
              <tbody>
                {draft.plots.map((p) => (
                  <tr key={p.id}>
                    <td><input value={draft.labelOverrides?.[p.name] ?? p.name} onChange={(e) => {
                      const v = e.target.value;
                      setDraft((d) => {
                        if (!d) return d;
                        const next = { ...(d.labelOverrides ?? {}) };
                        if (!v.trim() || v.trim() === p.name) delete next[p.name];
                        else next[p.name] = v;
                        return { ...d, labelOverrides: next };
                      });
                    }} aria-label={`Plot number ${p.name}`} style={{ minWidth: 92 }} /></td>
                    <td>
                      <select value={p.status} onChange={(e) => patchPlot(p.id, { status: e.target.value as TenantPlot['status'] })} aria-label={`Status ${p.name}`}>
                        {STATUSES.map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                    <td>
                      <select value={p.zone} onChange={(e) => patchPlot(p.id, { zone: e.target.value })} aria-label={`Zone ${p.name}`}>
                        <option value="">— none —</option>
                        {draft.zones.map((z) => <option key={z.name} value={z.name}>{z.name}</option>)}
                        {p.zone && !draft.zones.some((z) => z.name === p.zone) && <option value={p.zone}>{p.zone}</option>}
                      </select>
                    </td>
                    <td><input type="text" size={10} value={formatAreaInUnit(p.areaSqFt, areaUnit).split(' ')[0]} onChange={(e) => {
                      const numeric = Number(e.target.value.replace(/,/g, '')) || 0;
                      patchPlot(p.id, { areaSqFt: areaToSqft(numeric, areaUnit) });
                    }} aria-label={`Area ${p.name} in ${areaUnit}`} title={`= ${Math.round(p.areaSqFt).toLocaleString('en-IN')} sq ft`} /></td>
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <input type="number" min={0} step="0.1" value={p.lengthM ?? ''} placeholder="L1" onChange={(e) => patchPlot(p.id, { lengthM: Number(e.target.value) || 0 })} aria-label={`Length 1 (m) ${p.name}`} style={{ width: 68 }} />
                        <input type="number" min={0} step="0.1" value={p.length2M ?? ''} placeholder="L2" onChange={(e) => patchPlot(p.id, { length2M: Number(e.target.value) || 0 })} aria-label={`Length 2 (m) ${p.name}`} style={{ width: 68 }} />
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <input type="number" min={0} step="0.1" value={p.breadthM ?? ''} placeholder="W1" onChange={(e) => patchPlot(p.id, { breadthM: Number(e.target.value) || 0 })} aria-label={`Width 1 (m) ${p.name}`} style={{ width: 68 }} />
                        <input type="number" min={0} step="0.1" value={p.breadth2M ?? ''} placeholder="W2" onChange={(e) => patchPlot(p.id, { breadth2M: Number(e.target.value) || 0 })} aria-label={`Width 2 (m) ${p.name}`} style={{ width: 68 }} />
                      </div>
                    </td>
                    <td>
                      <select value={p.facing} onChange={(e) => patchPlot(p.id, { facing: e.target.value })} aria-label={`Facing ${p.name}`}>
                        {FACINGS.map((f) => <option key={f || 'none'} value={f}>{f || '—'}</option>)}
                      </select>
                    </td>
                    <td><input type="number" min={0} value={p.price || ''} onChange={(e) => patchPlot(p.id, { price: Number(e.target.value) || 0 })} aria-label={`Price ${p.name}`} /></td>
                    <td><input value={p.buyerNote} onChange={(e) => patchPlot(p.id, { buyerNote: e.target.value })} placeholder="Private note" aria-label={`Buyer note ${p.name}`} /></td>
                    <td>
                      <button type="button" className="tenant-delbtn" aria-label={`Delete plot ${p.name}`} onClick={() => { if (window.confirm(`Delete plot ${p.name}?`)) setDraft({ ...draft, plots: draft.plots.filter((q) => q.id !== p.id) }); }}>
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
                {draft.plots.length === 0 && (
                  <tr><td colSpan={8} style={{ color: '#94a3b8' }}>No plots yet — add one below, or draw blocks on the demo map and convert them here later.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div><button type="button" className="a-btn a-btn-sm" onClick={addPlot}><Plus size={14} aria-hidden="true" /> Add Plot</button></div>
        </section>

        <section className="tenant-card tenant-section">
          <h2>Zones &amp; Categories</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input value={zoneName} onChange={(e) => setZoneName(e.target.value)} placeholder="Zone name — e.g. 2BHK, Villa, Commercial" aria-label="New zone name" style={{ background: '#020617', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 9, color: '#fff', padding: '8px 10px', fontSize: 13, flex: '1 1 220px', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box' }} />
            <input type="color" value={zoneColor} onChange={(e) => setZoneColor(e.target.value)} aria-label="Zone colour" style={{ width: 42, height: 36, padding: 0, border: '1px solid rgba(255,255,255,0.2)', borderRadius: 9, background: '#020617', cursor: 'pointer' }} />
            <button
              type="button"
              className="a-btn a-btn-sm"
              disabled={!zoneName.trim()}
              onClick={() => {
                const name = zoneName.trim();
                if (draft.zones.some((z) => z.name === name)) { setStatus(`Zone “${name}” already exists.`); return; }
                setDraft({ ...draft, zones: [...draft.zones, { name, color: zoneColor }] });
                setZoneName('');
              }}
            >
              <Plus size={14} aria-hidden="true" /> Add Zone
            </button>
          </div>
          <div className="geo-cal-blocklist">
            {draft.zones.map((z) => (
              <span key={z.name} className="geo-cal-blockchip">
                <span className="geo-cal-blockchip-main" style={{ cursor: 'default' }}>
                  <i style={{ background: z.color }} aria-hidden="true" />
                  {z.name} <small style={{ color: '#94a3b8', fontWeight: 600 }}>({draft.plots.filter((p) => p.zone === z.name).length})</small>
                </span>
                <button type="button" className="geo-cal-blockchip-del" aria-label={`Delete zone ${z.name}`} onClick={() => { if (window.confirm(`Delete zone ${z.name}? Plots keep their text; they'll show as uncategorised until reassigned.`)) setDraft({ ...draft, zones: draft.zones.filter((q) => q.name !== z.name) }); }}>
                  <Trash2 size={12} aria-hidden="true" />
                </button>
              </span>
            ))}
            {draft.zones.length === 0 && <span className="tenant-muted">No zones yet — create 1BHK / 2BHK / Villa / Commercial categories and assign plots above. Buyers can filter by zone in the viewer.</span>}
          </div>
          {BLOCK_COLOR_PALETTE.length > 0 && draft.zones.length > 0 && (
            <p className="tenant-muted">Tip: zone colours are saved with your project; the viewer’s Zones filter uses them for colour-coding.</p>
          )}
        </section>

        <section className="tenant-card tenant-section">
          <h2>Gallery &amp; Brochure</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="a-btn a-btn-sm" onClick={() => galleryRef.current?.click()}><Plus size={14} aria-hidden="true" /> Add Photos / Renders</button>
            <input ref={galleryRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void onGallery(e.target.files); e.target.value = ''; }} />
            <button type="button" className="a-btn a-btn-sm" onClick={() => brochureRef.current?.click()}><Plus size={14} aria-hidden="true" /> Upload Brochure (PDF)</button>
            <input ref={brochureRef} type="file" accept="application/pdf" hidden onChange={(e) => { void onBrochure(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          {draft.media.brochure && (
            <p className="tenant-note" style={{ margin: 0 }}>
              Brochure: <strong>{draft.media.brochure.name}</strong> — visible under Files/Brochure in the live viewer.{' '}
              <button type="button" className="tenant-copy-pin" onClick={() => setDraft({ ...draft, media: { ...draft.media, brochure: null } })}>Remove</button>
            </p>
          )}
          {draft.media.gallery.length === 0 ? (
            <p className="tenant-muted">No gallery images yet. Add site photos, 3D renders or construction progress — they appear in the viewer’s Gallery after Save.</p>
          ) : (
            <div className="tenant-gallerygrid">
              {draft.media.gallery.map((g, i) => (
                <div key={g.id} className="tenant-galleryitem">
                  <img src={g.url} alt={g.title} />
                  <div style={{ fontSize: 11.5, color: '#cbd5e1', fontWeight: 700 }}>{g.title}</div>
                  <div className="tenant-gallery-actions">
                    <button type="button" onClick={() => moveGallery(i, -1)} disabled={i === 0}>← Move</button>
                    <button type="button" onClick={() => moveGallery(i, 1)} disabled={i === draft.media.gallery.length - 1}>Move →</button>
                    <button type="button" onClick={() => setDraft({ ...draft, media: { ...draft.media, gallery: draft.media.gallery.filter((q) => q.id !== g.id) } })}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="tenant-card tenant-section">
          <h2>Map Alignment, Blocks &amp; Drawing</h2>
          <p className="tenant-muted">
            Drag ✥ to move the layout, ⟳ to rotate it, TL/TR/BR/BL to pin corners, click any plot/block for Edit/Delete,
            or draw new coloured blocks with Draw New Block below. Save Alignment here stores the map; <strong>Save All Changes</strong> at the top publishes the full project.
          </p>
          <GeoCalibrationMap
            key={slug}
            projectSlug={slug}
            projectName={draft.project.name}
            center={center}
            cadPreview={{ asset: '', widthMeters: 220, heightMeters: 220, rotationDeg: 0, geoCorners: draft.geoCorners ?? undefined }}
            svgPlotData={svgData}
            initialCorners={draft.geoCorners ?? undefined}
            initialBlocks={draft.blocks}
            initialLabelOverrides={draft.labelOverrides}
            onCornersChange={(c) => setDraft((d) => (d && d.geoCorners !== c ? { ...d, geoCorners: c } : d))}
            onBlocksChange={(b) => setDraft((d) => (d && d.blocks !== b ? { ...d, blocks: b } : d))}
            onLabelOverridesChange={(o) => setDraft((d) => (d && d.labelOverrides !== o ? { ...d, labelOverrides: o } : d))}
            onSaved={(m) => setStatus(m)}
          />
        </section>

        <section className="tenant-card">
          <CompanyBranding />
        </section>

        <section className="tenant-card">
          <CompanyBranding />
        </section>

        <section className="tenant-card tenant-section">
          <h2>Public Links</h2>
          <div className="tenant-linkcard">
            <div><small>Public 3D Viewer</small><a href={publicLink} target="_blank" rel="noreferrer">{publicLink}</a></div>
            <button type="button" className="a-btn a-btn-sm" onClick={() => void navigator.clipboard?.writeText(publicLink)}><Copy size={13} aria-hidden="true" /> Copy</button>
          </div>
          <p className="tenant-muted">Share the public link on WhatsApp, Instagram bio and brochures. Buyers tap any plot to enquire on your WhatsApp number.</p>
          <div><Link className="a-btn a-btn-sm" to="/onboard"><ArrowLeft size={13} aria-hidden="true" /> Create another project</Link></div>
        </section>
      </main>
    </div>
  );
}
