import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  CreditCard,
  MailCheck,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS, SIGNUP_OTP_RECIPIENTS } from '../../lib/emailOtp';
import type { UserRole } from '../../services/platformStore';
import '../portal/portal.css';

const ROLE_OPTIONS: Array<{ value: UserRole; hint: string; icon: typeof UserRound }> = [
  { value: 'customer', hint: 'Buyer Portal', icon: UserRound },
  { value: 'admin', hint: 'Workspace Admin', icon: ShieldCheck },
  { value: 'super_admin', hint: 'Owner Panel', icon: Sparkles },
  { value: 'technician', hint: 'Diagnostics', icon: Wrench },
];

export default function SignupPage() {
  const { startSignupOtp } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState<UserRole>('customer');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [address, setAddress] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isCustomer = role === 'customer';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (isCustomer && companyName.trim().length < 2) {
      setError('Enter your company / developer name.');
      return;
    }

    setBusy(true);
    const res = await startSignupOtp({
      role,
      contactName,
      email,
      phone,
      password,
      companyName,
      address,
      paymentRef,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    navigate('/verify-otp');
  };

  return (
    <div className="portal-login-shell">
      <div className="portal-login-card" style={{ width: 'min(620px, 100%)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div className="portal-brand" style={{ padding: 0 }}>
            <img src={`${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`} alt="Swastik Enterprises" />
            <div>
              <strong>SWASTIK ENTERPRISES</strong>
              <span>Unified Signup · All Portals</span>
            </div>
          </div>
          <Link to="/login" className="portal-ghost-btn" style={{ padding: '6px 10px', fontSize: 11.5 }}>
            <ArrowLeft size={13} /> Sign in
          </Link>
        </div>

        <span className="portal-kicker"><CreditCard size={13} /> Signup + OTP Verification</span>
        <h1 style={{ margin: '6px 0 4px', fontSize: 23, color: '#fff' }}>Create your Swastik account</h1>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: '#94a3b8', lineHeight: 1.55 }}>
          One signup works for every portal: Customer (Buyer Portal), Admin Workspace, Super Admin and Technician
          Diagnostics. After you submit, a 6-digit OTP is emailed to Swastik&apos;s verification Gmail accounts —
          the Swastik team shares the OTP with you after checking your details.
        </p>

        <div className="portal-field" style={{ marginBottom: 14 }}>
          <label>Select Account Role</label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
            {ROLE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = role === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className="portal-ghost-btn"
                  aria-pressed={active}
                  onClick={() => {
                    setRole(opt.value);
                    setError(null);
                  }}
                  style={{
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 3,
                    padding: '10px 12px',
                    textAlign: 'left',
                    borderColor: active ? 'rgba(251,146,60,0.85)' : 'rgba(148,163,184,0.22)',
                    background: active
                      ? 'linear-gradient(135deg, rgba(249,115,22,0.24), rgba(234,88,12,0.14))'
                      : 'rgba(15,23,42,0.55)',
                    color: active ? '#ffffff' : '#cbd5e1',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 12.5 }}>
                    <Icon size={14} /> {ROLE_LABELS[opt.value]}
                  </span>
                  <small style={{ color: active ? '#fed7aa' : '#94a3b8', fontSize: 10.5 }}>{opt.hint}</small>
                </button>
              );
            })}
          </div>
        </div>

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
              lineHeight: 1.45,
            }}
          >
            {error}
          </div>
        )}

        <form className="portal-form" onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div className="portal-field">
              <label htmlFor="signup-name">Full Name</label>
              <input
                id="signup-name"
                className="portal-input"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g. Darshan Mehta"
                autoComplete="name"
                minLength={2}
                required
              />
            </div>
            <div className="portal-field">
              <label htmlFor="signup-email">Email Address (login ID)</label>
              <input
                id="signup-email"
                type="email"
                className="portal-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.in"
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div className="portal-field">
              <label htmlFor="signup-phone">Phone / WhatsApp Number</label>
              <input
                id="signup-phone"
                type="tel"
                className="portal-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98795 11223"
                autoComplete="tel"
                required
              />
            </div>
            <div className="portal-field">
              <label htmlFor="signup-company">
                {isCustomer ? 'Company / Developer Name' : 'Team / Organisation (optional)'}
              </label>
              <input
                id="signup-company"
                className="portal-input"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder={isCustomer ? 'e.g. Kutch Horizon Estates' : 'Swastik Enterprises'}
                required={isCustomer}
              />
            </div>
          </div>

          {isCustomer && (
            <>
              <div className="portal-field">
                <label htmlFor="signup-address">Business / Site Office Address</label>
                <input
                  id="signup-address"
                  className="portal-input"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Survey No, Road, City, Gujarat"
                  autoComplete="street-address"
                  required
                />
              </div>
              <div className="portal-field">
                <label htmlFor="signup-payment-ref">Payment Reference / UTR / Transaction ID (optional)</label>
                <input
                  id="signup-payment-ref"
                  className="portal-input"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g. UTR-HDFC-992014"
                />
              </div>
            </>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div className="portal-field">
              <label htmlFor="signup-password">Create Password (min 8 characters)</label>
              <input
                id="signup-password"
                type="password"
                className="portal-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </div>
            <div className="portal-field">
              <label htmlFor="signup-confirm-password">Confirm Password</label>
              <input
                id="signup-confirm-password"
                type="password"
                className="portal-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </div>
          </div>

          <div
            style={{
              padding: '11px 13px',
              borderRadius: 12,
              background: 'rgba(16,185,129,0.12)',
              border: '1px solid rgba(52,211,153,0.32)',
              fontSize: 12,
              color: '#a7f3d0',
              lineHeight: 1.55,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, marginBottom: 4 }}>
              <MailCheck size={15} /> OTP is sent ONLY to these Swastik verification Gmail accounts
            </div>
            <ul style={{ margin: '4px 0 6px', paddingLeft: 18 }}>
              {SIGNUP_OTP_RECIPIENTS.map((recipient) => (
                <li key={recipient}>
                  <code style={{ color: '#fde68a' }}>{recipient}</code>
                </li>
              ))}
            </ul>
            <span>
              It is never sent to your own email or WhatsApp. Ask the Swastik team for your 6-digit OTP after submitting,
              then enter it on the next screen to activate your <strong>{ROLE_LABELS[role]}</strong> account.
            </span>
          </div>

          <button type="submit" className="portal-btn is-gold" disabled={busy} style={{ minHeight: 46 }}>
            {isCustomer ? <Building2 size={15} /> : <ShieldCheck size={15} />}
            {busy ? 'Creating account & emailing OTP…' : `Create ${ROLE_LABELS[role]} Account & Send OTP`}
          </button>
        </form>

        <div style={{ marginTop: 14, fontSize: 12, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 6 }}>
          <BadgeCheck size={14} color="#34d399" /> Already registered?{' '}
          <Link to="/login" style={{ color: '#fbbf24', fontWeight: 700 }}>
            Sign in with your email &amp; password
          </Link>
        </div>
      </div>
    </div>
  );
}
