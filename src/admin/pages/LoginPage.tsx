import { FormEvent, useState } from 'react';
import { ArrowLeft, Lock, Mail } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { isAuthed, login } from '../store';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/admin';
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
          <img src={`${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`} alt="Swastik Enterprises" />
          <div>
            <strong>SWASTIK</strong>
            <span>Customer estate workspace</span>
          </div>
        </div>

        <h1>Welcome to your estate</h1>
        <p>Sign in to view your plots, upload documents, and manage your estate business profile.</p>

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

        <div className="a-login-note">
          Demo access: use email <code>admin@swastiklands.online</code> and password <code>swastik@123</code>.
        </div>

        <Link className="a-login-back" to="/">
          <ArrowLeft size={14} /> Back to main website
        </Link>
      </div>
    </div>
  );
}
