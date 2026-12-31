import { useEffect, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Instagram,
  MapPin,
  MessageCircle,
  X,
} from 'lucide-react';
import {
  formatInstagramHandle,
  getBusinessProfileBySlug,
  normalizeInstagramUrl,
  subscribePlatformState,
  type CompanyWorkspace,
} from '../../services/platformStore';

const SWASTIK_LOGO = `${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`;

interface BusinessMapBarProps {
  projectSlug: string;
  fallbackName: string;
  fallbackLocation?: string;
  fallbackMapUrl?: string;
}

/**
 * Professional white-label business overlay shown on every live project map.
 * - Desktop: sleek bottom-left card + dual partner badge.
 * - Mobile (<=720px): ultra-compact collapsible top pill right beside the
 *   compass so it NEVER overlaps the map controls or selected plot sheet.
 */
export default function BusinessMapBar({
  projectSlug,
  fallbackName,
  fallbackLocation,
  fallbackMapUrl,
}: BusinessMapBarProps) {
  const [profile, setProfile] = useState<CompanyWorkspace | undefined>(() =>
    getBusinessProfileBySlug(projectSlug),
  );
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);

  useEffect(() => {
    setProfile(getBusinessProfileBySlug(projectSlug));
    return subscribePlatformState(() => {
      setProfile(getBusinessProfileBySlug(projectSlug));
    });
  }, [projectSlug]);

  const agencyName = profile?.companyName || fallbackName;
  const logoUrl = profile?.logoUrl || SWASTIK_LOGO;
  const address = profile?.address || fallbackLocation || '';
  const mapUrl = profile?.locationUrl || fallbackMapUrl || '';
  const cleanWa = (profile?.whatsappNumber || '').replace(/[^\d]/g, '');
  const waHref = cleanWa
    ? `https://wa.me/${cleanWa}?text=${encodeURIComponent(
        profile?.whatsappMessage || `Hi ${agencyName}, I would like plot details.`,
      )}`
    : '';
  const igUrl = profile?.instagramUrl ? normalizeInstagramUrl(profile.instagramUrl) : '';
  const igHandle = profile?.instagramUrl ? formatInstagramHandle(profile.instagramUrl) : '';
  const brochureUrl = profile?.brochureUrl || '';
  const brochureName = profile?.brochureName || 'Brochure';
  const gallery = profile?.gallery ?? [];

  return (
    <>
      <div
        className={`bmb-root${mobileExpanded ? ' is-mobile-expanded' : ''}`}
        role="region"
        aria-label={`${agencyName} business details`}
      >
        {/* Mobile compact toggle trigger (hidden on desktop) */}
        <button
          type="button"
          className="bmb-mobile-chip"
          onClick={() => setMobileExpanded((v) => !v)}
          aria-expanded={mobileExpanded}
        >
          <img src={logoUrl} alt="" />
          <span className="bmb-mobile-chip-name">{agencyName}</span>
          {mobileExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>

        {/* Full business card (always visible on desktop, expandable on mobile) */}
        <div className="bmb-card">
          <div className="bmb-brand">
            <img src={logoUrl} alt={agencyName} className="bmb-logo" />
            <div className="bmb-brand-text">
              <strong>{agencyName}</strong>
              {address && (
                <span>
                  <MapPin size={11} /> {address}
                </span>
              )}
            </div>
            <button
              type="button"
              className="bmb-mobile-close"
              onClick={() => setMobileExpanded(false)}
              aria-label="Collapse business card"
            >
              <X size={14} />
            </button>
          </div>

          <div className="bmb-actions">
            {waHref && (
              <a href={waHref} target="_blank" rel="noreferrer" className="bmb-btn is-wa" title="Chat on WhatsApp">
                <MessageCircle size={13} /> <span>WhatsApp</span>
              </a>
            )}
            {igUrl && (
              <a href={igUrl} target="_blank" rel="noreferrer" className="bmb-btn" title={igHandle || 'Instagram'}>
                <Instagram size={13} /> <span>{igHandle || 'Instagram'}</span>
              </a>
            )}
            {mapUrl && (
              <a href={mapUrl} target="_blank" rel="noreferrer" className="bmb-btn" title="Open location on Google Maps">
                <MapPin size={13} /> <span>Location</span>
              </a>
            )}
            {brochureUrl && (
              <a href={brochureUrl} target="_blank" rel="noreferrer" className="bmb-btn" title={brochureName}>
                <FileText size={13} /> <span>Brochure</span>
              </a>
            )}
            {gallery.length > 0 && (
              <button type="button" className="bmb-btn" onClick={() => setGalleryOpen(true)}>
                <ImageIcon size={13} /> <span>Gallery ({gallery.length})</span>
              </button>
            )}
            {!waHref && !igUrl && !mapUrl && !brochureUrl && gallery.length === 0 && (
              <span className="bmb-empty">
                <Building2 size={12} /> Configure in Profile module
              </span>
            )}
          </div>
        </div>

        {/* Mandatory dual branding: Powered by Swastik + Technology Partner: Wixfox Solutions */}
        <div className="bmb-partner-badge" aria-label="Powered by Swastik and Technology Partner Wixfox Solutions">
          <span className="bmb-partner-item">
            <img src={SWASTIK_LOGO} alt="Swastik" />
            <span>
              <small>Powered by</small> <strong>Swastik</strong>
            </span>
          </span>
          <span className="bmb-partner-sep" aria-hidden="true">·</span>
          <a
            href="https://www.wixfox.com"
            target="_blank"
            rel="noreferrer"
            className="bmb-partner-item"
          >
            <span>
              <small>Tech Partner:</small> <strong>Wixfox Solutions</strong>
            </span>
            <ExternalLink size={10} />
          </a>
        </div>
      </div>

      {/* Site Gallery Lightbox Modal */}
      {galleryOpen && (
        <div className="bmb-modal-backdrop" role="dialog" aria-modal="true" aria-label={`${agencyName} Gallery`}>
          <div className="bmb-modal">
            <div className="bmb-modal-head">
              <div>
                <small>{agencyName}</small>
                <h3>Site Gallery ({gallery.length})</h3>
              </div>
              <button type="button" onClick={() => setGalleryOpen(false)} aria-label="Close gallery">
                <X size={18} />
              </button>
            </div>
            <div className="bmb-gallery-grid">
              {gallery.map((photo) => (
                <figure key={photo.id} className="bmb-gallery-item">
                  <img src={photo.url} alt={photo.title} />
                  <figcaption>{photo.title}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
      )}

      <style>{`
        .bmb-root {
          position: fixed;
          left: 16px;
          bottom: 16px;
          z-index: 9990;
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 7px;
          max-width: min(560px, calc(100vw - 540px));
          pointer-events: none;
        }
        .bmb-card, .bmb-partner-badge, .bmb-mobile-chip {
          pointer-events: auto;
        }
        .bmb-mobile-chip, .bmb-mobile-close {
          display: none;
        }
        .bmb-card {
          display: flex;
          flex-direction: column;
          gap: 9px;
          padding: 10px 12px;
          border-radius: 14px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(15, 18, 24, 0.88);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          box-shadow: 0 16px 36px rgba(0, 0, 0, 0.45);
          color: #f8fafc;
        }
        .bmb-brand {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }
        .bmb-logo {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          object-fit: cover;
          background: #ffffff;
          border: 1px solid rgba(251, 146, 60, 0.45);
          flex: none;
        }
        .bmb-brand-text {
          min-width: 0;
          flex: 1;
        }
        .bmb-brand-text strong {
          display: block;
          font-size: 13px;
          font-weight: 800;
          letter-spacing: -0.01em;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .bmb-brand-text span {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 11px;
          color: #cbd5e1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .bmb-brand-text svg { color: #fb923c; flex: none; }
        .bmb-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .bmb-empty {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          color: #94a3b8;
          font-size: 11px;
        }
        .bmb-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 6px 10px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #f1f5f9;
          font-size: 11px;
          font-weight: 700;
          text-decoration: none;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .bmb-btn:hover {
          background: rgba(251, 146, 60, 0.22);
          border-color: rgba(251, 146, 60, 0.55);
          color: #ffffff;
        }
        .bmb-btn.is-wa {
          background: rgba(22, 138, 68, 0.88);
          border-color: rgba(107, 227, 148, 0.55);
          color: #ffffff;
        }
        .bmb-btn.is-wa:hover {
          background: #16a34a;
        }
        .bmb-partner-badge {
          display: inline-flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
          padding: 5px 11px;
          border-radius: 999px;
          border: 1px solid rgba(251, 146, 60, 0.28);
          background: rgba(12, 15, 20, 0.88);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          color: #cbd5e1;
          font-size: 10.5px;
          box-shadow: 0 8px 22px rgba(0, 0, 0, 0.35);
        }
        .bmb-partner-item {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          color: #cbd5e1;
          text-decoration: none;
        }
        .bmb-partner-item img {
          width: 16px;
          height: 16px;
          border-radius: 999px;
          object-fit: cover;
        }
        .bmb-partner-item small { color: #94a3b8; font-size: 10px; }
        .bmb-partner-item strong { color: #fed7aa; font-weight: 700; }
        .bmb-partner-sep { color: #64748b; }
        .bmb-modal-backdrop {
          position: fixed;
          inset: 0;
          z-index: 10090;
          background: rgba(5, 8, 12, 0.84);
          backdrop-filter: blur(8px);
          display: grid;
          place-items: center;
          padding: 16px;
        }
        .bmb-modal {
          width: min(760px, 100%);
          max-height: 85dvh;
          overflow-y: auto;
          border-radius: 18px;
          border: 1px solid rgba(251, 146, 60, 0.35);
          background: #12161e;
          padding: 18px;
          color: #f8fafc;
          box-shadow: 0 28px 72px rgba(0, 0, 0, 0.65);
        }
        .bmb-modal-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 14px;
        }
        .bmb-modal-head small { color: #fb923c; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; }
        .bmb-modal-head h3 { margin: 2px 0 0; font-size: 18px; }
        .bmb-modal-head button {
          border: 1px solid rgba(255,255,255,0.16);
          background: rgba(255,255,255,0.06);
          color: #f8fafc;
          border-radius: 9px;
          width: 36px;
          height: 36px;
          display: grid;
          place-items: center;
          cursor: pointer;
        }
        .bmb-gallery-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
          gap: 10px;
        }
        .bmb-gallery-item {
          margin: 0;
          border-radius: 12px;
          overflow: hidden;
          border: 1px solid rgba(255,255,255,0.12);
          background: #0b0f14;
        }
        .bmb-gallery-item img {
          width: 100%;
          height: 140px;
          object-fit: cover;
          display: block;
        }
        .bmb-gallery-item figcaption {
          padding: 7px 9px;
          font-size: 11.5px;
          color: #e2e8f0;
        }
        /* Narrow tablet: keep clear of right dock */
        @media (max-width: 980px) and (min-width: 721px) {
          .bmb-root {
            max-width: min(360px, calc(100vw - 440px));
          }
        }
        /* Mobile: move to sleek collapsible pill right below brand, NEVER overlapping bottom dock or PlotInspectorCard */
        @media (max-width: 720px) {
          .bmb-root {
            top: 84px;
            left: 10px;
            right: auto;
            bottom: auto;
            max-width: calc(100vw - 20px);
            z-index: 10018;
          }
          .bmb-mobile-chip {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 5px 10px 5px 6px;
            border-radius: 999px;
            border: 1px solid rgba(251, 146, 60, 0.42);
            background: rgba(15, 18, 24, 0.9);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            color: #ffffff;
            font-size: 11.5px;
            font-weight: 700;
            box-shadow: 0 8px 20px rgba(0, 0, 0, 0.4);
            cursor: pointer;
            max-width: min(260px, calc(100vw - 24px));
          }
          .bmb-mobile-chip img {
            width: 22px;
            height: 22px;
            border-radius: 999px;
            object-fit: cover;
            background: #fff;
            flex: none;
          }
          .bmb-mobile-chip-name {
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .bmb-card {
            display: none;
            width: min(330px, calc(100vw - 20px));
            padding: 10px;
          }
          .bmb-root.is-mobile-expanded .bmb-card {
            display: flex;
          }
          .bmb-mobile-close {
            display: grid;
            place-items: center;
            width: 28px;
            height: 28px;
            border-radius: 8px;
            border: 1px solid rgba(255, 255, 255, 0.14);
            background: rgba(255, 255, 255, 0.08);
            color: #e2e8f0;
            cursor: pointer;
            flex: none;
          }
          .bmb-partner-badge {
            display: none;
          }
          .bmb-root.is-mobile-expanded .bmb-partner-badge {
            display: inline-flex;
            font-size: 9.5px;
            padding: 4px 9px;
          }
          .bmb-btn {
            padding: 5px 9px;
            font-size: 11px;
          }
        }
      `}</style>
    </>
  );
}
