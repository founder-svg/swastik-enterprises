import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { homeRouteForRole, useAuth } from '../../context/AuthContext';
import { isCustomerAuthenticated } from '../../services/customerPortalApi';
import PortalDashboardPage from './PortalDashboardPage';
import PortalLoginPage from './PortalLoginPage';

const RESERVED_PORTAL_SEGMENTS = new Set(['login', 'branding', 'map-builder']);

function RequireCustomerAuth({ children }: { children: JSX.Element }) {
  const location = useLocation();
  const params = useParams();
  const { user, effectiveRole, impersonation } = useAuth();
  const rawSlug = params.companySlug;
  const requestedSlug = rawSlug && !RESERVED_PORTAL_SEGMENTS.has(rawSlug) ? rawSlug : undefined;

  if (impersonation?.targetRole === 'customer') {
    return children;
  }
  if (user && effectiveRole && effectiveRole !== 'customer') {
    return <Navigate to={homeRouteForRole(effectiveRole)} replace />;
  }
  if (effectiveRole === 'customer' || isCustomerAuthenticated()) {
    // Strict tenant isolation: a customer cannot browse another company's /portal/:companySlug
    if (requestedSlug && user?.companySlug && requestedSlug !== user.companySlug) {
      return <Navigate to={`/portal/${user.companySlug}`} replace />;
    }
    return children;
  }
  return (
    <Navigate
      to="/portal/login"
      replace
      state={{ from: `${location.pathname}${location.search}`, companySlug: requestedSlug }}
    />
  );
}

export default function PortalApp() {
  return (
    <Routes>
      <Route path="login" element={<PortalLoginPage />} />
      <Route path=":companySlug/login" element={<PortalLoginPage />} />
      <Route
        path=":companySlug/*"
        element={
          <RequireCustomerAuth>
            <PortalDashboardPage />
          </RequireCustomerAuth>
        }
      />
      <Route
        path="/*"
        element={
          <RequireCustomerAuth>
            <PortalDashboardPage />
          </RequireCustomerAuth>
        }
      />
    </Routes>
  );
}
