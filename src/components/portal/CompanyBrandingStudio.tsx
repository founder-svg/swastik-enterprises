import { ChangeEvent, FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, ExternalLink, Instagram, MessageCircle, UploadCloud } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getPlatformState, upsertCompanyWorkspace } from '../../services/platformStore';

export default function CompanyBrandingStudio() {
  const { effectiveCompanySlug } = useAuth();
  const slug = effectiveCompanySlug || 'riva-farms';
  const existing = getPlatformState().companies.find((c) => c.companySlug === slug);

  const [companyName, setCompanyName] = useState(existing?.companyName ?? 'Riva Farms Ventures');
  const [whatsappNumber, setWhatsappNumber] = useState(existing?.whatsappNumber ?? '919537062209');
  const [instagramUrl, setInstagramUrl] = useState(existing?.instagramUrl ?? 'https://instagram.com/rivafarms.kutch');
  const [logoUrl, setLogoUrl] = useState(existing?.logoUrl ?? `${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`);
  const [saved, setSaved] = useState(false);

  const handleLogoFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setLogoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (existing) {
      upsertCompanyWorkspace({
        ...existing,
        companyName: companyName.trim(),
        whatsappNumber: whatsappNumber.replace(/[^\d]/g, ''),
        instagramUrl: instagramUrl.trim(),
        logoUrl,
      });
    }
    setSaved(true);
    window.setTimeout(() => setSaved(false), 3000);
  };

  const cleanWa = whatsappNumber.replace(/[^\d]/g, '');

  return (
    <div className="portal-two-col">
      <div className="portal-card">
        <span className="portal-kicker"><Building2 size={12} /> White-Label Branding</span>
        <h2 style={{ margin: '4px 0 12px', fontSize: 20 }}>Company Branding & Social Profile</h2>

        <form className="portal-form" onSubmit={handleSave}>
          <div className="portal-field">
            <label>Company / Developer Name</label>
            <input className="portal-input" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
          </div>
          <div className="portal-field">
            <label>Company Logo Upload</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <img src={logoUrl} alt="Company logo preview" style={{ width: 48, height: 48, borderRadius: 12, objectFit: 'cover', border: '1px solid rgba(251,191,36,0.4)' }} />
              <label className="portal-ghost-btn" style={{ cursor: 'pointer' }}>
                <UploadCloud size={14} /> Choose Logo Image
                <input type="file" accept="image/*" onChange={handleLogoFile} style={{ display: 'none' }} />
              </label>
            </div>
          </div>
          <div className="portal-field">
            <label>WhatsApp Business Number (with country code)</label>
            <input className="portal-input" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="919825011234" required />
          </div>
          <div className="portal-field">
            <label>Instagram Profile URL / Handle</label>
            <input className="portal-input" value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} placeholder="https://instagram.com/yourbrand" />
          </div>

          {saved && (
            <div style={{ padding: 10, borderRadius: 10, background: 'rgba(16,185,129,0.16)', color: '#a7f3d0', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={14} /> Branding saved to your portal & public `/view/{slug}` 3D map.
            </div>
          )}

          <button type="submit" className="portal-btn is-gold">Save Company Branding</button>
        </form>
      </div>

      <div className="portal-card">
        <span className="portal-kicker">Live Public Map Header Preview</span>
        <h3 style={{ margin: '4px 0 14px', fontSize: 17 }}>How buyers see `/view/{slug}`</h3>
        <div style={{ padding: 18, borderRadius: 16, border: '1px solid rgba(167,216,139,0.22)', background: 'rgba(9,17,15,0.9)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <img src={logoUrl} alt={companyName} style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover' }} />
            <div>
              <strong style={{ fontSize: 16 }}>{companyName}</strong>
              <div style={{ fontSize: 11.5, color: '#94a3b8' }}>swastiklands.online/view/{slug}</div>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <a
              href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(`Hi ${companyName}, I would like plot details.`)}`}
              target="_blank"
              rel="noreferrer"
              className="portal-btn"
              style={{ textDecoration: 'none', padding: '8px 12px', fontSize: 12 }}
            >
              <MessageCircle size={14} /> Chat on WhatsApp
            </a>
            {instagramUrl && (
              <a
                href={instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="portal-ghost-btn"
                style={{ padding: '8px 12px', fontSize: 12 }}
              >
                <Instagram size={14} /> Instagram
              </a>
            )}
            <Link to={`/view/${slug}`} className="portal-btn is-gold" style={{ textDecoration: 'none', padding: '8px 12px', fontSize: 12 }}>
              <ExternalLink size={14} /> Open Public 3D Map
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
