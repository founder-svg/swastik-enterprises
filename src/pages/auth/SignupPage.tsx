import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, Building2, CreditCard, MailCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import '../portal/portal.css';

export default function SignupPage() {
  const { startSignupOtp } = useAuth();
  const navigate = useNavigate();

  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await startSignupOtp({
      companyName,
      contactName,
      phone,
      address,
      email,
      paymentRef,
    });
    setBusy(false);
    navigate('/verify-otp');
  };

  return (
    <div className="portal-login-shell">
      <div className="portal-login-card" style={{ width: 'min(560px, 100%)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div className="portal-brand" style={{ padding: 0 }}>
            <img src={`${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`} alt="Swastik Enterprises" />
            <div>
              <strong>SWASTIK ENTERPRISES</strong>
              <span>B2B Workspace Activation</span>
            </div>
          </div>
          <Link to="/login" className="portal-ghost-btn" style={{ padding: '6px 10px', fontSize: 11.5 }}>
            <ArrowLeft size={13} /> Sign in
          </Link>
        </div>

        <span className="portal-kicker"><CreditCard size={13} /> Payment Confirmation Gate</span>
        <h1 style={{ margin: '6px 0 4px', fontSize: 23, color: '#fff' }}>Activate Your Company Workspace</h1>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: '#94a3b8' }}>
          Complete registration after your Swastik plan payment. A 6-digit authorization OTP will be sent to Swastik&apos;s verification desk (<code style={{ color: '#fbbf24' }}>care@swastiklands.online</code>).
        </p>

        <form className="portal-form" onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div className="portal-field">
              <label>Company / Developer Name</label>
              <input className="portal-input" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="e.g. Kutch Horizon Estates" required />
            </div>
            <div className="portal-field">
              <label>Contact Person Name</label>
              <input className="portal-input" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="e.g. Darshan Mehta" required />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div className="portal-field">
              <label>Phone / WhatsApp Number</label>
              <input className="portal-input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98795 11223" required />
            </div>
            <div className="portal-field">
              <label>Customer Email Address</label>
              <input type="email" className="portal-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="founder@company.in" required />
            </div>
          </div>

          <div className="portal-field">
            <label>Business / Site Office Address</label>
            <input className="portal-input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Survey No, Road, City, Gujarat" required />
          </div>

          <div className="portal-field">
            <label>Payment Reference / UTR / Transaction ID</label>
            <input className="portal-input" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="e.g. UTR-HDFC-992014 (optional if paying via desk)" />
          </div>

          <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(52,211,153,0.3)', fontSize: 12, color: '#a7f3d0', display: 'flex', alignItems: 'center', gap: 8 }}>
            <MailCheck size={16} />
            <span>Submitting dispatches your company details + payment ref to Swastik Admin for 6-digit OTP release.</span>
          </div>

          <button type="submit" className="portal-btn is-gold" disabled={busy}>
            <Building2 size={15} /> {busy ? 'Dispatching OTP to Swastik…' : 'Submit & Request Swastik OTP'}
          </button>
        </form>

        <div style={{ marginTop: 14, fontSize: 12, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 6 }}>
          <BadgeCheck size={14} color="#34d399" /> Instant workspace slug & AutoCAD 3D Plot Studio unlocked on OTP verification.
        </div>
      </div>
    </div>
  );
}
