import { FormEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ExternalLink,
  Eye,
  FileText,
  FolderPlus,
  Instagram,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { AREA_UNITS, formatAreaInUnit, type AreaUnitKey } from '../../lib/areaUnits';
import { clientProjects } from '../../lib/clientProjects';
import {
  isValidDimensionOverrides,
  GEO_CORNERS_BAKED_AT,
  loadGeoCalibration,
  saveGeoCalibration,
  saveGeoCalibrationLocal,
  type GeoCorners,
  type PlotDimensions,
} from '../../lib/geoCalibration';
import { setPlotStatusOverride, type StoredPlotStatus } from '../../lib/plotStatusOverrides';
import { getSvgPlotDataForProject } from '../../services/customerPortalApi';
import {
  getPlatformState,
  slugifyCompany,
  upsertCompanyWorkspace,
} from '../../services/platformStore';

type ZoneOption = '1 BHK' | '2 BHK' | '3 BHK' | 'Villa Plot' | 'Commercial' | 'Corner Plot';
type StatusOption = 'Available' | 'Booked' | 'Sold' | 'Hold' | 'Reserved';

type EditablePlotRow = {
  id: string;
  plotNumber: string;
  zone: ZoneOption;
  status: StatusOption;
};

type QuickDetailKey = 'instagram' | 'whatsapp' | 'location' | 'info' | 'brochure' | null;

const ZONE_OPTIONS: ZoneOption[] = ['1 BHK', '2 BHK', '3 BHK', 'Villa Plot', 'Commercial', 'Corner Plot'];
const STATUS_OPTIONS: StatusOption[] = ['Available', 'Booked', 'Sold', 'Hold', 'Reserved'];
const ZONES_STORAGE_KEY = 'swastik_portal_plot_zones_v1';
const DIM_OVERRIDES_KEY = 'swastik_admin_dims_v1';
const FALLBACK_CORNERS: GeoCorners = [
  [70.0342, 23.0001],
  [70.0369, 22.9993],
  [70.0358, 22.9961],
  [70.0331, 22.9969],
];

function loadPortalDimOverrides(slug: string): Record<string, PlotDimensions> {
  const fromGeo = loadGeoCalibration(slug)?.dimensionOverrides;
  if (isValidDimensionOverrides(fromGeo)) return fromGeo;
  if (typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(DIM_OVERRIDES_KEY) || '{}') as Record<string, Record<string, PlotDimensions>>;
    return parsed[slug] ?? {};
  } catch {
    return {};
  }
}

function persistPortalDimOverrides(slug: string, all: Record<string, PlotDimensions>): void {
  if (typeof window === 'undefined') return;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(DIM_OVERRIDES_KEY) || '{}') as Record<string, Record<string, PlotDimensions>>;
    parsed[slug] = all;
    window.localStorage.setItem(DIM_OVERRIDES_KEY, JSON.stringify(parsed));
  } catch {}
  const geo = loadGeoCalibration(slug);
  const bakedCorners = clientProjects.find((p) => p.slug === slug)?.cadPreview?.geoCorners;
  const corners =
    geo?.corners && geo.updatedAt >= GEO_CORNERS_BAKED_AT
      ? geo.corners
      : bakedCorners && bakedCorners.length === 4
        ? bakedCorners
        : FALLBACK_CORNERS;
  saveGeoCalibrationLocal(slug, corners, geo?.blocks ?? [], geo?.hiddenPlotIds ?? [], geo?.labelOverrides ?? {}, all);
  void saveGeoCalibration(slug, corners, undefined, geo?.blocks ?? [], geo?.hiddenPlotIds ?? [], geo?.labelOverrides ?? {}, all);
  try {
    window.dispatchEvent(new CustomEvent('mae-store-updated', { detail: { key: 'mae_geo_dimensions' } }));
  } catch {}
}

function readZones(): Record<string, ZoneOption> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(ZONES_STORAGE_KEY) || '{}') as Record<string, ZoneOption>;
  } catch {
    return {};
  }
}

function writeZones(zones: Record<string, ZoneOption>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ZONES_STORAGE_KEY, JSON.stringify(zones));
  } catch {
    // ignore storage errors
  }
}

type Props = {
  companySlug: string;
  onSelectProjectSlug?: (slug: string) => void;
};

