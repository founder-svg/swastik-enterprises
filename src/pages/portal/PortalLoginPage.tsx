import { FormEvent, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Mail, Phone, ShieldCheck, Sparkles, X } from 'lucide-react';
import { clientProjects } from '../../lib/clientProjects';
import { getPlatformState } from '../../services/platformStore';
import {
  isCustomerAuthenticated,
  loginWithEmailPassword,
  requestMobileOtpOrMagicLink,
  submitPortalAccessRequest,
  verifyMobileOtp,
} from '../../services/customerPortalApi';
import './portal.css';

export default function PortalLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { companySlug: paramSlug } = useParams();
  const state = location.state as { from?: string; companySlug?: string } | null;
  const scopedSlug = paramSlug || state?.companySlug || new URLSearchParams(location.search).get('company') || undefined;
  const scopedCompany = scopedSlug ? getPlatformState().companies.find((c) => c.companySlug === scopedSlug) : undefined;
  const redirectTo = state?.from || (scopedSlug ? `/portal/${scopedSlug}` : '/portal');

  const [authTab, setAuthTab] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState('nilesh@kumarestates.in');
  const [password, setPassword] = useState('swastik@123');
  const [identifier, setIdentifier] = useState('+91 95370 62209');
  const [otpChannel, setOtpChannel] = useState<'otp' | 'magic-link'>('otp');
  const [otpSentHint, setOtpSentHint] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Request Portal Access modal state
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [reqName, setReqName] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqProject, setReqProject] = useState('riva-farms');
  const [reqPlot, setReqPlot] = useState('');
  const [reqSuccess, setReqSuccess] = useState<string | null>(null);

  if (isCustomerAuthenticated()) {
    return <Navigate to={redirectTo} replace />;
  }

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await loginWithEmailPassword(email, password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    navigate(redirectTo, { replace: true });
  };

  const handleRequestOtp = async () => {
    setError(null);
    setBusy(true);
    const res = await requestMobileOtpOrMagicLink(identifier, otpChannel);
    setBusy(false);
    setOtpSentHint(res.demoHint);
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await verifyMobileOtp(identifier, otpCode, otpChannel);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    navigate(redirectTo, { replace: true });
  };

  const handleAccessRequest = async (e: FormEvent) => {
    e.preventDefault();
    const res = await submitPortalAccessRequest({
      fullName: reqName,
      phone: reqPhone,
      email: reqEmail,
      projectSlug: reqProject,
      plotNumber: reqPlot,
    });
    setReqSuccess(`Access request ${res.requestId} submitted. Your Relationship Manager will activate your account shortly.`);
  };

  return (
    <div className="portal-login-shell">
      <div className="portal-login-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div className="portal-brand" style={{ padding: 0 }}>
            <img src={`${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`} alt="Swastik Enterprises" />
            <div>
              <strong>SWASTIK ENTERPRISES</strong>
              <span>Buyer Portal · swastiklands.online</span>
            </div>
          </div>
          <Link to="/" className="portal-ghost-btn" style={{ padding: '6px 10px', fontSize: 11.5 }}>
            <ArrowLeft size={13} /> Website
          </Link>
        </div>

        <span className="portal-kicker"><ShieldCheck size={13} /> {scopedCompany ? scopedCompany.companyName : 'Customer Estate Access'}</span>
        <h1 style={{ margin: '6px 0 4px', fontSize: 24, color: '#fff' }}>
          {scopedCompany ? `Sign in — ${scopedCompany.companyName}` : 'Sign in to your plot portal'}
        </h1>
        <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>
          Track your Riva Farms & Riva Residency plots, payment ledger, KYC vault, and site visits.
        </p>

        <div className="portal-tabs" role="tablist">
          <button
            type="button"
            className={`portal-tab ${authTab === 'password' ? 'is-active' : ''}`}
            onClick={() => { setAuthTab('password'); setError(null); }}
          >
            Email & Password
          </button>
          <button
            type="button"
            className={`portal-tab ${authTab === 'otp' ? 'is-active' : ''}`}
            onClick={() => { setAuthTab('otp'); setError(null); }}
          >
            Mobile OTP / Magic Link
          </button>
        </div>

        {error && (
          <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.16)', border: '1px solid rgba(248,113,113,0.4)', color: '#fecaca', fontSize: 12.5 }}>
            {error}
          </div>
        )}

        {authTab === 'password' ? (
          <form className="portal-form" onSubmit={handlePasswordSubmit}>
            <div className="portal-field">
              <label htmlFor="portal-email">Registered Email</label>
              <input
                id="portal-email"
                type="email"
                className="portal-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="portal-field">
              <label htmlFor="portal-password">Password</label>
              <input
                id="portal-password"
                type="password"
                className="portal-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="portal-btn is-gold" disabled={busy}>
              <KeyRound size={15} /> {busy ? 'Signing in…' : 'Sign in to Buyer Portal'}
            </button>
            <p style={{ margin: 0, fontSize: 11.5, color: '#94a3b8' }}>
              Demo buyer: <code>nilesh@kumarestates.in</code> / <code>swastik@123</code>
            </p>
          </form>
        ) : (
          <form className="portal-form" onSubmit={handleVerifyOtp}>
            <div className="portal-field">
              <label htmlFor="portal-identifier">Mobile Number or Email</label>
              <input
                id="portal-identifier"
                type="text"
                className="portal-input"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="+91 95370 62209 or email"
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className={`portal-btn ${otpChannel === 'otp' ? '' : 'is-outline'}`}
                style={{ flex: 1, padding: '8px 10px', fontSize: 12 }}
                onClick={() => setOtpChannel('otp')}
              >
                <Phone size={13} /> Mobile OTP
              </button>
              <button
                type="button"
                className={`portal-btn ${otpChannel === 'magic-link' ? '' : 'is-outline'}`}
                style={{ flex: 1, padding: '8px 10px', fontSize: 12 }}
                onClick={() => setOtpChannel('magic-link')}
              >
                <Mail size={13} /> Magic Link
              </button>
            </div>
            {!otpSentHint ? (
              <button type="button" className="portal-btn is-gold" onClick={handleRequestOtp} disabled={busy}>
                <Sparkles size={14} /> {otpChannel === 'otp' ? 'Send 6-Digit OTP' : 'Send Magic Login Link'}
              </button>
            ) : (
              <>
                <div style={{ padding: '9px 12px', borderRadius: 10, background: 'rgba(16,185,129,0.14)', border: '1px solid rgba(52,211,153,0.35)', color: '#a7f3d0', fontSize: 12 }}>
                  {otpSentHint}
                </div>
                {otpChannel === 'otp' && (
                  <div className="portal-field">
                    <label htmlFor="portal-otp">Enter 6-Digit OTP</label>
                    <input
                      id="portal-otp"
                      type="text"
                      className="portal-input"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="482910"
                      required
                    />
                  </div>
                )}
                <button type="submit" className="portal-btn is-gold" disabled={busy}>
                  {busy ? 'Verifying…' : 'Verify & Open Portal'}
                </button>
              </>
            )}
          </form>
        )}

        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(148,163,184,0.16)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
          <span style={{ color: '#94a3b8' }}>Account not activated yet?</span>
          <button
            type="button"
            onClick={() => { setShowAccessModal(true); setReqSuccess(null); }}
            style={{ background: 'none', border: 0, color: '#fbbf24', fontWeight: 700, cursor: 'pointer' }}
          >
            Request Portal Access →
          </button>
        </div>
      </div>

      {showAccessModal && (
        <div className="portal-modal-backdrop" role="dialog" aria-modal="true">
          <div className="portal-modal">
            <div className="portal-modal-head">
              <div>
                <span className="portal-kicker">Buyer Onboarding</span>
                <h2 style={{ margin: '4px 0 0', fontSize: 19 }}>Request Customer Portal Access</h2>
              </div>
              <button type="button" className="portal-ghost-btn" onClick={() => setShowAccessModal(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            {reqSuccess ? (
              <div style={{ display: 'grid', gap: 14 }}>
                <div style={{ padding: 14, borderRadius: 12, background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(52,211,153,0.4)', color: '#d1fae5', fontSize: 13 }}>
                  {reqSuccess}
                </div>
                <button type="button" className="portal-btn" onClick={() => setShowAccessModal(false)}>Done</button>
              </div>
            ) : (
              <form className="portal-form" onSubmit={handleAccessRequest}>
                <div className="portal-field">
                  <label>Full Name (as per Allotment)</label>
                  <input className="portal-input" value={reqName} onChange={(e) => setReqName(e.target.value)} required />
                </div>
                <div className="portal-field">
                  <label>Mobile Number</label>
                  <input className="portal-input" value={reqPhone} onChange={(e) => setReqPhone(e.target.value)} placeholder="+91 98..." required />
                </div>
                <div className="portal-field">
                  <label>Email Address</label>
                  <input type="email" className="portal-input" value={reqEmail} onChange={(e) => setReqEmail(e.target.value)} required />
                </div>
                <div className="portal-field">
                  <label>Project & Plot Number</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 8 }}>
                    <select className="portal-select" value={reqProject} onChange={(e) => setReqProject(e.target.value)}>
                      {clientProjects.map((p) => (
                        <option key={p.slug} value={p.slug}>{p.name}</option>
                      ))}
                    </select>
                    <input className="portal-input" value={reqPlot} onChange={(e) => setReqPlot(e.target.value)} placeholder="e.g. RF-014" required />
                  </div>
                </div>
                <button type="submit" className="portal-btn is-gold">Submit Activation Request</button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
