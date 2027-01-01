import { FormEvent, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, KeyRound, ShieldCheck, Sparkles } from 'lucide-react';
import { homeRouteForRole, useAuth } from '../../context/AuthContext';
import '../portal/portal.css';

export default function UnifiedLoginPage() {
  const { user, effectiveRole, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
              <span>All Portals · swastiklands.online</span>
            </div>
          </div>
          <Link to="/" className="portal-ghost-btn" style={{ padding: '6px 10px', fontSize: 11.5 }}>
            <ArrowLeft size={13} /> Website
          </Link>
        </div>

        <span className="portal-kicker"><ShieldCheck size={13} /> Unified Role-Based Sign In</span>
        <h1 style={{ margin: '6px 0 4px', fontSize: 24, color: '#fff' }}>Sign in to your workspace</h1>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: '#94a3b8', lineHeight: 1.55 }}>
          Sign in with the email and password you created at signup. We route you automatically to Super Admin, Admin
          Workspace, Buyer Portal, or Technician Diagnostics based on your account role.
        </p>

        {error && (
          <div
            role="alert"
            style={{
              marginBottom: 12,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'rgba(239,68,68,0.16)',
              border: '1px solid rgba(248,113,113,0.4)',
              color: '#fecaca',
              fontSize: 12.5,
              lineHeight: 1.5,
            }}
          >
            {error}
          </div>
        )}

        <form className="portal-form" onSubmit={handleSubmit}>
          <div className="portal-field">
            <label htmlFor="unified-email">Registered Email</label>
            <input
              id="unified-email"
              type="email"
              className="portal-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.in"
              autoComplete="email"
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
              placeholder="Enter your password"
              autoComplete="current-password"
              required
            />
          </div>
          <button type="submit" className="portal-btn is-gold" disabled={busy} style={{ minHeight: 46 }}>
            <KeyRound size={15} /> {busy ? 'Signing in…' : 'Sign In & Open My Portal'}
          </button>
        </form>

        <div
          style={{
            marginTop: 16,
            paddingTop: 14,
            borderTop: '1px solid rgba(148,163,184,0.16)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            fontSize: 12.5,
          }}
        >
          <span style={{ color: '#94a3b8' }}>New to Swastik?</span>
          <Link to="/signup" style={{ color: '#fbbf24', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Sparkles size={13} /> Create account &amp; verify OTP
          </Link>
        </div>
      </div>
    </div>
  );
}
