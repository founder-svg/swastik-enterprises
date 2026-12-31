import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  ExternalLink,
  Instagram,
  Mail,
  MessageCircle,
  Phone,
  Sparkles,
  X,
} from 'lucide-react';
import { INSTAGRAM_URL, whatsappUrl } from '../../lib/contact';

const SWASTIK_LOGO = `${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`;

/**
 * Floating Swastik lead-capture icon with prompt:
 * "Do you want to create your own map? Click here"
 * Opens a compact modal with Apply Now (/onboard), Plans (/plans), and
 * direct contact options (WhatsApp, Call, Instagram, Email).
 */
export default function CreateMapFab() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [bubbleDismissed, setBubbleDismissed] = useState(false);

  const isEmbedded = typeof window !== 'undefined' && window.self !== window.top;
  const isViewer =
    pathname.startsWith('/viewer') || pathname.startsWith('/p/') || pathname.startsWith('/view/');
  const isInternal =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/super-admin') ||
    pathname.startsWith('/tech-support') ||
    pathname.startsWith('/technician') ||
    pathname.startsWith('/portal') ||
    pathname.startsWith('/customer') ||
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/verify-otp' ||
    pathname === '/onboard' ||
    pathname === '/create';

  if (isEmbedded || isInternal) return null;

  const waHref = whatsappUrl(
    'Hi Swastik Enterprises, I want to create my own interactive 3D plot map for my project.',
  );

  return (
    <>
      <div
        className={`cmf-wrap${isViewer ? ' is-viewer' : ''}`}
        role="region"
        aria-label="Create your own interactive map"
      >
        <button
          type="button"
          className="cmf-icon-btn"
          onClick={() => setOpen(true)}
          aria-label="Do you want to create your own map? Click here"
          title="Do you want to create your own map? Click here"
        >
          <img src={SWASTIK_LOGO} alt="Swastik" />
          <span className="cmf-pulse" aria-hidden="true" />
        </button>

        {!bubbleDismissed && (
          <div className="cmf-bubble">
            <button type="button" className="cmf-bubble-cta" onClick={() => setOpen(true)}>
              <span>Do you want to create your own map?</span>
              <strong>Click here</strong>
            </button>
            <button
              type="button"
              className="cmf-bubble-close"
              onClick={(e) => {
                e.stopPropagation();
                setBubbleDismissed(true);
              }}
              aria-label="Hide message"
              title="Hide message"
            >
              <X size={12} />
            </button>
          </div>
        )}
      </div>

      {open && (
        <div
          className="cmf-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cmf-title"
          onClick={() => setOpen(false)}
        >
          <div className="cmf-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cmf-modal-head">
              <div className="cmf-modal-brand">
                <img src={SWASTIK_LOGO} alt="Swastik" />
                <div>
                  <span className="cmf-kicker">
                    <Sparkles size={11} /> Swastik Interactive Maps
                  </span>
                  <h3 id="cmf-title">Create your own 3D plot map</h3>
                </div>
              </div>
              <button
                type="button"
                className="cmf-close-btn"
                onClick={() => setOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <p className="cmf-desc">
              Turn your approved layout into a shareable interactive satellite map with live plot
              status, your agency logo, gallery, brochure, and direct WhatsApp inquiries.
            </p>

            {/* Primary Apply Option */}
            <div className="cmf-primary-actions">
              <Link to="/onboard" className="cmf-btn-apply" onClick={() => setOpen(false)}>
                <span>Apply Now — Create Your Map</span>
                <ArrowRight size={16} />
              </Link>
              <Link to="/plans" className="cmf-btn-plans" onClick={() => setOpen(false)}>
                <span>View Plans &amp; Pricing</span>
              </Link>
            </div>

            <div className="cmf-divider">
              <span>Or contact our team directly</span>
            </div>

            {/* Direct Contact Options */}
            <div className="cmf-contact-grid">
              <a href={waHref} target="_blank" rel="noreferrer" className="cmf-contact-tile is-wa">
                <MessageCircle size={18} />
                <div>
                  <strong>WhatsApp</strong>
                  <small>+91 98257 99754</small>
                </div>
                <ExternalLink size={13} />
              </a>

              <a href="tel:+919825799754" className="cmf-contact-tile">
                <Phone size={18} />
                <div>
                  <strong>Call Us</strong>
                  <small>+91 98257 99754</small>
                </div>
              </a>

              <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" className="cmf-contact-tile is-ig">
                <Instagram size={18} />
                <div>
                  <strong>Instagram</strong>
                  <small>@swastik_by_shreeji</small>
                </div>
                <ExternalLink size={13} />
              </a>

              <a href="mailto:care@swastiklands.online" className="cmf-contact-tile">
                <Mail size={18} />
                <div>
                  <strong>Email</strong>
                  <small>care@swastiklands.online</small>
                </div>
              </a>
            </div>

            <div className="cmf-modal-foot">
              Powered by <strong>Swastik</strong> · Technology Partner:{' '}
              <a href="https://www.wixfox.com" target="_blank" rel="noreferrer">
                Wixfox Solutions
              </a>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .cmf-wrap {
          position: fixed;
          left: 20px;
          bottom: 20px;
          z-index: 35;
          display: flex;
          align-items: center;
          gap: 10px;
          max-width: calc(100vw - 40px);
          pointer-events: none;
        }
        .cmf-wrap.is-viewer {
          left: auto;
          right: 74px;
          top: 66px;
          bottom: auto;
          flex-direction: row-reverse;
          z-index: 10016;
        }
        .cmf-icon-btn,
        .cmf-bubble {
          pointer-events: auto;
        }
        .cmf-icon-btn {
          position: relative;
          width: 52px;
          height: 52px;
          padding: 0;
          border-radius: 50%;
          border: 2px solid rgba(251, 146, 60, 0.85);
          background: #ffffff;
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45), 0 0 0 4px rgba(249, 115, 22, 0.16);
          cursor: pointer;
          flex: none;
          display: grid;
          place-items: center;
          transition: transform 0.18s ease, box-shadow 0.18s ease;
        }
        .cmf-icon-btn:hover {
          transform: scale(1.07);
          box-shadow: 0 14px 34px rgba(0, 0, 0, 0.52), 0 0 0 6px rgba(249, 115, 22, 0.24);
        }
        .cmf-icon-btn img {
          width: 100%;
          height: 100%;
          border-radius: 50%;
          object-fit: cover;
          display: block;
        }
        .cmf-pulse {
          position: absolute;
          inset: -4px;
          border-radius: 50%;
          border: 2px solid rgba(251, 146, 60, 0.55);
          animation: cmf-ring 2.4s ease-out infinite;
          pointer-events: none;
        }
        @keyframes cmf-ring {
          0% { transform: scale(1); opacity: 0.7; }
          100% { transform: scale(1.32); opacity: 0; }
        }
        .cmf-bubble {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 10px 8px 13px;
          border-radius: 14px;
          border: 1px solid rgba(251, 146, 60, 0.45);
          background: rgba(16, 19, 25, 0.94);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          box-shadow: 0 14px 32px rgba(0, 0, 0, 0.45);
          color: #f8fafc;
          max-width: 245px;
        }
        .cmf-bubble-cta {
          border: 0;
          padding: 0;
          background: none;
          color: inherit;
          text-align: left;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          gap: 1px;
          line-height: 1.25;
        }
        .cmf-bubble-cta span {
          font-size: 11.5px;
          color: #e2e8f0;
          font-weight: 500;
        }
        .cmf-bubble-cta strong {
          font-size: 12px;
          color: #fb923c;
          font-weight: 800;
        }
        .cmf-bubble-close {
          border: 0;
          width: 20px;
          height: 20px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.1);
          color: #94a3b8;
          display: grid;
          place-items: center;
          cursor: pointer;
          flex: none;
          padding: 0;
        }
        .cmf-bubble-close:hover {
          color: #ffffff;
          background: rgba(255, 255, 255, 0.2);
        }

        /* Modal */
        .cmf-backdrop {
          position: fixed;
          inset: 0;
          z-index: 10120;
          background: rgba(5, 8, 12, 0.78);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          display: grid;
          place-items: center;
          padding: 16px;
        }
        .cmf-modal {
          width: min(460px, 100%);
          max-height: 90dvh;
          overflow-y: auto;
          border-radius: 20px;
          border: 1px solid rgba(251, 146, 60, 0.38);
          background: #12151c;
          color: #f8fafc;
          padding: 20px;
          box-shadow: 0 30px 80px rgba(0, 0, 0, 0.65);
        }
        .cmf-modal-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
        }
        .cmf-modal-brand {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .cmf-modal-brand img {
          width: 46px;
          height: 46px;
          border-radius: 50%;
          object-fit: cover;
          background: #ffffff;
          border: 2px solid rgba(251, 146, 60, 0.6);
          flex: none;
        }
        .cmf-kicker {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font: 600 10px 'DM Mono', monospace;
          text-transform: uppercase;
          letter-spacing: 0.1em;
          color: #fb923c;
        }
        .cmf-modal-head h3 {
          margin: 3px 0 0;
          font-size: 19px;
          line-height: 1.2;
          letter-spacing: -0.02em;
        }
        .cmf-close-btn {
          width: 34px;
          height: 34px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #cbd5e1;
          display: grid;
          place-items: center;
          cursor: pointer;
          flex: none;
        }
        .cmf-desc {
          margin: 14px 0 16px;
          color: #cbd5e1;
          font-size: 13px;
          line-height: 1.55;
        }
        .cmf-primary-actions {
          display: grid;
          gap: 9px;
        }
        .cmf-btn-apply {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 13px 16px;
          border-radius: 12px;
          background: linear-gradient(135deg, #f97316, #ea580c);
          color: #ffffff;
          font-size: 14px;
          font-weight: 800;
          text-decoration: none;
          box-shadow: 0 10px 26px rgba(234, 88, 12, 0.35);
          transition: transform 0.15s ease, filter 0.15s ease;
        }
        .cmf-btn-apply:hover {
          transform: translateY(-1px);
          filter: brightness(1.08);
        }
        .cmf-btn-plans {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 10px 14px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.05);
          color: #f1f5f9;
          font-size: 13px;
          font-weight: 700;
          text-decoration: none;
        }
        .cmf-btn-plans:hover {
          border-color: rgba(251, 146, 60, 0.55);
        }
        .cmf-divider {
          display: flex;
          align-items: center;
          gap: 10px;
          margin: 16px 0 12px;
          color: #94a3b8;
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }
        .cmf-divider::before,
        .cmf-divider::after {
          content: '';
          height: 1px;
          flex: 1;
          background: rgba(255, 255, 255, 0.12);
        }
        .cmf-contact-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 9px;
        }
        .cmf-contact-tile {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 11px 12px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: #f8fafc;
          text-decoration: none;
          min-width: 0;
          transition: border-color 0.15s ease, background 0.15s ease;
        }
        .cmf-contact-tile:hover {
          border-color: rgba(251, 146, 60, 0.55);
          background: rgba(255, 255, 255, 0.09);
        }
        .cmf-contact-tile.is-wa {
          background: rgba(22, 138, 68, 0.24);
          border-color: rgba(107, 227, 148, 0.45);
        }
        .cmf-contact-tile.is-ig {
          background: rgba(225, 48, 108, 0.16);
          border-color: rgba(232, 121, 168, 0.4);
        }
        .cmf-contact-tile > div {
          min-width: 0;
          flex: 1;
        }
        .cmf-contact-tile strong {
          display: block;
          font-size: 12.5px;
        }
        .cmf-contact-tile small {
          display: block;
          font-size: 10.5px;
          color: #cbd5e1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .cmf-contact-tile > svg:first-child {
          flex: none;
          color: #fb923c;
        }
        .cmf-contact-tile.is-wa > svg:first-child { color: #6be394; }
        .cmf-contact-tile.is-ig > svg:first-child { color: #f472b6; }
        .cmf-modal-foot {
          margin-top: 16px;
          padding-top: 12px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          font-size: 11px;
          color: #94a3b8;
          text-align: center;
        }
        .cmf-modal-foot strong { color: #fed7aa; }
        .cmf-modal-foot a { color: #fb923c; font-weight: 700; text-decoration: none; }

        /* Mobile tweaks: compact, zero collision with bottom-right WhatsApp/IG FABs or viewer controls */
        @media (max-width: 720px) {
          .cmf-wrap {
            left: 10px;
            bottom: calc(10px + env(safe-area-inset-bottom, 0px));
            gap: 6px;
          }
          .cmf-wrap.is-viewer {
            left: auto;
            right: 10px;
            top: 56px;
            bottom: auto;
          }
          .cmf-icon-btn {
            width: 42px;
            height: 42px;
          }
          .cmf-bubble {
            padding: 6px 8px 6px 10px;
            max-width: 175px;
            border-radius: 12px;
          }
          .cmf-wrap:not(.is-viewer) .cmf-bubble {
            position: absolute;
            left: 0;
            bottom: 50px;
            max-width: 195px;
          }
          .cmf-bubble-cta span {
            font-size: 10px;
          }
          .cmf-bubble-cta strong {
            font-size: 10.5px;
          }
          .cmf-contact-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </>
  );
}
