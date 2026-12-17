import { FormEvent, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bug,
  Building2,
  FolderLock,
  Headphones,
  Home,
  IndianRupee,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import PortfolioStats from '../../components/portal/PortfolioStats';
import CustomerPlotMap from '../../components/portal/CustomerPlotMap';
import PaymentLedger from '../../components/portal/PaymentLedger';
import DocumentVault from '../../components/portal/DocumentVault';
import SupportConcierge from '../../components/portal/SupportConcierge';
import CompanyBrandingStudio from '../../components/portal/CompanyBrandingStudio';
import CustomerProjectHome from '../../components/portal/CustomerProjectHome';
import PlotLayoutEngine from '../../components/shared/PlotLayoutEngine';
import ImpersonationBanner from '../../components/shared/ImpersonationBanner';
import { useAuth } from '../../context/AuthContext';
import { usePanelHealthMonitor } from '../../hooks/usePanelHealthMonitor';
import { getPlatformState } from '../../services/platformStore';
import {
  CustomerDashboardPayload,
  fetchCustomerDashboard,
  logoutCustomer,
  OwnedPlot,
} from '../../services/customerPortalApi';
import './portal.css';

type PortalTab = 'home' | 'overview' | 'map' | 'map-builder' | 'branding' | 'payments' | 'documents' | 'concierge';

const NAV_ITEMS: Array<{ id: PortalTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }> = [
  { id: 'home', label: 'Project Home & Plots', shortLabel: 'Home', icon: Home },
  { id: 'overview', label: 'Portfolio Overview', shortLabel: 'Portfolio', icon: LayoutDashboard },
  { id: 'map', label: 'My Plot on Map', shortLabel: '3D Map', icon: MapPin },
  { id: 'map-builder', label: 'CAD & GPS Studio', shortLabel: 'Studio', icon: Layers },
  { id: 'branding', label: 'Company Branding', shortLabel: 'Brand', icon: Building2 },
  { id: 'payments', label: 'Payments & Ledger', shortLabel: 'Ledger', icon: IndianRupee },
  { id: 'documents', label: 'Document Vault', shortLabel: 'Vault', icon: FolderLock },
  { id: 'concierge', label: 'Visits & Support', shortLabel: 'Support', icon: Headphones },
];

export default function PortalDashboardPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, effectiveCompanySlug, logout } = useAuth();
  const [selectedCompanySlug, setSelectedCompanySlug] = useState(effectiveCompanySlug || 'riva-farms');
  const companySlug = selectedCompanySlug;
  const company = getPlatformState().companies.find((c) => c.companySlug === companySlug);
  const { reportError } = usePanelHealthMonitor(companySlug);

  const initialTab: PortalTab = pathname.endsWith('/branding')
    ? 'branding'
    : pathname.endsWith('/map-builder')
      ? 'map-builder'
      : 'home';

  const [activeTab, setActiveTab] = useState<PortalTab>(initialTab);
  const [data, setData] = useState<CustomerDashboardPayload | null>(null);
  const [selectedPlot, setSelectedPlot] = useState<OwnedPlot | null>(null);

  // Floating Issue Reporter Widget
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [issueMsg, setIssueMsg] = useState('');
  const [issueSent, setIssueSent] = useState(false);

  useEffect(() => {
    if (pathname.endsWith('/branding')) setActiveTab('branding');
    else if (pathname.endsWith('/map-builder')) setActiveTab('map-builder');
  }, [pathname]);

  useEffect(() => {
    let alive = true;
    fetchCustomerDashboard().then((payload) => {
      if (!alive) return;
      setData(payload);
      setSelectedPlot(payload.plots[0] ?? null);
    });
    return () => {
      alive = false;
    };
  }, []);

  const handleLogout = () => {
    logoutCustomer();
    logout();
    navigate('/login', { replace: true });
  };

  const handleReportIssue = (e: FormEvent) => {
    e.preventDefault();
    reportError({
      companySlug,
      companyName: company?.companyName ?? companySlug,
      category: 'Client-Reported Bug',
      severity: 'Critical',
      message: issueMsg.trim(),
      stackOrMeta: `Reported from /portal (${activeTab}) by ${user?.email ?? data?.customer.email}`,
    });
    setIssueSent(true);
    setIssueMsg('');
    window.setTimeout(() => {
      setIssueSent(false);
      setShowIssueModal(false);
    }, 1800);
  };

  if (!data || !selectedPlot) {
    return (
      <div className="portal-login-shell">
        <div style={{ color: '#a7f3d0', fontSize: 14 }}>Loading your Swastik Buyer Portal…</div>
      </div>
    );
  }

  return (
    <>
      <ImpersonationBanner />
      <div className="portal-shell">
        {/* Desktop Sidebar */}
        <aside className="portal-sidebar" aria-label="Customer Portal navigation">
          <Link to="/" className="portal-brand">
            <img src={company?.logoUrl || `${import.meta.env.BASE_URL}swastik-logo.png`} alt={company?.companyName || 'Swastik Enterprises'} />
            <div>
              <strong>{company?.companyName || 'SWASTIK PORTAL'}</strong>
              <span>swastiklands.online</span>
            </div>
          </Link>

          <nav className="portal-nav">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`portal-nav-btn ${activeTab === item.id ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <Icon size={17} />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="portal-rm-card">
            <span>Relationship Manager</span>
            <strong>{data.customer.managerName}</strong>
            <small>{data.customer.managerPhone}</small>
            <small>{data.customer.managerEmail}</small>
          </div>

          <div className="portal-sidebar-actions">
            <Link to="/" className="portal-ghost-btn">
              <ArrowLeft size={14} /> Main Website
            </Link>
            <button type="button" className="portal-ghost-btn" onClick={handleLogout}>
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="portal-main">
          <header className="portal-topbar">
            <div>
              <span className="portal-kicker">
                <ShieldCheck size={13} /> {company?.companyName ?? 'Customer Workspace'} · {companySlug}
              </span>
              <h1>Welcome back, {user?.name ?? data.customer.fullName}</h1>
            </div>
            <div className="portal-topbar-meta">
              <span className="portal-pill is-gold">KYC: {data.customer.kycStatus}</span>
              <span className="portal-pill">{data.plots.length} Active Plots</span>
              <button
                type="button"
                className="portal-ghost-btn"
                style={{ padding: '6px 12px', borderColor: 'rgba(248,113,113,0.45)', color: '#fecaca' }}
                onClick={() => setShowIssueModal(true)}
              >
                <Bug size={13} /> Report Technical Issue
              </button>
            </div>
          </header>

          {activeTab === 'home' && (
            <CustomerProjectHome
              companySlug={companySlug}
              onSelectProjectSlug={(slug) => setSelectedCompanySlug(slug)}
            />
          )}

          {activeTab === 'overview' && (
            <div className="portal-section">
              <PortfolioStats
                plots={data.plots}
                siteVisits={data.siteVisits}
                tickets={data.tickets}
                onJumpToPlot={(plot) => {
                  setSelectedPlot(plot);
                  setActiveTab('map');
                }}
                onJumpToPayments={() => setActiveTab('payments')}
                onJumpToConcierge={() => setActiveTab('concierge')}
              />
              <CustomerPlotMap
                plots={data.plots}
                selectedPlot={selectedPlot}
                onSelectPlot={(plot) => setSelectedPlot(plot)}
              />
            </div>
          )}

          {activeTab === 'map' && (
            <CustomerPlotMap
              plots={data.plots}
              selectedPlot={selectedPlot}
              onSelectPlot={(plot) => setSelectedPlot(plot)}
            />
          )}

          {activeTab === 'map-builder' && (
            <PlotLayoutEngine companySlug={companySlug} actorRoleLabel="Customer Self-Service Studio" />
          )}

          {activeTab === 'branding' && <CompanyBrandingStudio />}

          {activeTab === 'payments' && (
            <PaymentLedger
              customerName={user?.name ?? data.customer.fullName}
              plots={data.plots}
              milestones={data.milestones}
              transactions={data.transactions}
              onTransactionsUpdated={(tx) =>
                setData((prev) => (prev ? { ...prev, transactions: [tx, ...prev.transactions] } : prev))
              }
            />
          )}

          {activeTab === 'documents' && (
            <DocumentVault
              documents={data.documents}
              onDocumentAdded={(doc) =>
                setData((prev) => (prev ? { ...prev, documents: [doc, ...prev.documents] } : prev))
              }
            />
          )}

          {activeTab === 'concierge' && (
            <SupportConcierge
              plots={data.plots}
              siteVisits={data.siteVisits}
              tickets={data.tickets}
              onVisitBooked={(visit) =>
                setData((prev) => (prev ? { ...prev, siteVisits: [visit, ...prev.siteVisits] } : prev))
              }
              onTicketCreated={(ticket) =>
                setData((prev) => (prev ? { ...prev, tickets: [ticket, ...prev.tickets] } : prev))
              }
            />
          )}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="portal-mobile-nav" aria-label="Mobile portal navigation" style={{ gridTemplateColumns: 'repeat(8, 1fr)' }}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={activeTab === item.id ? 'is-active' : ''}
                onClick={() => setActiveTab(item.id)}
              >
                <Icon size={16} />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Floating Issue Reporter Modal */}
      {showIssueModal && (
        <div className="portal-modal-backdrop" role="dialog" aria-modal="true">
          <div className="portal-modal">
            <div className="portal-modal-head">
              <div>
                <span className="portal-kicker">Direct to Technician Console</span>
                <h3 style={{ margin: '4px 0 0', fontSize: 19 }}>Report Map / Technical Issue</h3>
              </div>
              <button type="button" className="portal-ghost-btn" onClick={() => setShowIssueModal(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            {issueSent ? (
              <div style={{ padding: 14, borderRadius: 12, background: 'rgba(16,185,129,0.16)', color: '#a7f3d0', fontSize: 13 }}>
                Logged to Technician Panel (`/tech-support`). An engineer can inspect your workspace live.
              </div>
            ) : (
              <form className="portal-form" onSubmit={handleReportIssue}>
                <div className="portal-field">
                  <label>Describe the CAD, GPS, or Map Issue</label>
                  <textarea
                    rows={3}
                    className="portal-textarea"
                    value={issueMsg}
                    onChange={(e) => setIssueMsg(e.target.value)}
                    placeholder="e.g. DXF boundary alignment shifted or plot count showing 0"
                    required
                  />
                </div>
                <button type="submit" className="portal-btn is-gold">Send Diagnostics to Technician</button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
