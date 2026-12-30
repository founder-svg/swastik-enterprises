import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  LogOut,
  Menu,
  MonitorCheck,
  Terminal,
  Wrench,
} from 'lucide-react';
import ImpersonationBanner from '../../components/shared/ImpersonationBanner';
import PortalPartnerFooter from '../../components/shared/PortalPartnerFooter';
import { useAuth } from '../../context/AuthContext';
import { usePanelHealthMonitor } from '../../hooks/usePanelHealthMonitor';
import { getPlatformState, subscribePlatformState, type IssueSeverity } from '../../services/platformStore';
import '../portal/portal.css';

export default function TechSupportApp() {
  const { user, logout, impersonate } = useAuth();
  const navigate = useNavigate();
  const { issues, resolveIssue } = usePanelHealthMonitor();
  const [platform, setPlatform] = useState(() => getPlatformState());
  const [severityFilter, setSeverityFilter] = useState<'ALL' | IssueSeverity>('ALL');
  const [companyFilter, setCompanyFilter] = useState<string>('ALL');
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(issues[0]?.id ?? null);
  const [sidebarWidth, setSidebarWidth] = useState(272);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; w: number } | null>(null);

  useEffect(() => subscribePlatformState(() => setPlatform(getPlatformState())), []);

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

  const filteredIssues = issues.filter((i) => {
    if (severityFilter !== 'ALL' && i.severity !== severityFilter) return false;
    if (companyFilter !== 'ALL' && i.companySlug !== companyFilter) return false;
    return true;
  });

  const selectedIssue = issues.find((i) => i.id === selectedIssueId) ?? filteredIssues[0] ?? null;
  const criticalCount = issues.filter((i) => i.severity === 'Critical').length;
  const warningCount = issues.filter((i) => i.severity === 'Warning').length;

  const launchRemoteSupport = (role: 'customer' | 'admin' | 'super_admin', companySlug?: string, companyName?: string) => {
    impersonate({ role, companySlug, companyName });
    if (role === 'customer') navigate('/portal/map-builder');
    else if (role === 'admin') navigate('/admin');
    else navigate('/super-admin');
  };

  const effectiveWidth = sidebarCollapsed ? 78 : sidebarWidth;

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
                <strong>TECH SUPPORT</strong>
                <span>Remote Diagnostics</span>
              </div>
            </Link>
            <button type="button" className="portal-menu-btn" onClick={toggleMenu} aria-label="Toggle menu">
              <Menu size={18} />
            </button>
          </div>

          <div className="portal-rm-card" style={{ marginTop: 0 }}>
            <span>System Telemetry</span>
            <div style={{ marginTop: 8, display: 'grid', gap: 6, fontSize: 12.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Critical Alerts</span>
                <strong style={{ color: '#fca5a5' }}>{criticalCount}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Warnings</span>
                <strong style={{ color: '#fde68a' }}>{warningCount}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Monitored Tenants</span>
                <strong style={{ color: '#fed7aa' }}>{platform.companies.length}</strong>
              </div>
            </div>
          </div>

          <div className="portal-sidebar-actions" style={{ marginTop: 'auto' }}>
            <button
              type="button"
              className="portal-btn is-gold"
              onClick={() => launchRemoteSupport('admin', undefined, 'Admin Operations Desk')}
            >
              <MonitorCheck size={14} /> <span>Inspect Admin Panel</span>
            </button>
            <button
              type="button"
              className="portal-ghost-btn"
              onClick={() => launchRemoteSupport('super_admin', undefined, 'Super Admin Console')}
            >
              <span>Inspect Super Admin</span>
            </button>
            <button
              type="button"
              className="portal-ghost-btn"
              onClick={() => { logout(); navigate('/login', { replace: true }); }}
            >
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
                <span className="portal-kicker"><Wrench size={13} /> Engineering &amp; Diagnostics · {user?.email}</span>
                <h1>Technician Remote Support Console</h1>
              </div>
            </div>
            <div className="portal-topbar-meta">
              <span className="portal-pill is-danger">{criticalCount} Critical</span>
              <span className="portal-pill is-gold">{warningCount} Warnings</span>
            </div>
          </header>

          {/* Live Issue & Anomaly Highlight Board */}
          <div className="portal-section">
            <div className="portal-card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div>
                  <span className="portal-kicker">Auto-Highlighted Telemetry</span>
                  <h2 style={{ margin: '4px 0 0', fontSize: 19 }}>Live Issue & Anomaly Board</h2>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {(['ALL', 'Critical', 'Warning', 'Resolved'] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      className={`portal-btn ${severityFilter === sev ? 'is-gold' : 'is-outline'}`}
                      style={{ padding: '6px 11px', fontSize: 12 }}
                      onClick={() => setSeverityFilter(sev)}
                    >
                      {sev}
                    </button>
                  ))}
                  <select
                    className="portal-select"
                    style={{ width: 'min(190px, 100%)', maxWidth: '100%', padding: '6px 10px', fontSize: 12, boxSizing: 'border-box' }}
                    value={companyFilter}
                    onChange={(e) => setCompanyFilter(e.target.value)}
                  >
                    <option value="ALL">All Companies</option>
                    {platform.companies.map((c) => (
                      <option key={c.companySlug} value={c.companySlug}>{c.companyName}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
                {filteredIssues.map((issue) => {
                  const isCrit = issue.severity === 'Critical';
                  const isWarn = issue.severity === 'Warning';
                  return (
                    <div
                      key={issue.id}
                      onClick={() => setSelectedIssueId(issue.id)}
                      style={{
                        padding: 14,
                        borderRadius: 12,
                        cursor: 'pointer',
                        border: `1px solid ${isCrit ? 'rgba(248,113,113,0.5)' : isWarn ? 'rgba(251,191,36,0.45)' : 'rgba(52,211,153,0.3)'}`,
                        background: isCrit ? 'rgba(127,29,29,0.28)' : isWarn ? 'rgba(120,53,15,0.24)' : 'rgba(15,23,42,0.55)',
                      }}
                    >
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {isCrit ? <AlertOctagon size={16} color="#fca5a5" /> : isWarn ? <AlertTriangle size={16} color="#fde68a" /> : <CheckCircle2 size={16} color="#6ee7b7" />}
                          <strong>{issue.id} · {issue.category}</strong>
                          <span style={{ color: '#cbd5e1', fontSize: 12.5 }}>— {issue.companyName}</span>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="portal-btn is-gold"
                            style={{ padding: '5px 10px', fontSize: 11.5 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              launchRemoteSupport('customer', issue.companySlug, issue.companyName);
                            }}
                          >
                            <MonitorCheck size={12} /> Enter Panel as Technician
                          </button>
                          {issue.severity !== 'Resolved' && (
                            <button
                              type="button"
                              className="portal-ghost-btn"
                              style={{ padding: '5px 10px', fontSize: 11.5 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                resolveIssue(issue.id);
                              }}
                            >
                              Mark Resolved
                            </button>
                          )}
                        </div>
                      </div>
                      <p style={{ margin: '6px 0 0', fontSize: 13, color: '#e2e8f0' }}>{issue.message}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Remote Support Tenant Table + Diagnostic Console */}
            <div className="portal-two-col">
              <div className="portal-card">
                <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>Customer Workspaces — Remote Access</h2>
                <div className="portal-table-wrap">
                  <table className="portal-table">
                    <thead>
                      <tr>
                        <th>Company</th>
                        <th>Plots / GPS</th>
                        <th>Remote Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {platform.companies.map((c) => (
                        <tr key={c.id}>
                          <td><strong>{c.companyName}</strong><br /><small style={{ color: '#94a3b8' }}>{c.cadFileName || 'No CAD'}</small></td>
                          <td>{c.plotCount} plots<br /><small style={{ color: c.calibrated ? '#6ee7b7' : '#fca5a5' }}>{c.calibrated ? 'Calibrated' : 'Needs GPS'}</small></td>
                          <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="portal-btn"
                              style={{ padding: '6px 10px', fontSize: 11.5 }}
                              onClick={() => launchRemoteSupport('customer', c.companySlug, c.companyName)}
                            >
                              <MonitorCheck size={12} /> Remote Access
                            </button>
                            <Link
                              to={`/viewer/${c.companySlug}?edit=1`}
                              className="portal-btn is-gold"
                              style={{ padding: '6px 10px', fontSize: 11.5, textDecoration: 'none' }}
                            >
                              Edit Map
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="portal-card">
                <span className="portal-kicker"><Terminal size={12} /> Diagnostic Console & Logs</span>
                <h2 style={{ margin: '4px 0 12px', fontSize: 18 }}>
                  {selectedIssue ? `${selectedIssue.id} · ${selectedIssue.companyName}` : 'Select an issue'}
                </h2>
                {selectedIssue && (
                  <pre
                    style={{
                      margin: 0,
                      padding: 14,
                      borderRadius: 12,
                      background: '#050b09',
                      border: '1px solid rgba(148,163,184,0.2)',
                      color: '#a7f3d0',
                      fontSize: 11.5,
                      overflowX: 'auto',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {JSON.stringify(
                      {
                        issueId: selectedIssue.id,
                        severity: selectedIssue.severity,
                        category: selectedIssue.category,
                        reportedAt: selectedIssue.reportedAt,
                        stackOrMeta: selectedIssue.stackOrMeta,
                        fileMeta: selectedIssue.fileMeta,
                        gpsJson: selectedIssue.gpsJson,
                      },
                      null,
                      2,
                    )}
                  </pre>
                )}
              </div>
            </div>
          </div>

          <PortalPartnerFooter />
        </main>
      </div>
    </>
  );
}
