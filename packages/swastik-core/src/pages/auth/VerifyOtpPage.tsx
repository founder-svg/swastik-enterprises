import { FormEvent, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MailCheck, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import '../portal/portal.css';

export default function VerifyOtpPage() {
  const { pendingOtp, verifySignupOtp } = useAuth();
  const navigate = useNavigate();
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!pendingOtp) {
    return <Navigate to="/signup" replace />;
  }

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await verifySignupOtp(otp);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    navigate('/portal', { replace: true });
  };

  return (
    <div className="portal-login-shell">
      <div className="portal-login-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <span className="portal-kicker"><ShieldCheck size={13} /> Swastik OTP Authorization</span>
          <Link to="/signup" className="portal-ghost-btn" style={{ padding: '5px 10px', fontSize: 11.5 }}>
            <ArrowLeft size={13} /> Back
          </Link>
        </div>

        <h1 style={{ margin: '0 0 6px', fontSize: 22, color: '#fff' }}>Verify Swastik Activation OTP</h1>
        <p style={{ margin: '0 0 14px', fontSize: 13, color: '#94a3b8' }}>
          We dispatched an activation request for <strong>{pendingOtp.companyName}</strong> ({pendingOtp.paymentRef || 'Pending Ref'}) to{' '}
          <code style={{ color: '#fbbf24' }}>{pendingOtp.dispatchedTo}</code>.
        </p>

        <div style={{ marginBottom: 14, padding: '11px 13px', borderRadius: 12, background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(251,191,36,0.35)', fontSize: 12, color: '#fde68a' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
            <MailCheck size={14} /> Swastik Admin Verification Dispatch Log
          </div>
          <div>Workspace slug: <code>{pendingOtp.companySlug}</code></div>
          <div>Confirmed Swastik OTP (demo): <strong style={{ fontSize: 14 }}>{pendingOtp.otpCode}</strong></div>
        </div>

        {error && (
          <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.16)', border: '1px solid rgba(248,113,113,0.4)', color: '#fecaca', fontSize: 12.5 }}>
            {error}
          </div>
        )}

        <form className="portal-form" onSubmit={handleVerify}>
          <div className="portal-field">
            <label htmlFor="swastik-otp-input">Enter 6-Digit Swastik OTP</label>
            <input
              id="swastik-otp-input"
              type="text"
              className="portal-input"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="749201"
              required
            />
          </div>
          <button type="submit" className="portal-btn is-gold" disabled={busy}>
            <CheckCircle2 size={15} /> {busy ? 'Activating Workspace…' : 'Verify & Unlock Customer Panel'}
          </button>
        </form>
      </div>
    </div>
  );
}
