import { useEffect, useState } from 'react';
import { Check, Compass, ExternalLink, Layers, MapPin, Maximize2, Pencil, Ruler } from 'lucide-react';
import { Link } from 'react-router-dom';
import { clientProjects } from '../../lib/clientProjects';
import {
  fetchGeoCalibrationFromSupabase,
  GEO_CORNERS_BAKED_AT,
  isValidBlocks,
  isValidCorners,
  isValidDimensionOverrides,
  isValidLabelOverrides,
  loadGeoCalibration,
  saveGeoCalibration,
  saveGeoCalibrationLocal,
  subscribeToGeoCalibrationChanges,
  type DrawnBlock,
  type GeoCorners,
  type PlotDimensions,
} from '../../lib/geoCalibration';
import AestheticMapCanvas from '../viewer3d/AestheticMapCanvas';
import { formatInr, getSvgPlotDataForProject, OwnedPlot } from '../../services/customerPortalApi';

type Props = {
  plots: OwnedPlot[];
  selectedPlot: OwnedPlot;
  onSelectPlot: (plot: OwnedPlot) => void;
};

const DIM_OVERRIDES_KEY = 'swastik_admin_dims_v1';
const FALLBACK_CORNERS: GeoCorners = [
  [70.0342, 23.0001],
  [70.0369, 22.9993],
  [70.0358, 22.9961],
  [70.0331, 22.9969],
];

