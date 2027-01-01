import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import {
  ROLE_LABELS,
  SIGNUP_OTP_RECIPIENTS,
  listSignupRequests,
  resendSignupOtp,
  type SignupRequestRow,
} from '../../lib/emailOtp';
import type { UserRole } from '../../services/platformStore';
import '../../pages/portal/portal.css';

const CRM_PIN_KEY = 'swastik_geo_admin_pin';

const ROLE_TONES: Record<UserRole, { bg: string; border: string; color: string }> = {
  customer: { bg: 'rgba(52,211,153,0.14)', border: 'rgba(52,211,153,0.4)', color: '#a7f3d0' },
  admin: { bg: 'rgba(251,146,60,0.16)', border: 'rgba(251,146,60,0.45)', color: '#fed7aa' },
  super_admin: { bg: 'rgba(250,204,21,0.14)', border: 'rgba(250,204,21,0.4)', color: '#fde68a' },
  technician: { bg: 'rgba(125,183,242,0.14)', border: 'rgba(125,183,242,0.4)', color: '#bfdbfe' },
};

export default function OtpCenterPage() {
  const [adminPin, setAdminPin] = useState(() => {
    try {
      return sessionStorage.getItem(CRM_PIN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [requests, setRequests] = useState<SignupRequestRow[]>([]);
  const [recipients, setRecipients] = useState<string[]>([...SIGNUP_OTP_RECIPIENTS]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      sessionStorage.setItem(CRM_PIN_KEY, adminPin);
    } catch {
      // ignore private-mode storage errors
    }
    const res = await listSignupRequests(adminPin);
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setRequests(res.requests);
    setRecipients(res.otpRecipients.length ? res.otpRecipients : [...SIGNUP_OTP_RECIPIENTS]);
  }, [adminPin]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleResend = async (signupId: string) => {
    setBusyId(signupId);
    setError(null);
    setSuccess(null);
    const res = await resendSignupOtp(signupId);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSuccess(`${res.message} New OTP expires ${new Date(res.expiresAt).toLocaleTimeString()}.`);
    void loadRequests();
  };

  const copyRecipients = () => {
    navigator.clipboard?.writeText(recipients.join(', '));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const active = requests.filter((r) => !r.expired).length;

  return (
    <div style={{ padding: '24px 28px 40px', maxWidth: 1240, margin: '0 auto', width: '100%' }}>
      <header
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 16,
          marginBottom: 22,
          paddingBottom: 16,
          borderBottom: '1px solid rgba(255,255,255,0.1)',
        }}
      >
        <div>
          <span className="portal-kicker">
            <ShieldCheck size={13} /> Swastik Signup Security
          </span>
          <h1 style={{ margin: '6px 0 4px', fontSize: 'clamp(24px, 3vw, 30px)', color: '#ffffff' }}>
            Signup OTP Center
          </h1>
          <p style={{ margin: 0, color: '#94a3b8', fontSize: 13.5, maxWidth: 760, lineHeight: 1.55 }}>
            Every signup OTP is generated on the server and emailed <strong style={{ color: '#fde68a' }}>only</strong> to
            the three Swastik verification Gmail accounts. Open Gmail, verify the applicant&apos;s details, and share the
            6-digit OTP with them so they can finish signup on <code>/verify-otp</code>.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input
            type="password"
            className="portal-input"
            value={adminPin}
            onChange={(e) => setAdminPin(e.target.value)}
            placeholder="CRM Admin PIN (if set)"
            aria-label="CRM Admin PIN"
            style={{ width: 190 }}
          />
          <button type="button" className="portal-ghost-btn" onClick={() => void loadRequests()} disabled={loading}>
            <RefreshCw size={14} /> {loading ? 'Refreshing…' : 'Refresh Queue'}
          </button>
        </div>
      </header>

      <div
        className="portal-card"
        style={{
          marginBottom: 18,
          display: 'grid',
          gap: 10,
          borderColor: 'rgba(52,211,153,0.35)',
          background: 'rgba(16,185,129,0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, color: '#a7f3d0', fontSize: 13 }}>
          <Mail size={15} /> OTP delivery list (fixed — OTPs never go to the applicant&apos;s own inbox or WhatsApp)
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {recipients.map((email) => (
            <span
              key={email}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 11px',
                borderRadius: 999,
                border: '1px solid rgba(251,191,36,0.4)',
                background: 'rgba(15,23,42,0.55)',
                color: '#fde68a',
                fontSize: 12.5,
                fontWeight: 700,
              }}
            >
              <Mail size={12} /> {email}
            </span>
          ))}
          <button type="button" className="portal-ghost-btn" onClick={copyRecipients} style={{ padding: '6px 11px', fontSize: 12 }}>
            {copied ? <CheckCircle2 size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy emails'}
          </button>
        </div>
        <div style={{ fontSize: 12, color: '#94a3b8' }}>
          Pending signups: <strong style={{ color: '#fff' }}>{requests.length}</strong> · active (unexpired):{' '}
          <strong style={{ color: '#a7f3d0' }}>{active}</strong>. OTPs are valid for 10 minutes, single use, 5 attempts max.
        </div>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            marginBottom: 16,
            padding: '11px 14px',
            borderRadius: 12,
            background: 'rgba(239,68,68,0.16)',
            border: '1px solid rgba(248,113,113,0.4)',
            color: '#fecaca',
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          style={{
            marginBottom: 16,
            padding: '11px 14px',
            borderRadius: 12,
            background: 'rgba(16,185,129,0.15)',
            border: '1px solid rgba(52,211,153,0.4)',
            color: '#a7f3d0',
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          {success}
        </div>
      )}

      <section className="portal-card">
        <span className="portal-kicker">Live Signup Queue</span>
        <h2 style={{ margin: '4px 0 12px', fontSize: 19, color: '#fff' }}>Pending Signup OTP Requests</h2>
        {requests.length === 0 ? (
          <p style={{ margin: 0, color: '#94a3b8', fontSize: 13, lineHeight: 1.6 }}>
            No pending signups right now. When someone submits the signup form on <code>/signup</code>, their request and
            role appear here, and the OTP is emailed to the three Gmail accounts above.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {requests.map((req) => {
              const tone = ROLE_TONES[req.role] ?? ROLE_TONES.customer;
              return (
                <article
                  key={req.signupId}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                    padding: '14px 16px',
                    borderRadius: 14,
                    border: `1px solid ${req.expired ? 'rgba(248,113,113,0.3)' : 'rgba(148,163,184,0.2)'}`,
                    background: req.expired ? 'rgba(239,68,68,0.06)' : 'rgba(15,23,42,0.55)',
                    opacity: req.expired ? 0.85 : 1,
                  }}
                >
                  <div style={{ minWidth: 0, flex: '1 1 320px', display: 'grid', gap: 6 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                      <strong style={{ color: '#fff', fontSize: 15 }}>{req.fullName}</strong>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '3px 9px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 800,
                          background: tone.bg,
                          border: `1px solid ${tone.border}`,
                          color: tone.color,
                        }}
                      >
                        {ROLE_LABELS[req.role] ?? req.role}
                      </span>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '3px 9px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          background: req.expired ? 'rgba(239,68,68,0.16)' : 'rgba(52,211,153,0.14)',
                          border: `1px solid ${req.expired ? 'rgba(248,113,113,0.4)' : 'rgba(52,211,153,0.35)'}`,
                          color: req.expired ? '#fecaca' : '#a7f3d0',
                        }}
                      >
                        <Clock size={11} /> {req.expired ? 'OTP expired' : `Expires ${new Date(req.expiresAt).toLocaleTimeString()}`}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 12.5, color: '#cbd5e1' }}>
                      <span><Mail size={12} style={{ verticalAlign: -2 }} /> {req.email}</span>
                      {req.phone && <span>{req.phone}</span>}
                      {req.companyName && <span>{req.companyName}</span>}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 11.5, color: '#94a3b8' }}>
                      <span><UserRound size={11} style={{ verticalAlign: -1 }} /> Signup ID: <code>{req.signupId}</code></span>
                      <span>Requested {new Date(req.createdAt).toLocaleString()}</span>
                      {req.paymentRef && <span>Payment ref: {req.paymentRef}</span>}
                      <span>Failed OTP attempts: {req.attempts}/5</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="portal-btn"
                    disabled={busyId === req.signupId}
                    onClick={() => void handleResend(req.signupId)}
                    title="Generate a fresh 6-digit OTP and email it to the three Swastik Gmail accounts"
                    style={{ padding: '9px 14px', fontSize: 12.5, minHeight: 42 }}
                  >
                    {busyId === req.signupId ? <RefreshCw size={14} /> : <Send size={14} />}
                    {busyId === req.signupId ? 'Emailing OTP…' : 'Resend OTP to Gmail'}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
