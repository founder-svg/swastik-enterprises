import { useParams } from 'react-router-dom';
import AestheticMapCanvas, { ViewerPlot } from '../../components/viewer3d/AestheticMapCanvas';

const projectPlots: ViewerPlot[] = [
  { id: 'A-12', area: '1,080 sq ft', status: 'Available', zone: 'Garden edge', color: '#22c55e' },
  { id: 'B-07', area: '1,250 sq ft', status: 'Hold', zone: 'Main boulevard', color: '#f59e0b' },
  { id: 'C-21', area: '980 sq ft', status: 'Reserved', zone: 'Corner plot', color: '#3b82f6' },
  { id: 'D-03', area: '1,440 sq ft', status: 'Available', zone: 'East sector', color: '#22c55e' },
  { id: 'E-16', area: '1,120 sq ft', status: 'Hold', zone: 'Park facing', color: '#f59e0b' },
  { id: 'F-04', area: '1,560 sq ft', status: 'Sold', zone: 'Clubhouse side', color: '#ef4444' },
];

export default function ProjectViewerPage() {
  const { slug = 'swastik-greens' } = useParams();
  const projectName = slug.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  return <AestheticMapCanvas projectName={projectName} plots={projectPlots} />;
}
