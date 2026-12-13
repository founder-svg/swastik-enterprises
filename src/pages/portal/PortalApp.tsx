import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { homeRouteForRole, useAuth } from '../../context/AuthContext';
import { isCustomerAuthenticated } from '../../services/customerPortalApi';
import PortalDashboardPage from './PortalDashboardPage';
import PortalLoginPage from './PortalLoginPage';

function RequireCustomerAuth({ children }: { children: JSX.Element }) {
  const location = useLocation();
  const { user, effectiveRole, impersonation } = useAuth();

  if (impersonation?.targetRole === 'customer') {
    return children;
  }
  if (user && effectiveRole && effectiveRole !== 'customer') {
    return <Navigate to={homeRouteForRole(effectiveRole)} replace />;
  }
  if (effectiveRole === 'customer' || isCustomerAuthenticated()) {
    return children;
  }
  return <Navigate to="/portal/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
}

export default function PortalApp() {
  return (
    <Routes>
      <Route path="login" element={<PortalLoginPage />} />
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
