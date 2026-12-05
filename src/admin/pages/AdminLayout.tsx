import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, FolderKanban, LogOut, ExternalLink, Users, Settings } from 'lucide-react';
import { getUser, logout } from '../store';

const nav = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/projects', label: 'Projects', icon: FolderKanban, end: false },
  { to: '/admin/leads', label: 'Leads', icon: Users, end: false },
  { to: '/admin/settings', label: 'Settings', icon: Settings, end: false },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const user = getUser();

  const onLogout = () => {
    logout();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="admin-root">
      <aside className="a-sidebar">
        <div className="a-brand">
          <div className="a-brand-mark">
            <img src={`${import.meta.env.BASE_URL}swastik-logo.png`} alt="Swastik" />
          </div>
          <div className="a-brand-name">
            <strong>SWASTIK</strong>
            <span>Customer Admin Panel</span>
          </div>
        </div>

        <div className="a-nav-label">Workspace</div>
        <nav className="a-nav">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `a-nav-item${isActive ? ' active' : ''}`}
              >
                <Icon className="a-nav-icon" size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="a-sidebar-spacer" />

        <div className="a-sidebar-card">
          <p>View your live project map the way buyers see it.</p>
          <a className="a-link-btn" href={`${import.meta.env.BASE_URL}`} target="_blank" rel="noreferrer">
            Open website <ExternalLink size={13} />
          </a>
        </div>

        <div className="a-user">
          <div className="a-avatar">{(user.name || 'S').slice(0, 1).toUpperCase()}</div>
          <div className="a-user-meta">
            <strong>{user.name}</strong>
            <span>{user.role}</span>
          </div>
          <button className="a-logout" onClick={onLogout} aria-label="Log out" title="Log out">
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <div className="a-main">
        <Outlet />
      </div>
    </div>
  );
}
