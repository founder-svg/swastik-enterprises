import { ArrowRight, Check, Copy, MapPin, MessageCircle, Search, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { clientPortalUrl, clientWhatsappInviteUrl, getPlatformState } from '../../services/platformStore';
import { getProjects } from '../store';

export default function ProjectsPage() {
  const projects = getProjects();
  const [q, setQ] = useState('');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const companies = getPlatformState().companies;

  const copyPortal = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(clientPortalUrl(slug));
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      window.open(clientPortalUrl(slug), '_blank');
    }
  };

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return projects;
    return projects.filter((p) =>
      [p.name, p.location, p.category, p.slug].some((v) => v.toLowerCase().includes(term)),
    );
  }, [projects, q]);

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left">
          <h1 className="a-page-title">Projects</h1>
        </div>
        <div className="a-topbar-right">
          <div className="a-search">
            <Search size={16} />
            <input placeholder="Search projects..." value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <a className="a-btn a-btn-primary" href="https://wa.me/919662906600?text=Hi%2C%20I%20want%20to%20add%20a%20new%20project%20on%20Swastik%20Enterprises." target="_blank" rel="noreferrer">
            <Plus size={15} /> New project
          </a>
        </div>
      </header>

      <div className="a-content">
        <section className="a-panel">
          <div className="a-panel-head">
            <div>
              <h2 className="a-panel-title">All Projects</h2>
              <p className="a-panel-sub">{filtered.length} project{filtered.length === 1 ? '' : 's'} in your workspace.</p>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="a-empty">No projects match “{q}”.</div>
          ) : (
            <div className="a-project-grid">
              {filtered.map((p) => {
                const available = p.plots.filter((pl) => pl.status === 'available').length;
                const sold = p.plots.filter((pl) => pl.status === 'sold').length;
                return (
                  <article className="a-project-card" key={p.slug}>
                    <div className="a-project-thumb">
                      <div className="a-project-thumb-map" aria-hidden="true" />
                      <div className="a-project-badge"><span className="dot" /> Live map</div>
                      <div className="a-project-thumb-title">
                        <span>{p.category}</span>
                        <strong>{p.name.split(' ').slice(0, 2).join(' ')}</strong>
                      </div>
                    </div>
                    <div className="a-project-body">
                      <div>
                        <h3 className="a-project-name">{p.name}</h3>
                        <div className="a-project-loc"><MapPin size={13} /><span>{p.location}</span></div>
                      </div>
                      <div className="a-project-meta">
                        <span className="a-meta-pill">{p.plotCount} plots</span>
                        <span className="a-meta-pill">{available} available</span>
                        {sold > 0 && <span className="a-meta-pill">{sold} sold</span>}
                      </div>
                      <div className="a-project-foot" style={{ flexWrap: 'wrap', gap: 8 }}>
                        <div className="a-project-stats">
                          <span><b>{p.plotCount}</b>total</span>
                          <span><b>{available}</b>open</span>
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="a-btn a-btn-ghost"
                            style={{ padding: '6px 9px', fontSize: 11.5 }}
                            onClick={() => copyPortal(p.slug)}
                            title="Copy Client Portal Link"
                          >
                            {copiedSlug === p.slug ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy Portal Link</>}
                          </button>
                          <a
                            className="a-btn a-btn-ghost"
                            style={{ padding: '6px 9px', fontSize: 11.5 }}
                            href={clientWhatsappInviteUrl(
                              companies.find((c) => c.companySlug === p.slug) ?? {
                                companyName: p.name,
                                companySlug: p.slug,
                                phone: '919825799754',
                                email: 'care@swastiklands.online',
                              },
                            )}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <MessageCircle size={12} /> WhatsApp
                          </a>
                          <Link className="a-arrow-link" to={`/admin/projects/${p.slug}`}>
                            Manage <ArrowRight size={14} />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
