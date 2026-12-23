import { DragEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DxfParser from 'dxf-parser';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileUp,
  Layers,
  MapPin,
  PenTool,
  Plus,
  Rocket,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { clientProjects } from '../../lib/clientProjects';
import { saveGeoCalibration, type GeoCorners } from '../../lib/geoCalibration';
import plotDataJson from '../../lib/plotData.json';
import { usePanelHealthMonitor } from '../../hooks/usePanelHealthMonitor';
import {
  getPlatformState,
  upsertCompanyWorkspace,
  type CompanyWorkspace,
} from '../../services/platformStore';
import GeoCalibrationMap from '../viewer3d/GeoCalibrationMap';
import type { SvgProjectPlotData } from '../viewer3d/plotGeometry';

export type StudioPlotItem = {
  id: string;
  label: string;
  areaSqFt: number;
  areaSqYds: number;
  status: 'Available' | 'Booked' | 'Sold';
  facing: string;
  priceInr: number;
  vertices: [number, number][];
};

type PlotLayoutEngineProps = {
  companySlug: string;
  actorRoleLabel: string;
  onPublished?: (company: CompanyWorkspace) => void;
};

const DEFAULT_CORNERS: GeoCorners = [
  [70.0342, 23.0001], // TL
  [70.0369, 22.9993], // TR
  [70.0358, 22.9961], // BR
  [70.0331, 22.9969], // BL
];

const plotData = plotDataJson as unknown as Record<string, SvgProjectPlotData>;

export default function PlotLayoutEngine({ companySlug, actorRoleLabel, onPublished }: PlotLayoutEngineProps) {
  const { reportError } = usePanelHealthMonitor(companySlug);
  const company = useMemo(
    () => getPlatformState().companies.find((c) => c.companySlug === companySlug),
    [companySlug],
  );
  const existingClientProject = clientProjects.find((p) => p.slug === companySlug);
  const existingSvgData = plotData[companySlug];

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [cadFileName, setCadFileName] = useState(company?.cadFileName ?? '');
  const [cadFormat, setCadFormat] = useState<CompanyWorkspace['cadFileFormat']>(company?.cadFileFormat ?? 'DXF');
  const [parseStatus, setParseStatus] = useState<string>(
    company?.cadFileName ? `Loaded ${company.cadFileName}` : 'Drop a .dxf, .dwg, .svg, or CAD .pdf file to begin.',
  );
  const [parseError, setParseError] = useState<string | null>(null);

  const [corners, setCorners] = useState<GeoCorners>(DEFAULT_CORNERS);
  const [gpsStatus, setGpsStatus] = useState<string>('');

  const [plots, setPlots] = useState<StudioPlotItem[]>(() => {
    if (existingSvgData?.plots?.length) {
      return existingSvgData.plots.slice(0, 24).map((p, idx) => ({
        id: p.id,
        label: p.id,
        areaSqYds: 300 + (idx % 4) * 50,
        areaSqFt: (300 + (idx % 4) * 50) * 9,
        status: p.status === 'Sold' ? 'Sold' : p.status === 'Reserved' ? 'Booked' : 'Available',
        facing: idx % 2 === 0 ? 'East' : 'North',
        priceInr: 2800000 + (idx % 5) * 350000,
        vertices: p.points.slice(0, 4),
      }));
    }
    return [];
  });

  const [manualLabel, setManualLabel] = useState('Plot 1');
  const [manualAreaYds, setManualAreaYds] = useState('300');
  const [manualFacing, setManualFacing] = useState('East');
  const [manualPrice, setManualPrice] = useState('2850000');
  const [publishMessage, setPublishMessage] = useState<string | null>(null);

  const handleCadFile = async (file: File) => {
    setParseError(null);
    const ext = file.name.split('.').pop()?.toUpperCase() ?? 'DXF';
    const fmt: CompanyWorkspace['cadFileFormat'] =
      ext === 'DXF' ? 'DXF' : ext === 'DWG' ? 'DWG' : ext === 'PDF' ? 'PDF' : ext === 'SVG' ? 'SVG' : 'IMAGE';
    setCadFileName(file.name);
    setCadFormat(fmt);

    if (fmt === 'DXF') {
      try {
        const text = await file.text();
        const parser = new DxfParser();
        const dxf = parser.parseSync(text);
        const entities = dxf?.entities ?? [];
        const polyEntities = entities.filter((e) => e.type === 'LWPOLYLINE' || e.type === 'POLYLINE');
        if (polyEntities.length === 0) {
          const msg = `Parsed ${file.name} (${entities.length} entities), but 0 closed plot polylines were detected.`;
          setParseError(msg);
          setParseStatus(msg);
          reportError({
            companySlug,
            companyName: company?.companyName,
            category: 'Zero Plots Detected',
            severity: 'Critical',
            message: msg,
            fileMeta: { name: file.name, sizeKb: Math.round(file.size / 1024), format: 'DXF' },
          });
        } else {
          setParseStatus(`Parsed ${file.name}: ${polyEntities.length} polyline boundaries ready for plot extraction.`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'DXF parse error';
        setParseError(`CAD File Parse Failed: ${msg}`);
        setParseStatus(`Failed to parse ${file.name}`);
        reportError({
          companySlug,
          companyName: company?.companyName,
          category: 'CAD File Parse Failed',
          severity: 'Critical',
          message: `Failed parsing ${file.name}: ${msg}`,
          stackOrMeta: err instanceof Error ? err.stack : msg,
          fileMeta: { name: file.name, sizeKb: Math.round(file.size / 1024), format: 'DXF' },
        });
      }
    } else {
      setParseStatus(`Uploaded ${file.name} (${fmt}, ${Math.max(1, Math.round(file.size / 1024))} KB). Ready for GPS calibration.`);
    }

    if (company) {
      upsertCompanyWorkspace({
        ...company,
        cadFileName: file.name,
        cadFileFormat: fmt,
      });
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) void handleCadFile(file);
  };

  const handleSaveGpsCalibration = async () => {
    const outOfBounds = corners.some(([lng, lat]) => Math.abs(lng) > 180 || Math.abs(lat) > 90);
    if (outOfBounds) {
      const msg = 'GPS coordinates out of valid WGS84 bounds.';
      setGpsStatus(msg);
      reportError({
        companySlug,
        companyName: company?.companyName,
        category: 'GPS Coordinates Out of Bounds',
        severity: 'Critical',
        message: msg,
        gpsJson: JSON.stringify(corners),
      });
      return;
    }
    saveGeoCalibration(companySlug, corners);
    if (company) {
      upsertCompanyWorkspace({ ...company, calibrated: true });
    }
    setGpsStatus('4-corner GPS geo-calibration saved and synced to /api/geo-calibrations.');
  };

  const handleAutoGeneratePlots = () => {
    const generated: StudioPlotItem[] = [];
    const cols = 4;
    const rows = 4;
    let num = 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 10 + c * 24;
        const y = 10 + r * 18;
        const areaYds = r % 2 === 0 ? 300 : 450;
        generated.push({
          id: `PLOT-${String(num).padStart(3, '0')}`,
          label: `Plot ${num}`,
          areaSqYds: areaYds,
          areaSqFt: areaYds * 9,
          status: num % 5 === 0 ? 'Sold' : num % 4 === 0 ? 'Booked' : 'Available',
          facing: c % 2 === 0 ? 'East' : 'West',
          priceInr: areaYds * 9500,
          vertices: [
            [x, y],
            [x + 22, y],
            [x + 22, y + 16],
            [x, y + 16],
          ],
        });
        num += 1;
      }
    }
    setPlots(generated);
    if (company) {
      upsertCompanyWorkspace({ ...company, plotCount: generated.length });
    }
  };

  const handleAddManualPlot = () => {
    const yds = Number(manualAreaYds) || 300;
    const idx = plots.length;
    const x = 12 + (idx % 5) * 20;
    const y = 12 + Math.floor(idx / 5) * 18;
    const item: StudioPlotItem = {
      id: `PLOT-${String(idx + 1).padStart(3, '0')}`,
      label: manualLabel.trim() || `Plot ${idx + 1}`,
      areaSqYds: yds,
      areaSqFt: yds * 9,
      status: 'Available',
      facing: manualFacing,
      priceInr: Number(manualPrice) || 2500000,
      vertices: [
        [x, y],
        [x + 18, y],
        [x + 18, y + 15],
        [x, y + 15],
      ],
    };
    const next = [...plots, item];
    setPlots(next);
    setManualLabel(`Plot ${next.length + 1}`);
  };

  const handlePublish = async () => {
    await handleSaveGpsCalibration();
    if (company) {
      const updated: CompanyWorkspace = {
        ...company,
        cadFileName: cadFileName || company.cadFileName,
        cadFileFormat: cadFormat,
        plotCount: Math.max(plots.length, company.plotCount),
        calibrated: true,
        published: true,
      };
      upsertCompanyWorkspace(updated);
      onPublished?.(updated);
    }
    setPublishMessage(`Published live 3D plot experience for /view/${companySlug} (${plots.length} plots).`);
  };

  return (
    <div className="portal-section">
      {/* Studio Stepper Header */}
      <div className="portal-card">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <span className="portal-kicker">
              <Layers size={12} /> Shared PlotLayoutEngine · {actorRoleLabel}
            </span>
            <h2 style={{ margin: '4px 0 0', fontSize: 20 }}>
              CAD-to-3D Plot Studio — {company?.companyName ?? companySlug}
            </h2>
          </div>
          <Link to={`/view/${companySlug}`} className="portal-btn is-outline" style={{ textDecoration: 'none' }}>
            <ExternalLink size={14} /> Preview Public 3D Map
          </Link>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, marginTop: 16 }}>
          {[
            { id: 1 as const, label: '1. Upload AutoCAD', icon: FileUp },
            { id: 2 as const, label: '2. GPS Geo-Calibration', icon: MapPin },
            { id: 3 as const, label: '3. Plot Marking', icon: PenTool },
            { id: 4 as const, label: '4. Publish 3D View', icon: Rocket },
          ].map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                type="button"
                className={`portal-btn ${step === s.id ? 'is-gold' : 'is-outline'}`}
                style={{ justifyContent: 'flex-start', padding: '10px 12px', fontSize: 12.5 }}
                onClick={() => setStep(s.id)}
              >
                <Icon size={14} /> {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1: Upload AutoCAD Drawing */}
      {step === 1 && (
        <div className="portal-card">
          <span className="portal-kicker">Step 1 · AutoCAD Blueprint Ingestion</span>
          <h3 style={{ margin: '4px 0 10px', fontSize: 18 }}>Upload `.dxf`, `.dwg`, `.svg`, or CAD `.pdf`</h3>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            style={{
              border: '2px dashed rgba(251, 191, 36, 0.42)',
              borderRadius: 16,
              padding: '30px 20px',
              textAlign: 'center',
              background: 'rgba(15, 23, 42, 0.45)',
            }}
          >
            <FileUp size={28} color="#fbbf24" style={{ marginBottom: 8 }} />
            <p style={{ margin: '0 0 12px', fontSize: 13.5, color: '#e2e8f0' }}>
              Drag & drop your AutoCAD layout file here, or browse from your computer.
            </p>
            <input
              type="file"
              accept=".dxf,.dwg,.pdf,.svg,image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleCadFile(file);
              }}
              style={{ maxWidth: 280 }}
            />
          </div>

          <div style={{ marginTop: 14, padding: 12, borderRadius: 12, background: parseError ? 'rgba(239,68,68,0.14)' : 'rgba(16,185,129,0.12)', border: `1px solid ${parseError ? 'rgba(248,113,113,0.4)' : 'rgba(52,211,153,0.3)'}`, fontSize: 13 }}>
            {parseError ? <AlertTriangle size={14} style={{ display: 'inline', marginRight: 6 }} /> : <CheckCircle2 size={14} style={{ display: 'inline', marginRight: 6 }} />}
            {parseStatus}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
            <button type="button" className="portal-btn is-gold" onClick={() => setStep(2)}>
              Continue to GPS Calibration →
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: GPS Geo-Calibration */}
      {step === 2 && (
        <div className="portal-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <span className="portal-kicker"><Compass size={12} /> Step 2 · Satellite Corner Pinning</span>
              <h3 style={{ margin: '4px 0 0', fontSize: 18 }}>Pin 4 GPS Coordinates (TL, TR, BR, BL)</h3>
            </div>
            <button type="button" className="portal-btn is-gold" onClick={handleSaveGpsCalibration}>
              Save GPS Calibration
            </button>
          </div>

          {gpsStatus && (
            <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: 'rgba(16,185,129,0.15)', color: '#a7f3d0', fontSize: 12.5 }}>
              {gpsStatus}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginTop: 14 }}>
            {(['Top-Left (TL)', 'Top-Right (TR)', 'Bottom-Right (BR)', 'Bottom-Left (BL)'] as const).map((label, idx) => (
              <div key={label} style={{ padding: 10, borderRadius: 12, background: 'rgba(15,23,42,0.55)', border: '1px solid rgba(148,163,184,0.18)' }}>
                <strong style={{ fontSize: 12, color: '#fbbf24' }}>{label}</strong>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6 }}>
                  <input
                    type="number"
                    step="0.0001"
                    className="portal-input"
                    value={corners[idx][0]}
                    onChange={(e) => {
                      const next = [...corners] as GeoCorners;
                      next[idx] = [Number(e.target.value), next[idx][1]];
                      setCorners(next);
                    }}
                    aria-label={`${label} Longitude`}
                  />
                  <input
                    type="number"
                    step="0.0001"
                    className="portal-input"
                    value={corners[idx][1]}
                    onChange={(e) => {
                      const next = [...corners] as GeoCorners;
                      next[idx] = [next[idx][0], Number(e.target.value)];
                      setCorners(next);
                    }}
                    aria-label={`${label} Latitude`}
                  />
                </div>
              </div>
            ))}
          </div>

          {existingClientProject && (
            <div style={{ marginTop: 16, height: 420, borderRadius: 14, overflow: 'hidden', border: '1px solid rgba(167,216,139,0.2)' }}>
              <GeoCalibrationMap
                projectSlug={existingClientProject.slug}
                projectName={existingClientProject.name}
                center={existingClientProject.center}
                cadPreview={existingClientProject.cadPreview}
                svgPlotData={existingSvgData}
                onSaved={() => setGpsStatus('Satellite corner quad persisted via GeoCalibrationMap.')}
              />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
            <button type="button" className="portal-ghost-btn" onClick={() => setStep(1)}>← Back</button>
            <button type="button" className="portal-btn is-gold" onClick={() => setStep(3)}>Continue to Plot Marking →</button>
          </div>
        </div>
      )}

      {/* STEP 3: Plot Marking (Auto-Generate + Manual Draw/Edit) */}
      {step === 3 && (
        <div className="portal-two-col">
          <div className="portal-card">
            <span className="portal-kicker"><Sparkles size={12} /> Auto-Generate & Manual Draw</span>
            <h3 style={{ margin: '4px 0 12px', fontSize: 18 }}>Mark Plot Boundaries</h3>

            <button type="button" className="portal-btn is-gold" style={{ width: '100%', marginBottom: 14 }} onClick={handleAutoGeneratePlots}>
              <Sparkles size={15} /> Auto-Generate Plot Grid ({cadFormat || 'CAD'})
            </button>

            <div className="portal-form" style={{ paddingTop: 14, borderTop: '1px solid rgba(148,163,184,0.16)' }}>
              <strong style={{ fontSize: 13 }}>Manual Plot Draw / Add</strong>
              <div className="portal-field">
                <label>Plot Label / Number</label>
                <input className="portal-input" value={manualLabel} onChange={(e) => setManualLabel(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div className="portal-field">
                  <label>Area (Sq. Yds)</label>
                  <input type="number" className="portal-input" value={manualAreaYds} onChange={(e) => setManualAreaYds(e.target.value)} />
                </div>
                <div className="portal-field">
                  <label>Facing</label>
                  <select className="portal-select" value={manualFacing} onChange={(e) => setManualFacing(e.target.value)}>
                    <option value="East">East</option>
                    <option value="North">North</option>
                    <option value="West">West</option>
                    <option value="Corner">Corner</option>
                  </select>
                </div>
              </div>
              <div className="portal-field">
                <label>Price (INR)</label>
                <input type="number" className="portal-input" value={manualPrice} onChange={(e) => setManualPrice(e.target.value)} />
              </div>
              <button type="button" className="portal-btn" onClick={handleAddManualPlot}>
                <Plus size={14} /> Add Plot Polygon
              </button>
            </div>
          </div>

          <div className="portal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>Marked Plots ({plots.length})</h3>
              <button type="button" className="portal-btn is-gold" onClick={() => setStep(4)}>
                Review & Publish →
              </button>
            </div>
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th>Plot</th>
                    <th>Area</th>
                    <th>Facing</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {plots.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.label}</strong></td>
                      <td>{p.areaSqYds} sq.yd<br /><small style={{ color: '#94a3b8' }}>{p.areaSqFt} sq.ft</small></td>
                      <td>{p.facing}</td>
                      <td>
                        <select
                          className="portal-select"
                          style={{ padding: '5px 8px', fontSize: 12 }}
                          value={p.status}
                          onChange={(e) =>
                            setPlots((prev) =>
                              prev.map((item) =>
                                item.id === p.id ? { ...item, status: e.target.value as StudioPlotItem['status'] } : item,
                              ),
                            )
                          }
                        >
                          <option value="Available">Available</option>
                          <option value="Booked">Booked</option>
                          <option value="Sold">Sold</option>
                        </select>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="portal-ghost-btn"
                          style={{ padding: '5px 8px' }}
                          onClick={() => setPlots((prev) => prev.filter((item) => item.id !== p.id))}
                          aria-label={`Delete ${p.label}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {plots.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: 24, color: '#94a3b8' }}>
                        Click &ldquo;Auto-Generate Plot Grid&rdquo; or add a plot manually on the left.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Publish Live 3D View */}
      {step === 4 && (
        <div className="portal-card">
          <span className="portal-kicker"><Rocket size={12} /> Step 4 · Live 3D Deployment</span>
          <h3 style={{ margin: '4px 0 8px', fontSize: 20 }}>Publish Branded 3D Interactive Plot View</h3>
          <p style={{ margin: '0 0 16px', fontSize: 13.5, color: '#cbd5e1' }}>
            Publishing saves your GPS corner calibration and {plots.length} marked plots for{' '}
            <code style={{ color: '#fbbf24' }}>/view/{companySlug}</code>.
          </p>

          {publishMessage && (
            <div style={{ marginBottom: 14, padding: 12, borderRadius: 12, background: 'rgba(16,185,129,0.16)', border: '1px solid rgba(52,211,153,0.4)', color: '#a7f3d0', fontSize: 13 }}>
              {publishMessage}
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="portal-btn is-gold" onClick={handlePublish}>
              <Rocket size={15} /> Publish Live 3D View
            </button>
            <Link to={`/view/${companySlug}`} className="portal-btn" style={{ textDecoration: 'none' }}>
              <ExternalLink size={15} /> Open /view/{companySlug}
            </Link>
            <button type="button" className="portal-ghost-btn" onClick={() => setStep(3)}>
              ← Back to Plot Marking
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
