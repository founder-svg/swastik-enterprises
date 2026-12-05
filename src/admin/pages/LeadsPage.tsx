import { Search, Phone, MapPin, Clock3, MessageCircle } from 'lucide-react';
import { useMemo, useState } from 'react';

type Lead = { id: string; name: string; phone: string; project: string; plot: string; type: string; status: 'new' | 'contacted' | 'visit' | 'closed'; time: string; note: string };

const seed: Lead[] = [
  { id: 'L-1001', name: 'Rahul Mehta', phone: '+91 98xxx x1234', project: 'Riva Residency', plot: 'RI-012', type: 'WhatsApp enquiry', status: 'new', time: 'Today, 10:24 AM', note: 'Asked for price and site visit.' },
  { id: 'L-1002', name: 'Priya Shah', phone: '+91 97xxx x7781', project: 'Riva Farms', plot: 'RF-003', type: 'Call back', status: 'contacted', time: 'Today, 9:10 AM', note: 'Interested in farm villa plot.' },
  { id: 'L-1003', name: 'Amit Patel', phone: '+91 99xxx x4410', project: 'Regal Commercial Plot', plot: 'RP-001', type: 'Site visit', status: 'visit', time: 'Yesterday', note: 'Wants commercial frontage details.' },
  { id: 'L-1004', name: 'Nilesh Kumar', phone: '+91 95xxx x2209', project: 'Riva Residency', plot: 'RI-045', type: 'WhatsApp enquiry', status: 'closed', time: '2 days ago', note: 'Booked after visit.' },
];

const statusLabel: Record<Lead['status'], string> = { new: 'New', contacted: 'Contacted', visit: 'Site Visit', closed: 'Closed' };

export default function LeadsPage() {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | Lead['status']>('all');
  const leads = seed;

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return leads.filter((l) => {
      if (filter !== 'all' && l.status !== filter) return false;
      if (term && ![l.name, l.phone, l.project, l.plot, l.type, l.note].join(' ').toLowerCase().includes(term)) return false;
      return true;
    });
  }, [q, filter, leads]);

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left"><h1 className="a-page-title">Leads & Enquiries</h1></div>
        <div className="a-topbar-right">
          <div className="a-search"><Search size={16} /><input placeholder="Search leads..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
      </header>
      <div className="a-content">
        <section className="a-stats">
          <div className="a-stat"><div className="a-stat-top"><span className="a-stat-label">Total Leads</span><div className="a-stat-icon blue"><MessageCircle size={18} /></div></div><div className="a-stat-value">{leads.length}</div><div className="a-stat-meta">All enquiries</div></div>
          <div className="a-stat"><div className="a-stat-top"><span className="a-stat-label">New</span><div className="a-stat-icon green"><Clock3 size={18} /></div></div><div className="a-stat-value">{leads.filter((l) => l.status === 'new').length}</div><div className="a-stat-meta">Needs follow-up</div></div>
          <div className="a-stat"><div className="a-stat-top"><span className="a-stat-label">Site Visits</span><div className="a-stat-icon amber"><MapPin size={18} /></div></div><div className="a-stat-value">{leads.filter((l) => l.status === 'visit').length}</div><div className="a-stat-meta">Scheduled / done</div></div>
          <div className="a-stat"><div className="a-stat-top"><span className="a-stat-label">Closed</span><div className="a-stat-icon lime"><Phone size={18} /></div></div><div className="a-stat-value">{leads.filter((l) => l.status === 'closed').length}</div><div className="a-stat-meta">Converted</div></div>
        </section>

        <section className="a-panel">
          <div className="a-panel-head">
            <div><h2 className="a-panel-title">Recent Enquiries</h2><p className="a-panel-sub">Track buyer interest from your project links and WhatsApp.</p></div>
          </div>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid #1c382c' }}>
            <div className="a-filter-tabs">
              {(['all', 'new', 'contacted', 'visit', 'closed'] as const).map((k) => (
                <button key={k} className={`a-filter-tab${filter === k ? ' active' : ''}`} onClick={() => setFilter(k)}>
                  {k === 'all' ? 'All' : statusLabel[k]}
                  <span className="count">{k === 'all' ? leads.length : leads.filter((l) => l.status === k).length}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="a-table-wrap">
            <table className="a-table">
              <thead><tr><th>Lead</th><th>Phone</th><th>Project</th><th>Plot</th><th>Type</th><th>Status</th><th>Time</th></tr></thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id}>
                    <td><div className="a-plot-name">{l.name}</div><div style={{ fontSize: 11, color: '#8aa497', marginTop: 4 }}>{l.note}</div></td>
                    <td className="a-muted">{l.phone}</td>
                    <td>{l.project}</td>
                    <td className="a-muted">{l.plot}</td>
                    <td className="a-muted">{l.type}</td>
                    <td><span className={`a-status ${l.status === 'new' ? 'available' : l.status === 'contacted' ? 'reserved' : l.status === 'visit' ? 'hold' : 'sold'}`}><span className="dot" />{statusLabel[l.status]}</span></td>
                    <td className="a-muted">{l.time}</td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={7}><div className="a-empty">No leads found.</div></td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
