import { Compass, ExternalLink, Layers, MapPin, Maximize2, Pencil, Ruler } from 'lucide-react';
import { Link } from 'react-router-dom';
import { clientProjects } from '../../lib/clientProjects';
import AestheticMapCanvas from '../viewer3d/AestheticMapCanvas';
import { formatInr, getSvgPlotDataForProject, OwnedPlot } from '../../services/customerPortalApi';

type Props = {
  plots: OwnedPlot[];
  selectedPlot: OwnedPlot;
  onSelectPlot: (plot: OwnedPlot) => void;
};

export default function CustomerPlotMap({ plots, selectedPlot, onSelectPlot }: Props) {
  const project = clientProjects.find((p) => p.slug === selectedPlot.projectSlug) ?? clientProjects[0];
  const svgPlotData = getSvgPlotDataForProject(project.slug);
  const ownedIdsInProject = plots.filter((p) => p.projectSlug === project.slug).map((p) => p.plotId);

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
              <strong>{selectedPlot.dimensions}</strong>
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
