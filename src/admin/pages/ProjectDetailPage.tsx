import { ArrowLeft, ArrowUpRight, Copy, MapPin, Search, Check, ExternalLink, Link2, Info, Images, Map } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { getProject, setPlotStatus, formatStatus, statusColor } from '../store';
import { loadGeoCalibration, saveGeoCalibrationLocal, isValidDimensionOverrides, type PlotDimensions } from '../../lib/geoCalibration';
import { AREA_UNITS, areaToSqft, convertArea, formatAreaInUnit, formatLengthMeters, type AreaUnitKey } from '../../lib/areaUnits';

const DIM_OVERRIDES_KEY = 'swastik_admin_dims_v1';

function loadDimOverrides(slug: string): Record<string, PlotDimensions> {
  const fromGeo = loadGeoCalibration(slug)?.dimensionOverrides;
  if (isValidDimensionOverrides(fromGeo)) return fromGeo;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(DIM_OVERRIDES_KEY) || '{}') as Record<string, Record<string, PlotDimensions>>;
    return parsed[slug] ?? {};
  } catch {
    return {};
  }
}

function saveDimOverrides(slug: string, all: Record<string, PlotDimensions>) {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(DIM_OVERRIDES_KEY) || '{}') as Record<string, Record<string, PlotDimensions>>;
    parsed[slug] = all;
    window.localStorage.setItem(DIM_OVERRIDES_KEY, JSON.stringify(parsed));
  } catch {}
  // Also persist into the shared geo record so the viewer + Map Studio see the same values.
  const geo = loadGeoCalibration(slug);
  if (geo) saveGeoCalibrationLocal(slug, geo.corners, geo.blocks, geo.hiddenPlotIds, geo.labelOverrides, all);
  try {
    window.dispatchEvent(new CustomEvent('mae-store-updated', { detail: { key: 'mae_geo_dimensions' } }));
  } catch {}
}
import type { PlotStatus, AdminPlot } from '../store';
import { getLayoutMeta } from '../workspace';
import { notify } from '../ui';

const statusOrder: PlotStatus[] = ['available', 'hold', 'reserved', 'sold'];
const filterOptions: Array<{ key: 'all' | PlotStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'available', label: 'Available' },
  { key: 'hold', label: 'On Hold' },
  { key: 'reserved', label: 'Reserved' },
  { key: 'sold', label: 'Sold' },
];

