import { useState } from 'react';
import { Building2, Database, Download, Link2, RotateCcw, Save, Trash2, User } from 'lucide-react';
import { getUser } from '../store';
import {
  clearActivity,
  dispatchStats,
  exportWorkspaceData,
  LEAD_STATUS_ORDER,
  loadDispatches,
  loadLeads,
  loadMedia,
  resetWorkspaceData,
} from '../workspace';
import { notify } from '../ui';

export default function SettingsPage() {
  const user = getUser();
  const [name, setName] = useState(user.name || '');
  const [email] = useState(user.email || '');
  const [saved, setSaved] = useState(false);

  const leads = loadLeads();
  const dispatches = loadDispatches();
  const media = loadMedia();
  const waStats = dispatchStats(dispatches);

  const onSave = (event: React.FormEvent) => {
    event.preventDefault();
    localStorage.setItem('swastik_admin_user', JSON.stringify({ ...user, name: name.trim() || user.name }));
    setSaved(true);
    notify('Profile updated.');
    window.setTimeout(() => setSaved(false), 1800);
  };

  const onExport = () => {
    const payload = exportWorkspaceData();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `swastik-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('Workspace data exported.');
  };

  const onReset = () => {
    if (!window.confirm('Reset all local workspace data? Leads, media, dispatches, and plot overrides will be cleared.')) return;
    resetWorkspaceData();
    notify('Workspace reset. Reloading…');
    window.setTimeout(() => window.location.reload(), 700);
  };

  const onClearActivity = () => {
    clearActivity();
    notify('Activity history cleared.');
  };

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left">
          <div>
            <h1 className="a-page-title">Settings</h1>
            <p className="a-page-subtitle">Your account, workspace data, and integration status.</p>
          </div>
        </div>
      </header>
      <div className="a-content">
        <div className="a-split">
          <section className="a-panel">
            <div className="a-panel-head">
              <div><h2 className="a-panel-title">Profile</h2><p className="a-panel-sub">Your account details for this workspace.</p></div>
            </div>
            <div className="a-panel-body">
              <form onSubmit={onSave}>
                <div className="a-field" style={{ marginTop: 0 }}>
                  <label htmlFor="name">Full name</label>
                  <div className="a-input-wrap"><User size={16} /><input id="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" /></div>
                </div>
                <div className="a-field">
                  <label htmlFor="email">Email</label>
                  <div className="a-input-wrap"><span style={{ color: '#7e9689', fontSize: 13 }}>@</span><input id="email" value={email} readOnly /></div>
                </div>
                <div className="a-field">
                  <label>Role</label>
                  <div className="a-input-wrap"><Building2 size={16} /><input value={user.role || 'Customer Admin'} readOnly /></div>
                </div>
                <div style={{ marginTop: 20, display: 'flex', gap: 10, alignItems: 'center' }}>
                  <button type="submit" className="a-btn a-btn-primary"><Save size={15} /> {saved ? 'Saved' : 'Save changes'}</button>
                  {saved && <span style={{ fontSize: 12, color: '#8fd88d' }}>Profile updated.</span>}
                </div>
              </form>
            </div>
          </section>

          <section className="a-panel">
            <div className="a-panel-head">
              <div><h2 className="a-panel-title">Workspace</h2><p className="a-panel-sub">Project sharing and panel info.</p></div>
            </div>
            <div className="a-panel-body">
              <div className="a-summary-list">
                <div className="a-summary-row"><span className="a-summary-label"><Link2 size={15} style={{ color: '#a7a7a7' }} /> Public website</span><span className="a-summary-value" style={{ fontSize: 12, color: '#b7cdc0' }}>swastiklands.online</span></div>
                <div className="a-summary-row"><span className="a-summary-label">Default map link</span><span className="a-summary-value" style={{ fontSize: 12, color: '#b7cdc0' }}>/viewer/:project</span></div>
                <div className="a-summary-row"><span className="a-summary-label">Inventory mode</span><span className="a-summary-value">Local workspace</span></div>
                <div className="a-summary-row"><span className="a-summary-label">Status options</span><span className="a-summary-value" style={{ fontSize: 12, color: '#b7cdc0' }}>Available, On Hold, Reserved, Sold</span></div>
              </div>
              <div className="a-callout" style={{ marginTop: 18 }}>
                This admin panel is ready for Supabase integration. Connect your <code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_ANON_KEY</code> to enable live multi-user inventory and enquiries.
              </div>
            </div>
          </section>
        </div>

        <div className="a-split a-split-even">
          <section className="a-panel">
            <div className="a-panel-head">
              <div><h2 className="a-panel-title">Workspace data</h2><p className="a-panel-sub">Everything saved in this browser.</p></div>
              <Database size={18} style={{ color: '#7db7f2' }} />
            </div>
            <div className="a-panel-body">
              <div className="a-summary-list">
                <div className="a-summary-row"><span className="a-summary-label">Enquiries</span><span className="a-summary-value">{leads.length}</span></div>
                <div className="a-summary-row"><span className="a-summary-label">Open pipeline</span><span className="a-summary-value">{leads.filter((lead) => lead.status !== 'won' && lead.status !== 'lost').length}</span></div>
                <div className="a-summary-row"><span className="a-summary-label">Booked / lost</span><span className="a-summary-value">{leads.filter((lead) => lead.status === 'won').length} / {leads.filter((lead) => lead.status === 'lost').length}</span></div>
                <div className="a-summary-row"><span className="a-summary-label">WhatsApp dispatches</span><span className="a-summary-value">{waStats.total} · {waStats.sentToday} today</span></div>
                <div className="a-summary-row"><span className="a-summary-label">Media assets</span><span className="a-summary-value">{media.length}</span></div>
                <div className="a-summary-row"><span className="a-summary-label">Pipeline stages</span><span className="a-summary-value">{LEAD_STATUS_ORDER.length}</span></div>
              </div>
              <div className="a-form-actions" style={{ marginTop: 18 }}>
                <button className="a-btn a-btn-primary" onClick={onExport}><Download size={15} /> Export JSON</button>
                <button className="a-btn" onClick={onClearActivity}><RotateCcw size={15} /> Clear activity</button>
                <button className="a-btn a-btn-danger" onClick={onReset}><Trash2 size={15} /> Reset workspace</button>
              </div>
            </div>
          </section>

          <section className="a-panel">
            <div className="a-panel-head">
              <div><h2 className="a-panel-title">How this workspace works</h2><p className="a-panel-sub">A quick guide for the sales team.</p></div>
            </div>
            <div className="a-panel-body">
              <div className="a-activity-list">
                <div className="a-activity-item">
                  <span className="a-activity-dot green" />
                  <div className="a-activity-copy">
                    <p>Plot status changes publish to the buyer-facing viewer instantly.</p>
                    <span>Projects → Plot inventory</span>
                  </div>
                </div>
                <div className="a-activity-item">
                  <span className="a-activity-dot amber" />
                  <div className="a-activity-copy">
                    <p>Every WhatsApp message opened from the panel is logged for follow-up.</p>
                    <span>WhatsApp dispatches</span>
                  </div>
                </div>
                <div className="a-activity-item">
                  <span className="a-activity-dot blue" />
                  <div className="a-activity-copy">
                    <p>Layout records keep the latest CAD source and title notes together.</p>
                    <span>Map &amp; layout studio</span>
                  </div>
                </div>
                <div className="a-activity-item">
                  <span className="a-activity-dot lime" />
                  <div className="a-activity-copy">
                    <p>Media assets are curated in the photo &amp; video studio.</p>
                    <span>Photos &amp; video</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