export default function CustomerPlotMap({ plots, selectedPlot, onSelectPlot }: Props) {
  const project = clientProjects.find((p) => p.slug === selectedPlot.projectSlug) ?? clientProjects[0];
  const svgPlotData = getSvgPlotDataForProject(project.slug);
  const ownedIdsInProject = plots.filter((p) => p.projectSlug === project.slug).map((p) => p.plotId);

  const [geoCorners, setGeoCorners] = useState<GeoCorners | undefined>(() => {
    const saved = loadGeoCalibration(project.slug);
    if (saved && isValidCorners(saved.corners) && saved.updatedAt >= GEO_CORNERS_BAKED_AT) return saved.corners;
    return project.cadPreview?.geoCorners;
  });
  const [blocks, setBlocks] = useState<DrawnBlock[]>(() => {
    const saved = loadGeoCalibration(project.slug);
    return saved && isValidBlocks(saved.blocks) ? saved.blocks : [];
  });
  const [labelOverrides, setLabelOverrides] = useState<Record<string, string>>(() => {
    const saved = loadGeoCalibration(project.slug);
    return saved && isValidLabelOverrides(saved.labelOverrides) ? saved.labelOverrides : {};
  });
  const [dimensionOverrides, setDimensionOverrides] = useState<Record<string, PlotDimensions>>(() => {
    const saved = loadGeoCalibration(project.slug);
    return saved && isValidDimensionOverrides(saved.dimensionOverrides) ? saved.dimensionOverrides : {};
  });

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      const saved = loadGeoCalibration(project.slug);
      if (saved && isValidCorners(saved.corners) && saved.updatedAt >= GEO_CORNERS_BAKED_AT) {
        setGeoCorners(saved.corners);
      } else if (project.cadPreview?.geoCorners && isValidCorners(project.cadPreview.geoCorners)) {
        setGeoCorners(project.cadPreview.geoCorners);
      }
      if (saved && isValidBlocks(saved.blocks)) setBlocks(saved.blocks);
      if (saved && isValidLabelOverrides(saved.labelOverrides)) setLabelOverrides(saved.labelOverrides);
      if (saved && isValidDimensionOverrides(saved.dimensionOverrides)) setDimensionOverrides(saved.dimensionOverrides);
    };
    refresh();
    const unsub = subscribeToGeoCalibrationChanges(refresh);
    fetchGeoCalibrationFromSupabase(project.slug).then((cloud) => {
      if (!alive || !cloud) return;
      if (isValidCorners(cloud.corners) && cloud.updatedAt >= GEO_CORNERS_BAKED_AT) setGeoCorners(cloud.corners);
      if (isValidBlocks(cloud.blocks)) setBlocks(cloud.blocks);
      if (isValidLabelOverrides(cloud.labelOverrides)) setLabelOverrides(cloud.labelOverrides);
      if (isValidDimensionOverrides(cloud.dimensionOverrides)) setDimensionOverrides(cloud.dimensionOverrides);
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [project.slug]);

  const savedDims = dimensionOverrides[selectedPlot.plotId];
  const [l1Input, setL1Input] = useState<string>(() => (savedDims?.lengthM ? String(savedDims.lengthM) : ''));
  const [l2Input, setL2Input] = useState<string>(() => (savedDims?.length2M ? String(savedDims.length2M) : ''));
  const [w1Input, setW1Input] = useState<string>(() => (savedDims?.breadthM ? String(savedDims.breadthM) : ''));
  const [w2Input, setW2Input] = useState<string>(() => (savedDims?.breadth2M ? String(savedDims.breadth2M) : ''));
  const [dimsSavedToast, setDimsSavedToast] = useState(false);

  useEffect(() => {
    const cur = dimensionOverrides[selectedPlot.plotId];
    setL1Input(cur?.lengthM && cur.lengthM > 0 ? String(cur.lengthM) : '');
    setL2Input(cur?.length2M && cur.length2M > 0 ? String(cur.length2M) : '');
    setW1Input(cur?.breadthM && cur.breadthM > 0 ? String(cur.breadthM) : '');
    setW2Input(cur?.breadth2M && cur.breadth2M > 0 ? String(cur.breadth2M) : '');
  }, [selectedPlot.plotId, dimensionOverrides]);

  const handleSavePlotDims = () => {
    const l1 = Math.max(0, Number(l1Input) || 0);
    const l2 = Math.max(0, Number(l2Input) || 0);
    const w1 = Math.max(0, Number(w1Input) || 0);
    const w2 = Math.max(0, Number(w2Input) || 0);
    const avgL = l2 > 0 ? (l1 + l2) / 2 : l1;
    const avgW = w2 > 0 ? (w1 + w2) / 2 : w1;
    const areaSqFt = avgL > 0 && avgW > 0
      ? Math.round(avgL * avgW * 10.7639104167 * 100) / 100
      : savedDims?.areaSqFt ?? selectedPlot.areaSqFt;

    const nextPlotDims: PlotDimensions = {
      ...(savedDims ?? {}),
      lengthM: l1,
      ...(l2 > 0 ? { length2M: l2 } : { length2M: undefined }),
      breadthM: w1,
      ...(w2 > 0 ? { breadth2M: w2 } : { breadth2M: undefined }),
      areaSqFt,
    };
    const nextAll = { ...dimensionOverrides, [selectedPlot.plotId]: nextPlotDims };
    setDimensionOverrides(nextAll);

    try {
      const parsed = JSON.parse(window.localStorage.getItem(DIM_OVERRIDES_KEY) || '{}') as Record<string, Record<string, PlotDimensions>>;
      parsed[project.slug] = nextAll;
      window.localStorage.setItem(DIM_OVERRIDES_KEY, JSON.stringify(parsed));
    } catch {}

    const geo = loadGeoCalibration(project.slug);
    const corners = geo?.corners ?? geoCorners ?? FALLBACK_CORNERS;
    saveGeoCalibrationLocal(project.slug, corners, geo?.blocks ?? blocks, geo?.hiddenPlotIds ?? [], geo?.labelOverrides ?? labelOverrides, nextAll);
    void saveGeoCalibration(project.slug, corners, undefined, geo?.blocks ?? blocks, geo?.hiddenPlotIds ?? [], geo?.labelOverrides ?? labelOverrides, nextAll);
    try {
      window.dispatchEvent(new CustomEvent('mae-store-updated', { detail: { key: 'mae_geo_dimensions' } }));
    } catch {}

    setDimsSavedToast(true);
    window.setTimeout(() => setDimsSavedToast(false), 2200);
  };

  const displayDimensions = savedDims
    ? [
        savedDims.lengthM > 0
          ? savedDims.length2M && savedDims.length2M > 0
            ? `L1 ${savedDims.lengthM}m / L2 ${savedDims.length2M}m`
            : `L ${savedDims.lengthM}m`
          : null,
        savedDims.breadthM > 0
          ? savedDims.breadth2M && savedDims.breadth2M > 0
            ? `W1 ${savedDims.breadthM}m / W2 ${savedDims.breadth2M}m`
            : `W ${savedDims.breadthM}m`
          : null,
      ].filter(Boolean).join(' × ') || selectedPlot.dimensions
    : selectedPlot.dimensions;

  return (
    <section className="portal-section">
      <div className="portal-card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <span className="portal-kicker"><Layers size={12} /> Interactive 3D Plot Locator</span>
            <h2 style={{ margin: '4px 0 0', fontSize: 19 }}>My Plot on the Map — {selectedPlot.plotLabel}</h2>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {plots.map((plot) => {
              const active = plot.id === selectedPlot.id;
              return (
                <button
                  key={plot.id}
                  type="button"
                  className={`portal-btn ${active ? 'is-gold' : 'is-outline'}`}
                  style={{ padding: '7px 12px', fontSize: 12 }}
                  onClick={() => onSelectPlot(plot)}
                >
                  <MapPin size={13} /> {plot.projectName} · {plot.plotId}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="portal-map-layout">
        <div className="portal-map-stage">
          <AestheticMapCanvas
            key={`${project.slug}-${selectedPlot.plotId}`}
            projectName={project.name}
            projectSlug={project.slug}
            center={project.center}
            locationLabel={project.location}
            mapUrl={project.mapUrl}
            summary={project.summary}
            highlights={project.highlights}
            nearbyFallback={project.nearbyFallback}
            cadPreview={project.cadPreview}
            svgPlotData={svgPlotData}
            geoCorners={geoCorners}
            blocks={blocks}
            labelOverrides={labelOverrides}
            dimensionOverrides={dimensionOverrides}
            focusPlotId={selectedPlot.plotId}
            ownedPlotIds={ownedIdsInProject}
            embedded
          />
        </div>

        <aside className="portal-card" aria-label="Plot specifications">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 10 }}>
            <div>
              <span className="portal-kicker">Plot Specifications</span>
              <h3 style={{ margin: '4px 0 0', fontSize: 20 }}>{selectedPlot.plotId}</h3>
              <p style={{ margin: '3px 0 0', fontSize: 13, color: '#94a3b8' }}>{selectedPlot.projectName}</p>
            </div>
            <span className="portal-pill is-gold">{selectedPlot.possessionStatus}</span>
          </div>

          <div className="portal-spec-list">
            <div className="portal-spec-row">
              <span>Plot Number</span>
              <strong>{selectedPlot.plotId}</strong>
            </div>
            <div className="portal-spec-row">
              <span>Project</span>
              <strong>{selectedPlot.projectName}</strong>
            </div>
            <div className="portal-spec-row">
              <span>Area</span>
              <strong>{selectedPlot.areaSqYds} Sq. Yds · {selectedPlot.areaSqFt.toLocaleString('en-IN')} Sq. Ft</strong>
            </div>
            <div className="portal-spec-row">
              <span><Compass size={12} style={{ display: 'inline', marginRight: 4 }} />Facing</span>
              <strong>{selectedPlot.facing}</strong>
            </div>
            <div className="portal-spec-row">
              <span><Ruler size={12} style={{ display: 'inline', marginRight: 4 }} />Dimensions</span>
              <strong>{displayDimensions}</strong>
            </div>
            <div className="portal-spec-row">
              <span>Possession / Registry</span>
              <strong>{selectedPlot.possessionStatus} ({selectedPlot.registryNumber})</strong>
            </div>
            <div className="portal-spec-row">
              <span>Allotment Value</span>
              <strong>{formatInr(selectedPlot.totalValue)}</strong>
            </div>
          </div>

          <div style={{ marginTop: 14, padding: 12, borderRadius: 12, background: 'rgba(15, 23, 42, 0.55)', border: '1px solid rgba(148, 163, 184, 0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#fbbf24' }}>
                4-Side Plot Dimensions (m)
              </span>
              {dimsSavedToast && (
                <span style={{ fontSize: 11, color: '#34d399', fontWeight: 600 }}>Saved</span>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ fontSize: 11, color: '#94a3b8', display: 'grid', gap: 4 }}>
                Length 1 (m)
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="portal-input"
                  placeholder="Side 1"
                  value={l1Input}
                  onChange={(e) => setL1Input(e.target.value)}
                />
              </label>
              <label style={{ fontSize: 11, color: '#94a3b8', display: 'grid', gap: 4 }}>
                Length 2 (m)
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="portal-input"
                  placeholder="Side 2"
                  value={l2Input}
                  onChange={(e) => setL2Input(e.target.value)}
                />
              </label>
              <label style={{ fontSize: 11, color: '#94a3b8', display: 'grid', gap: 4 }}>
                Width 1 (m)
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="portal-input"
                  placeholder="Side 1"
                  value={w1Input}
                  onChange={(e) => setW1Input(e.target.value)}
                />
              </label>
              <label style={{ fontSize: 11, color: '#94a3b8', display: 'grid', gap: 4 }}>
                Width 2 (m)
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="portal-input"
                  placeholder="Side 2"
                  value={w2Input}
                  onChange={(e) => setW2Input(e.target.value)}
                />
              </label>
            </div>
            <button
              type="button"
              className="portal-btn is-gold"
              style={{ width: '100%', marginTop: 10, justifyContent: 'center' }}
              onClick={handleSavePlotDims}
            >
              <Check size={14} /> Save Dimensions
            </button>
          </div>

          <div style={{ display: 'grid', gap: 8, marginTop: 16 }}>
            <Link
              to={`/viewer/${selectedPlot.projectSlug}?plot=${encodeURIComponent(selectedPlot.plotId)}`}
              className="portal-btn"
              style={{ textDecoration: 'none' }}
            >
              <Maximize2 size={14} /> Open Fullscreen 3D Map
            </Link>
            <Link
              to={`/viewer/${selectedPlot.projectSlug}?edit=1`}
              className="portal-btn is-gold"
              style={{ textDecoration: 'none' }}
            >
              <Pencil size={14} /> Edit Map &amp; Geo-Align
            </Link>
            <a
              href={project.mapUrl}
              target="_blank"
              rel="noreferrer"
              className="portal-ghost-btn"
            >
              <ExternalLink size={14} /> Open Google Maps Directions
            </a>
          </div>
        </aside>
      </div>
    </section>
  );
}
