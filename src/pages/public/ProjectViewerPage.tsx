import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import AestheticMapCanvas, { ViewerPlot, SvgProjectPlotData } from '../../components/viewer3d/AestheticMapCanvas';
import { clientProjects, clientDocuments, documentsForProject } from '../../lib/clientProjects';
import type { Coordinates } from '../../lib/autoDetectArea';
import { applyPlotStatusOverrides, subscribeToInventoryChanges } from '../../lib/plotStatusOverrides';
import plotDataJson from '../../lib/plotData.json';

const projectPlots: ViewerPlot[] = [
  { id: 'A-12', area: '1,080 sq ft', status: 'Available', zone: 'Garden edge', color: '#22c55e' },
  { id: 'B-07', area: '1,250 sq ft', status: 'Hold', zone: 'Main boulevard', color: '#f59e0b' },
  { id: 'C-21', area: '980 sq ft', status: 'Reserved', zone: 'Corner plot', color: '#3b82f6' },
  { id: 'D-03', area: '1,440 sq ft', status: 'Available', zone: 'East sector', color: '#22c55e' },
  { id: 'E-16', area: '1,120 sq ft', status: 'Hold', zone: 'Park facing', color: '#f59e0b' },
  { id: 'F-04', area: '1,560 sq ft', status: 'Sold', zone: 'Clubhouse side', color: '#ef4444' },
];

const plotData = plotDataJson as unknown as Record<string, SvgProjectPlotData>;

export default function ProjectViewerPage() {
  const { slug = 'swastik-greens' } = useParams();
  const [inventoryVersion, setInventoryVersion] = useState(0);

  useEffect(() => subscribeToInventoryChanges(() => setInventoryVersion((version) => version + 1)), []);

  const project = clientProjects.find((item) => item.slug === slug);
  const projectName = project?.name ?? slug.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  const documents = project
    ? [...documentsForProject(project.slug), ...clientDocuments.filter((document) => !document.projectSlug)]
    : [];
  const center: Coordinates | undefined = project?.center;

  const svgPlotData = useMemo(() => {
    const source = project ? plotData[project.slug] : plotData[slug];
    if (!source) return undefined;
    return {
      ...source,
      plots: applyPlotStatusOverrides(slug, source.plots),
    };
  }, [project, slug, inventoryVersion]);

  return (
    <AestheticMapCanvas
      projectName={projectName}
      center={center}
      plots={project || svgPlotData ? [] : projectPlots}
      locationLabel={project?.location}
      mapUrl={project?.mapUrl}
      summary={project?.summary}
      highlights={project?.highlights}
      nearbyFallback={project?.nearbyFallback}
      cadPreview={project?.cadPreview}
      documents={documents}
      svgPlotData={svgPlotData}
    />
  );
}
