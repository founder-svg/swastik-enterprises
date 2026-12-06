import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { isAuthed } from './store';
import AdminLayout from './pages/AdminLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ProjectsPage from './pages/ProjectsPage';
import ProjectDetailPage from './pages/ProjectDetailPage';
import CustomerPanelPage from './pages/CustomerPanelPage';
import LeadsPage from './pages/LeadsPage';
import WhatsAppPage from './pages/WhatsAppPage';
import MapStudioPage from './pages/MapStudioPage';
import MediaStudioPage from './pages/MediaStudioPage';
import SettingsPage from './pages/SettingsPage';
import './admin.css';

function RequireAuth({ children }: { children: JSX.Element }) {
  const location = useLocation();
  if (!isAuthed()) {
    return <Navigate to="/admin/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return children;
}

export default function AdminApp() {
  return (
    <Routes>
      <Route path="login" element={<LoginPage />} />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <AdminLayout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="projects/:slug" element={<ProjectDetailPage />} />
        <Route path="inventory" element={<CustomerPanelPage />} />
        <Route path="leads" element={<LeadsPage />} />
        <Route path="whatsapp" element={<WhatsAppPage />} />
        <Route path="layouts" element={<MapStudioPage />} />
        <Route path="media" element={<MediaStudioPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
}
