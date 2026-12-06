import { FormEvent, useMemo, useState } from 'react';
import { MessageCircle, Search, Send, Sparkles, Trash2, UserRound } from 'lucide-react';
import {
  deleteDispatch,
  dispatchStats,
  loadDispatches,
  loadLeads,
  logDispatch,
  whatsappLink,
} from '../workspace';
import type { Dispatch, Lead } from '../workspace';
import { notify, relativeTime } from '../ui';

type Compose = {
  leadId: string;
  clientName: string;
  phone: string;
  projectName: string;
  message: string;
};

const buildTemplates = (lead: Lead | undefined) => {
  const firstName = lead?.name.split(' ')[0] ?? 'there';
  const project = lead?.projectName ?? 'our project';
  return [
    {
      label: 'Availability + price',
      text: `Hi ${firstName}, sharing the latest availability and pricing for ${project}. Would you like me to send the layout and payment plan?`,
    },
    {
      label: 'Site visit invite',
      text: `Hi ${firstName}, would you like to visit ${project} this weekend? I can arrange a guided site walk and show you the available plots.`,
    },
    {
      label: 'Follow-up',
      text: `Hi ${firstName}, just following up on your enquiry about ${project}. Let me know if you'd like updated inventory, pricing, or a site visit.`,
    },
  ];
};

