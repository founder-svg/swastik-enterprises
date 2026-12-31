import { FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  formatWhatsappDisplay,
  requestWhatsappOtp,
  TEST_WHATSAPP_NUMBER,
  verifyWhatsappOtpCode,
} from '../../lib/whatsappOtp';
import type { UserRole } from '../../services/platformStore';

const ROLE_OPTIONS: Array<{ value: UserRole; label: string; hint: string }> = [
  { value: 'customer', label: 'Customer', hint: 'Buyer Portal' },
  { value: 'admin', label: 'Admin', hint: 'Workspace' },
  { value: 'super_admin', label: 'Super Admin', hint: 'Owner Panel' },
  { value: 'technician', label: 'Technician', hint: 'Diagnostics' },
];

interface WhatsappOtpPanelProps {
  defaultRole?: UserRole;
  lockRole?: boolean;
  onVerified: (phoneDigits: string, role: UserRole) => void;
}

export default function WhatsappOtpPanel({
  defaultRole = 'admin',
  lockRole = false,
  onVerified,
}: WhatsappOtpPanelProps) {
  const [role, setRole] = useState<UserRole>(defaultRole);
  const [phone, setPhone] = useState(TEST_WHATSAPP_NUMBER);
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [otpMode, setOtpMode] = useState<'live' | 'test'>('test');
  const [otpCode, setOtpCode] = useState('');
  const [demoOtp, setDemoOtp] = useState<string | undefined>(undefined);
  const [waLink, setWaLink] = useState<string | undefined>(undefined);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const sendOtp = async () => {
    setError(null);
    setBusy(true);
    const res = await requestWhatsappOtp(phone, role);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOtpMode(res.mode);
    setDemoOtp(res.demoOtp);
    setWaLink(res.whatsappUrl);
    setInfoMsg(res.message);
    setOtpCode('');
    setStep('otp');
    setCooldown(30);
  };

  const handleSendSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await sendOtp();
  };

  const handleVerifySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await verifyWhatsappOtpCode(phone, otpCode, role, otpMode);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onVerified(res.phoneDigits, res.role);
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {!lockRole && (
        <div className="portal-field">
          <label>Select Account Role</label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 7 }}>
            {ROLE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className="portal-ghost-btn"
                onClick={() => {
                  setRole(opt.value);
                  setStep('phone');
                  setError(null);
                }}
                style={{
                  justifyContent: 'space-between',
                  padding: '9px 11px',
                  fontSize: 12,
                  borderColor:
                    role === opt.value ? 'rgba(251,146,60,0.85)' : 'rgba(148,163,184,0.22)',
                  background:
                    role === opt.value
                      ? 'linear-gradient(135deg, rgba(249,115,22,0.24), rgba(234,88,12,0.14))'
                      : 'rgba(15,23,42,0.55)',
                  color: role === opt.value ? '#ffffff' : '#cbd5e1',
                }}
              >
                <strong>{opt.label}</strong>
                <small style={{ color: role === opt.value ? '#fed7aa' : '#94a3b8', fontSize: 10 }}>
                  {opt.hint}
                </small>
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            background: 'rgba(239,68,68,0.16)',
            border: '1px solid rgba(248,113,113,0.4)',
            color: '#fecaca',
            fontSize: 12.5,
          }}
        >
          {error}
        </div>
      )}

      {step === 'phone' ? (
        <form className="portal-form" onSubmit={handleSendSubmit}>
          <div className="portal-field">
            <label htmlFor="wa-otp-phone">WhatsApp Number (with country code)</label>
            <input
              id="wa-otp-phone"
              type="tel"
              className="portal-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+918511083277"
              required
            />
            <small style={{ display: 'block', marginTop: 5, color: '#94a3b8', fontSize: 11 }}>
              Testing number pre-filled: <code style={{ color: '#86efac' }}>{TEST_WHATSAPP_NUMBER}</code>
            </small>
          </div>
          <button
            type="submit"
            className="portal-btn"
            disabled={busy}
            style={{
              background: 'linear-gradient(135deg, #16a34a, #15803d)',
              borderColor: 'rgba(134,239,172,0.45)',
              minHeight: 46,
            }}
          >
            <MessageCircle size={16} />
            {busy ? 'Generating WhatsApp OTP…' : 'Send 6-Digit OTP on WhatsApp'}
          </button>
        </form>
      ) : (
        <form className="portal-form" onSubmit={handleVerifySubmit}>
          <div
            style={{
              padding: '11px 12px',
              borderRadius: 12,
              background:
                otpMode === 'live' ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.12)',
              border:
                otpMode === 'live'
                  ? '1px solid rgba(52,211,153,0.4)'
                  : '1px solid rgba(251,191,36,0.38)',
              color: otpMode === 'live' ? '#a7f3d0' : '#fde68a',
              fontSize: 12,
              lineHeight: 1.5,
              display: 'grid',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
              <ShieldCheck size={14} />
              {otpMode === 'live'
                ? `OTP sent to WhatsApp ${formatWhatsappDisplay(phone)}`
                : `WhatsApp OTP Ready (Test Mode) · ${formatWhatsappDisplay(phone)}`}
            </div>
            <div>{infoMsg}</div>
            {otpMode === 'test' && demoOtp && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <span>
                  Test OTP: <strong style={{ fontSize: 15, color: '#fff', letterSpacing: 2 }}>{demoOtp}</strong>
                </span>
                {waLink && (
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 10px',
                      borderRadius: 999,
                      background: '#16a34a',
                      color: '#fff',
                      fontWeight: 700,
                      fontSize: 11.5,
                      textDecoration: 'none',
                    }}
                  >
                    <MessageCircle size={12} /> Open WhatsApp with OTP <ExternalLink size={11} />
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="portal-field">
            <label htmlFor="wa-otp-code">Enter 6-Digit OTP</label>
            <input
              id="wa-otp-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              className="portal-input"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              placeholder="••••••"
              style={{ letterSpacing: '0.35em', fontSize: 18, fontWeight: 800, textAlign: 'center' }}
              required
              autoFocus
            />
          </div>

          <button type="submit" className="portal-btn is-gold" disabled={busy} style={{ minHeight: 46 }}>
            <CheckCircle2 size={16} />
            {busy ? 'Verifying OTP…' : 'Verify OTP & Sign In'}
          </button>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="portal-ghost-btn"
              onClick={() => {
                setStep('phone');
                setError(null);
              }}
              style={{ padding: '7px 10px', fontSize: 11.5 }}
            >
              Change number
            </button>
            <button
              type="button"
              className="portal-ghost-btn"
              disabled={cooldown > 0 || busy}
              onClick={() => void sendOtp()}
              style={{ padding: '7px 10px', fontSize: 11.5 }}
            >
              <RefreshCw size={12} /> {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
