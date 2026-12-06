import { useMemo } from 'react';
import {
  ArrowRight,
  Bell,
  Building2,
  CheckCircle2,
  Clock3,
  Layers3,
  MapPinned,
  MessageCircle,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getProjects, getStats, formatStatus, statusColor } from '../store';
import type { PlotStatus } from '../store';
import {
  dispatchStats,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_ORDER,
  leadStats,
  loadActivity,
  loadDispatches,
  loadLeads,
  loadMedia,
} from '../workspace';
import { relativeTime } from '../ui';

const statusOrder: PlotStatus[] = ['available', 'hold', 'reserved', 'sold'];

const kindTone: Record<string, string> = {
  project: 'blue',
  plot: 'green',
  lead: 'amber',
  media: 'lime',
  dispatch: 'green',
  system: 'blue',
};

export default function DashboardPage() {
  const stats = getStats();
  const projects = getProjects();
  const leads = useMemo(() => loadLeads(), []);
  const dispatches = useMemo(() => loadDispatches(), []);
  const media = useMemo(() => loadMedia(), []);
  const activity = useMemo(() => loadActivity().slice(0, 7), []);
  const pipeline = useMemo(() => leadStats(leads), [leads]);
  const waStats = useMemo(() => dispatchStats(dispatches), [dispatches]);

  const total = stats.totalPlots || 1;
  const navigate = useNavigate();

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left">
          <div>
            <h1 className="a-page-title">Dashboard</h1>
            <p className="a-page-subtitle">Inventory, enquiries, and buyer communication at a glance.</p>
          </div>
        </div>
        <div className="a-topbar-right">
          <div className="a-search">
            <Search size={16} />
            <input
              placeholder="Search projects..."
              onKeyDown={(event) => { if (event.key === 'Enter') navigate('/admin/projects'); }}
            />
          </div>
          <Link className="a-icon-btn" to="/admin/leads" aria-label="Open leads" title="Open leads">
            <Bell size={17} />
          </Link>
        </div>
      </header>

      <div className="a-content">
        <section className="a-stats">
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Total projects</span>
              <div className="a-stat-icon lime"><Building2 size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.totalProjects}</div>
            <div className="a-stat-meta"><span className="up">Live</span> maps in your workspace</div>
          </div>

          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Total plots</span>
              <div className="a-stat-icon blue"><MapPinned size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.totalPlots}</div>
            <div className="a-stat-meta">{stats.available} open · {stats.sold} sold</div>
          </div>

          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Open enquiries</span>
              <div className="a-stat-icon amber"><Clock3 size={18} /></div>
            </div>
            <div className="a-stat-value">{pipeline.open}</div>
            <div className="a-stat-meta">{pipeline.total} total · {pipeline.won} booked</div>
          </div>

          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">WhatsApp today</span>
              <div className="a-stat-icon green"><MessageCircle size={18} /></div>
            </div>
            <div className="a-stat-value">{waStats.sentToday}</div>
            <div className="a-stat-meta">{waStats.total} dispatches logged</div>
          </div>
        </section>

        <div className="a-split">
          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Your projects</h2>
                <p className="a-panel-sub">Manage plot inventory and share project links with buyers.</p>
              </div>
              <Link className="a-btn a-btn-sm" to="/admin/projects">View all <ArrowRight size={14} /></Link>
            </div>
            <div className="a-table-wrap">
              <table className="a-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Location</th>
                    <th>Plots</th>
                    <th>Available</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((project) => {
                    const available = project.plots.filter((plot) => plot.status === 'available').length;
                    return (
                      <tr key={project.slug}>
                        <td><span className="a-plot-name">{project.name}</span></td>
                        <td className="a-muted">{project.location}</td>
                        <td>{project.plotCount}</td>
                        <td>{available}</td>
                        <td><span className="a-status available"><span className="dot" />Live</span></td>
                        <td>
                          <Link className="a-arrow-link" to={`/admin/projects/${project.slug}`}>
                            Manage <ArrowRight size={14} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Inventory overview</h2>
                <p className="a-panel-sub">Plot status across all projects.</p>
              </div>
            </div>
            <div className="a-panel-body">
              <div className="a-summary-list">
                {statusOrder.map((status) => {
                  const count = stats[status];
                  return (
                    <div className="a-summary-row" key={status}>
                      <span className="a-summary-label">
                        <span className="swatch" style={{ background: statusColor(status) }} />
                        {formatStatus(status)}
                      </span>
                      <span className="a-summary-value">{count}</span>
                    </div>
                  );
                })}
              </div>
              <div className="a-summary-bar" aria-hidden="true">
                {statusOrder.map((status) => {
                  const count = stats[status];
                  return count > 0 ? <span key={status} style={{ width: `${(count / total) * 100}%`, background: statusColor(status) }} /> : null;
                })}
              </div>
              <Link className="a-btn a-btn-sm" to="/admin/projects" style={{ marginTop: 18, width: '100%', justifyContent: 'center' }}>
                <Layers3 size={14} /> Manage project inventory
              </Link>
            </div>
          </section>
        </div>

        <div className="a-split a-split-even">
          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Lead pipeline</h2>
                <p className="a-panel-sub">Where every enquiry currently sits.</p>
              </div>
              <Link className="a-btn a-btn-sm" to="/admin/leads">Open leads <ArrowRight size={14} /></Link>
            </div>
            <div className="a-panel-body">
              <div className="a-summary-list">
                {LEAD_STATUS_ORDER.map((status) => {
                  const count = pipeline.byStatus[status];
                  return (
                    <div className="a-summary-row" key={status}>
                      <span className="a-summary-label">{LEAD_STATUS_LABELS[status]}</span>
                      <span className="a-summary-value">{count}</span>
                    </div>
                  );
                })}
              </div>
              <div className="a-quick-actions">
                <Link className="a-quick-action" to="/admin/leads"><Clock3 size={15} /> Capture enquiry</Link>
                <Link className="a-quick-action" to="/admin/whatsapp"><MessageCircle size={15} /> Send WhatsApp</Link>
                <Link className="a-quick-action" to="/admin/media"><Sparkles size={15} /> Add media <span>{media.length}</span></Link>
              </div>
            </div>
          </section>

          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Recent activity</h2>
                <p className="a-panel-sub">Changes made across the workspace.</p>
              </div>
              <CheckCircle2 size={18} style={{ color: '#7dd97a' }} />
            </div>
            <div className="a-panel-body">
              {activity.length === 0 ? (
                <div className="a-empty">No activity recorded yet.</div>
              ) : (
                <div className="a-activity-list">
                  {activity.map((event) => (
                    <div className="a-activity-item" key={event.id}>
                      <span className={`a-activity-dot ${kindTone[event.kind] ?? 'blue'}`} />
                      <div className="a-activity-copy">
                        <p>{event.message}</p>
                        <span>{relativeTime(event.at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <Link className="a-arrow-link" to="/admin/settings" style={{ marginTop: 16 }}>
                Workspace data &amp; exports <TrendingUp size={14} />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
