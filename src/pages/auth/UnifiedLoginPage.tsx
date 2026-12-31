import { FormEvent, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, KeyRound, MessageCircle, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { homeRouteForRole, useAuth } from '../../context/AuthContext';
import WhatsappOtpPanel from '../../components/auth/WhatsappOtpPanel';
import '../portal/portal.css';

const QUICK_ACCOUNTS = [
  { label: 'Super Admin', email: 'owner@swastiklands.online', pass: 'owner@123', role: 'Owner Level' },
  { label: 'Admin', email: 'admin@swastiklands.online', pass: 'swastik@123', role: 'Ops & Support' },
  { label: 'Customer', email: 'nilesh@kumarestates.in', pass: 'swastik@123', role: 'Riva Farms B2B' },
  { label: 'Technician', email: 'tech@swastiklands.online', pass: 'tech@123', role: 'Remote Diagnostics' },
];

export default function UnifiedLoginPage() {
  const { user, effectiveRole, login, loginWithWhatsapp } = useAuth();
  const navigate = useNavigate();
  const [authMode, setAuthMode] = useState<'whatsapp' | 'password'>('whatsapp');
  const [email, setEmail] = useState('admin@swastiklands.online');
  const [password, setPassword] = useState('swastik@123');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user && effectiveRole) {
    return <Navigate to={homeRouteForRole(effectiveRole)} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await login(email, password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    navigate(homeRouteForRole(res.user.role), { replace: true });
  };

  return (
    <div className="portal-login-shell">
      <div className="portal-login-card" style={{ width: 'min(520px, 100%)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div className="portal-brand" style={{ padding: 0 }}>
            <img src={`${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`} alt="Swastik Enterprises" />
            <div>
              <strong>SWASTIK ENTERPRISES</strong>
              <span>4-Tier Platform · swastiklands.online</span>
            </div>
          </div>
          <Link to="/" className="portal-ghost-btn" style={{ padding: '6px 10px', fontSize: 11.5 }}>
            <ArrowLeft size={13} /> Website
          </Link>
        </div>

        <span className="portal-kicker"><ShieldCheck size={13} /> Unified Role-Based Sign In</span>
        <h1 style={{ margin: '6px 0 4px', fontSize: 24, color: '#fff' }}>Sign in to your workspace</h1>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: '#94a3b8' }}>
          Routes automatically to Super Admin, Admin, Customer Portal, or Technician Diagnostics based on your role.
        </p>

        <div className="portal-tabs" role="tablist">
          <button
            type="button"
            className={`portal-tab ${authMode === 'whatsapp' ? 'is-active' : ''}`}
            onClick={() => { setAuthMode('whatsapp'); setError(null); }}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <MessageCircle size={14} /> WhatsApp OTP
          </button>
          <button
            type="button"
            className={`portal-tab ${authMode === 'password' ? 'is-active' : ''}`}
            onClick={() => { setAuthMode('password'); setError(null); }}
          >
            Email &amp; Password
          </button>
        </div>

        {authMode === 'whatsapp' ? (
          <WhatsappOtpPanel
            defaultRole="admin"
            onVerified={(phoneDigits, role) => {
              const logged = loginWithWhatsapp(phoneDigits, role);
              navigate(homeRouteForRole(logged.role), { replace: true });
            }}
          />
        ) : (
          <>
            {error && (
              <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.16)', border: '1px solid rgba(248,113,113,0.4)', color: '#fecaca', fontSize: 12.5 }}>
                {error}
              </div>
            )}

            <form className="portal-form" onSubmit={handleSubmit}>
              <div className="portal-field">
                <label htmlFor="unified-email">Work / Registered Email</label>
                <input
                  id="unified-email"
                  type="email"
                  className="portal-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="portal-field">
                <label htmlFor="unified-pass">Password</label>
                <input
                  id="unified-pass"
                  type="password"
                  className="portal-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="portal-btn is-gold" disabled={busy}>
                <KeyRound size={15} /> {busy ? 'Authenticating…' : 'Sign In & Route to Panel'}
              </button>
            </form>

            <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(148,163,184,0.16)' }}>
              <div style={{ fontSize: 11.5, color: '#94a3b8', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <UserCheck size={13} color="#34d399" /> Quick-fill test accounts for all 4 panels:
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {QUICK_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    className="portal-ghost-btn"
                    style={{ justifyContent: 'space-between', padding: '8px 10px', fontSize: 11.5 }}
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                      setError(null);
                    }}
                  >
                    <span><strong>{acc.label}</strong></span>
                    <span style={{ color: '#fbbf24', fontSize: 10.5 }}>{acc.role}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid rgba(148,163,184,0.16)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
          <span style={{ color: '#94a3b8' }}>Paid for a new Swastik plan?</span>
          <Link to="/signup" style={{ color: '#fbbf24', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Sparkles size={13} /> Activate Company Workspace →
          </Link>
        </div>
      </div>
    </div>
  );
}
