import { useEffect, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Info,
  Instagram,
  LocateFixed,
  MapPin,
  MessageCircle,
  Search,
  X,
} from 'lucide-react';
import {
  formatInstagramHandle,
  getBusinessProfileBySlug,
  normalizeInstagramUrl,
  subscribePlatformState,
  type CompanyWorkspace,
} from '../../services/platformStore';

const SWASTIK_LOGO = `${import.meta.env.BASE_URL}swastik-logo.png?v=20261231b`;

interface BusinessMapBarProps {
  projectSlug: string;
  fallbackName: string;
  fallbackLocation?: string;
  fallbackMapUrl?: string;
}

/**
 * Clickable white-label agency badge shown on every live project map.
 * Clicking the badge/pill opens a clean dark-glass popup modal containing
 * all client details & actions (Gallery, Search, Shreeji/Swastik, Brochure,
 * Info, Locate, WhatsApp, Instagram) plus Powered by Swastik & Wixfox Solutions.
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
  const [popupOpen, setPopupOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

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
  const brochureName = profile?.brochureName || 'Project Brochure';
  const gallery = profile?.gallery ?? [];

  const handleTriggerSearch = () => {
    setPopupOpen(false);
    window.setTimeout(() => {
      const searchInput = document.querySelector<HTMLInputElement>(
        '.viewer-search-input, .ui-search-input',
      );
      if (searchInput) {
        searchInput.focus();
        searchInput.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 80);
  };

  return (
    <>
      {/* Sleek clickable agency pill (top-left below compass on mobile, bottom-left on desktop) */}
      <div className="bmb-root" role="region" aria-label={`${agencyName} details`}>
        <button
          type="button"
          className="bmb-pill-trigger"
          onClick={() => setPopupOpen(true)}
          aria-expanded={popupOpen}
          title={`Open ${agencyName} details`}
        >
          <img src={logoUrl} alt="" className="bmb-pill-logo" />
          <span className="bmb-pill-name">{agencyName}</span>
          <ChevronDown size={14} className="bmb-pill-chev" />
        </button>
      </div>

      {/* Details Popup Modal (opens when user clicks the agency pill) */}
      {popupOpen && (
        <div
          className="bmb-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${agencyName} details`}
          onClick={() => setPopupOpen(false)}
        >
          <div className="bmb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="bmb-modal-head">
              <div className="bmb-brand">
                <img src={logoUrl} alt={agencyName} className="bmb-logo" />
                <div className="bmb-brand-text">
                  <strong>{agencyName}</strong>
                  {address && (
                    <span>
                      <MapPin size={12} /> {address}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="bmb-close-btn"
                onClick={() => setPopupOpen(false)}
                aria-label="Close details"
              >
                <X size={18} />
              </button>
            </div>

            {/* 2x3 Action Grid matching the marked map controls */}
            <div className="bmb-grid">
              <button
                type="button"
                className="bmb-grid-tile"
                onClick={() => {
                  setPopupOpen(false);
                  if (gallery.length > 0) setGalleryOpen(true);
                  else {
                    const btn = document.querySelector<HTMLButtonElement>('.viewer-action-grid button:first-child');
                    btn?.click();
                  }
                }}
              >
                <ImageIcon size={18} />
                <strong>Gallery</strong>
                <small>{gallery.length > 0 ? `${gallery.length} photos` : 'View photos'}</small>
              </button>

              <button type="button" className="bmb-grid-tile" onClick={handleTriggerSearch}>
                <Search size={18} />
                <strong>Search</strong>
                <small>Find any plot</small>
              </button>

              <a
                href="https://www.swastiklands.online/"
                target="_blank"
                rel="noreferrer"
                className="bmb-grid-tile"
              >
                <img src={SWASTIK_LOGO} alt="Swastik" className="bmb-tile-logo" />
                <strong>Shreeji</strong>
                <small>Swastik Maps</small>
              </a>

              {brochureUrl ? (
                <a href={brochureUrl} target="_blank" rel="noreferrer" className="bmb-grid-tile">
                  <FileText size={18} />
                  <strong>Brochure</strong>
                  <small>{brochureName}</small>
                </a>
              ) : (
                <button
                  type="button"
                  className="bmb-grid-tile"
                  onClick={() => {
                    setPopupOpen(false);
                    const btn = document.querySelector<HTMLButtonElement>('.viewer-action-grid button[title*="Brochure"], .viewer-action-grid button[title*="Document"]');
                    btn?.click();
                  }}
                >
                  <FileText size={18} />
                  <strong>Brochure</strong>
                  <small>Project PDF</small>
                </button>
              )}

              <button
                type="button"
                className="bmb-grid-tile"
                onClick={() => {
                  setPopupOpen(false);
                  setInfoOpen(true);
                }}
              >
                <Info size={18} />
                <strong>Info</strong>
                <small>Project details</small>
              </button>

              {mapUrl ? (
                <a href={mapUrl} target="_blank" rel="noreferrer" className="bmb-grid-tile">
                  <LocateFixed size={18} />
                  <strong>Locate</strong>
                  <small>Google Maps</small>
                </a>
              ) : (
                <button
                  type="button"
                  className="bmb-grid-tile"
                  onClick={() => {
                    setPopupOpen(false);
                    const btn = document.querySelector<HTMLButtonElement>('.viewer-action-grid button[title*="Locate"], .viewer-action-grid button[title*="GPS"]');
                    btn?.click();
                  }}
                >
                  <LocateFixed size={18} />
                  <strong>Locate</strong>
                  <small>GPS Location</small>
                </button>
              )}
            </div>

            {/* Direct WhatsApp & Instagram Row */}
            {(waHref || igUrl) && (
              <div className="bmb-social-row">
                {waHref && (
                  <a href={waHref} target="_blank" rel="noreferrer" className="bmb-social-btn is-wa">
                    <MessageCircle size={15} /> WhatsApp Inquiry
                  </a>
                )}
                {igUrl && (
                  <a href={igUrl} target="_blank" rel="noreferrer" className="bmb-social-btn is-ig">
                    <Instagram size={15} /> {igHandle || 'Instagram'}
                  </a>
                )}
              </div>
            )}

            {/* Mandatory dual branding */}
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
                  <small>Technology Partner:</small> <strong>Wixfox Solutions</strong>
                </span>
                <ExternalLink size={10} />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Project Info Modal */}
      {infoOpen && (
        <div className="bmb-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setInfoOpen(false)}>
          <div className="bmb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="bmb-modal-head">
              <div className="bmb-brand">
                <Building2 size={22} color="#fb923c" />
                <div className="bmb-brand-text">
                  <strong>{agencyName}</strong>
                  <span>Project Information</span>
                </div>
              </div>
              <button type="button" className="bmb-close-btn" onClick={() => setInfoOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            {address && (
              <p className="bmb-info-line">
                <MapPin size={14} /> {address}
              </p>
            )}
            <div className="bmb-social-row">
              {waHref && (
                <a href={waHref} target="_blank" rel="noreferrer" className="bmb-social-btn is-wa">
                  <MessageCircle size={15} /> WhatsApp
                </a>
              )}
              {mapUrl && (
                <a href={mapUrl} target="_blank" rel="noreferrer" className="bmb-social-btn">
                  <LocateFixed size={15} /> Open Google Maps
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Site Gallery Lightbox Modal */}
      {galleryOpen && (
        <div className="bmb-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setGalleryOpen(false)}>
          <div className="bmb-modal bmb-modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="bmb-modal-head">
              <div>
                <small className="bmb-eyebrow">{agencyName}</small>
                <h3 className="bmb-gal-title">Site Gallery ({gallery.length})</h3>
              </div>
              <button type="button" className="bmb-close-btn" onClick={() => setGalleryOpen(false)} aria-label="Close gallery">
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
          z-index: 10012;
          pointer-events: none;
        }
        .bmb-pill-trigger {
          pointer-events: auto;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 7px 13px 7px 7px;
          border-radius: 999px;
          border: 1.5px solid rgba(251, 146, 60, 0.55);
          background: rgba(15, 18, 24, 0.92);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          color: #ffffff;
          font-size: 13px;
          font-weight: 800;
          letter-spacing: -0.01em;
          box-shadow: 0 12px 28px rgba(0, 0, 0, 0.48);
          cursor: pointer;
          max-width: min(320px, calc(100vw - 32px));
          transition: transform 0.15s ease, border-color 0.15s ease;
        }
        .bmb-pill-trigger:hover {
          transform: translateY(-1px);
          border-color: #fb923c;
        }
        .bmb-pill-logo {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          object-fit: cover;
          background: #ffffff;
          flex: none;
        }
        .bmb-pill-name {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .bmb-pill-chev {
          color: #fb923c;
          flex: none;
        }
        .bmb-modal-backdrop {
          position: fixed;
          inset: 0;
          z-index: 10110;
          background: rgba(5, 8, 12, 0.8);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          display: grid;
          place-items: center;
          padding: 16px;
        }
        .bmb-modal {
          width: min(460px, 100%);
          max-height: 88dvh;
          overflow-y: auto;
          border-radius: 22px;
          border: 1.5px solid rgba(251, 146, 60, 0.45);
          background: #131720;
          padding: 20px;
          color: #f8fafc;
          box-shadow: 0 30px 80px rgba(0, 0, 0, 0.7);
          display: grid;
          gap: 14px;
        }
        .bmb-modal-wide {
          width: min(760px, 100%);
        }
        .bmb-modal-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
        }
        .bmb-brand {
          display: flex;
          align-items: center;
          gap: 11px;
          min-width: 0;
        }
        .bmb-logo {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          object-fit: cover;
          background: #ffffff;
          border: 1.5px solid rgba(251, 146, 60, 0.5);
          flex: none;
        }
        .bmb-brand-text {
          min-width: 0;
        }
        .bmb-brand-text strong {
          display: block;
          font-size: 16px;
          color: #ffffff;
        }
        .bmb-brand-text span {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 12px;
          color: #94a3b8;
          margin-top: 2px;
        }
        .bmb-brand-text svg { color: #fb923c; flex: none; }
        .bmb-close-btn {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #f8fafc;
          display: grid;
          place-items: center;
          cursor: pointer;
          flex: none;
        }
        .bmb-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 9px;
        }
        .bmb-grid-tile {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          padding: 13px 8px;
          border-radius: 14px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #f8fafc;
          text-decoration: none;
          cursor: pointer;
          text-align: center;
          min-height: 78px;
          transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
        }
        .bmb-grid-tile:hover {
          background: rgba(249, 115, 22, 0.18);
          border-color: rgba(251, 146, 60, 0.6);
          transform: translateY(-1px);
        }
        .bmb-grid-tile svg {
          color: #fb923c;
        }
        .bmb-tile-logo {
          width: 22px;
          height: 22px;
          border-radius: 999px;
          object-fit: cover;
          background: #fff;
        }
        .bmb-grid-tile strong {
          font-size: 12.5px;
          color: #ffffff;
        }
        .bmb-grid-tile small {
          font-size: 10px;
          color: #94a3b8;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 100%;
        }
        .bmb-social-row {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
          gap: 8px;
        }
        .bmb-social-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          padding: 11px 12px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 700;
          text-decoration: none;
        }
        .bmb-social-btn.is-wa {
          background: #16a34a;
          border-color: rgba(134, 239, 172, 0.5);
        }
        .bmb-social-btn.is-ig {
          background: linear-gradient(120deg, #833ab4, #e1306c, #f77737);
          border-color: rgba(232, 121, 168, 0.45);
        }
        .bmb-info-line {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          margin: 0;
          color: #cbd5e1;
          font-size: 13px;
          line-height: 1.5;
        }
        .bmb-info-line svg { color: #fb923c; flex: none; margin-top: 2px; }
        .bmb-partner-badge {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 8px 12px;
          border-radius: 12px;
          border: 1px solid rgba(251, 146, 60, 0.25);
          background: rgba(10, 14, 20, 0.72);
          color: #cbd5e1;
          font-size: 11px;
        }
        .bmb-partner-item {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          color: #cbd5e1;
          text-decoration: none;
        }
        .bmb-partner-item img {
          width: 17px;
          height: 17px;
          border-radius: 999px;
          object-fit: cover;
        }
        .bmb-partner-item small { color: #94a3b8; }
        .bmb-partner-item strong { color: #fed7aa; }
        .bmb-partner-sep { color: #64748b; }
        .bmb-eyebrow {
          color: #fb923c;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }
        .bmb-gal-title { margin: 2px 0 0; font-size: 18px; }
        .bmb-gallery-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
          gap: 10px;
        }
        .bmb-gallery-item {
          margin: 0;
          border-radius: 12px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.12);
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
        @media (max-width: 720px) {
          .bmb-root {
            top: 88px;
            left: 10px;
            right: auto;
            bottom: auto;
          }
          .bmb-pill-trigger {
            font-size: 11.5px;
            padding: 5px 10px 5px 5px;
            max-width: min(240px, calc(100vw - 80px));
          }
          .bmb-pill-logo {
            width: 24px;
            height: 24px;
          }
          .bmb-modal-backdrop {
            align-items: end;
            padding: 0;
          }
          .bmb-modal {
            width: 100%;
            border-radius: 24px 24px 0 0;
            border-bottom: 0;
            padding: 20px 16px calc(24px + env(safe-area-inset-bottom, 0px));
          }
        }
      `}</style>
    </>
  );
}
