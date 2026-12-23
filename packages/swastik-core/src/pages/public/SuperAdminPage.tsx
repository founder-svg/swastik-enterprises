import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import CompanyBranding from '../../components/shared/CompanyBranding';
import { ArrowUpRight, Eye, EyeOff, Lock, MessageCircle } from 'lucide-react';
import { clientProjects, publishedProjects } from '../../lib/clientProjects';
import {
  fetchCloudTenant,
  listCloudLeads,
  listCloudTenants,
  listLocalLeads,
  listLocalTenants,
  saveTenantProject,
  type BuilderLead,
  type TenantSummary,
} from '../../lib/tenantStore';
import '../../tenant.css';

const isMasterAuthed = () => {
  try {
    return window.localStorage.getItem('swastik_admin_auth_v1') === '1';
  } catch {
    return false;
  }
};

export default function SuperAdminPage() {
  const [authed] = useState<boolean>(() => isMasterAuthed());
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [leads, setLeads] = useState<BuilderLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!authed) return undefined;
    let alive = true;
    (async () => {
      const [cloudTenants, cloudLeads] = await Promise.all([listCloudTenants(), listCloudLeads()]);
      if (!alive) return;
      const bySlug = new Map<string, TenantSummary>();
      for (const t of listLocalTenants()) {
        bySlug.set(t.slug, {
          slug: t.slug,
          name: t.project.name,
          builderName: t.builder.name,
          mobile: t.builder.mobile,
          payment: t.payment,
          active: t.active,
          plotCount: t.plots.length,
          updatedAt: t.updatedAt,
          createdAt: t.createdAt,
        });
      }
      for (const t of cloudTenants) bySlug.set(t.slug, t);
      setTenants(Array.from(bySlug.values()).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')));
      const leadMap = new Map<string, BuilderLead>();
      for (const l of listLocalLeads()) leadMap.set(l.id, l);
      for (const l of cloudLeads) leadMap.set(l.id, l);
      setLeads(Array.from(leadMap.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [authed]);

  const stats = useMemo(() => ({
    builders: tenants.length,
    leads: leads.length,
    paid: tenants.filter((t) => t.payment?.status === 'paid' || t.payment?.status === 'demo-paid').length,
    active: tenants.filter((t) => t.active).length,
  }), [tenants, leads]);

  const toggleActive = async (slug: string, next: boolean) => {
    const local = listLocalTenants().find((t) => t.slug === slug);
    const full = local ?? (await fetchCloudTenant(slug));
    if (!full) {
      setStatus(`Could not load full project ${slug} to toggle. Open its Builder Admin and toggle Active there, then Save.`);
      return;
    }
    const res = await saveTenantProject({ ...full, active: next });
    setTenants((prev) => prev.map((t) => (t.slug === slug ? { ...t, active: next } : t)));
    setStatus(
      res.cloud === 'netlify'
        ? `Project ${slug} ${next ? 'activated' : 'deactivated'} and published.`
        : `Project ${slug} updated on this device (cloud unavailable).`,
    );
  };

  if (!authed) {
    return (
      <div className="tenant-shell">
        <main className="tenant-main">
          <section className="tenant-card tenant-pin-lock">
            <Lock size={30} aria-hidden="true" style={{ color: '#fbbf24' }} />
            <h2>Super Admin — restricted</h2>
            <p className="tenant-muted">Master dashboard is for the Swastik / Wixfox team. Log in with the Workspace admin account first, then return here.</p>
            <Link className="a-btn a-btn-primary" to="/admin/login">Go to Admin Login →</Link>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="tenant-shell">
      <header className="tenant-topbar">
        <Link to="/" className="tenant-brand"><strong>SWASTIK</strong><small>Super Admin</small></Link>
        <div className="tenant-topbar-links">
          <Link to="/onboard">+ New Builder Onboarding</Link>
          <Link to="/admin">Workspace</Link>
          <Link to="/">Website</Link>
        </div>
      </header>

      <main className="tenant-main">
        <div className="tenant-hero" style={{ textAlign: 'left', justifyItems: 'start' }}>
          <span className="tenant-kicker">Master Dashboard · WixFox / Shreeji Estate</span>
          <h1>All builders, leads &amp; projects</h1>
          <p>Every self-serve onboarding, lead capture and provisioned project — inspect, open, or toggle any project live. Built-in showcase projects (Riva Farms, Riva Residency, Regal) remain intact below.</p>
        </div>

        {status && <p className="geo-cal-status" role="status">{status}</p>}

        <div className="tenant-statgrid">
          <div className="tenant-stat"><small>Builders / Projects</small><strong>{tenants.length}</strong><small>self-serve onboarded</small></div>
          <div className="tenant-stat"><small>Captured Leads</small><strong>{leads.length}</strong><small>incl. drop-offs</small></div>
          <div className="tenant-stat"><small>Paid / Demo-Paid</small><strong>{stats.paid}</strong><small>provisioned projects</small></div>
          <div className="tenant-stat"><small>Live Projects</small><strong>{stats.active}</strong><small>active viewers</small></div>
          <div className="tenant-stat"><small>Built-in Showcases</small><strong>{clientProjects.length}</strong><small>legacy, untouched</small></div>
        </div>

        <section className="tenant-card tenant-section">
          <h2>Onboarded Builder Projects</h2>
          {loading ? (
            <p className="tenant-muted">Loading projects from cloud + this device…</p>
          ) : tenants.length === 0 ? (
            <p className="tenant-muted">No builder has onboarded yet. Share the public onboarding link: <Link to="/onboard" style={{ color: '#fbbf24' }}>+/onboard</Link> — drafts and leads appear here instantly, even before payment.</p>
          ) : (
            <div className="tenant-tablewrap">
              <table className="tenant-table">
                <thead><tr><th>Project</th><th>Builder</th><th>Mobile</th><th>Plots</th><th>Payment</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead>
                <tbody>
                  {tenants.map((t) => (
                    <tr key={t.slug}>
                      <td><strong style={{ color: '#fff' }}>{t.name}</strong><div style={{ color: '#94a3b8' }}>{t.slug}</div></td>
                      <td>{t.builderName}</td>
                      <td>{t.mobile ? <a href={`https://wa.me/${t.mobile.replace(/\D/g, '').replace(/^0/, '91')}`} target="_blank" rel="noreferrer" style={{ color: '#86efac' }}><MessageCircle size={12} aria-hidden="true" /> {t.mobile}</a> : '—'}</td>
                      <td>{t.plotCount}</td>
                      <td>
                        <span className={`tenant-badge ${t.payment?.status === 'paid' || t.payment?.status === 'demo-paid' ? 'on' : 'draft'}`}>
                          {t.payment?.status ?? 'draft'}{t.payment?.plan ? ` · ${t.payment.plan}` : ''}
                        </span>
                      </td>
                      <td><span className={`tenant-badge ${t.active ? 'on' : 'off'}`}>{t.active ? 'LIVE' : 'INACTIVE'}</span></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{t.updatedAt ? new Date(t.updatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <Link className="a-btn a-btn-sm" to={`/p/${t.slug}`} title="Open public viewer"><Eye size={13} aria-hidden="true" /> Viewer</Link>{' '}
                        <Link className="a-btn a-btn-sm" to={`/p/${t.slug}/admin`} title="Open Builder Admin (PIN required)">Admin <ArrowUpRight size={13} aria-hidden="true" /></Link>{' '}
                        <button type="button" className="a-btn a-btn-sm" onClick={() => void toggleActive(t.slug, !t.active)}>
                          {t.active ? <><EyeOff size={13} aria-hidden="true" /> Deactivate</> : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="tenant-card tenant-section">
          <h2>Captured Leads</h2>
          <p className="tenant-muted">Saved the moment a builder completes Step 3 — including drop-offs before payment. Tap a mobile to continue on WhatsApp.</p>
          {leads.length === 0 ? (
            <p className="tenant-muted">No leads captured yet.</p>
          ) : (
            <div className="tenant-tablewrap">
              <table className="tenant-table">
                <thead><tr><th>Name</th><th>Mobile</th><th>Project</th><th>City</th><th>Plan</th><th>Payment</th><th>Date</th></tr></thead>
                <tbody>
                  {leads.map((l) => (
                    <tr key={l.id}>
                      <td><strong style={{ color: '#fff' }}>{l.name}</strong>{l.company && <div style={{ color: '#94a3b8' }}>{l.company}</div>}</td>
                      <td>{l.mobile ? <a href={`https://wa.me/${l.mobile.replace(/\D/g, '').replace(/^0/, '91')}`} target="_blank" rel="noreferrer" style={{ color: '#86efac' }}>{l.mobile}</a> : '—'}</td>
                      <td>{l.projectName}{l.slug && <div style={{ color: '#94a3b8' }}>{l.slug}</div>}</td>
                      <td>{l.city}</td>
                      <td>{l.plan ?? '—'}</td>
                      <td><span className={`tenant-badge ${l.paymentStatus === 'paid' || l.paymentStatus === 'demo-paid' ? 'on' : 'draft'}`}>{l.paymentStatus}</span></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{l.createdAt ? new Date(l.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="tenant-card">
          <CompanyBranding />
        </section>

        <section className="tenant-card tenant-section">
          <h2>Built-in Showcase Projects (legacy, intact)</h2>
          <p className="tenant-muted">Published projects appear on the public website. Unpublished ones stay safely in admin/data only — flip Published to bring them back. (Code-level flag: <code>published</code> in <code>clientProjects.ts</code>.)</p>
          <div className="tenant-tablewrap">
            <table className="tenant-table">
              <thead><tr><th>Project</th><th>Location</th><th>Web status</th><th>Viewer</th></tr></thead>
              <tbody>
                {clientProjects.map((p) => (
                  <tr key={p.slug}>
                    <td><strong style={{ color: '#fff' }}>{p.name}</strong><div style={{ color: '#94a3b8' }}>{p.slug}</div></td>
                    <td>{p.location}</td>
                    <td><span className={`tenant-badge ${p.published === false ? 'off' : 'on'}`}>{p.published === false ? 'OFFLINE (hidden from web)' : 'PUBLISHED'}</span></td>
                    <td>{p.published === false ? <span className="tenant-muted">—</span> : <Link className="a-btn a-btn-sm" to={`/viewer/${p.slug}`}><Eye size={13} aria-hidden="true" /> Open viewer</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="tenant-muted">These flagship projects keep their existing routes and data untouched. New builders get `/p/&lt;slug&gt;` links via onboarding.</p>
        </section>
      </main>
    </div>
  );
}