export default function WhatsAppPage() {
  const leads = useMemo(() => loadLeads(), []);
  const [dispatches, setDispatches] = useState<Dispatch[]>(loadDispatches);
  const [query, setQuery] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState(leads[0]?.id ?? '');
  const [compose, setCompose] = useState<Compose>(() => {
    const lead = leads[0];
    const templates = buildTemplates(lead);
    return {
      leadId: lead?.id ?? '',
      clientName: lead?.name ?? '',
      phone: lead?.phone ?? '',
      projectName: lead?.projectName ?? '',
      message: templates[0].text,
    };
  });

  const selectedLead = leads.find((lead) => lead.id === selectedLeadId);
  const templates = buildTemplates(selectedLead);
  const stats = dispatchStats(dispatches);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return dispatches;
    return dispatches.filter((dispatch) =>
      [dispatch.clientName, dispatch.phone, dispatch.projectName, dispatch.message]
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
  }, [dispatches, query]);

  const chooseLead = (leadId: string) => {
    const lead = leads.find((item) => item.id === leadId);
    setSelectedLeadId(leadId);
    setCompose({
      leadId,
      clientName: lead?.name ?? '',
      phone: lead?.phone ?? '',
      projectName: lead?.projectName ?? '',
      message: buildTemplates(lead)[0].text,
    });
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!compose.clientName.trim() || !compose.phone.trim() || !compose.message.trim()) {
      notify('Add a recipient and message before sending.', 'error');
      return;
    }
    window.open(whatsappLink(compose.phone, compose.message), '_blank', 'noopener');
    const dispatch = logDispatch({
      leadId: compose.leadId || undefined,
      clientName: compose.clientName.trim(),
      phone: compose.phone.trim(),
      projectName: compose.projectName.trim() || 'General enquiry',
      message: compose.message.trim(),
    });
    setDispatches((previous) => [dispatch, ...previous]);
    notify(`WhatsApp opened for ${dispatch.clientName}. Dispatch logged.`);
  };

  const onResend = (dispatch: Dispatch) => {
    window.open(whatsappLink(dispatch.phone, dispatch.message), '_blank', 'noopener');
    const next = logDispatch({
      leadId: dispatch.leadId,
      clientName: dispatch.clientName,
      phone: dispatch.phone,
      projectName: dispatch.projectName,
      message: dispatch.message,
    });
    setDispatches((previous) => [next, ...previous]);
    notify(`Follow-up opened for ${dispatch.clientName}.`);
  };

  const onDelete = (dispatch: Dispatch) => {
    if (!window.confirm(`Remove the dispatch log for ${dispatch.clientName}?`)) return;
    deleteDispatch(dispatch.id);
    setDispatches((previous) => previous.filter((item) => item.id !== dispatch.id));
    notify('Dispatch log removed.');
  };

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left">
          <div>
            <h1 className="a-page-title">WhatsApp Dispatches</h1>
            <p className="a-page-subtitle">Send project updates and keep a record of every buyer conversation.</p>
          </div>
        </div>
        <div className="a-topbar-right">
          <div className="a-search">
            <Search size={16} />
            <input placeholder="Search dispatch history..." value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
        </div>
      </header>

      <div className="a-content">
        <section className="a-stats">
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Total dispatches</span>
              <div className="a-stat-icon green"><MessageCircle size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.total}</div>
            <div className="a-stat-meta">Logged buyer messages</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Sent today</span>
              <div className="a-stat-icon lime"><Send size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.sentToday}</div>
            <div className="a-stat-meta">Follow-ups opened today</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Unique recipients</span>
              <div className="a-stat-icon blue"><UserRound size={18} /></div>
            </div>
            <div className="a-stat-value">{stats.uniqueRecipients}</div>
            <div className="a-stat-meta">Buyers contacted</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Pipeline leads</span>
              <div className="a-stat-icon amber"><Sparkles size={18} /></div>
            </div>
            <div className="a-stat-value">{leads.length}</div>
            <div className="a-stat-meta">Ready for follow-up</div>
          </div>
        </section>

        <div className="a-split">
          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Dispatch history</h2>
                <p className="a-panel-sub">Every message opened from the workspace is logged here.</p>
              </div>
            </div>
            <div className="a-table-wrap">
              <table className="a-table">
                <thead>
                  <tr>
                    <th>Buyer</th>
                    <th>Project</th>
                    <th>Message</th>
                    <th>Sent</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((dispatch) => (
                    <tr key={dispatch.id}>
                      <td>
                        <div className="a-plot-name">{dispatch.clientName}</div>
                        <div className="a-row-sub">{dispatch.phone}</div>
                      </td>
                      <td className="a-muted">{dispatch.projectName}</td>
                      <td>
                        <div className="a-clamp">{dispatch.message}</div>
                      </td>
                      <td className="a-muted">{relativeTime(dispatch.createdAt)}</td>
                      <td>
                        <div className="a-row-actions">
                          <button className="a-icon-link" onClick={() => onResend(dispatch)} title="Resend on WhatsApp">
                            <Send size={15} />
                          </button>
                          <button className="a-icon-link danger" onClick={() => onDelete(dispatch)} title="Delete log">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={5}>
                        <div className="a-empty">No dispatches match your search.</div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Compose message</h2>
                <p className="a-panel-sub">Pick a lead, choose a template, then open WhatsApp.</p>
              </div>
            </div>
            <div className="a-panel-body">
              <form onSubmit={onSubmit}>
                <div className="a-field" style={{ marginTop: 0 }}>
                  <label htmlFor="dispatch-lead">Lead</label>
                  <select
                    id="dispatch-lead"
                    className="a-control"
                    value={compose.leadId}
                    onChange={(event) => chooseLead(event.target.value)}
                  >
                    <option value="">Custom recipient</option>
                    {leads.map((lead) => (
                      <option value={lead.id} key={lead.id}>{lead.name} · {lead.projectName}</option>
                    ))}
                  </select>
                </div>

                <div className="a-form-grid a-form-grid-2">
                  <div className="a-field">
                    <label htmlFor="dispatch-name">Recipient</label>
                    <input
                      id="dispatch-name"
                      className="a-control"
                      value={compose.clientName}
                      onChange={(event) => setCompose((previous) => ({ ...previous, clientName: event.target.value }))}
                      placeholder="Buyer name"
                    />
                  </div>
                  <div className="a-field">
                    <label htmlFor="dispatch-phone">Phone</label>
                    <input
                      id="dispatch-phone"
                      className="a-control"
                      value={compose.phone}
                      onChange={(event) => setCompose((previous) => ({ ...previous, phone: event.target.value }))}
                      placeholder="+91 98250 11234"
                    />
                  </div>
                </div>

                <div className="a-field">
                  <label htmlFor="dispatch-project">Project context</label>
                  <input
                    id="dispatch-project"
                    className="a-control"
                    value={compose.projectName}
                    onChange={(event) => setCompose((previous) => ({ ...previous, projectName: event.target.value }))}
                    placeholder="Riva Residency"
                  />
                </div>

                <div className="a-field">
                  <label>Quick templates</label>
                  <div className="a-template-row">
                    {templates.map((template) => (
                      <button
                        type="button"
                        className="a-template-chip"
                        key={template.label}
                        onClick={() => setCompose((previous) => ({ ...previous, message: template.text }))}
                      >
                        {template.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="a-field">
                  <label htmlFor="dispatch-message">Message</label>
                  <textarea
                    id="dispatch-message"
                    className="a-control a-textarea"
                    rows={5}
                    value={compose.message}
                    onChange={(event) => setCompose((previous) => ({ ...previous, message: event.target.value }))}
                  />
                </div>

                <div className="a-form-actions">
                  <button type="submit" className="a-btn a-btn-primary"><Send size={15} /> Open WhatsApp</button>
                </div>
                <div className="a-callout" style={{ marginTop: 14 }}>
                  Messages open in WhatsApp Web or the WhatsApp app. Keep the conversation inside WhatsApp and log the
                  follow-up here for the team.
                </div>
              </form>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
