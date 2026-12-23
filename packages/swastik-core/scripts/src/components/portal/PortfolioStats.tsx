import { AlertTriangle, Building2, CalendarClock, CheckCircle2, Headphones, IndianRupee, MapPin } from 'lucide-react';
import {
  daysUntilDate,
  formatInr,
  OwnedPlot,
  SiteVisitRequest,
  SupportTicket,
} from '../../services/customerPortalApi';

type Props = {
  plots: OwnedPlot[];
  siteVisits: SiteVisitRequest[];
  tickets: SupportTicket[];
  onJumpToPlot: (plot: OwnedPlot) => void;
  onJumpToPayments: () => void;
  onJumpToConcierge: () => void;
};

export default function PortfolioStats({
  plots,
  siteVisits,
  tickets,
  onJumpToPlot,
  onJumpToPayments,
  onJumpToConcierge,
}: Props) {
  const totalValue = plots.reduce((sum, p) => sum + p.totalValue, 0);
  const amountPaid = plots.reduce((sum, p) => sum + p.amountPaid, 0);
  const remaining = Math.max(0, totalValue - amountPaid);
  const paidPct = totalValue > 0 ? Math.min(100, Math.round((amountPaid / totalValue) * 100)) : 0;

  const nextDuePlot = plots
    .filter((p) => p.nextDueDate && p.nextDueAmount > 0)
    .sort((a, b) => (a.nextDueDate ?? '').localeCompare(b.nextDueDate ?? ''))[0];
  const dueInDays = daysUntilDate(nextDuePlot?.nextDueDate ?? null);
  const isDueSoon = dueInDays !== null && dueInDays <= 15;

  const activeTickets = tickets.filter((t) => t.status !== 'Resolved').length;
  const upcomingVisits = siteVisits.filter((v) => v.status !== 'Completed').length;

  return (
    <div className="portal-stats-grid">
      {/* 1. Total Plots Owned / Booked */}
      <article className="portal-card">
        <div className="portal-stat-label">
          <span>Total Plots Owned / Booked</span>
          <Building2 size={16} color="#34d399" />
        </div>
        <div className="portal-stat-value">{plots.length} Parcels</div>
        <div className="portal-badge-row">
          {plots.map((plot) => (
            <button
              key={plot.id}
              type="button"
              className="portal-plot-chip"
              onClick={() => onJumpToPlot(plot)}
              style={{ cursor: 'pointer' }}
              title="Locate on 3D map"
            >
              <MapPin size={11} />
              {plot.plotLabel}
            </button>
          ))}
        </div>
      </article>

      {/* 2. Investment Value vs Paid vs Remaining */}
      <article className="portal-card">
        <div className="portal-stat-label">
          <span>Investment vs. Paid</span>
          <IndianRupee size={16} color="#fbbf24" />
        </div>
        <div className="portal-stat-value">{formatInr(amountPaid)}</div>
        <div className="portal-stat-sub">
          of {formatInr(totalValue)} ({paidPct}% paid) · Balance <strong>{formatInr(remaining)}</strong>
        </div>
        <div className="portal-progress-track" aria-label={`Payment progress ${paidPct}%`}>
          <div className="portal-progress-fill" style={{ width: `${paidPct}%` }} />
        </div>
      </article>

      {/* 3. Next Payment Due Date & Amount */}
      <article
        className={`portal-card ${isDueSoon ? 'is-highlight' : ''}`}
        onClick={onJumpToPayments}
        style={{ cursor: 'pointer' }}
      >
        <div className="portal-stat-label">
          <span>Next Payment Due</span>
          {isDueSoon ? <AlertTriangle size={16} color="#fbbf24" /> : <CalendarClock size={16} color="#34d399" />}
        </div>
        {nextDuePlot ? (
          <>
            <div className="portal-stat-value">{formatInr(nextDuePlot.nextDueAmount)}</div>
            <div className="portal-stat-sub" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span>{nextDuePlot.nextDueDate}</span>
              <span className={`portal-pill ${isDueSoon ? 'is-gold' : ''}`} style={{ padding: '2px 8px', fontSize: 11 }}>
                {dueInDays !== null && dueInDays <= 0
                  ? 'Due today'
                  : dueInDays !== null
                    ? `Due in ${dueInDays} days`
                    : 'Scheduled'}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="portal-stat-value">All Clear</div>
            <div className="portal-stat-sub" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={14} color="#34d399" /> No pending installments
            </div>
          </>
        )}
      </article>

      {/* 4. Active Support / Site Visit Status */}
      <article className="portal-card" onClick={onJumpToConcierge} style={{ cursor: 'pointer' }}>
        <div className="portal-stat-label">
          <span>Concierge & Site Visits</span>
          <Headphones size={16} color="#34d399" />
        </div>
        <div className="portal-stat-value">
          {upcomingVisits} Visit{upcomingVisits === 1 ? '' : 's'} · {activeTickets} Ticket{activeTickets === 1 ? '' : 's'}
        </div>
        <div className="portal-stat-sub">
          {siteVisits[0]
            ? `Next visit: ${siteVisits[0].preferredDate} (${siteVisits[0].status})`
            : 'Schedule an on-site visit or video tour'}
        </div>
      </article>
    </div>
  );
}
