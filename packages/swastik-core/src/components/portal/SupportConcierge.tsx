import { FormEvent, useState } from 'react';
import { CalendarPlus, Headphones, MessageSquarePlus, PhoneCall, Video, X } from 'lucide-react';
import {
  bookCustomerSiteVisit,
  createCustomerTicket,
  OwnedPlot,
  SiteVisitRequest,
  SupportTicket,
} from '../../services/customerPortalApi';

type Props = {
  plots: OwnedPlot[];
  siteVisits: SiteVisitRequest[];
  tickets: SupportTicket[];
  onVisitBooked: (visit: SiteVisitRequest) => void;
  onTicketCreated: (ticket: SupportTicket) => void;
};

export default function SupportConcierge({
  plots,
  siteVisits,
  tickets,
  onVisitBooked,
  onTicketCreated,
}: Props) {
  const [showVisitModal, setShowVisitModal] = useState(false);
  const [visitPlotKey, setVisitPlotKey] = useState(plots[0] ? `${plots[0].projectSlug}::${plots[0].plotId}` : '');
  const [visitType, setVisitType] = useState<SiteVisitRequest['visitType']>('On-Site Visit');
  const [visitDate, setVisitDate] = useState(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  const [visitSlot, setVisitSlot] = useState('10:30 AM – 12:00 PM');
  const [visitNotes, setVisitNotes] = useState('');

  const [ticketPlotKey, setTicketPlotKey] = useState(plots[0] ? `${plots[0].projectSlug}::${plots[0].plotId}` : '');
  const [ticketCategory, setTicketCategory] = useState<SupportTicket['category']>('Boundary Demarcation');
  const [ticketPriority, setTicketPriority] = useState<SupportTicket['priority']>('Normal');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  const handleBookVisit = async (e: FormEvent) => {
    e.preventDefault();
    const [projectSlug, plotId] = visitPlotKey.split('::');
    if (!projectSlug || !plotId) return;
    const visit = await bookCustomerSiteVisit({
      projectSlug,
      plotId,
      visitType,
      preferredDate: visitDate,
      timeSlot: visitSlot,
      notes: visitNotes,
    });
    onVisitBooked(visit);
    setShowVisitModal(false);
    setVisitNotes('');
  };

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    const [projectSlug, plotId] = ticketPlotKey.split('::');
    if (!projectSlug || !plotId) return;
    setSubmittingTicket(true);
    const ticket = await createCustomerTicket({
      subject: ticketSubject,
      category: ticketCategory,
      projectSlug,
      plotId,
      priority: ticketPriority,
      description: ticketDesc,
    });
    setSubmittingTicket(false);
    onTicketCreated(ticket);
    setTicketSubject('');
    setTicketDesc('');
  };

  return (
    <section className="portal-section">
      <div className="portal-two-col">
        {/* Site Visits & Relationship Manager */}
        <div className="portal-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <span className="portal-kicker">Concierge & Walkthroughs</span>
              <h2 style={{ margin: '4px 0 0', fontSize: 19 }}>Site Visits</h2>
            </div>
            <button type="button" className="portal-btn is-gold" onClick={() => setShowVisitModal(true)}>
              <CalendarPlus size={14} /> Book Site Visit
            </button>
          </div>

          <div style={{ display: 'grid', gap: 12, marginTop: 16 }}>
            {siteVisits.map((visit) => (
              <div key={visit.id} style={{ padding: 14, borderRadius: 12, border: '1px solid rgba(167,216,139,0.18)', background: 'rgba(15,23,42,0.55)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 14 }}>
                    {visit.visitType === 'Video Walkthrough' ? <Video size={14} style={{ display: 'inline', marginRight: 5 }} /> : null}
                    {visit.projectName} · {visit.plotId}
                  </strong>
                  <span className={`portal-pill ${visit.status === 'Confirmed' ? '' : 'is-gold'}`} style={{ padding: '2px 8px', fontSize: 11 }}>
                    {visit.status}
                  </span>
                </div>
                <p style={{ margin: '6px 0 4px', fontSize: 13, color: '#e2e8f0' }}>
                  {visit.preferredDate} · {visit.timeSlot}
                </p>
                {visit.notes && <p style={{ margin: '0 0 6px', fontSize: 12, color: '#94a3b8' }}>{visit.notes}</p>}
                <div style={{ fontSize: 12, color: '#6ee7b7', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <PhoneCall size={12} /> RM: {visit.managerName} ({visit.managerPhone})
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Support Tickets */}
        <div className="portal-card">
          <span className="portal-kicker"><Headphones size={12} /> Service Desk</span>
          <h2 style={{ margin: '4px 0 14px', fontSize: 19 }}>Raise a Support Ticket</h2>

          <form className="portal-form" onSubmit={handleCreateTicket} style={{ paddingBottom: 18, borderBottom: '1px solid rgba(148,163,184,0.14)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
              <div className="portal-field">
                <label>Plot</label>
                <select className="portal-select" value={ticketPlotKey} onChange={(e) => setTicketPlotKey(e.target.value)}>
                  {plots.map((p) => (
                    <option key={p.id} value={`${p.projectSlug}::${p.plotId}`}>{p.plotLabel}</option>
                  ))}
                </select>
              </div>
              <div className="portal-field">
                <label>Category</label>
                <select className="portal-select" value={ticketCategory} onChange={(e) => setTicketCategory(e.target.value as SupportTicket['category'])}>
                  <option value="Documentation">Documentation</option>
                  <option value="Boundary Demarcation">Boundary Demarcation</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Resale / Transfer">Resale / Transfer</option>
                </select>
              </div>
              <div className="portal-field">
                <label>Priority</label>
                <select className="portal-select" value={ticketPriority} onChange={(e) => setTicketPriority(e.target.value as SupportTicket['priority'])}>
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                </select>
              </div>
            </div>
            <div className="portal-field">
              <label>Subject</label>
              <input className="portal-input" value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} placeholder="e.g. Request boundary stone demarcation check" required />
            </div>
            <div className="portal-field">
              <label>Details</label>
              <textarea rows={2} className="portal-textarea" value={ticketDesc} onChange={(e) => setTicketDesc(e.target.value)} placeholder="Describe your request…" required />
            </div>
            <button type="submit" className="portal-btn" disabled={submittingTicket}>
              <MessageSquarePlus size={14} /> {submittingTicket ? 'Submitting…' : 'Submit Service Request'}
            </button>
          </form>

          <h3 style={{ margin: '18px 0 10px', fontSize: 15 }}>Recent Tickets ({tickets.length})</h3>
          <div style={{ display: 'grid', gap: 10 }}>
            {tickets.map((t) => (
              <div key={t.id} style={{ padding: 13, borderRadius: 12, border: '1px solid rgba(148,163,184,0.16)', background: 'rgba(15,23,42,0.5)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 13.5 }}>{t.id} · {t.subject}</strong>
                  <span
                    className={`portal-pill ${t.status === 'In Progress' ? 'is-gold' : t.status === 'Open' ? 'is-danger' : ''}`}
                    style={{ padding: '2px 8px', fontSize: 11 }}
                  >
                    {t.status}
                  </span>
                </div>
                <p style={{ margin: '5px 0', fontSize: 12, color: '#94a3b8' }}>
                  {t.category} · Plot {t.plotId} · Updated {t.updatedAt}
                </p>
                {t.latestNote && (
                  <p style={{ margin: 0, fontSize: 12.5, color: '#cbd5e1' }}>
                    <strong>Desk update:</strong> {t.latestNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {showVisitModal && (
        <div className="portal-modal-backdrop" role="dialog" aria-modal="true">
          <div className="portal-modal">
            <div className="portal-modal-head">
              <div>
                <span className="portal-kicker">Relationship Manager</span>
                <h3 style={{ margin: '4px 0 0', fontSize: 19 }}>Schedule a Site Visit</h3>
              </div>
              <button type="button" className="portal-ghost-btn" onClick={() => setShowVisitModal(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form className="portal-form" onSubmit={handleBookVisit}>
              <div className="portal-field">
                <label>Plot to Inspect</label>
                <select className="portal-select" value={visitPlotKey} onChange={(e) => setVisitPlotKey(e.target.value)}>
                  {plots.map((p) => (
                    <option key={p.id} value={`${p.projectSlug}::${p.plotId}`}>{p.plotLabel}</option>
                  ))}
                </select>
              </div>
              <div className="portal-field">
                <label>Visit Mode</label>
                <select className="portal-select" value={visitType} onChange={(e) => setVisitType(e.target.value as SiteVisitRequest['visitType'])}>
                  <option value="On-Site Visit">On-Site Visit (With Site Engineer)</option>
                  <option value="Video Walkthrough">Live Video Walkthrough (WhatsApp / Zoom)</option>
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="portal-field">
                  <label>Preferred Date</label>
                  <input type="date" className="portal-input" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} required />
                </div>
                <div className="portal-field">
                  <label>Time Slot</label>
                  <select className="portal-select" value={visitSlot} onChange={(e) => setVisitSlot(e.target.value)}>
                    <option value="10:30 AM – 12:00 PM">10:30 AM – 12:00 PM</option>
                    <option value="12:30 PM – 02:00 PM">12:30 PM – 02:00 PM</option>
                    <option value="04:00 PM – 05:30 PM">04:00 PM – 05:30 PM</option>
                  </select>
                </div>
              </div>
              <div className="portal-field">
                <label>Notes for Relationship Manager (Optional)</label>
                <textarea rows={2} className="portal-textarea" value={visitNotes} onChange={(e) => setVisitNotes(e.target.value)} placeholder="e.g. Check road frontage or bring boundary tape" />
              </div>
              <button type="submit" className="portal-btn is-gold">Confirm Visit Request</button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
