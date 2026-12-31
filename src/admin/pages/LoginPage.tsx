import { FormEvent, useState } from 'react';
import { ArrowLeft, Lock, Mail, MessageCircle } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import WhatsappOtpPanel from '../../components/auth/WhatsappOtpPanel';
import { isAuthed, login } from '../store';
import '../../pages/portal/portal.css';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { loginWithWhatsapp } = useAuth();
  const from = (location.state as { from?: string } | null)?.from || '/admin';
  const [authMode, setAuthMode] = useState<'whatsapp' | 'password'>('whatsapp');
  const [email, setEmail] = useState('admin@swastiklands.online');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (isAuthed()) return <Navigate to={from} replace />;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = login(email, password);
    if (!res.ok) {
      setError(res.error || 'Unable to sign in.');
      return;
    }
    navigate(from, { replace: true });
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
        <p>Sign in with WhatsApp OTP or password to manage your plots and business profile.</p>

        <div className="portal-tabs" role="tablist">
          <button
            type="button"
            className={`portal-tab ${authMode === 'whatsapp' ? 'is-active' : ''}`}
            onClick={() => { setAuthMode('whatsapp'); setError(''); }}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <MessageCircle size={14} /> WhatsApp OTP
          </button>
          <button
            type="button"
            className={`portal-tab ${authMode === 'password' ? 'is-active' : ''}`}
            onClick={() => { setAuthMode('password'); setError(''); }}
          >
            Email &amp; Password
          </button>
        </div>

        {authMode === 'whatsapp' ? (
          <WhatsappOtpPanel
            defaultRole="admin"
            onVerified={(phoneDigits, role) => {
              loginWithWhatsapp(phoneDigits, role);
              navigate(from, { replace: true });
            }}
          />
        ) : (
          <form onSubmit={onSubmit}>
            <div className="a-field">
              <label htmlFor="email">Email address</label>
              <div className="a-input-wrap">
                <Mail size={16} />
                <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="username" />
              </div>
            </div>

            <div className="a-field">
              <label htmlFor="password">Password</label>
              <div className="a-input-wrap">
                <Lock size={16} />
                <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" />
              </div>
            </div>

            {error && <div className="a-login-error">{error}</div>}

            <button type="submit" className="a-login-submit">Sign in</button>
          </form>
        )}

        <Link className="a-login-back" to="/">
          <ArrowLeft size={14} /> Back to main website
        </Link>
      </div>
    </div>
  );
}
