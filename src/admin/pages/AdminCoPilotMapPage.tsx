import { useParams } from 'react-router-dom';
import PlotLayoutEngine from '../../components/shared/PlotLayoutEngine';
import '../../pages/portal/portal.css';

export default function AdminCoPilotMapPage() {
  const { projectId = 'riva-farms' } = useParams();
  return (
    <div style={{ padding: '8px 0' }}>
      <PlotLayoutEngine companySlug={projectId} actorRoleLabel="Admin Co-Pilot Support" />
    </div>
  );
}
