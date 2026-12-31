import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { apiUrl } from '../../lib/apiBase';
import { formatWhatsappDisplay, normalizeWhatsappDigits } from '../../lib/whatsappOtp';
import type { UserRole } from '../../services/platformStore';
import '../../pages/portal/portal.css';

type OtpRequestRow = {
  phone: string;
  role: UserRole;
  source: string;
  expiresAt: number;
  createdAt: string;
  expired: boolean;
};

type IssuedOtp = {
  phone: string;
  role: UserRole;
  otp: string;
  expiresAt: string;
};

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'customer', label: 'Customer' },
  { value: 'admin', label: 'Admin' },
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'technician', label: 'Technician' },
];

const CRM_PIN_KEY = 'swastik_geo_admin_pin';

export default function OtpCenterPage() {
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('customer');
  const [adminPin, setAdminPin] = useState(() => {
    try {
      return sessionStorage.getItem(CRM_PIN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [requests, setRequests] = useState<OtpRequestRow[]>([]);
  const [issued, setIssued] = useState<IssuedOtp | null>(null);
  const [copied, setCopied] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const authHeaders = useCallback(
    (): Record<string, string> => ({
      'content-type': 'application/json',
      ...(adminPin ? { 'x-crm-admin-pin': adminPin, 'x-geo-admin-pin': adminPin } : {}),
    }),
    [adminPin],
  );

  const loadRequests = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/auth/otp-requests'), { headers: authHeaders() });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        requests?: OtpRequestRow[];
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Could not load pending OTP requests. Deploy updated Worker or verify CRM PIN.');
        return;
      }
      setRequests(data.requests ?? []);
    } catch {
      setError('Unable to reach CRM OTP server.');
    } finally {
      setLoadingList(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const issueOtp = async (targetPhone: string, targetRole: UserRole) => {
    const cleanPhone = normalizeWhatsappDigits(targetPhone);
    if (cleanPhone.length < 10) {
      setError('Enter a valid WhatsApp number with country code.');
      return;
    }
    setIssuing(true);
    setError(null);
    try {
      if (adminPin) {
        try {
          sessionStorage.setItem(CRM_PIN_KEY, adminPin);
        } catch {
          // ignore
        }
      }
      const res = await fetch(apiUrl('/api/auth/crm-issue-otp'), {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ phone: cleanPhone, role: targetRole }),
      });
      const data = (await res.json().catch(() => null)) as (IssuedOtp & { ok?: boolean; error?: string }) | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Failed to generate OTP in CRM.');
        return;
      }
      setIssued({
        phone: data.phone,
        role: data.role,
        otp: data.otp,
        expiresAt: data.expiresAt,
      });
      void loadRequests();
    } catch {
      setError('Unable to reach CRM OTP server.');
    } finally {
      setIssuing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await issueOtp(phone, role);
  };

  const waDispatchHref = issued
    ? `https://wa.me/${issued.phone}?text=${encodeURIComponent(
        `Your Swastik Enterprises login OTP (${issued.role.replace('_', ' ').toUpperCase()}) is: *${issued.otp}*\n\nValid for 5 minutes. Do not share this code with anyone.`,
      )}`
    : '';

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
            <ShieldCheck size={13} /> Swastik CRM Security
          </span>
          <h1 style={{ margin: '6px 0 4px', fontSize: 'clamp(24px, 3vw, 30px)', color: '#ffffff' }}>
            CRM OTP Center
          </h1>
          <p style={{ margin: 0, color: '#94a3b8', fontSize: 13.5 }}>
            Generate single-use 6-digit login OTPs directly from your CRM and send them to WhatsApp in one tap.
          </p>
        </div>
        <button type="button" className="portal-ghost-btn" onClick={() => void loadRequests()} disabled={loadingList}>
          <RefreshCw size={14} /> {loadingList ? 'Refreshing…' : 'Refresh Queue'}
        </button>
      </header>

      {error && (
        <div
          style={{
            marginBottom: 16,
            padding: '11px 14px',
            borderRadius: 12,
            background: 'rgba(239,68,68,0.16)',
            border: '1px solid rgba(248,113,113,0.4)',
            color: '#fecaca',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      <div className="business-module-grid">
        {/* Generate OTP directly from CRM */}
        <form className="portal-card portal-form" onSubmit={handleSubmit}>
          <span className="portal-kicker">
            <KeyRound size={13} /> Issue Login OTP
          </span>
          <h2 style={{ margin: '4px 0 8px', fontSize: 19, color: '#fff' }}>Generate WhatsApp OTP</h2>

          <div className="portal-field">
            <label htmlFor="crm-otp-phone">Recipient WhatsApp Number</label>
            <input
              id="crm-otp-phone"
              type="tel"
              className="portal-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXXXX"
              required
            />
          </div>

          <div className="portal-field">
            <label htmlFor="crm-otp-role">Account Role</label>
            <select
              id="crm-otp-role"
              className="portal-select"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="portal-field">
            <label htmlFor="crm-admin-pin">CRM Admin PIN (if set on Worker)</label>
            <input
              id="crm-admin-pin"
              type="password"
              className="portal-input"
              value={adminPin}
              onChange={(e) => setAdminPin(e.target.value)}
              placeholder="Optional Worker PIN"
            />
          </div>

          <button type="submit" className="portal-btn is-gold" disabled={issuing} style={{ minHeight: 46 }}>
            <KeyRound size={15} /> {issuing ? 'Generating OTP…' : 'Generate 6-Digit OTP'}
          </button>

          {issued && (
            <div
              style={{
                marginTop: 8,
                padding: 16,
                borderRadius: 14,
                border: '1px solid rgba(52,211,153,0.45)',
                background: 'rgba(16,185,129,0.14)',
                display: 'grid',
                gap: 10,
              }}
            >
              <div style={{ fontSize: 12, color: '#a7f3d0', fontWeight: 700 }}>
                Issued for {formatWhatsappDisplay(issued.phone)} ({issued.role.replace('_', ' ').toUpperCase()})
              </div>
              <div
                style={{
                  fontSize: 30,
                  fontWeight: 900,
                  letterSpacing: '0.28em',
                  color: '#ffffff',
                  fontFamily: "'DM Mono', monospace",
                }}
              >
                {issued.otp}
              </div>
              <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                Valid until {new Date(issued.expiresAt).toLocaleTimeString()} · Single use
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="portal-ghost-btn"
                  onClick={() => {
                    navigator.clipboard?.writeText(issued.otp);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1800);
                  }}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copied' : 'Copy OTP'}
                </button>
                <a
                  href={waDispatchHref}
                  target="_blank"
                  rel="noreferrer"
                  className="portal-btn"
                  style={{
                    background: 'linear-gradient(135deg, #16a34a, #15803d)',
                    textDecoration: 'none',
                  }}
                >
                  <MessageCircle size={14} /> Send on WhatsApp <ExternalLink size={12} />
                </a>
              </div>
            </div>
          )}
        </form>

        {/* Live pending OTP login queue */}
        <section className="portal-card">
          <span className="portal-kicker">Live Login Queue</span>
          <h2 style={{ margin: '4px 0 12px', fontSize: 19, color: '#fff' }}>Pending OTP Requests</h2>
          {requests.length === 0 ? (
            <p style={{ margin: 0, color: '#94a3b8', fontSize: 13 }}>
              No active OTP requests right now. When a user requests login on <code>/login</code>, their number appears here.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {requests.map((req) => (
                <div
                  key={`${req.phone}-${req.createdAt}`}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1px solid rgba(148,163,184,0.18)',
                    background: 'rgba(15,23,42,0.55)',
                  }}
                >
                  <div>
                    <strong style={{ color: '#fff', fontSize: 14 }}>{formatWhatsappDisplay(req.phone)}</strong>
                    <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
                      Role: <strong style={{ color: '#fed7aa' }}>{req.role}</strong> ·{' '}
                      {req.expired ? 'Expired' : `Expires ${new Date(req.expiresAt).toLocaleTimeString()}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="portal-btn"
                    disabled={issuing}
                    onClick={() => void issueOtp(req.phone, req.role)}
                    style={{
                      padding: '8px 12px',
                      fontSize: 12,
                      background: 'linear-gradient(135deg, #16a34a, #15803d)',
                    }}
                  >
                    <MessageCircle size={13} /> Issue &amp; Send OTP
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
