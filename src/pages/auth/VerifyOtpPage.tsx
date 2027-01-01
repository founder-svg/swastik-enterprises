import { FormEvent, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MailCheck, RefreshCw, ShieldCheck } from 'lucide-react';
import { homeRouteForRole, useAuth } from '../../context/AuthContext';
import { ROLE_LABELS, SIGNUP_OTP_RECIPIENTS } from '../../lib/emailOtp';
import '../portal/portal.css';

export default function VerifyOtpPage() {
  const { pendingOtp, verifySignupOtp, resendSignupOtp } = useAuth();
  const navigate = useNavigate();
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  if (!pendingOtp || !pendingOtp.signupId) {
    return <Navigate to="/signup" replace />;
  }

  const recipients =
    pendingOtp.dispatchedTo && pendingOtp.dispatchedTo.length
      ? pendingOtp.dispatchedTo
      : [...SIGNUP_OTP_RECIPIENTS];

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    const res = await verifySignupOtp(otp);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    navigate(homeRouteForRole(res.user.role), { replace: true });
  };

  const handleResend = async () => {
    setError(null);
    setInfo(null);
    setResending(true);
    const res = await resendSignupOtp();
    setResending(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOtp('');
    setInfo(`${res.message} The new OTP is valid until ${new Date(res.expiresAt).toLocaleTimeString()}.`);
    setCooldown(30);
  };

  return (
    <div className="portal-login-shell">
      <div className="portal-login-card" style={{ width: 'min(520px, 100%)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <span className="portal-kicker"><ShieldCheck size={13} /> Signup OTP Verification</span>
          <Link to="/signup" className="portal-ghost-btn" style={{ padding: '5px 10px', fontSize: 11.5 }}>
            <ArrowLeft size={13} /> Back
          </Link>
        </div>

        <h1 style={{ margin: '0 0 6px', fontSize: 22, color: '#fff' }}>Enter the OTP sent to Swastik&apos;s Gmail desk</h1>
        <p style={{ margin: '0 0 14px', fontSize: 13, color: '#94a3b8', lineHeight: 1.55 }}>
          Account request for <strong>{pendingOtp.contactName}</strong> ({ROLE_LABELS[pendingOtp.role]} ·{' '}
          <code style={{ color: '#fbbf24' }}>{pendingOtp.email}</code>
          {pendingOtp.companyName ? ` · ${pendingOtp.companyName}` : ''}). The 6-digit OTP was emailed only to the
          Swastik verification Gmail accounts below.
        </p>

        <div
          style={{
            marginBottom: 14,
            padding: '11px 13px',
            borderRadius: 12,
            background: 'rgba(16,185,129,0.12)',
            border: '1px solid rgba(52,211,153,0.35)',
            fontSize: 12,
            color: '#a7f3d0',
            lineHeight: 1.55,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
            <MailCheck size={14} /> OTP delivered only to
          </div>
          <ul style={{ margin: '2px 0 6px', paddingLeft: 18 }}>
            {recipients.map((recipient) => (
              <li key={recipient}>
                <code style={{ color: '#fde68a' }}>{recipient}</code>
              </li>
            ))}
          </ul>
          <div>
            Ask the Swastik team for the OTP from one of these inboxes. Expires{' '}
            <strong>{new Date(pendingOtp.expiresAt).toLocaleTimeString()}</strong> · single use · 5 attempts max.
          </div>
        </div>

        {info && (
          <div
            style={{
              marginBottom: 12,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'rgba(16,185,129,0.15)',
              border: '1px solid rgba(52,211,153,0.4)',
              color: '#a7f3d0',
              fontSize: 12.5,
              lineHeight: 1.5,
            }}
          >
            {info}
          </div>
        )}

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

        <form className="portal-form" onSubmit={handleVerify}>
          <div className="portal-field">
            <label htmlFor="swastik-otp-input">Enter 6-Digit Swastik Signup OTP</label>
            <input
              id="swastik-otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="portal-input"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              placeholder="••••••"
              style={{ letterSpacing: '0.35em', fontSize: 18, fontWeight: 800, textAlign: 'center' }}
              required
              autoFocus
            />
          </div>
          <button type="submit" className="portal-btn is-gold" disabled={busy || otp.length !== 6} style={{ minHeight: 46 }}>
            <CheckCircle2 size={15} />{' '}
            {busy ? 'Activating your account…' : `Verify OTP & Open ${ROLE_LABELS[pendingOtp.role]} Portal`}
          </button>
        </form>

        <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, color: '#94a3b8' }}>Didn&apos;t get it on the Swastik desk?</span>
          <button
            type="button"
            className="portal-ghost-btn"
            disabled={resending || cooldown > 0}
            onClick={() => void handleResend()}
            style={{ padding: '7px 10px', fontSize: 11.5 }}
          >
            <RefreshCw size={12} />{' '}
            {resending ? 'Resending…' : cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP to Gmail desk'}
          </button>
        </div>
      </div>
    </div>
  );
}
