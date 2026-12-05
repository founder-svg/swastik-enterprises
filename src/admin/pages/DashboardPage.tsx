import { ArrowRight, Building2, MapPinned, BadgeCheck, Clock3, Search, Bell } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getProjects, getStats, formatStatus, statusColor } from '../store';
import type { PlotStatus } from '../store';

const statusOrder: PlotStatus[] = ['available', 'hold', 'reserved', 'sold'];

export default function DashboardPage() {
  const stats = getStats();
  const projects = getProjects();
  const total = stats.totalPlots || 1;
  const navigate = useNavigate();

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left">
          <h1 className="a-page-title">Dashboard</h1>
        </div>
        <div className="a-topbar-right">
          <div className="a-search">
            <Search size={16} />
            <input
              placeholder="Search projects..."
              onKeyDown={(e) => { if (e.key === 'Enter') navigate('/admin/projects'); }}
            />
          </div>
          <button className="a-icon-btn" aria-label="Notifications" title="Notifications">
            <Bell size={17} />
          </button>
        </div>
      </header>

      <div className="a-content">
        <section className="a-stats">
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Total Projects</span>
              <div className="a-stat-icon lime"><Building2 size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.totalProjects}</div>
            <div className="a-stat-meta"><span className="up">Active</span> projects in your workspace</div>
          </div>

          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Total Plots</span>
              <div className="a-stat-icon blue"><MapPinned size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.totalPlots}</div>
            <div className="a-stat-meta">Across all projects</div>
          </div>

          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Available Plots</span>
              <div className="a-stat-icon green"><BadgeCheck size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.available}</div>
            <div className="a-stat-meta"><span className="up">{Math.round((stats.available / total) * 100)}%</span> of total inventory</div>
          </div>

          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">On Hold / Reserved</span>
              <div className="a-stat-icon amber"><Clock3 size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.hold + stats.reserved}</div>
            <div className="a-stat-meta">{stats.sold} sold plots</div>
          </div>
        </section>

        <div className="a-split">
          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Your Projects</h2>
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
                  {projects.map((p) => {
                    const available = p.plots.filter((pl) => pl.status === 'available').length;
                    return (
                      <tr key={p.slug}>
                        <td><span className="a-plot-name">{p.name}</span></td>
                        <td className="a-muted">{p.location}</td>
                        <td>{p.plotCount}</td>
                        <td>{available}</td>
                        <td><span className="a-status available"><span className="dot" />Live</span></td>
                        <td>
                          <Link className="a-arrow-link" to={`/admin/projects/${p.slug}`}>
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
                <h2 className="a-panel-title">Inventory Overview</h2>
                <p className="a-panel-sub">Plot status across all projects.</p>
              </div>
            </div>
            <div className="a-panel-body">
              <div className="a-summary-list">
                {statusOrder.map((s) => {
                  const count = stats[s];
                  return (
                    <div className="a-summary-row" key={s}>
                      <span className="a-summary-label">
                        <span className="swatch" style={{ background: statusColor(s) }} />
                        {formatStatus(s)}
                      </span>
                      <span className="a-summary-value">{count}</span>
                    </div>
                  );
                })}
              </div>
              <div className="a-summary-bar" aria-hidden="true">
                {statusOrder.map((s) => {
                  const count = stats[s];
                  return count > 0 ? <span key={s} style={{ width: `${(count / total) * 100}%`, background: statusColor(s) }} /> : null;
                })}
              </div>
              <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #1c382c' }}>
                <p style={{ margin: 0, fontSize: 12, color: '#9aafa2', lineHeight: 1.7 }}>
                  Tip: open a project to update plot statuses. Changes are saved locally and reflected in your admin view.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
