import { FormEvent, useMemo, useState } from 'react';
import {
  Check,
  Clock3,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { getProjects } from '../store';
import {
  addLead,
  deleteLead,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_ORDER,
  LEAD_STATUS_TONE,
  LEAD_TYPE_OPTIONS,
  leadStats,
  loadLeads,
  logDispatch,
  projectDisplayName,
  updateLeadStatus,
  whatsappLink,
} from '../workspace';
import type { Lead, LeadStatus } from '../workspace';
import { notify, relativeTime } from '../ui';

const emptyForm = {
  name: '',
  phone: '',
  email: '',
  projectSlug: '',
  plot: '',
  type: LEAD_TYPE_OPTIONS[0],
  note: '',
};

const greeting = (lead: Lead) =>
  `Hi ${lead.name.split(' ')[0]}, thank you for your interest in ${lead.projectName}. I'm from Swastik Enterprises — happy to share availability, pricing, and layout details. When would be a good time for a site visit?`;

export default function LeadsPage() {
  const projects = useMemo(() => getProjects(), []);
  const [leads, setLeads] = useState<Lead[]>(loadLeads);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | LeadStatus>('all');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...emptyForm, projectSlug: projects[0]?.slug ?? '' });

  const stats = useMemo(() => leadStats(leads), [leads]);

  const counts = useMemo(() => {
    const next: Record<string, number> = { all: leads.length };
    for (const status of LEAD_STATUS_ORDER) next[status] = leads.filter((lead) => lead.status === status).length;
    return next;
  }, [leads]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return leads.filter((lead) => {
      if (filter !== 'all' && lead.status !== filter) return false;
      if (
        term &&
        ![lead.name, lead.phone, lead.email, lead.projectName, lead.plot, lead.type, lead.note]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [leads, filter, query]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      notify('Add the buyer name and phone number.', 'error');
      return;
    }
    const lead = addLead({
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim() || undefined,
      projectSlug: form.projectSlug,
      projectName: projectDisplayName(form.projectSlug),
      plot: form.plot.trim() || undefined,
      type: form.type,
      status: 'new',
      note: form.note.trim() || undefined,
    });
    setLeads((previous) => [lead, ...previous]);
    setFilter('all');
    setForm({ ...emptyForm, projectSlug: form.projectSlug });
    setShowForm(false);
    notify(`Enquiry captured for ${lead.name}.`);
  };

  const onStatusChange = (lead: Lead, status: LeadStatus) => {
    updateLeadStatus(lead.id, status);
    setLeads((previous) =>
      previous.map((item) => (item.id === lead.id ? { ...item, status, updatedAt: new Date().toISOString() } : item)),
    );
    notify(`${lead.name} moved to ${LEAD_STATUS_LABELS[status]}.`);
  };

  const onWhatsApp = (lead: Lead) => {
    const message = greeting(lead);
    window.open(whatsappLink(lead.phone, message), '_blank', 'noopener');
    logDispatch({
      leadId: lead.id,
      clientName: lead.name,
      phone: lead.phone,
      projectName: lead.projectName,
      message,
    });
    if (lead.status === 'new') {
      updateLeadStatus(lead.id, 'contacted');
      setLeads((previous) =>
        previous.map((item) => (item.id === lead.id ? { ...item, status: 'contacted' } : item)),
      );
    }
    notify(`WhatsApp opened for ${lead.name}. Dispatch logged.`);
  };

  const onDelete = (lead: Lead) => {
    if (!window.confirm(`Remove ${lead.name} from the enquiry pipeline?`)) return;
    deleteLead(lead.id);
    setLeads((previous) => previous.filter((item) => item.id !== lead.id));
    notify(`${lead.name} removed from the pipeline.`);
  };

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left">
          <div>
            <h1 className="a-page-title">Leads &amp; Enquiries</h1>
            <p className="a-page-subtitle">Capture walk-ins, website enquiries, and WhatsApp conversations in one pipeline.</p>
          </div>
        </div>
        <div className="a-topbar-right">
          <div className="a-search">
            <Search size={16} />
            <input placeholder="Search name, phone, project..." value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          <button className="a-btn a-btn-primary" onClick={() => setShowForm((open) => !open)}>
            <Plus size={15} /> {showForm ? 'Close form' : 'Add lead'}
          </button>
        </div>
      </header>

      <div className="a-content">
        <section className="a-stats">
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Total enquiries</span>
              <div className="a-stat-icon blue"><Users size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.total}</div>
            <div className="a-stat-meta">Lifetime buyer conversations</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Open pipeline</span>
              <div className="a-stat-icon amber"><Clock3 size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.open}</div>
            <div className="a-stat-meta">Awaiting follow-up</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Site visits</span>
              <div className="a-stat-icon lime"><MapPin size={18} /></div>
            </div>
            <div className="a-stat-value">{counts.visit ?? 0}</div>
            <div className="a-stat-meta">Scheduled or completed</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Booked</span>
              <div className="a-stat-icon green"><TrendingUp size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.won}</div>
            <div className="a-stat-meta">{stats.lost} lost enquiries</div>
          </div>
        </section>

        {showForm && (
          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Capture a new enquiry</h2>
                <p className="a-panel-sub">Log the conversation now so the follow-up does not slip.</p>
              </div>
            </div>
            <div className="a-panel-body">
              <form onSubmit={onSubmit}>
                <div className="a-form-grid a-form-grid-4">
                  <div className="a-field" style={{ marginTop: 0 }}>
                    <label htmlFor="lead-name">Buyer name *</label>
                    <input
                      id="lead-name"
                      className="a-control"
                      value={form.name}
                      onChange={(event) => setForm((previous) => ({ ...previous, name: event.target.value }))}
                      placeholder="e.g. Rahul Mehta"
                    />
                  </div>
                  <div className="a-field" style={{ marginTop: 0 }}>
                    <label htmlFor="lead-phone">Phone *</label>
                    <input
                      id="lead-phone"
                      className="a-control"
                      value={form.phone}
                      onChange={(event) => setForm((previous) => ({ ...previous, phone: event.target.value }))}
                      placeholder="+91 98250 11234"
                    />
                  </div>
                  <div className="a-field" style={{ marginTop: 0 }}>
                    <label htmlFor="lead-project">Project</label>
                    <select
                      id="lead-project"
                      className="a-control"
                      value={form.projectSlug}
                      onChange={(event) => setForm((previous) => ({ ...previous, projectSlug: event.target.value }))}
                    >
                      {projects.map((project) => (
                        <option value={project.slug} key={project.slug}>{project.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="a-field" style={{ marginTop: 0 }}>
                    <label htmlFor="lead-type">Source</label>
                    <select
                      id="lead-type"
                      className="a-control"
                      value={form.type}
                      onChange={(event) => setForm((previous) => ({ ...previous, type: event.target.value }))}
                    >
                      {LEAD_TYPE_OPTIONS.map((type) => (
                        <option value={type} key={type}>{type}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="a-form-grid a-form-grid-2">
                  <div className="a-field">
                    <label htmlFor="lead-plot">Plot of interest</label>
                    <input
                      id="lead-plot"
                      className="a-control"
                      value={form.plot}
                      onChange={(event) => setForm((previous) => ({ ...previous, plot: event.target.value }))}
                      placeholder="e.g. RI-012"
                    />
                  </div>
                  <div className="a-field">
                    <label htmlFor="lead-email">Email</label>
                    <input
                      id="lead-email"
                      className="a-control"
                      value={form.email}
                      onChange={(event) => setForm((previous) => ({ ...previous, email: event.target.value }))}
                      placeholder="buyer@email.com"
                    />
                  </div>
                </div>
                <div className="a-field">
                  <label htmlFor="lead-note">Notes</label>
                  <textarea
                    id="lead-note"
                    className="a-control a-textarea"
                    value={form.note}
                    onChange={(event) => setForm((previous) => ({ ...previous, note: event.target.value }))}
                    placeholder="Budget, preferred plot size, visit date, or anything the sales team should know."
                    rows={3}
                  />
                </div>
                <div className="a-form-actions">
                  <button type="submit" className="a-btn a-btn-primary"><Check size={15} /> Save enquiry</button>
                  <button type="button" className="a-btn" onClick={() => setShowForm(false)}>Cancel</button>
                </div>
              </form>
            </div>
          </section>
        )}

        <section className="a-panel">
          <div className="a-panel-head">
            <div>
              <h2 className="a-panel-title">Enquiry pipeline</h2>
              <p className="a-panel-sub">
                Showing {filtered.length} of {leads.length} enquiries. Move a buyer along the pipeline as the conversation progresses.
              </p>
            </div>
          </div>

          <div className="a-toolbar a-panel-toolbar">
            <div className="a-filters">
              {(['all', ...LEAD_STATUS_ORDER] as const).map((status) => (
                <button
                  key={status}
                  className={`a-filter-tab${filter === status ? ' active' : ''}`}
                  onClick={() => setFilter(status)}
                >
                  {status === 'all' ? 'All' : LEAD_STATUS_LABELS[status]}
                  <span className="count">{counts[status] ?? 0}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>Buyer</th>
                  <th>Phone</th>
                  <th>Project</th>
                  <th>Plot</th>
                  <th>Source</th>
                  <th>Status</th>
                  <th>Last activity</th>
                  <th>Update</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <div className="a-plot-name">{lead.name}</div>
                      {lead.note && <div className="a-row-sub">{lead.note}</div>}
                    </td>
                    <td className="a-muted">{lead.phone}</td>
                    <td>
                      {lead.projectName}
                      <div className="a-row-sub">{lead.projectSlug}</div>
                    </td>
                    <td className="a-muted">{lead.plot ?? '—'}</td>
                    <td className="a-muted">{lead.type}</td>
                    <td>
                      <span className={`a-status ${LEAD_STATUS_TONE[lead.status]}`}>
                        <span className="dot" />{LEAD_STATUS_LABELS[lead.status]}
                      </span>
                    </td>
                    <td className="a-muted">{relativeTime(lead.updatedAt)}</td>
                    <td>
                      <select
                        className="a-select"
                        value={lead.status}
                        onChange={(event) => onStatusChange(lead, event.target.value as LeadStatus)}
                        aria-label={`Update status for ${lead.name}`}
                      >
                        {LEAD_STATUS_ORDER.map((status) => (
                          <option value={status} key={status}>{LEAD_STATUS_LABELS[status]}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="a-row-actions">
                        <button className="a-icon-link" onClick={() => onWhatsApp(lead)} title="Send WhatsApp">
                          <MessageCircle size={15} />
                        </button>
                        <a className="a-icon-link" href={`tel:${lead.phone.replace(/\s/g, '')}`} title="Call buyer">
                          <Phone size={15} />
                        </a>
                        <button className="a-icon-link danger" onClick={() => onDelete(lead)} title="Remove lead">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={9}>
                      <div className="a-empty">No enquiries match the current filters.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
