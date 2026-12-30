import { Globe, Mail, Phone } from 'lucide-react';
import { INSTAGRAM_URL, whatsappUrl } from '../../lib/contact';

export default function PortalPartnerFooter() {
  return (
    <footer
      aria-label="Company and technology partner branding"
      style={{
        marginTop: 32,
        padding: '16px 20px',
        borderRadius: 16,
        border: '1px solid rgba(251, 146, 60, 0.22)',
        background: 'rgba(15, 20, 28, 0.88)',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        fontSize: 12.5,
        color: '#cbd5e1',
      }}
    >
      {/* Swastik Enterprises Company Info */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <img
          src={`${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`}
          alt="Swastik Enterprises"
          style={{
            width: 38,
            height: 38,
            borderRadius: 10,
            objectFit: 'cover',
            border: '1px solid rgba(251, 146, 60, 0.45)',
          }}
        />
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ color: '#ffffff', fontSize: 13.5 }}>Swastik Enterprises</strong>
            <span style={{ color: '#fb923c', fontSize: 11, fontWeight: 700 }}>· Interactive Plot Experiences</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 4, fontSize: 12, color: '#94a3b8' }}>
            <a
              href="https://www.swastiklands.online/"
              target="_blank"
              rel="noreferrer"
              style={{ color: '#fed7aa', display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
            >
              <Globe size={12} color="#fb923c" /> www.swastiklands.online
            </a>
            <a
              href={whatsappUrl('Hello Swastik Enterprises, I need assistance.')}
              target="_blank"
              rel="noreferrer"
              style={{ color: '#cbd5e1', display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
            >
              <Phone size={12} color="#fb923c" /> +91 98257 99754
            </a>
            <a
              href="mailto:care@swastiklands.online"
              style={{ color: '#cbd5e1', display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
            >
              <Mail size={12} color="#fb923c" /> care@swastiklands.online
            </a>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noreferrer"
              style={{ color: '#fb923c', textDecoration: 'none', fontWeight: 600 }}
            >
              Instagram
            </a>
          </div>
        </div>
      </div>

      {/* Technology Partner: Wixfox Technologies */}
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
          padding: '8px 14px',
          borderRadius: 12,
          border: '1px solid rgba(251, 146, 60, 0.3)',
          background: 'rgba(249, 115, 22, 0.08)',
        }}
      >
        <svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#1e293b" stroke="#fb923c" strokeWidth="1.5" />
          <path d="M7 9L12 22L16 14L20 22L25 9" stroke="#fb923c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div>
          <span style={{ display: 'block', fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#94a3b8' }}>
            Technology Partner
          </span>
          <strong style={{ color: '#ffffff', fontSize: 13 }}>Wixfox Technologies</strong>
        </div>
      </div>
    </footer>
  );
}
