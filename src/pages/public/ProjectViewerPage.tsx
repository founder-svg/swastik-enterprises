import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, MapPin } from 'lucide-react';
import AestheticMapCanvas, { SvgProjectPlotData } from '../../components/viewer3d/AestheticMapCanvas';
import { clientProjects, clientDocuments, documentsForProject, DEFAULT_PROJECT_SLUG, findClientProject } from '../../lib/clientProjects';
import type { Coordinates } from '../../lib/autoDetectArea';
import { applyPlotStatusOverrides, subscribeToInventoryChanges } from '../../lib/plotStatusOverrides';
import {
  fetchGeoCalibrationFromSupabase,
  GEO_CORNERS_BAKED_AT,
  isValidBlocks,
  isValidCorners,
  loadGeoCalibration,
  subscribeToGeoCalibrationChanges,
  type DrawnBlock,
  type GeoCorners,
} from '../../lib/geoCalibration';
import plotDataJson from '../../lib/plotData.json';

const plotData = plotDataJson as unknown as Record<string, SvgProjectPlotData>;

export default function ProjectViewerPage() {
  const { slug = DEFAULT_PROJECT_SLUG } = useParams();
  const [inventoryVersion, setInventoryVersion] = useState(0);

  useEffect(() => subscribeToInventoryChanges(() => setInventoryVersion((version) => version + 1)), []);

  const project = findClientProject(slug);

  // Super Admin calibrated WGS84 corner quad (local first, then Supabase).
  // Falls back to the project's baked-in geoCorners (calibrated 2026-12-10).
  const [geoCorners, setGeoCorners] = useState<GeoCorners | undefined>(() => {
    const saved = loadGeoCalibration(slug);
    if (saved && isValidCorners(saved.corners) && saved.updatedAt >= GEO_CORNERS_BAKED_AT) return saved.corners;
    const baked = project?.cadPreview?.geoCorners;
    return baked && isValidCorners(baked) ? baked : undefined;
  });
  const [blocks, setBlocks] = useState<DrawnBlock[]>(() => {
    const saved = loadGeoCalibration(slug);
    return saved && isValidBlocks(saved.blocks) ? saved.blocks : [];
  });
  const [hiddenPlotIds, setHiddenPlotIds] = useState<string[]>(() => {
    const saved = loadGeoCalibration(slug);
    return saved && Array.isArray(saved.hiddenPlotIds)
      ? saved.hiddenPlotIds.filter((x) => typeof x === 'string')
      : [];
  });

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      const saved = loadGeoCalibration(slug);
      if (saved && isValidCorners(saved.corners)) setGeoCorners(saved.corners);
      if (saved && isValidBlocks(saved.blocks)) setBlocks(saved.blocks);
      if (saved && Array.isArray(saved.hiddenPlotIds)) {
        setHiddenPlotIds(saved.hiddenPlotIds.filter((x) => typeof x === 'string'));
      }
    };
    refresh();
    const unsubscribe = subscribeToGeoCalibrationChanges(refresh);
    fetchGeoCalibrationFromSupabase(slug).then((cloud) => {
      if (!alive || !cloud) return;
      if (isValidCorners(cloud.corners)) setGeoCorners(cloud.corners);
      if (isValidBlocks(cloud.blocks)) setBlocks(cloud.blocks);
      if (Array.isArray(cloud.hiddenPlotIds)) {
        setHiddenPlotIds(cloud.hiddenPlotIds.filter((x) => typeof x === 'string'));
      }
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [slug]);

  const svgPlotData = useMemo(() => {
    const source = project ? plotData[project.slug] : plotData[slug];
    if (!source) return undefined;
    const withOverrides = applyPlotStatusOverrides(project?.slug ?? slug, source.plots);
    const visible =
      hiddenPlotIds.length > 0 ? withOverrides.filter((p) => !hiddenPlotIds.includes(p.id)) : withOverrides;
    return {
      ...source,
      plots: visible,
    };
  }, [project, slug, inventoryVersion, hiddenPlotIds]);

  if (!project) {
    return (
      <main className="viewer-missing">
        <div className="viewer-missing-card">
          <span className="viewer-missing-kicker">Project not found</span>
          <h1>This map link is no longer active.</h1>
          <p>
            The project may have been renamed or unpublished. Choose one of the live Swastik maps below, or return to
            the main website.
          </p>
          <div className="viewer-missing-links">
            {clientProjects.map((item) => (
              <Link key={item.slug} to={`/viewer/${item.slug}`}>
                <span>{item.category}</span>
                <strong>{item.name}</strong>
                <small><MapPin size={12} /> {item.location}</small>
              </Link>
            ))}
          </div>
          <Link className="viewer-missing-back" to="/">
            <ArrowLeft size={15} /> Back to website <ArrowRight size={15} />
          </Link>
        </div>
      </main>
    );
  }

  const projectName = project.name;
  const documents = [
    ...documentsForProject(project.slug),
    ...clientDocuments.filter((document) => !document.projectSlug),
  ];
  const center: Coordinates | undefined = project.center;

  return (
    <AestheticMapCanvas
      projectName={projectName}
      projectSlug={project.slug}
      center={center}
      plots={[]}
      locationLabel={project.location}
      mapUrl={project.mapUrl}
      summary={project.summary}
      highlights={project.highlights}
      nearbyFallback={project.nearbyFallback}
      cadPreview={project.cadPreview}
      documents={documents}
      svgPlotData={svgPlotData}
      geoCorners={geoCorners}
      blocks={blocks}
    />
  );
}
