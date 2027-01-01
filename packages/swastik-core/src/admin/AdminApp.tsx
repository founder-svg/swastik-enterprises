import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import ImpersonationBanner from '../components/shared/ImpersonationBanner';
import { homeRouteForRole, useAuth } from '../context/AuthContext';
import { isAuthed } from './store';
import AdminLayout from './pages/AdminLayout';
import LoginPage from './pages/LoginPage';
import SignupPage from '../pages/auth/SignupPage';
import VerifyOtpPage from '../pages/auth/VerifyOtpPage';
import DashboardPage from './pages/DashboardPage';
import ProjectsPage from './pages/ProjectsPage';
import ProjectDetailPage from './pages/ProjectDetailPage';
import CustomerPanelPage from './pages/CustomerPanelPage';
import LeadsPage from './pages/LeadsPage';
import WhatsAppPage from './pages/WhatsAppPage';
import MapStudioPage from './pages/MapStudioPage';
import AdminCoPilotMapPage from './pages/AdminCoPilotMapPage';
import OtpCenterPage from './pages/OtpCenterPage';
import ProfileModulePage from './pages/ProfileModulePage';
import AutoSetupLinksPage from './pages/AutoSetupLinksPage';
import RegalMapEmbedPage from './pages/RegalMapEmbedPage';
import MediaStudioPage from './pages/MediaStudioPage';
import SettingsPage from './pages/SettingsPage';
import './admin.css';

function RequireAuth({ children }: { children: JSX.Element }) {
  const location = useLocation();
  const { user, effectiveRole, impersonation } = useAuth();

  if (impersonation?.targetRole === 'admin' || impersonation?.targetRole === 'super_admin') {
    return children;
  }
  if (user && effectiveRole && effectiveRole !== 'admin' && effectiveRole !== 'super_admin') {
    return <Navigate to={homeRouteForRole(effectiveRole)} replace />;
  }
  if (effectiveRole === 'admin' || effectiveRole === 'super_admin' || isAuthed()) {
    return children;
  }
  const loginPath = location.pathname.startsWith('/admin') ? '/admin/login' : '/login';
  return <Navigate to={loginPath} replace state={{ from: `${location.pathname}${location.search}` }} />;
}

function AdminFallback() {
  const location = useLocation();
  return <Navigate to={location.pathname.startsWith('/admin') ? '/admin' : '/'} replace />;
}

export default function AdminApp() {
  return (
    <>
      <ImpersonationBanner />
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route path="admin/login" element={<LoginPage />} />
        <Route path="signup" element={<SignupPage />} />
        <Route path="admin/signup" element={<SignupPage />} />
        <Route path="verify-otp" element={<VerifyOtpPage />} />
        <Route path="admin/verify-otp" element={<VerifyOtpPage />} />
        <Route
          path="/*"
          element={
            <RequireAuth>
              <AdminLayout />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="profile" element={<ProfileModulePage />} />
          <Route path="auto-setup" element={<AutoSetupLinksPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:slug" element={<ProjectDetailPage />} />
          <Route path="inventory" element={<CustomerPanelPage />} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="whatsapp" element={<WhatsAppPage />} />
          <Route path="otp-center" element={<OtpCenterPage />} />
          <Route path="layouts" element={<MapStudioPage />} />
          <Route path="map-studio/:projectId" element={<AdminCoPilotMapPage />} />
          <Route path="regal-map" element={<RegalMapEmbedPage />} />
          <Route path="media" element={<MediaStudioPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<AdminFallback />} />
        </Route>
      </Routes>
    </>
  );
}
