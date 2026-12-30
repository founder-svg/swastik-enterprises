import { FormEvent, type CSSProperties, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Layers,
  LogOut,
  Menu,
  MessageCircle,
  ShieldCheck,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import ImpersonationBanner from '../../components/shared/ImpersonationBanner';
import PlotLayoutEngine from '../../components/shared/PlotLayoutEngine';
import PortalPartnerFooter from '../../components/shared/PortalPartnerFooter';
import { useAuth } from '../../context/AuthContext';
import { formatInr } from '../../services/customerPortalApi';
import {
  clientPortalUrl,
  clientWhatsappInviteUrl,
  getPlatformState,
  subscribePlatformState,
  syncTenantsFromSupabase,
  updateCompanyStatus,
  upsertStaffMember,
  verifyPlatformPayment,
  type WorkspaceStatus,
} from '../../services/platformStore';
import '../portal/portal.css';

type SuperTab = 'overview' | 'companies' | 'team' | 'payments' | 'studio';

export default function SuperAdminDashboardApp() {
  const { user, logout, impersonate } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState(() => getPlatformState());
  const [tab, setTab] = useState<SuperTab>('overview');
  const [studioSlug, setStudioSlug] = useState<string>(() => getPlatformState().companies[0]?.companySlug ?? 'riva-farms');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(272);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; w: number } | null>(null);

  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState<'admin' | 'technician'>('admin');

  useEffect(() => {
    void syncTenantsFromSupabase();
    return subscribePlatformState(() => setState(getPlatformState()));
  }, []);

  useEffect(() => {
    if (!isDragging) return undefined;
    const onMove = (e: MouseEvent) => {
      if (!dragStartRef.current) return;
      const next = Math.min(400, Math.max(76, dragStartRef.current.w + (e.clientX - dragStartRef.current.x)));
      setSidebarWidth(next);
      setSidebarCollapsed(next < 130);
    };
    const onUp = () => {
      setIsDragging(false);
      dragStartRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDragging]);

  const toggleMenu = () => {
    if (window.innerWidth <= 820) {
      setMobileMenuOpen((v) => !v);
      return;
    }
    setSidebarCollapsed((prev) => {
      const next = !prev;
      setSidebarWidth(next ? 78 : 272);
      return next;
    });
  };

  const handleCopyPortalLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(clientPortalUrl(slug));
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      window.open(clientPortalUrl(slug), '_blank');
    }
  };

  const activeCompanies = state.companies.filter((c) => c.status === 'Active').length;
  const totalRevenue = state.payments.filter((p) => p.status === 'Verified').reduce((s, p) => s + p.amount, 0);
  const activeProjects = state.companies.filter((c) => c.published).length;

  const handleAddStaff = (e: FormEvent) => {
    e.preventDefault();
    upsertStaffMember({
      name: staffName,
      email: staffEmail,
      role: staffRole,
      permissions: staffRole === 'admin' ? ['verify_payments', 'copilot_map_studio'] : ['diagnostics', 'remote_impersonation'],
      active: true,
    });
    setStaffName('');
    setStaffEmail('');
  };

  const effectiveWidth = sidebarCollapsed ? 78 : sidebarWidth;
  const navItems = [
    { id: 'overview' as const, label: 'Executive KPIs', short: 'KPIs', icon: Activity },
    { id: 'companies' as const, label: 'B2B Companies', short: 'Clients', icon: Building2 },
    { id: 'team' as const, label: 'Team & Roles', short: 'Team', icon: Users },
    { id: 'payments' as const, label: 'Payment Ledger', short: 'Pay', icon: CreditCard },
    { id: 'studio' as const, label: 'Plot Layout Studio', short: 'Studio', icon: Layers },
  ];

  return (
    <>
      <ImpersonationBanner />
      <div
        className={`portal-shell ${sidebarCollapsed ? 'is-collapsed' : ''} ${mobileMenuOpen ? 'is-mobile-open' : ''}`}
        style={{ '--portal-sidebar-w': `${effectiveWidth}px` } as CSSProperties}
      >
        <aside className="portal-sidebar">
          <div className="portal-sidebar-top">
            <Link to="/" className="portal-brand">
              <img src={`${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`} alt="Swastik Enterprises" />
              <div>
                <strong>SUPER ADMIN</strong>
                <span>Owner Control · swastiklands.online</span>
              </div>
            </Link>
            <button type="button" className="portal-menu-btn" onClick={toggleMenu} aria-label="Toggle menu">
              <Menu size={18} />
            </button>
          </div>

          <nav className="portal-nav">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`portal-nav-btn ${tab === item.id ? 'is-active' : ''}`}
                  onClick={() => {
                    setTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                >
                  <Icon size={17} /> <span className="portal-nav-label">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="portal-sidebar-actions" style={{ marginTop: 'auto' }}>
            <Link to="/admin" className="portal-ghost-btn" onClick={() => setMobileMenuOpen(false)}>
              <span>Admin Panel →</span>
            </Link>
            <Link to="/tech-support" className="portal-ghost-btn" onClick={() => setMobileMenuOpen(false)}>
              <Wrench size={14} /> <span>Tech Console →</span>
            </Link>
            <button type="button" className="portal-ghost-btn" onClick={() => { logout(); navigate('/login', { replace: true }); }}>
              <LogOut size={14} /> <span>Sign out</span>
            </button>
          </div>

          <div
            role="separator"
            aria-orientation="vertical"
            className={`portal-resize-handle ${isDragging ? 'is-dragging' : ''}`}
            onMouseDown={(e) => {
              e.preventDefault();
              dragStartRef.current = { x: e.clientX, w: effectiveWidth };
              setIsDragging(true);
            }}
          >
            <span className="portal-resize-grip" />
          </div>
        </aside>

        <main className="portal-main">
          <header className="portal-topbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button type="button" className="portal-menu-btn" onClick={toggleMenu} aria-label="Toggle left menu">
                <Menu size={18} />
              </button>
              <div>
                <span className="portal-kicker"><ShieldCheck size={13} /> Owner Level · {user?.email}</span>
                <h1>Swastik Platform Command Center</h1>
              </div>
            </div>
            <div className="portal-topbar-meta">
              <Link to="/admin" className="portal-btn is-gold" style={{ padding: '6px 12px', fontSize: 12, textDecoration: 'none' }}>
                Admin Panel →
              </Link>
              <span className="portal-pill is-gold">{activeCompanies} Active Companies</span>
              <span className="portal-pill">{formatInr(totalRevenue)} Verified Revenue</span>
            </div>
          </header>

          {tab === 'overview' && (
            <div className="portal-section">
              <div className="portal-stats-grid">
                <article className="portal-card">
                  <div className="portal-stat-label"><span>Active Companies</span><Building2 size={16} color="#34d399" /></div>
                  <div className="portal-stat-value">{activeCompanies} / {state.companies.length}</div>
                  <div className="portal-stat-sub">B2B developer workspaces</div>
                </article>
                <article className="portal-card is-highlight">
                  <div className="portal-stat-label"><span>Platform Revenue</span><CreditCard size={16} color="#fbbf24" /></div>
                  <div className="portal-stat-value">{formatInr(totalRevenue)}</div>
                  <div className="portal-stat-sub">{state.payments.filter((p) => p.status === 'Pending Verification').length} pending verifications</div>
                </article>
                <article className="portal-card">
                  <div className="portal-stat-label"><span>Internal Team</span><Users size={16} color="#34d399" /></div>
                  <div className="portal-stat-value">{state.staff.length} Staff</div>
                  <div className="portal-stat-sub">Admins, Technicians & Owner</div>
                </article>
                <article className="portal-card">
                  <div className="portal-stat-label"><span>Active 3D Projects</span><Layers size={16} color="#fbbf24" /></div>
                  <div className="portal-stat-value">{activeProjects} Live</div>
                  <div className="portal-stat-sub">Published interactive maps</div>
                </article>
              </div>

              <div className="portal-card">
                <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>Recent Platform Audit Logs</h2>
                <div style={{ display: 'grid', gap: 8 }}>
                  {state.auditLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="portal-spec-row">
                      <span><strong>{log.actorEmail}</strong> ({log.actorRole}) · {log.action}</span>
                      <strong>{log.target}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'companies' && (
            <div className="portal-card">
              <h2 style={{ margin: '0 0 14px', fontSize: 20 }}>Client & Company Workspaces</h2>
              <div className="portal-table-wrap">
                <table className="portal-table">
                  <thead>
                    <tr>
                      <th>Company</th>
                      <th>Contact</th>
                      <th>CAD / Plots</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.companies.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.companyName}</strong><br />
                          <small style={{ color: '#94a3b8' }}>/view/{c.companySlug}</small>
                        </td>
                        <td>{c.contactName}<br /><small style={{ color: '#94a3b8' }}>{c.email}</small></td>
                        <td>{c.cadFileName || 'Not uploaded'}<br /><small style={{ color: '#fbbf24' }}>{c.plotCount} plots · {c.calibrated ? 'GPS Calibrated' : 'Uncalibrated'}</small></td>
                        <td>
                          <select
                            className="portal-select"
                            style={{ padding: '6px 8px', fontSize: 12 }}
                            value={c.status}
                            onChange={(e) => updateCompanyStatus(c.companySlug, e.target.value as WorkspaceStatus, user?.email ?? 'owner', 'super_admin')}
                          >
                            <option value="Active">Active</option>
                            <option value="Pending Payment">Pending Payment</option>
                            <option value="Suspended">Suspended</option>
                          </select>
                        </td>
                        <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="portal-btn is-gold"
                            style={{ padding: '6px 10px', fontSize: 11.5 }}
                            onClick={() => { setStudioSlug(c.companySlug); setTab('studio'); }}
                          >
                            <Layers size={12} /> Plot Studio
                          </button>
                          <button
                            type="button"
                            className="portal-ghost-btn"
                            style={{ padding: '6px 10px', fontSize: 11.5 }}
                            onClick={() => {
                              impersonate({ role: 'customer', companySlug: c.companySlug, companyName: c.companyName });
                              navigate('/portal');
                            }}
                          >
                            Inspect Portal
                          </button>
                          <Link to={`/viewer/${c.companySlug}?edit=1`} className="portal-btn" style={{ padding: '6px 10px', fontSize: 11.5, textDecoration: 'none' }}>
                            Edit Map
                          </Link>
                          <button
                            type="button"
                            className="portal-ghost-btn"
                            style={{ padding: '6px 10px', fontSize: 11.5 }}
                            onClick={() => handleCopyPortalLink(c.companySlug)}
                            title={`Copy ${clientPortalUrl(c.companySlug)}`}
                          >
                            {copiedSlug === c.companySlug ? <><Check size={12} color="#34d399" /> Copied</> : <><Copy size={12} /> Copy Portal Link</>}
                          </button>
                          <a
                            href={clientWhatsappInviteUrl(c)}
                            target="_blank"
                            rel="noreferrer"
                            className="portal-btn"
                            style={{ padding: '6px 10px', fontSize: 11.5, textDecoration: 'none' }}
                          >
                            <MessageCircle size={12} /> Send on WhatsApp
                          </a>
                          <Link to={`/view/${c.companySlug}`} className="portal-ghost-btn" style={{ padding: '6px 10px', fontSize: 11.5 }}>
                            <ExternalLink size={12} />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'team' && (
            <div className="portal-two-col">
              <div className="portal-card">
                <span className="portal-kicker"><UserPlus size={12} /> Staff Provisioning</span>
                <h2 style={{ margin: '4px 0 12px', fontSize: 18 }}>Add Admin or Technician</h2>
                <form className="portal-form" onSubmit={handleAddStaff}>
                  <div className="portal-field">
                    <label>Full Name</label>
                    <input className="portal-input" value={staffName} onChange={(e) => setStaffName(e.target.value)} required />
                  </div>
                  <div className="portal-field">
                    <label>Work Email</label>
                    <input type="email" className="portal-input" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} required />
                  </div>
                  <div className="portal-field">
                    <label>Role</label>
                    <select className="portal-select" value={staffRole} onChange={(e) => setStaffRole(e.target.value as 'admin' | 'technician')}>
                      <option value="admin">Admin (Operations & Support)</option>
                      <option value="technician">Technician (Engineering & Diagnostics)</option>
                    </select>
                  </div>
                  <button type="submit" className="portal-btn is-gold">Save Staff Account</button>
                </form>
              </div>
              <div className="portal-card">
                <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>Active Staff & Permissions</h2>
                <div style={{ display: 'grid', gap: 10 }}>
                  {state.staff.map((m) => (
                    <div key={m.id} className="portal-spec-row" style={{ alignItems: 'center' }}>
                      <div>
                        <strong>{m.name}</strong> ({m.role})<br />
                        <small style={{ color: '#94a3b8' }}>{m.email} · {m.permissions.join(', ')}</small>
                      </div>
                      <span className="portal-pill">{m.active ? 'Active' : 'Disabled'}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'payments' && (
            <div className="portal-card">
              <h2 style={{ margin: '0 0 14px', fontSize: 20 }}>Platform Payment Updates Ledger</h2>
              <div className="portal-table-wrap">
                <table className="portal-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Company</th>
                      <th>Payment Ref</th>
                      <th>Plan</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.payments.map((p) => (
                      <tr key={p.id}>
                        <td>{p.date}</td>
                        <td><strong>{p.companyName}</strong></td>
                        <td><code>{p.paymentRef}</code></td>
                        <td>{p.planName}</td>
                        <td><strong>{formatInr(p.amount)}</strong></td>
                        <td>
                          <span className={`portal-pill ${p.status === 'Verified' ? '' : 'is-gold'}`}>{p.status}</span>
                        </td>
                        <td>
                          {p.status !== 'Verified' ? (
                            <button
                              type="button"
                              className="portal-btn is-gold"
                              style={{ padding: '6px 10px', fontSize: 11.5 }}
                              onClick={() => verifyPlatformPayment(p.id, user?.email ?? 'owner', 'super_admin')}
                            >
                              <CheckCircle2 size={12} /> Verify & Activate
                            </button>
                          ) : (
                            <small style={{ color: '#94a3b8' }}>Verified by {p.verifiedBy}</small>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'studio' && (
            <PlotLayoutEngine companySlug={studioSlug} actorRoleLabel="Super Admin Full Access" />
          )}

          <PortalPartnerFooter />
        </main>

        <nav className="portal-mobile-nav" aria-label="Super Admin mobile navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={tab === item.id ? 'is-active' : ''}
                onClick={() => setTab(item.id)}
              >
                <Icon size={17} />
                <span>{item.short}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
}
