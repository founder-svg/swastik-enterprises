import { Save, User, Building2, Link2 } from 'lucide-react';
import { useState } from 'react';
import { getUser } from '../store';

export default function SettingsPage() {
  const user = getUser();
  const [name, setName] = useState(user.name || '');
  const [email] = useState(user.email || '');
  const [saved, setSaved] = useState(false);

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('swastik_admin_user', JSON.stringify({ ...user, name: name.trim() || user.name }));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1500);
  };

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left"><h1 className="a-page-title">Settings</h1></div>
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
                  <div className="a-input-wrap"><User size={16} /><input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" /></div>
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
              <div style={{ marginTop: 18, padding: 14, background: '#0f211a', border: '1px solid #234434', borderRadius: 10 }}>
                <p style={{ margin: 0, fontSize: 12, color: '#9aafa2', lineHeight: 1.7 }}>
                  This admin panel is ready for Supabase integration. Connect your <code style={{ color: '#d0d0d0' }}>VITE_SUPABASE_URL</code> and <code style={{ color: '#d0d0d0' }}>VITE_SUPABASE_ANON_KEY</code> to enable live multi-user inventory and enquiries.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
