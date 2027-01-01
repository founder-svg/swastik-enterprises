import { FormEvent, useState } from 'react';
import { ArrowLeft, Lock, Mail, UserPlus } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { homeRouteForRole, useAuth } from '../../context/AuthContext';
import { isAuthed } from '../store';
import '../../pages/portal/portal.css';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, effectiveRole, login } = useAuth();
  const from = (location.state as { from?: string } | null)?.from || '/admin';
  const [email, setEmail] = useState('admin@swastiklands.online');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user && effectiveRole) {
    return <Navigate to={homeRouteForRole(effectiveRole)} replace />;
  }
  if (isAuthed()) return <Navigate to={from} replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const res = await login(email, password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Unable to sign in.');
      return;
    }
    const target =
      (res.user.role === 'admin' || res.user.role === 'super_admin') && from.startsWith('/admin')
        ? from
        : homeRouteForRole(res.user.role);
    navigate(target, { replace: true });
  };

  return (
    <div className="a-login">
      <div className="a-login-card">
        <div className="a-login-brand">
          <img src={`${import.meta.env.BASE_URL}swastik-logo.png?v=20261231b`} alt="Swastik Enterprises" />
          <div>
            <strong>SWASTIK</strong>
            <span>Customer estate workspace</span>
          </div>
        </div>

        <h1>Welcome to your estate</h1>
        <p>Sign in with your Swastik account email and password. New accounts are verified with an OTP sent to Swastik&apos;s Gmail desk.</p>

        <form onSubmit={onSubmit}>
          <div className="a-field">
            <label htmlFor="email">Email address</label>
            <div className="a-input-wrap">
              <Mail size={16} />
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="username"
                required
              />
            </div>
          </div>

          <div className="a-field">
            <label htmlFor="password">Password</label>
            <div className="a-input-wrap">
              <Lock size={16} />
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
            </div>
          </div>

          {error && <div className="a-login-error" role="alert">{error}</div>}

          <button type="submit" className="a-login-submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="a-login-note" style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <span>New to Swastik?</span>
          <Link to="/signup" style={{ color: '#ff9478', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <UserPlus size={13} /> Create account with OTP
          </Link>
        </p>

        <Link className="a-login-back" to="/">
          <ArrowLeft size={14} /> Back to main website
        </Link>
      </div>
    </div>
  );
}