export default function ProjectDetailPage() {
  const { slug = '' } = useParams();
  const initial = getProject(slug);
  const [plots, setPlots] = useState<AdminPlot[]>(initial?.plots || []);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | PlotStatus>('all');
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<'inventory' | 'share'>('inventory');
  const [areaUnit, setAreaUnit] = useState<AreaUnitKey>('sqft');
  const [lenUnit, setLenUnit] = useState<'m' | 'ft' | 'yd'>('m');
  const [dimOverrides, setDimOverrides] = useState<Record<string, PlotDimensions>>(() => loadDimOverrides(slug));

  const setPlotDims = (plotId: string, patch: Partial<PlotDimensions>) => {
    const plot = plots.find((p) => p.id === plotId);
    if (!plot) return;
    const base: PlotDimensions = dimOverrides[plotId] ?? {
      lengthM: Math.max(plot.width, plot.height),
      breadthM: Math.min(plot.width, plot.height),
      areaSqFt: plot.areaSqft,
    };
    const nextAll = { ...dimOverrides, [plotId]: { ...base, ...patch } };
    setDimOverrides(nextAll);
    saveDimOverrides(slug, nextAll);
  };

  const project = initial;
  const layoutMeta = getLayoutMeta(slug);

  const counts = useMemo(() => {
    const c = { all: plots.length, available: 0, hold: 0, reserved: 0, sold: 0 } as Record<string, number>;
    for (const p of plots) c[p.status] = (c[p.status] || 0) + 1;
    return c;
  }, [plots]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return plots.filter((p) => {
      if (filter !== 'all' && p.status !== filter) return false;
      if (term && !p.plotNumber.toLowerCase().includes(term) && !p.zone.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [plots, q, filter]);

  const onStatusChange = (plotId: string, status: PlotStatus) => {
    setPlotStatus(slug, plotId, status);
    setPlots((prev) => prev.map((p) => (p.id === plotId ? { ...p, status } : p)));
    notify(`Plot ${plotId} set to ${formatStatus(status)}. The buyer viewer is updated.`);
  };

  const publicUrl = `${window.location.origin}${import.meta.env.BASE_URL}viewer/${slug}`;
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(publicUrl); }
    catch {
      const ta = document.createElement('textarea'); ta.value = publicUrl; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  if (!project) {
    return (
      <>
        <header className="a-topbar"><div className="a-topbar-left"><h1 className="a-page-title">Project not found</h1></div></header>
        <div className="a-content"><div className="a-panel"><div className="a-empty">This project does not exist. <Link className="a-arrow-link" to="/admin/projects">Go to projects</Link></div></div></div>
      </>
    );
  }

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left">
          <div className="a-breadcrumb">
            <Link to="/admin/projects">Projects</Link>
            <span>/</span>
            <span style={{ color: '#d7e7dc' }}>{project.name}</span>
          </div>
        </div>
        <div className="a-topbar-right">
          <Link className="a-btn a-btn-sm" to="/admin/layouts"><Map size={14} /> Layout studio</Link>
          <Link className="a-btn a-btn-sm" to="/admin/media"><Images size={14} /> Media</Link>
          <button className="a-btn a-btn-sm" onClick={copyLink}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy link'}
          </button>
          <Link className="a-btn a-btn-sm" to={`/viewer/${project.slug}`}>
            Open map <ArrowUpRight size={14} />
          </Link>
          {layoutMeta?.googleMapsUrl && (
            <a className="a-btn a-btn-sm" href={layoutMeta.googleMapsUrl} target="_blank" rel="noreferrer">
              Google Maps <ArrowUpRight size={14} />
            </a>
          )}
        </div>
      </header>

      <div className="a-content">
        <div className="a-detail-head">
          <div>
            <Link to="/admin/projects" className="a-arrow-link" style={{ marginBottom: 10, display: 'inline-flex', color: '#9fb3a7' }}>
              <ArrowLeft size={14} /> Back to projects
            </Link>
            <h1 className="a-detail-title">{project.name}</h1>
            <div className="a-detail-loc"><MapPin size={14} /> {project.location}</div>
          </div>
          <div className="a-detail-actions">
            <a className="a-btn" href={project.mapUrl} target="_blank" rel="noreferrer">Google Maps <ExternalLink size={14} /></a>
          </div>
        </div>

        <section className="a-stats">
          <div className="a-stat"><div className="a-stat-top"><span className="a-stat-label">Total Plots</span><div className="a-stat-icon blue"><MapPin size={18} /></div></div><div className="a-stat-value">{counts.all}</div><div className="a-stat-meta">In this project</div></div>
          <div className="a-stat"><div className="a-stat-top"><span className="a-stat-label">Available</span><div className="a-stat-icon green"><span style={{ width: 10, height: 10, borderRadius: 99, background: '#7dd97a' }} /></div></div><div className="a-stat-value">{counts.available}</div><div className="a-stat-meta"><span className="up">{counts.all ? Math.round((counts.available / counts.all) * 100) : 0}%</span> open for sale</div></div>
          <div className="a-stat"><div className="a-stat-top"><span className="a-stat-label">On Hold / Reserved</span><div className="a-stat-icon amber"><span style={{ width: 10, height: 10, borderRadius: 99, background: '#f2b86e' }} /></div></div><div className="a-stat-value">{counts.hold + counts.reserved}</div><div className="a-stat-meta">{counts.hold} hold, {counts.reserved} reserved</div></div>
          <div className="a-stat"><div className="a-stat-top"><span className="a-stat-label">Sold</span><div className="a-stat-icon" style={{ background: 'rgba(239,122,122,0.1)', color: '#ef7a7a', borderColor: 'rgba(239,122,122,0.18)' }}><span style={{ width: 10, height: 10, borderRadius: 99, background: '#ef7a7a' }} /></div></div><div className="a-stat-value">{counts.sold}</div><div className="a-stat-meta">Closed plots</div></div>
        </section>

        <div style={{ display: 'flex', gap: 8, marginBottom: -8 }}>
          <button className={`a-filter-tab${tab === 'inventory' ? ' active' : ''}`} onClick={() => setTab('inventory')}>Plot Inventory</button>
          <button className={`a-filter-tab${tab === 'share' ? ' active' : ''}`} onClick={() => setTab('share')}>Share & Info</button>
        </div>

        {tab === 'inventory' && (
          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Plot Inventory</h2>
                <p className="a-panel-sub">Update plot status — changes publish to the buyer-facing viewer instantly.</p>
              </div>
              <div className="a-toolbar-right">
                <div className="a-search" style={{ minWidth: 240 }}>
                  <Search size={16} />
                  <input placeholder="Search plot number..." value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <label className="a-area-unit-label">
                  Area unit
                  <select className="a-select" value={areaUnit} onChange={(e) => setAreaUnit(e.target.value as AreaUnitKey)} aria-label="Area unit">
                    {AREA_UNITS.map((u) => <option key={u.key} value={u.key}>{u.label}</option>)}
                  </select>
                </label>
                <label className="a-area-unit-label">
                  Length
                  <select className="a-select" value={lenUnit} onChange={(e) => setLenUnit(e.target.value as 'm' | 'ft' | 'yd')} aria-label="Length unit">
                    <option value="m">Metres</option>
                    <option value="ft">Feet</option>
                    <option value="yd">Yards</option>
                  </select>
                </label>
              </div>
            </div>

            <div style={{ padding: '14px 20px', borderBottom: '1px solid #1c382c' }}>
              <div className="a-filter-tabs">
                {filterOptions.map((opt) => (
                  <button key={opt.key} className={`a-filter-tab${filter === opt.key ? ' active' : ''}`} onClick={() => setFilter(opt.key)}>
                    {opt.label}<span className="count">{counts[opt.key] ?? 0}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="a-table-wrap">
              <table className="a-table">
                <thead><tr><th>Plot No.</th><th>Zone</th><th>{`Area (${AREA_UNITS.find((u) => u.key === areaUnit)?.label})`}</th><th>Length ({lenUnit})</th><th>Breadth ({lenUnit})</th><th>Status</th><th>Update Status</th></tr></thead>
                <tbody>
                  {filtered.map((plot) => (
                    <tr key={plot.id}>
                      <td><span className="a-plot-name">{plot.plotNumber}</span></td>
                      <td className="a-muted">{plot.zone}</td>
                      <td>{formatAreaInUnit(dimOverrides[plot.id]?.areaSqFt ?? plot.areaSqft, areaUnit)}</td>
                      <td>
                        <input
                          type="number" min={0} step="0.1" className="a-dims-input"
                          value={(() => {
                            const m = dimOverrides[plot.id]?.lengthM ?? Math.max(plot.width, plot.height);
                            return lenUnit === 'ft' ? Math.round(m * 3.28084 * 100) / 100 : lenUnit === 'yd' ? Math.round(m * 1.09361 * 100) / 100 : m;
                          })()}
                          onChange={(e) => {
                            const v = Number(e.target.value) || 0;
                            setPlotDims(plot.id, { lengthM: lenUnit === 'ft' ? v / 3.28084 : lenUnit === 'yd' ? v / 1.09361 : v });
                          }}
                          aria-label={`Length of ${plot.plotNumber} in ${lenUnit}`}
                        />
                      </td>
                      <td>
                        <input
                          type="number" min={0} step="0.1" className="a-dims-input"
                          value={(() => {
                            const m = dimOverrides[plot.id]?.breadthM ?? Math.min(plot.width, plot.height);
                            return lenUnit === 'ft' ? Math.round(m * 3.28084 * 100) / 100 : lenUnit === 'yd' ? Math.round(m * 1.09361 * 100) / 100 : m;
                          })()}
                          onChange={(e) => {
                            const v = Number(e.target.value) || 0;
                            setPlotDims(plot.id, { breadthM: lenUnit === 'ft' ? v / 3.28084 : lenUnit === 'yd' ? v / 1.09361 : v });
                          }}
                          aria-label={`Breadth of ${plot.plotNumber} in ${lenUnit}`}
                        />
                      </td>
                      <td><span className={`a-status ${plot.status}`}><span className="dot" />{formatStatus(plot.status)}</span></td>
                      <td>
                        <select className="a-select" value={plot.status} onChange={(e) => onStatusChange(plot.id, e.target.value as PlotStatus)} aria-label={`Update status for ${plot.plotNumber}`}>
                          {statusOrder.map((s) => <option key={s} value={s}>{formatStatus(s)}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && <tr><td colSpan={6}><div className="a-empty">No plots found for this filter.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === 'share' && (
          <div className="a-split">
            <section className="a-panel">
              <div className="a-panel-head"><div><h2 className="a-panel-title">Share Project</h2><p className="a-panel-sub">Send this link to buyers to show the live project map.</p></div></div>
              <div className="a-panel-body">
                <div className="a-field" style={{ marginTop: 0 }}>
                  <label>Public viewer link</label>
                  <div className="a-input-wrap" style={{ height: 'auto', minHeight: 46, padding: '10px 14px' }}>
                    <Link2 size={16} style={{ flex: '0 0 auto' }} />
                    <input value={publicUrl} readOnly style={{ fontSize: 12 }} />
                  </div>
                </div>
                <div style={{ marginTop: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button className="a-btn a-btn-primary" onClick={copyLink}>{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy link'}</button>
                  <Link className="a-btn" to={`/viewer/${project.slug}`}>Open viewer <ArrowUpRight size={15} /></Link>
                </div>
                <div style={{ marginTop: 20, padding: 14, background: '#0f211a', border: '1px solid #234434', borderRadius: 10 }}>
                  <p style={{ margin: 0, fontSize: 12, color: '#9aafa2', lineHeight: 1.7 }}>
                    This is the customer-facing project link. Share it on WhatsApp or your website. Plot availability is
                    managed from the Inventory tab and is reflected on the live map as soon as you save a change.
                  </p>
                </div>
              </div>
            </section>

            <section className="a-panel">
              <div className="a-panel-head"><div><h2 className="a-panel-title">Project Info</h2><p className="a-panel-sub">Basic project details.</p></div></div>
              <div className="a-panel-body">
                <div className="a-summary-list">
                  <div className="a-summary-row"><span className="a-summary-label"><Info size={15} style={{ color: '#a7a7a7' }} /> Project name</span><span className="a-summary-value">{project.name}</span></div>
                  <div className="a-summary-row"><span className="a-summary-label">Category</span><span className="a-summary-value">{project.category}</span></div>
                  <div className="a-summary-row"><span className="a-summary-label">Location</span><span className="a-summary-value" style={{ textAlign: 'right', maxWidth: 220 }}>{project.location}</span></div>
                  <div className="a-summary-row"><span className="a-summary-label">Total plots</span><span className="a-summary-value">{project.plotCount}</span></div>
                  <div className="a-summary-row">
                    <span className="a-summary-label">Layout source</span>
                    <span className="a-summary-value" style={{ fontSize: 12, color: '#b7cdc0', textAlign: 'right', maxWidth: 220 }}>
                      {layoutMeta?.fileName ?? project.cadPreview?.asset.split('/').pop() ?? 'Not attached'}
                    </span>
                  </div>
                  <div className="a-summary-row">
                    <span className="a-summary-label">Title notes</span>
                    <span className="a-summary-value" style={{ fontSize: 12, color: '#b7cdc0', textAlign: 'right', maxWidth: 220 }}>
                      {layoutMeta?.rera || '—'}
                    </span>
                  </div>
                  <div className="a-summary-row"><span className="a-summary-label">Map source</span><a className="a-arrow-link" href={project.mapUrl} target="_blank" rel="noreferrer">Google Maps <ExternalLink size={12} /></a></div>
                </div>
                <div style={{ marginTop: 16 }}>
                  <div className="a-summary-bar" aria-hidden="true">
                    {statusOrder.map((s) => {
                      const count = counts[s];
                      return count > 0 ? <span key={s} style={{ width: `${(count / Math.max(counts.all, 1)) * 100}%`, background: statusColor(s) }} /> : null;
                    })}
                  </div>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
                    {statusOrder.map((s) => <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#b7cdc0' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: statusColor(s) }} />{formatStatus(s)} ({counts[s]})</span>)}
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
