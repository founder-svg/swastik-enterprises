import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ExternalLink,
  FolderKanban,
  Home,
  Images,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  MessageCircle,
  Settings,
  ShieldCheck,
  UserCircle2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { getUser, logout } from '../store';
import { AdminToaster } from '../ui';
import CompanyBranding from '../../components/shared/CompanyBranding';
import PortalPartnerFooter from '../../components/shared/PortalPartnerFooter';

const groups = [
  {
    label: 'Overview',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/admin/profile', label: 'Profile', icon: UserCircle2, end: false },
      { to: '/admin/auto-setup', label: 'Auto-Setup Links', icon: Zap, end: false },
    ],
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
      { to: '/admin/otp-center', label: 'Signup OTP Center', icon: ShieldCheck, end: false },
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
  {
    label: 'Regal Farms',
    items: [{ to: '/admin/regal-map', label: 'Regal Farms Map', icon: Map, end: false }],
  },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const user = getUser();
  const [menuOpen, setMenuOpen] = useState(false);

  const onLogout = () => {
    logout();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="admin-root">
      <div className="a-mobile-bar">
        <div className="a-mobile-brand">
          <span className="a-brand-mark"><img src={`${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`} alt="Swastik" /></span>
          <div>
            <strong>SWASTIK</strong>
            <span>Estate workspace</span>
          </div>
        </div>
        <button
          type="button"
          className={`a-mobile-toggle${menuOpen ? ' is-open' : ''}`}
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="admin-navigation"
          aria-label={menuOpen ? 'Close workspace menu' : 'Open workspace menu'}
        >
          {menuOpen ? <X size={19} /> : <Menu size={19} />}
          <span>{menuOpen ? 'Close' : 'Menu'}</span>
        </button>
      </div>

      {menuOpen && (
        <div
          className="a-mobile-backdrop"
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside id="admin-navigation" className={`a-sidebar${menuOpen ? ' is-open' : ''}`}>
        <div className="a-brand">
          <div className="a-brand-mark">
            <img src={`${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`} alt="Swastik" />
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
                    onClick={() => setMenuOpen(false)}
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
            onClick={() => setMenuOpen(false)}
            className={({ isActive }) => `a-nav-item${isActive ? ' active' : ''}`}
          >
            <Settings className="a-nav-icon" size={18} />
            <span>Settings</span>
          </NavLink>
        </nav>

        <div className="a-sidebar-card">
          <p>Switch to the buyer-facing website or launch the interactive 3D plot map.</p>
          <div className="a-sidebar-card-links">
            <Link className="a-link-btn" to="/" onClick={() => setMenuOpen(false)}>
              <ArrowLeft size={13} /> Main website
            </Link>
            <Link className="a-link-btn" to="/viewer/riva-residency" onClick={() => setMenuOpen(false)}>
              Open 3D map <ExternalLink size={13} />
            </Link>
            <Link className="a-link-btn" to="/admin/regal-map" onClick={() => setMenuOpen(false)}>
              Regal Farms Map <ExternalLink size={13} />
            </Link>
          </div>
        </div>

        <div className="a-sidebar-branding">
          <CompanyBranding compact />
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
        <PortalPartnerFooter />
        <AdminToaster />
      </div>
    </div>
  );
}