export default function CustomerProjectHome({ companySlug, onSelectProjectSlug }: Props) {
  const [platform, setPlatform] = useState(() => getPlatformState());
  const company = platform.companies.find((c) => c.companySlug === companySlug) ?? platform.companies[0];
  const clientProject = clientProjects.find((p) => p.slug === companySlug) ?? clientProjects[0];

  const [search, setSearch] = useState('');
  const [zoneMap, setZoneMap] = useState<Record<string, ZoneOption>>(() => readZones());
  const [customRows, setCustomRows] = useState<EditablePlotRow[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  // Quick detail drawer/modal (Instagram, WhatsApp, Location, Project Info, Brochure)
  const [activeDetail, setActiveDetail] = useState<QuickDetailKey>(null);
  const [editInstagram, setEditInstagram] = useState(company?.instagramUrl ?? '');
  const [editWhatsapp, setEditWhatsapp] = useState(company?.whatsappNumber ?? '');
  const [editLocation, setEditLocation] = useState(company?.address ?? clientProject.location);
  const [editInfo, setEditInfo] = useState(clientProject.summary);
  const [detailSaved, setDetailSaved] = useState(false);

  // + Add Plot modal & + Add New Project modal
  const [showAddPlot, setShowAddPlot] = useState(false);
  const [newPlotNum, setNewPlotNum] = useState('');
  const [newPlotZone, setNewPlotZone] = useState<ZoneOption>('2 BHK');
  const [newPlotStatus, setNewPlotStatus] = useState<StatusOption>('Available');

  const [showAddProject, setShowAddProject] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjLoc, setNewProjLoc] = useState('');
  const [newProjWa, setNewProjWa] = useState('');

  const svgPlots = useMemo(() => getSvgPlotDataForProject(companySlug)?.plots ?? [], [companySlug]);

  const [statusOverridesLocal, setStatusOverridesLocal] = useState<Record<string, StatusOption>>({});
  const [areaUnit, setAreaUnit] = useState<AreaUnitKey>('sqft');
  const [lenUnit, setLenUnit] = useState<'m' | 'ft' | 'yd'>('m');
  const [savedDims, setSavedDims] = useState<Record<string, PlotDimensions>>(() => loadPortalDimOverrides(companySlug));
  const [draftDims, setDraftDims] = useState<Record<string, PlotDimensions>>(() => loadPortalDimOverrides(companySlug));
  const [saveToast, setSaveToast] = useState<string | null>(null);

  const toDisplayLen = (m: number | undefined): number | '' => {
    if (m === undefined || !Number.isFinite(m) || m <= 0) return '';
    return lenUnit === 'ft'
      ? Math.round(m * 3.28084 * 100) / 100
      : lenUnit === 'yd'
        ? Math.round(m * 1.09361 * 100) / 100
        : Math.round(m * 100) / 100;
  };

  const fromDisplayLen = (v: number): number =>
    lenUnit === 'ft' ? v / 3.28084 : lenUnit === 'yd' ? v / 1.09361 : v;

  const setDraftPlotDims = (plotId: string, patch: Partial<PlotDimensions>, fallbackW = 12, fallbackL = 18) => {
    const base: PlotDimensions = draftDims[plotId] ?? {
      lengthM: fallbackL,
      breadthM: fallbackW,
      areaSqFt: Math.round(fallbackL * fallbackW * 10.7639104167 * 100) / 100,
    };
    const merged: PlotDimensions = { ...base, ...patch };
    const l1 = merged.lengthM > 0 ? merged.lengthM : 0;
    const l2 = merged.length2M && merged.length2M > 0 ? merged.length2M : 0;
    const w1 = merged.breadthM > 0 ? merged.breadthM : 0;
    const w2 = merged.breadth2M && merged.breadth2M > 0 ? merged.breadth2M : 0;
    const avgL = l2 > 0 ? (l1 + l2) / 2 : l1;
    const avgW = w2 > 0 ? (w1 + w2) / 2 : w1;
    if (avgL > 0 && avgW > 0 && patch.areaSqFt === undefined) {
      merged.areaSqFt = Math.round(avgL * avgW * 10.7639104167 * 100) / 100;
    }
    setDraftDims((prev) => ({ ...prev, [plotId]: merged }));
  };

  const isPlotDirty = (plotId: string) => {
    const d = draftDims[plotId];
    const s = savedDims[plotId];
    if (!d) return false;
    if (!s) return true;
    return (
      (d.lengthM ?? 0) !== (s.lengthM ?? 0) ||
      (d.length2M ?? 0) !== (s.length2M ?? 0) ||
      (d.breadthM ?? 0) !== (s.breadthM ?? 0) ||
      (d.breadth2M ?? 0) !== (s.breadth2M ?? 0) ||
      (d.areaSqFt ?? 0) !== (s.areaSqFt ?? 0)
    );
  };

  const hasUnsavedDims = useMemo(
    () => Object.keys(draftDims).some((id) => isPlotDirty(id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draftDims, savedDims],
  );

  const savePlotDims = (plotId: string) => {
    const draft = draftDims[plotId];
    if (!draft) return;
    const nextAll = { ...savedDims, [plotId]: draft };
    setSavedDims(nextAll);
    persistPortalDimOverrides(companySlug, nextAll);
    setSaveToast(`Saved 4-side dimensions for ${plotId}`);
    window.setTimeout(() => setSaveToast(null), 2200);
  };

  const saveAllDims = () => {
    const nextAll = { ...savedDims, ...draftDims };
    setSavedDims(nextAll);
    persistPortalDimOverrides(companySlug, nextAll);
    setSaveToast('All plot dimensions saved & synced to live 3D map.');
    window.setTimeout(() => setSaveToast(null), 2200);
  };

  const rows: EditablePlotRow[] = useMemo(() => {
    const base: EditablePlotRow[] = svgPlots.slice(0, 20).map((p, idx) => {
      const key = `${companySlug}::${p.id}`;
      const defaultZone: ZoneOption =
        idx % 3 === 0 ? '1 BHK' : idx % 3 === 1 ? '3 BHK' : '2 BHK';
      return {
        id: p.id,
        plotNumber: p.id,
        zone: zoneMap[key] ?? defaultZone,
        status: statusOverridesLocal[key] ?? (p.status as StatusOption),
      };
    });
    return [...customRows, ...base];
  }, [svgPlots, companySlug, zoneMap, statusOverridesLocal, customRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.plotNumber.toLowerCase().includes(q) ||
        r.zone.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const handleZoneChange = (plotId: string, zone: ZoneOption) => {
    const key = `${companySlug}::${plotId}`;
    const next = { ...zoneMap, [key]: zone };
    setZoneMap(next);
    writeZones(next);
  };

  const handleStatusChange = (plotId: string, status: StatusOption) => {
    const key = `${companySlug}::${plotId}`;
    setStatusOverridesLocal((prev) => ({ ...prev, [key]: status }));
    const mapped = (status === 'Booked' ? 'reserved' : status.toLowerCase()) as StoredPlotStatus;
    setPlotStatusOverride(companySlug, plotId, mapped);
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/view/${companySlug}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      window.open(shareUrl, '_blank');
    }
  };

  const handleSaveDetail = (e: FormEvent) => {
    e.preventDefault();
    if (company) {
      const next = upsertCompanyWorkspace({
        ...company,
        instagramUrl: editInstagram.trim(),
        whatsappNumber: editWhatsapp.replace(/[^\d]/g, ''),
        address: editLocation.trim(),
      });
      setPlatform(next);
    }
    setDetailSaved(true);
    window.setTimeout(() => {
      setDetailSaved(false);
      setActiveDetail(null);
    }, 900);
  };

  const handleAddPlot = (e: FormEvent) => {
    e.preventDefault();
    const num = newPlotNum.trim() || `PLOT-${rows.length + 1}`;
    setCustomRows((prev) => [
      { id: num, plotNumber: num, zone: newPlotZone, status: newPlotStatus },
      ...prev,
    ]);
    setNewPlotNum('');
    setShowAddPlot(false);
  };

  const handleAddProject = (e: FormEvent) => {
    e.preventDefault();
    const slug = slugifyCompany(newProjName);
    const now = new Date().toISOString();
    const next = upsertCompanyWorkspace({
      id: `comp-${Date.now()}`,
      companyName: newProjName.trim(),
      companySlug: slug,
      contactName: company?.contactName ?? 'Developer',
      phone: newProjWa || company?.phone || '+91 98250 11234',
      email: company?.email ?? 'buyer@swastiklands.online',
      address: newProjLoc.trim() || 'Gujarat',
      whatsappNumber: newProjWa.replace(/[^\d]/g, ''),
      instagramUrl: '',
      status: 'Active',
      paymentRef: `PRJ-${Date.now().toString().slice(-5)}`,
      amountPaid: 0,
      plotCount: 0,
      calibrated: false,
      published: false,
      createdAt: now,
      updatedAt: now,
    });
    setPlatform(next);
    setNewProjName('');
    setNewProjLoc('');
    setNewProjWa('');
    setShowAddProject(false);
    onSelectProjectSlug?.(slug);
  };

  const statusColor = (status: StatusOption) => {
    if (status === 'Available') return '#34d399';
    if (status === 'Sold') return '#f87171';
    if (status === 'Booked' || status === 'Reserved') return '#fbbf24';
    return '#93c5fd';
  };

  return (
    <section className="portal-section" style={{ position: 'relative' }}>
      {/* Top Hero: Project Name Card + Interactive 3D Map Preview Card */}
      <div className="portal-home-hero">
        <div className="portal-card portal-home-project-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 10 }}>
            <div>
              <span className="portal-kicker">Project Workspace · Home</span>
              <h2 className="portal-home-title">{company?.companyName ?? clientProject.name}</h2>
              <p style={{ margin: '6px 0 0', fontSize: 13, color: '#94a3b8' }}>
                <MapPin size={13} style={{ display: 'inline', marginRight: 4, color: '#fbbf24' }} />
                {company?.address ?? clientProject.location}
              </p>
            </div>
            <select
              className="portal-select"
              style={{ width: 'auto', minWidth: 0, maxWidth: 'min(220px, 100%)', fontSize: 12 }}
              value={companySlug}
              onChange={(e) => onSelectProjectSlug?.(e.target.value)}
              aria-label="Switch project"
            >
              {platform.companies.map((c) => (
                <option key={c.companySlug} value={c.companySlug}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Sidebar/Action Pills matching mockup (Instagram, WhatsApp, Location, Info, Brochure, + Add Project) */}
          <div className="portal-home-quick-links">
            <button type="button" className="portal-ghost-btn" onClick={() => setActiveDetail('instagram')}>
              <Instagram size={13} color="#fbbf24" /> Instagram ID
            </button>
            <button type="button" className="portal-ghost-btn" onClick={() => setActiveDetail('whatsapp')}>
              <MessageCircle size={13} color="#34d399" /> WhatsApp Number
            </button>
            <button type="button" className="portal-ghost-btn" onClick={() => setActiveDetail('location')}>
              <MapPin size={13} color="#fbbf24" /> Project Location
            </button>
            <button type="button" className="portal-ghost-btn" onClick={() => setActiveDetail('info')}>
              <FileText size={13} color="#34d399" /> Project Info
            </button>
            <button type="button" className="portal-ghost-btn" onClick={() => setActiveDetail('brochure')}>
              <FileText size={13} color="#fbbf24" /> Project Brochure
            </button>
            <button
              type="button"
              className="portal-btn is-gold"
              style={{ padding: '8px 12px', fontSize: 12 }}
              onClick={() => setShowAddProject(true)}
            >
              <FolderPlus size={13} /> + Add New Project
            </button>
          </div>
        </div>

        {/* Right: 3D Map Preview Thumbnail with Eye + Share buttons */}
        <div className="portal-card portal-home-map-card">
          <div className="portal-home-map-preview">
            {clientProject.cadPreview && (
              <img
                src={`${import.meta.env.BASE_URL}${clientProject.cadPreview.asset}`}
                alt={`${company?.companyName ?? clientProject.name} CAD Map`}
              />
            )}
            <div className="portal-home-map-overlay">
              <Link
                to={`/view/${companySlug}`}
                className="portal-icon-circle"
                title="Preview Live 3D Map"
                aria-label="Preview Live 3D Map"
              >
                <Eye size={16} />
              </Link>
              <Link
                to={`/viewer/${companySlug}?edit=1`}
                className="portal-icon-circle"
                title="Edit Map & Geo-Align"
                aria-label="Edit Map & Geo-Align"
              >
                <Pencil size={15} />
              </Link>
              <button
                type="button"
                className="portal-icon-circle"
                onClick={handleShare}
                title="Share Public 3D Map Link"
                aria-label="Share Public 3D Map Link"
              >
                {copiedLink ? <Check size={16} color="#34d399" /> : <Share2 size={16} />}
              </button>
            </div>
            <div className="portal-home-map-caption">
              <span>{copiedLink ? 'Link copied!' : 'Interactive 3D Plot Map'}</span>
              <Link to={`/view/${companySlug}`}>
                Open <ExternalLink size={11} />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Plot Inventory Table: Plot number | Zone | Status */}
      <div className="portal-card">
        <div className="portal-filter-bar" style={{ marginTop: 0, marginBottom: 14 }}>
          <div>
            <span className="portal-kicker">Live Plot Inventory</span>
            <h3 style={{ margin: '3px 0 0', fontSize: 18 }}>
              Plot Number · Zone · Status ({filteredRows.length})
            </h3>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', width: 'min(220px, 100%)', flex: '1 1 180px', minWidth: 0 }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: '#94a3b8' }} />
              <input
                type="search"
                className="portal-input"
                style={{ paddingLeft: 32 }}
                placeholder="Search plot, zone, status…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="portal-select"
              style={{ width: 'auto', fontSize: 12 }}
              value={areaUnit}
              onChange={(e) => setAreaUnit(e.target.value as AreaUnitKey)}
              aria-label="Area unit"
            >
              {AREA_UNITS.map((u) => <option key={u.key} value={u.key}>{u.label}</option>)}
            </select>
            <select
              className="portal-select"
              style={{ width: 'auto', fontSize: 12 }}
              value={lenUnit}
              onChange={(e) => setLenUnit(e.target.value as 'm' | 'ft' | 'yd')}
              aria-label="Length unit"
            >
              <option value="m">Meters</option>
              <option value="ft">Feet</option>
              <option value="yd">Yards</option>
            </select>
            <button
              type="button"
              className={`portal-btn ${hasUnsavedDims ? 'is-gold' : 'is-outline'}`}
              onClick={saveAllDims}
              disabled={!hasUnsavedDims}
            >
              <Check size={14} /> {hasUnsavedDims ? 'Save Changes' : 'All Saved'}
            </button>
            <button type="button" className="portal-btn is-gold" onClick={() => setShowAddPlot(true)}>
              <Plus size={15} /> Add Plot
            </button>
          </div>
        </div>

        {saveToast && (
          <div style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 10, background: 'rgba(16,185,129,0.16)', border: '1px solid rgba(52,211,153,0.35)', color: '#a7f3d0', fontSize: 12.5 }}>
            {saveToast}
          </div>
        )}

        <div className="portal-table-wrap">
          <table className="portal-table portal-inventory-table">
            <thead>
              <tr>
                <th>Plot number</th>
                <th>Zone</th>
                <th>Area ({AREA_UNITS.find((u) => u.key === areaUnit)?.label})</th>
                <th>Length 1 &amp; 2 ({lenUnit})</th>
                <th>Width 1 &amp; 2 ({lenUnit})</th>
                <th>Save</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => {
                const svgMatch = svgPlots.find((p) => p.id === row.plotNumber);
                const defW = svgMatch ? Math.min(svgMatch.bbox.width, svgMatch.bbox.height) : 12;
                const defL = svgMatch ? Math.max(svgMatch.bbox.width, svgMatch.bbox.height) : 18;
                const current = draftDims[row.plotNumber];
                const l1 = current?.lengthM ?? defL;
                const l2 = current?.length2M;
                const w1 = current?.breadthM ?? defW;
                const w2 = current?.breadth2M;
                const dirty = isPlotDirty(row.plotNumber);
                return (
                <tr key={row.id}>
                  <td>
                    <strong style={{ color: '#fb923c', fontSize: 14 }}>{row.plotNumber}</strong>
                  </td>
                  <td>
                    <select
                      className="portal-select portal-inline-select"
                      value={row.zone}
                      onChange={(e) => handleZoneChange(row.plotNumber, e.target.value as ZoneOption)}
                      aria-label={`Zone for ${row.plotNumber}`}
                    >
                      {ZONE_OPTIONS.map((z) => (
                        <option key={z} value={z}>{z}</option>
                      ))}
                    </select>
                  </td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>
                    {formatAreaInUnit(current?.areaSqFt ?? Math.round(defL * defW * 10.7639104167), areaUnit)}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="number" min={0} step="0.1"
                        className="portal-input"
                        style={{ width: 74, padding: '6px 8px', fontSize: 12 }}
                        placeholder="L1"
                        value={toDisplayLen(l1)}
                        onChange={(e) => setDraftPlotDims(row.plotNumber, { lengthM: fromDisplayLen(Number(e.target.value) || 0) }, defW, defL)}
                        aria-label={`Length 1 for ${row.plotNumber}`}
                        title="Length Side 1"
                      />
                      <input
                        type="number" min={0} step="0.1"
                        className="portal-input"
                        style={{ width: 74, padding: '6px 8px', fontSize: 12 }}
                        placeholder="L2"
                        value={toDisplayLen(l2)}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          setDraftPlotDims(row.plotNumber, { length2M: raw === '' ? 0 : fromDisplayLen(Number(raw) || 0) }, defW, defL);
                        }}
                        aria-label={`Length 2 for ${row.plotNumber}`}
                        title="Length Side 2"
                      />
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="number" min={0} step="0.1"
                        className="portal-input"
                        style={{ width: 74, padding: '6px 8px', fontSize: 12 }}
                        placeholder="W1"
                        value={toDisplayLen(w1)}
                        onChange={(e) => setDraftPlotDims(row.plotNumber, { breadthM: fromDisplayLen(Number(e.target.value) || 0) }, defW, defL)}
                        aria-label={`Width 1 for ${row.plotNumber}`}
                        title="Width Side 1"
                      />
                      <input
                        type="number" min={0} step="0.1"
                        className="portal-input"
                        style={{ width: 74, padding: '6px 8px', fontSize: 12 }}
                        placeholder="W2"
                        value={toDisplayLen(w2)}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          setDraftPlotDims(row.plotNumber, { breadth2M: raw === '' ? 0 : fromDisplayLen(Number(raw) || 0) }, defW, defL);
                        }}
                        aria-label={`Width 2 for ${row.plotNumber}`}
                        title="Width Side 2"
                      />
                    </div>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`portal-btn ${dirty ? 'is-gold' : 'is-outline'}`}
                      style={{ padding: '6px 10px', fontSize: 11.5 }}
                      disabled={!dirty}
                      onClick={() => savePlotDims(row.plotNumber)}
                    >
                      {dirty ? 'Save' : 'Saved'}
                    </button>
                  </td>
                  <td>
                    <select
                      className="portal-select portal-inline-select"
                      style={{ color: statusColor(row.status), fontWeight: 700 }}
                      value={row.status}
                      onChange={(e) => handleStatusChange(row.plotNumber, e.target.value as StatusOption)}
                      aria-label={`Status for ${row.plotNumber}`}
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating + Quick Add Plot Button */}
      <button
        type="button"
        className="portal-fab-plus"
        onClick={() => setShowAddPlot(true)}
        title="Add Plot"
        aria-label="Add Plot"
      >
        <Plus size={22} />
      </button>

      {/* Quick Detail Edit Modal */}
      {activeDetail && (
        <div className="portal-modal-backdrop" role="dialog" aria-modal="true">
          <div className="portal-modal">
            <div className="portal-modal-head">
              <div>
                <span className="portal-kicker">Project Details</span>
                <h3 style={{ margin: '4px 0 0', fontSize: 19 }}>
                  {activeDetail === 'instagram' && 'Instagram Profile ID'}
                  {activeDetail === 'whatsapp' && 'WhatsApp Business Number'}
                  {activeDetail === 'location' && 'Location of Project'}
                  {activeDetail === 'info' && 'Project Info'}
                  {activeDetail === 'brochure' && 'Project Brochure'}
                </h3>
              </div>
              <button type="button" className="portal-ghost-btn" onClick={() => setActiveDetail(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {activeDetail === 'brochure' ? (
              <div style={{ display: 'grid', gap: 12 }}>
                <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1' }}>
                  Project brochure & approved layout papers for <strong>{company?.companyName ?? clientProject.name}</strong>.
                </p>
                <a
                  href={`${import.meta.env.BASE_URL}viewer/${companySlug}`}
                  className="portal-btn is-gold"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={14} /> Open Map & Brochure Documents
                </a>
              </div>
            ) : (
              <form className="portal-form" onSubmit={handleSaveDetail}>
                {activeDetail === 'instagram' && (
                  <div className="portal-field">
                    <label>Instagram URL or @handle</label>
                    <input className="portal-input" value={editInstagram} onChange={(e) => setEditInstagram(e.target.value)} placeholder="https://instagram.com/swastiklands" />
                  </div>
                )}
                {activeDetail === 'whatsapp' && (
                  <div className="portal-field">
                    <label>WhatsApp Number (with country code)</label>
                    <input className="portal-input" value={editWhatsapp} onChange={(e) => setEditWhatsapp(e.target.value)} placeholder="919825011234" />
                  </div>
                )}
                {activeDetail === 'location' && (
                  <div className="portal-field">
                    <label>Project Address / Survey Location</label>
                    <input className="portal-input" value={editLocation} onChange={(e) => setEditLocation(e.target.value)} />
                  </div>
                )}
                {activeDetail === 'info' && (
                  <div className="portal-field">
                    <label>Project Summary</label>
                    <textarea rows={3} className="portal-textarea" value={editInfo} onChange={(e) => setEditInfo(e.target.value)} />
                  </div>
                )}
                {detailSaved && <div style={{ color: '#6ee7b7', fontSize: 12.5 }}>Saved to workspace!</div>}
                <button type="submit" className="portal-btn is-gold">Save Changes</button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Add Plot Modal */}
      {showAddPlot && (
        <div className="portal-modal-backdrop" role="dialog" aria-modal="true">
          <div className="portal-modal">
            <div className="portal-modal-head">
              <div>
                <span className="portal-kicker">Plot Inventory</span>
                <h3 style={{ margin: '4px 0 0', fontSize: 19 }}>Add Plot Row</h3>
              </div>
              <button type="button" className="portal-ghost-btn" onClick={() => setShowAddPlot(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form className="portal-form" onSubmit={handleAddPlot}>
              <div className="portal-field">
                <label>Plot Number</label>
                <input className="portal-input" value={newPlotNum} onChange={(e) => setNewPlotNum(e.target.value)} placeholder="e.g. 4 or RF-192" required />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="portal-field">
                  <label>Zone</label>
                  <select className="portal-select" value={newPlotZone} onChange={(e) => setNewPlotZone(e.target.value as ZoneOption)}>
                    {ZONE_OPTIONS.map((z) => <option key={z} value={z}>{z}</option>)}
                  </select>
                </div>
                <div className="portal-field">
                  <label>Status</label>
                  <select className="portal-select" value={newPlotStatus} onChange={(e) => setNewPlotStatus(e.target.value as StatusOption)}>
                    {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                </div>
              </div>
              <button type="submit" className="portal-btn is-gold">Add to Inventory</button>
            </form>
          </div>
        </div>
      )}

      {/* + Add New Project Modal */}
      {showAddProject && (
        <div className="portal-modal-backdrop" role="dialog" aria-modal="true">
          <div className="portal-modal">
            <div className="portal-modal-head">
              <div>
                <span className="portal-kicker">New Workspace</span>
                <h3 style={{ margin: '4px 0 0', fontSize: 19 }}>+ Add New Project</h3>
              </div>
              <button type="button" className="portal-ghost-btn" onClick={() => setShowAddProject(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form className="portal-form" onSubmit={handleAddProject}>
              <div className="portal-field">
                <label>Project Name</label>
                <input className="portal-input" value={newProjName} onChange={(e) => setNewProjName(e.target.value)} placeholder="e.g. Swastik Enclave Phase 2" required />
              </div>
              <div className="portal-field">
                <label>Project Location</label>
                <input className="portal-input" value={newProjLoc} onChange={(e) => setNewProjLoc(e.target.value)} placeholder="Gandhidham, Kachchh" required />
              </div>
              <div className="portal-field">
                <label>WhatsApp Number</label>
                <input className="portal-input" value={newProjWa} onChange={(e) => setNewProjWa(e.target.value)} placeholder="+91 98250 11234" />
              </div>
              <button type="submit" className="portal-btn is-gold">Create Project Workspace</button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
