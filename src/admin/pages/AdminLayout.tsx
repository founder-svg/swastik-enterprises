import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ExternalLink,
  FolderKanban,
  Home,
  Images,
  LayoutDashboard,
  LogOut,
  Map,
  MessageCircle,
  Settings,
  Users,
} from 'lucide-react';
import { getUser, logout } from '../store';
import { AdminToaster } from '../ui';

const groups = [
  {
    label: 'Overview',
    items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'Customer',
    items: [{ to: '/admin/inventory', label: 'Customer Panel', icon: Home, end: false }],
  },
  {
    label: 'Sales & leads',
    items: [
      { to: '/admin/leads', label: 'Leads & Enquiries', icon: Users, end: false },
      { to: '/admin/whatsapp', label: 'WhatsApp Dispatches', icon: MessageCircle, end: false },
    ],
  },
  {
    label: 'Inventory',
    items: [{ to: '/admin/projects', label: 'Projects', icon: FolderKanban, end: false }],
  },
  {
    label: 'Content studio',
    items: [
      { to: '/admin/layouts', label: 'Map & Layout', icon: Map, end: false },
      { to: '/admin/media', label: 'Photos & Video', icon: Images, end: false },
    ],
  },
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
            <span>Estate workspace</span>
          </div>
        </div>

        {groups.map((group) => (
          <div key={group.label}>
            <div className="a-nav-label">{group.label}</div>
            <nav className="a-nav">
              {group.items.map((item) => {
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
          </div>
        ))}

        <div className="a-sidebar-spacer" />

        <div className="a-nav-label">Account</div>
        <nav className="a-nav">
          <NavLink
            to="/admin/settings"
            className={({ isActive }) => `a-nav-item${isActive ? ' active' : ''}`}
          >
            <Settings className="a-nav-icon" size={18} />
            <span>Settings</span>
          </NavLink>
        </nav>

        <div className="a-sidebar-card">
          <p>Open the buyer-facing map or share a project link with your customer.</p>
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
        <AdminToaster />
      </div>
    </div>
  );
}
