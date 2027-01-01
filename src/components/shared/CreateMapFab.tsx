import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  ExternalLink,
  Instagram,
  Mail,
  MessageCircle,
  Phone,
  Send,
  Sparkles,
  Zap,
  X,
} from 'lucide-react';
import { INSTAGRAM_URL, whatsappUrl } from '../../lib/contact';

const SWASTIK_LOGO = `${import.meta.env.BASE_URL}swastik-logo.png?v=20261231b`;
// Instant inline SVG fallback of the upright right-facing Hindu Swastika on white circle
const SWASTIK_FALLBACK_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="56" fill="#fff" stroke="#2a2a2f" stroke-width="6"/><g fill="none" stroke="#d9534f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M60 32v56M32 60h56M60 32h26M88 60v26M60 88H34M32 60V34"/></g><circle cx="46" cy="46" r="4.5" fill="#d9534f"/><circle cx="74" cy="46" r="4.5" fill="#d9534f"/><circle cx="46" cy="74" r="4.5" fill="#d9534f"/><circle cx="74" cy="74" r="4.5" fill="#d9534f"/></svg>',
  );

type Lang = 'en' | 'hi' | 'gu';

const COPY: Record<
  Lang,
  {
    code: string;
    label: string;
    bubbleQ: string;
    bubbleCta: string;
    kicker: string;
    title: string;
    desc: string;
    customMsgLabel: string;
    defaultMsg: string;
    sendWa: string;
    applyBtn: string;
    plansBtn: string;
    orDirect: string;
    callLabel: string;
    igLabel: string;
    emailLabel: string;
    online: string;
    bubbleTitle: string;
    bubbleTrust: string;
    miniCta: string;
    chipsLabel: string;
    strip: [string, string, string];
    chips: Array<{ label: string; msg: string }>;
  }
> = {
  en: {
    code: 'EN',
    label: 'English',
    bubbleQ: 'Do you want your project 3D map?',
    bubbleCta: 'Click here',
    kicker: 'Swastik Interactive 3D Maps',
    title: 'Get your project 3D plot map',
    desc: 'Turn your approved layout into a shareable satellite map with live plot status, your agency logo, gallery, brochure, and instant WhatsApp leads.',
    customMsgLabel: 'Your message (editable)',
    defaultMsg:
      'Hi Swastik Enterprises, I want to create a 3D interactive plot map for my project. Please share details & pricing.',
    sendWa: 'Send message on WhatsApp',
    applyBtn: 'Apply Now — Create Your 3D Map',
    plansBtn: 'View Plans & Pricing',
    orDirect: 'Or contact us directly',
    callLabel: 'Call Us',
    igLabel: 'Instagram',
    emailLabel: 'Email',
    online: 'Online now · replies in ~5 min',
    bubbleTitle: 'Want a 3D map like this?',
    bubbleTrust: 'Free demo map · Live in 24 hours',
    miniCta: 'Free 3D Map',
    chipsLabel: 'Quick enquiry — tap a topic to prefill your message',
    strip: ['Live in 24 hours', 'Free demo map', 'Replies in ~5 min'],
    chips: [
      { label: 'Price & plans', msg: 'Hi Swastik Enterprises, please share the price and plan details for a 3D interactive plot map for my project.' },
      { label: 'Book free demo', msg: 'Hi Swastik Enterprises, I would like to book a FREE demo of the 3D plot map for my project. Please suggest a convenient time.' },
      { label: 'Call me back', msg: 'Hi Swastik Enterprises, please call me back about the 3D plot map service. My project name and location: ' },
      { label: 'Get brochure', msg: 'Hi Swastik Enterprises, please send the 3D map service brochure and a few live sample project links.' },
    ],
  },
  hi: {
    code: 'हि',
    label: 'हिंदी',
    bubbleQ: 'क्या आप अपने प्रोजेक्ट का 3D मैप बनवाना चाहते हैं?',
    bubbleCta: 'यहाँ क्लिक करें',
    kicker: 'स्वस्तिक इंटरैक्टिव 3D मैप्स',
    title: 'अपने प्रोजेक्ट का 3D प्लॉट मैप बनवाएं',
    desc: 'अपने अप्रूव्ड लेआउट को लाइव प्लॉट स्टेटस, आपकी एजेंसी का लोगो, गैलरी, ब्रोशर और WhatsApp इंक्वायरी के साथ शानदार 3D सैटेलाइट मैप में बदलें।',
    customMsgLabel: 'अपना संदेश लिखें',
    defaultMsg:
      'नमस्ते स्वास्तिक एंटरप्राइजेज, मैं अपने प्रोजेक्ट का 3D इंटरैक्टिव प्लॉट मैप बनवाना चाहता/चाहती हूँ। कृपया जानकारी और प्राइसिंग साझा करें।',
    sendWa: 'WhatsApp पर संदेश भेजें',
    applyBtn: 'अभी अप्लाई करें — अपना 3D मैप बनवाएं',
    plansBtn: 'प्लान्स और प्राइसिंग देखें',
    orDirect: 'या सीधे संपर्क करें',
    callLabel: 'कॉल करें',
    igLabel: 'इंस्टाग्राम',
    emailLabel: 'ईमेल',
    online: 'अभी ऑनलाइन · ~5 मिनट में जवाब',
    bubbleTitle: 'ऐसा 3D मैप चाहिए?',
    bubbleTrust: 'फ्री डेमो मैप · 24 घंटे में तैयार',
    miniCta: 'फ्री 3D मैप',
    chipsLabel: 'तुरंत पूछताछ — विषय चुनें, संदेश अपने आप भर जाएगा',
    strip: ['24 घंटे में लाइव', 'फ्री डेमो मैप', '~5 मिनट में जवाब'],
    chips: [
      { label: 'प्राइस और प्लान', msg: 'नमस्ते स्वास्तिक एंटरप्राइजेज, कृपया मेरे प्रोजेक्ट के 3D इंटरैक्टिव प्लॉट मैप की कीमत और प्लान विवरण साझा करें।' },
      { label: 'फ्री डेमो बुक करें', msg: 'नमस्ते स्वास्तिक एंटरप्राइजेज, मैं अपने प्रोजेक्ट के 3D प्लॉट मैप का फ्री डेमो बुक करना चाहता/चाहती हूँ। कृपया समय बताएं।' },
      { label: 'कॉल बैक करें', msg: 'नमस्ते स्वास्तिक एंटरप्राइजेज, कृपया 3D प्लॉट मैप सेवा के बारे में मुझे कॉल बैक करें। मेरे प्रोजेक्ट का नाम और स्थान: ' },
      { label: 'ब्रोशर भेजें', msg: 'नमस्ते स्वास्तिक एंटरप्राइजेज, कृपया 3D मैप सेवा ब्रोशर और कुछ लाइव सैंपल प्रोजेक्ट लिंक भेजें।' },
    ],
  },
  gu: {
    code: 'ગુ',
    label: 'ગુજરાતી',
    bubbleQ: 'શું તમે તમારા પ્રોજેક્ટનો 3D મેપ બનાવવા માંગો છો?',
    bubbleCta: 'અહીં ક્લિક કરો',
    kicker: 'સ્વસ્તિક ઇન્ટરેક્ટિવ 3D મેપ્સ',
    title: 'તમારા પ્રોજેક્ટનો 3D પ્લોટ મેપ બનાવો',
    desc: 'તમારા મંજૂર લેઆઉટને લાઈવ પ્લોટ સ્ટેટસ, તમારી એજન્સીના લોગો, ગેલેરી, બ્રોશર અને સીધા WhatsApp ઇન્ક્વાયરી સાથે 3D સેટેલાઇટ મેપમાં બદલો.',
    customMsgLabel: 'તમારો સંદેશ લખો',
    defaultMsg:
      'નમસ્તે સ્વસ્તિક એન્ટરપ્રાઇઝ, હું મારા પ્રોજેક્ટનો 3D ઇન્ટરેક્ટિવ પ્લોટ મેપ બનાવવા માંગુ છું. કૃપા કરીને વિગતો અને કિંમત જણાવો.',
    sendWa: 'WhatsApp પર સંદેશ મોકલો',
    applyBtn: 'હવે અપ્લાય કરો — 3D મેપ બનાવો',
    plansBtn: 'પ્લાન્સ અને કિંમત જુઓ',
    orDirect: 'અથવા સીધો સંપર્ક કરો',
    callLabel: 'કૉલ કરો',
    igLabel: 'ઇન્સ્ટાગ્રામ',
    emailLabel: 'ઈમેલ',
    online: 'હમણાં ઓનલાઇન · ~5 મિનિટમાં જવાબ',
    bubbleTitle: 'આવો 3D મેપ જોઈએ?',
    bubbleTrust: 'ફ્રી ડેમો મેપ · 24 કલાકમાં તૈયાર',
    miniCta: 'ફ્રી 3D મેપ',
    chipsLabel: 'ઝટપટ પૂછપરછ — વિષય પસંદ કરો, સંદેશ આપમેળે ભરાશે',
    strip: ['24 કલાકમાં લાઇવ', 'ફ્રી ડેમો મેપ', '~5 મિનિટમાં જવાબ'],
    chips: [
      { label: 'કિંમત અને પ્લાન', msg: 'નમસ્તે સ્વસ્તિક એન્ટરપ્રાઇઝ, કૃપા કરીને મારા પ્રોજેક્ટના 3D ઇન્ટરેક્ટિવ પ્લોટ મેપની કિંમત અને પ્લાન વિગતો મોકલો.' },
      { label: 'ફ્રી ડેમો બુક કરો', msg: 'નમસ્તે સ્વસ્તિક એન્ટરપ્રાઇઝ, હું મારા પ્રોજેક્ટના 3D પ્લોટ મેપનું ફ્રી ડેમો બુક કરવા માંગુ છું. કૃપા કરીને સમય જણાવો.' },
      { label: 'કૉલ બેક કરો', msg: 'નમસ્તે સ્વસ્તિક એન્ટરપ્રાઇઝ, કૃપા કરીને 3D પ્લોટ મેપ સેવા વિશે મને કૉલ બેક કરો. મારા પ્રોજેક્ટનું નામ અને સ્થાન: ' },
      { label: 'બ્રોશર મોકલો', msg: 'નમસ્તે સ્વસ્તિક એન્ટરપ્રાઇઝ, કૃપા કરીને 3D મેપ સેવા બ્રોશર અને થોડા લાઇવ સેમ્પલ પ્રોજેક્ટ લિંક્સ મોકલો.' },
    ],
  },
};

const LANG_ORDER: Lang[] = ['en', 'hi', 'gu'];
const FAB_POS_KEY = 'swastik_fab_pos_v1';

interface FabPos {
  left: number;
  top: number;
}

const loadFabPos = (): FabPos | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FAB_POS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as FabPos;
    if (Number.isFinite(p?.left) && Number.isFinite(p?.top)) return p;
    return null;
  } catch {
    return null;
  }
};

/**
 * High-CTR, draggable, glowing floating Swastik icon with 3-language rotating CTA
 * (English / Hindi / Gujarati). Slides in from the right edge when opening the site.
 */
export default function CreateMapFab() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [bubbleDismissed, setBubbleDismissed] = useState(false);
  const [lang, setLang] = useState<Lang>('en');
  const [autoRotate, setAutoRotate] = useState(true);
  const [customMessage, setCustomMessage] = useState(COPY.en.defaultMsg);
  const [msgEdited, setMsgEdited] = useState(false);
  const [pos, setPos] = useState<FabPos | null>(() => loadFabPos());
  const [dragging, setDragging] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Clamp saved position if viewport resizes
  useEffect(() => {
    const clamp = () => {
      setPos((prev) => {
        if (!prev || !wrapRef.current) return prev;
        const rect = wrapRef.current.getBoundingClientRect();
        const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
        const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
        const nextLeft = Math.min(Math.max(8, prev.left), maxLeft);
        const nextTop = Math.min(Math.max(8, prev.top), maxTop);
        return nextLeft === prev.left && nextTop === prev.top ? prev : { left: nextLeft, top: nextTop };
      });
    };
    window.addEventListener('resize', clamp);
    return () => window.removeEventListener('resize', clamp);
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      moved: false,
    };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const ds = dragStateRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;
    if (!ds.moved && Math.hypot(dx, dy) > 6) {
      ds.moved = true;
      setDragging(true);
    }
    if (!ds.moved || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
    setPos({
      left: Math.min(Math.max(8, ds.origLeft + dx), maxLeft),
      top: Math.min(Math.max(8, ds.origTop + dy), maxTop),
    });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const ds = dragStateRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    if (ds.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
      setPos((current) => {
        if (current) {
          try {
            window.localStorage.setItem(FAB_POS_KEY, JSON.stringify(current));
          } catch {}
        }
        return current;
      });
    }
    dragStateRef.current = null;
    setDragging(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
  };

  const handleOpenClick = () => {
    if (suppressClickRef.current) return;
    setOpen(true);
  };

  // Auto-rotate bubble language every 4s until user picks a language manually or opens modal
  useEffect(() => {
    if (!autoRotate || open || bubbleDismissed || collapsed) return undefined;
    const timer = window.setInterval(() => {
      setLang((prev) => LANG_ORDER[(LANG_ORDER.indexOf(prev) + 1) % LANG_ORDER.length]);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [autoRotate, open, bubbleDismissed, collapsed]);

  // Auto-minimize the big bubble into a compact text chip so it never blocks maps for long
  useEffect(() => {
    if (open || bubbleDismissed || collapsed) return undefined;
    const timer = window.setTimeout(() => setCollapsed(true), 16000);
    return () => window.clearTimeout(timer);
  }, [open, bubbleDismissed, collapsed]);

  // A saved drag position from another screen can leave the FAB off-screen; reset it once.
  useEffect(() => {
    if (!pos || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const offScreen =
      rect.right < 48 ||
      rect.left > window.innerWidth - 48 ||
      rect.bottom < 48 ||
      rect.top > window.innerHeight - 48;
    if (offScreen) {
      setPos(null);
      try {
        window.localStorage.removeItem(FAB_POS_KEY);
      } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyChip = (chip: { label: string; msg: string }) => {
    setCustomMessage(chip.msg);
    setMsgEdited(true);
  };

  const selectLang = (next: Lang) => {
    setAutoRotate(false);
    setLang(next);
    if (!msgEdited) setCustomMessage(COPY[next].defaultMsg);
  };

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

  const t = COPY[lang];
  const waHref = whatsappUrl(customMessage.trim() || t.defaultMsg);

  return (
    <>
      <div
        ref={wrapRef}
        className={`cmf-wrap${isViewer ? ' is-viewer' : ''}${pos ? ' is-moved' : ''}${dragging ? ' is-dragging' : ''}`}
        style={
          pos
            ? {
                left: `${pos.left}px`,
                top: `${pos.top}px`,
                right: 'auto',
                bottom: 'auto',
              }
            : undefined
        }
        role="region"
        aria-label="Create your project 3D map"
      >
        <button
          type="button"
          className="cmf-icon-btn"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClick={handleOpenClick}
          aria-label={`${t.bubbleQ} ${t.bubbleCta} (drag to move)`}
          title={`${t.bubbleQ} ${t.bubbleCta} — drag to move`}
        >
          <img
            src={SWASTIK_LOGO}
            alt="Swastik — get your 3D plot map"
            draggable={false}
            loading="eager"
            decoding="sync"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.src !== SWASTIK_FALLBACK_SVG) img.src = SWASTIK_FALLBACK_SVG;
            }}
          />
          <span className="cmf-pulse" aria-hidden="true" />
          <span className="cmf-notify" aria-hidden="true" />
        </button>

        {!bubbleDismissed && collapsed && (
          <button type="button" className="cmf-mini-chip" onClick={handleOpenClick}>
            <Sparkles size={14} />
            <span>{t.miniCta}</span>
            <ArrowRight size={13} />
          </button>
        )}

        {!bubbleDismissed && !collapsed && (
          <div
            className="cmf-bubble"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <div className="cmf-bubble-top">
              <span className="cmf-online-pill">
                <span className="cmf-online-dot" aria-hidden="true" />
                {t.online}
              </span>
              <div className="cmf-lang-pills" role="tablist" aria-label="Message language">
                {LANG_ORDER.map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="tab"
                    aria-selected={lang === l}
                    className={lang === l ? 'is-active' : ''}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectLang(l);
                    }}
                  >
                    {COPY[l].code}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="cmf-bubble-close"
                onPointerDown={(e) => e.stopPropagation()}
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
            <button type="button" className="cmf-bubble-cta" onClick={handleOpenClick}>
              <strong className="cmf-bubble-title">{t.bubbleTitle}</strong>
              <span>{t.bubbleQ}</span>
              <em className="cmf-bubble-action">
                {t.bubbleCta}
                <ArrowRight size={14} />
              </em>
            </button>
            <div className="cmf-bubble-trust">
              <BadgeCheck size={13} />
              {t.bubbleTrust}
            </div>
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
           <div className="cmf-modal-scroll">
            <div className="cmf-modal-head">
              <div className="cmf-modal-brand">
                <img
                  src={SWASTIK_LOGO}
                  alt="Swastik"
                  loading="eager"
                  decoding="sync"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== SWASTIK_FALLBACK_SVG) img.src = SWASTIK_FALLBACK_SVG;
                  }}
                />
                <div>
                  <span className="cmf-kicker">
                    <Sparkles size={11} /> {t.kicker}
                  </span>
                  <h3 id="cmf-title">{t.title}</h3>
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

            {/* 3-Language Switcher Tabs */}
            <div className="cmf-modal-langs" role="tablist" aria-label="Choose language">
              {LANG_ORDER.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="tab"
                  aria-selected={lang === l}
                  className={lang === l ? 'is-active' : ''}
                  onClick={() => selectLang(l)}
                >
                  {COPY[l].label}
                </button>
              ))}
            </div>

            <p className="cmf-desc">{t.desc}</p>

            <div className="cmf-trust-strip">
              {t.strip.map((item, i) => (
                <span key={item}>
                  {i === 0 ? <Zap size={13} /> : <BadgeCheck size={13} />}
                  {item}
                </span>
              ))}
            </div>

            {/* Editable Custom Message Box */}
            <div className="cmf-msg-box">
              <label htmlFor="cmf-custom-msg">{t.customMsgLabel}</label>
              <textarea
                id="cmf-custom-msg"
                rows={3}
                value={customMessage}
                onChange={(e) => {
                  setCustomMessage(e.target.value);
                  setMsgEdited(true);
                }}
              />
              <span className="cmf-chips-label">{t.chipsLabel}</span>
              <div className="cmf-chips" role="group" aria-label={t.chipsLabel}>
                {t.chips.map((chip) => (
                  <button
                    type="button"
                    key={chip.label}
                    className="cmf-chip"
                    onClick={() => applyChip(chip)}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
              <a href={waHref} target="_blank" rel="noreferrer" className="cmf-btn-wa">
                <Send size={15} />
                <span>{t.sendWa}</span>
                <ExternalLink size={13} />
              </a>
            </div>

            {/* Primary Apply Option */}
            <div className="cmf-primary-actions">
              <Link to="/onboard" className="cmf-btn-apply" onClick={() => setOpen(false)}>
                <span>{t.applyBtn}</span>
                <ArrowRight size={16} />
              </Link>
              <Link to="/plans" className="cmf-btn-plans" onClick={() => setOpen(false)}>
                <span>{t.plansBtn}</span>
              </Link>
            </div>

            <div className="cmf-divider">
              <span>{t.orDirect}</span>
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
                  <strong>{t.callLabel}</strong>
                  <small>+91 98257 99754</small>
                </div>
              </a>

              <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" className="cmf-contact-tile is-ig">
                <Instagram size={18} />
                <div>
                  <strong>{t.igLabel}</strong>
                  <small>@swastik_by_shreeji</small>
                </div>
                <ExternalLink size={13} />
              </a>

              <a href="mailto:care@swastiklands.online" className="cmf-contact-tile">
                <Mail size={18} />
                <div>
                  <strong>{t.emailLabel}</strong>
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

           {/* Sticky conversion bar: always reachable, especially on phone */}
           <div className="cmf-sticky-cta">
             <a href={waHref} target="_blank" rel="noreferrer" className="cmf-sticky-wa">
               <MessageCircle size={17} />
               <span>WhatsApp</span>
             </a>
             <Link to="/onboard" className="cmf-sticky-apply" onClick={() => setOpen(false)}>
               <Sparkles size={15} />
               <span>{t.miniCta}</span>
               <ArrowRight size={15} />
             </Link>
           </div>
          </div>
        </div>
      )}

      <style>{`
        .cmf-wrap {
          position: fixed;
          right: 20px;
          bottom: 84px;
          left: auto;
          top: auto;
          z-index: 45;
          display: flex;
          flex-direction: row-reverse;
          align-items: center;
          gap: 10px;
          max-width: calc(100vw - 24px);
          pointer-events: none;
          touch-action: none;
          animation: cmf-slide-in-right 0.65s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .cmf-wrap.is-moved {
          animation: none;
        }
        .cmf-wrap.is-dragging .cmf-icon-btn,
        .cmf-wrap.is-dragging .cmf-bubble {
          cursor: grabbing !important;
        }
        @keyframes cmf-slide-in-right {
          0% { transform: translateX(120%); opacity: 0; }
          100% { transform: translateX(0); opacity: 1; }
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
          cursor: grab;
          user-select: none;
          -webkit-user-select: none;
          touch-action: none;
        }
        .cmf-icon-btn {
          position: relative;
          width: 66px;
          height: 66px;
          padding: 0;
          border-radius: 50%;
          border: 2.5px solid #fb923c;
          background: #ffffff;
          box-shadow: 0 0 24px rgba(249, 115, 22, 0.72), 0 0 46px rgba(251, 146, 60, 0.42), 0 12px 30px rgba(0, 0, 0, 0.5);
          flex: none;
          display: grid;
          place-items: center;
          overflow: visible;
          animation: cmf-glow 2.2s ease-in-out infinite;
          transition: transform 0.18s ease;
        }
        .cmf-icon-btn:hover {
          transform: scale(1.08);
        }
        @keyframes cmf-glow {
          0%, 100% {
            box-shadow: 0 0 18px rgba(249, 115, 22, 0.65), 0 0 36px rgba(251, 146, 60, 0.35), 0 10px 26px rgba(0, 0, 0, 0.45);
          }
          50% {
            box-shadow: 0 0 30px rgba(251, 146, 60, 0.95), 0 0 58px rgba(249, 115, 22, 0.58), 0 12px 32px rgba(0, 0, 0, 0.52);
          }
        }
        .cmf-icon-btn img {
          width: 100%;
          height: 100%;
          border-radius: 50%;
          object-fit: contain;
          display: block;
          background: #ffffff;
          pointer-events: none;
        }
        .cmf-pulse {
          position: absolute;
          inset: -6px;
          border-radius: 50%;
          border: 2.5px solid rgba(251, 146, 60, 0.9);
          animation: cmf-ring 2s ease-out infinite;
          pointer-events: none;
        }
        @keyframes cmf-ring {
          0% { transform: scale(1); opacity: 0.92; }
          100% { transform: scale(1.48); opacity: 0; }
        }
        .cmf-bubble {
          display: inline-flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 10px;
          padding: 13px 14px 13px 16px;
          border-radius: 18px;
          border: 1.5px solid rgba(251, 146, 60, 0.92);
          background: linear-gradient(145deg, rgba(38, 22, 14, 0.97), rgba(14, 18, 25, 0.97));
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          box-shadow: 0 0 26px rgba(249, 115, 22, 0.45), 0 16px 40px rgba(0, 0, 0, 0.58);
          color: #f8fafc;
          min-width: 260px;
          max-width: 380px;
          animation: cmf-bubble-glow 2.4s ease-in-out infinite;
        }
        @keyframes cmf-bubble-glow {
          0%, 100% {
            box-shadow: 0 0 18px rgba(249, 115, 22, 0.34), 0 16px 40px rgba(0, 0, 0, 0.56);
            border-color: rgba(251, 146, 60, 0.78);
          }
          50% {
            box-shadow: 0 0 32px rgba(251, 146, 60, 0.62), 0 18px 44px rgba(0, 0, 0, 0.62);
            border-color: rgba(253, 186, 116, 1);
          }
        }
        .cmf-bubble-body {
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-width: 0;
          flex: 1;
        }
        .cmf-lang-pills {
          display: inline-flex;
          gap: 5px;
        }
        .cmf-lang-pills button {
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.08);
          color: #e2e8f0;
          border-radius: 999px;
          padding: 2px 9px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .cmf-lang-pills button.is-active {
          border-color: #fb923c;
          background: #ea580c;
          color: #ffffff;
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
          gap: 3px;
          line-height: 1.32;
        }
        .cmf-bubble-cta span {
          font-size: 14px;
          color: #ffffff;
          font-weight: 600;
        }
        .cmf-bubble-cta strong {
          font-size: 14.5px;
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
          background: rgba(5, 8, 12, 0.8);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          display: grid;
          place-items: center;
          padding: 16px;
        }
        .cmf-modal {
          width: min(540px, 94vw);
          max-height: 92dvh;
          overflow-y: auto;
          border-radius: 22px;
          border: 1.5px solid rgba(251, 146, 60, 0.5);
          background: #12151c;
          color: #f8fafc;
          padding: 26px;
          box-shadow: 0 30px 80px rgba(0, 0, 0, 0.72);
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
          gap: 14px;
        }
        .cmf-modal-brand img {
          width: 56px;
          height: 56px;
          border-radius: 50%;
          object-fit: contain;
          background: #ffffff;
          border: 2px solid #fb923c;
          flex: none;
        }
        .cmf-kicker {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font: 600 10.5px 'DM Mono', monospace;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          color: #fb923c;
        }
        .cmf-modal-head h3 {
          margin: 3px 0 0;
          font-size: 22px;
          line-height: 1.25;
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
        .cmf-modal-langs {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 6px;
          margin-top: 14px;
          padding: 4px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.06);
        }
        .cmf-modal-langs button {
          border: 0;
          border-radius: 9px;
          padding: 8px 6px;
          background: transparent;
          color: #cbd5e1;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .cmf-modal-langs button.is-active {
          background: linear-gradient(135deg, #f97316, #ea580c);
          color: #ffffff;
        }
        .cmf-desc {
          margin: 12px 0;
          color: #cbd5e1;
          font-size: 13px;
          line-height: 1.55;
        }
        .cmf-msg-box {
          display: grid;
          gap: 8px;
          padding: 12px;
          border-radius: 14px;
          border: 1px solid rgba(107, 227, 148, 0.35);
          background: rgba(22, 138, 68, 0.12);
          margin-bottom: 12px;
        }
        .cmf-msg-box label {
          font-size: 11.5px;
          font-weight: 700;
          color: #86efac;
        }
        .cmf-msg-box textarea {
          width: 100%;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(11, 15, 20, 0.9);
          color: #ffffff;
          font-family: inherit;
          font-size: 12.5px;
          line-height: 1.45;
          padding: 9px 10px;
          resize: vertical;
          box-sizing: border-box;
        }
        .cmf-btn-wa {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 11px 14px;
          border-radius: 10px;
          background: #16a34a;
          color: #ffffff;
          font-size: 13px;
          font-weight: 800;
          text-decoration: none;
        }
        .cmf-btn-wa:hover { filter: brightness(1.1); }
        .cmf-primary-actions {
          display: grid;
          gap: 8px;
        }
        .cmf-btn-apply {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 16px;
          border-radius: 12px;
          background: linear-gradient(135deg, #f97316, #ea580c);
          color: #ffffff;
          font-size: 13.5px;
          font-weight: 800;
          text-decoration: none;
          box-shadow: 0 10px 26px rgba(234, 88, 12, 0.35);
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
          font-size: 12.5px;
          font-weight: 700;
          text-decoration: none;
        }
        .cmf-divider {
          display: flex;
          align-items: center;
          gap: 10px;
          margin: 14px 0 10px;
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
          gap: 8px;
        }
        .cmf-contact-tile {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 10px 11px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: #f8fafc;
          text-decoration: none;
          min-width: 0;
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
        .cmf-contact-tile strong { display: block; font-size: 12px; }
        .cmf-contact-tile small {
          display: block;
          font-size: 10.5px;
          color: #cbd5e1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .cmf-contact-tile > svg:first-child { flex: none; color: #fb923c; }
        .cmf-contact-tile.is-wa > svg:first-child { color: #6be394; }
        .cmf-contact-tile.is-ig > svg:first-child { color: #f472b6; }
        .cmf-modal-foot {
          margin-top: 14px;
          padding-top: 10px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          font-size: 11px;
          color: #94a3b8;
          text-align: center;
        }
        .cmf-modal-foot strong { color: #fed7aa; }
        .cmf-modal-foot a { color: #fb923c; font-weight: 700; text-decoration: none; }

        @media (max-width: 720px) {
          .cmf-wrap {
            right: 12px;
            left: auto;
            bottom: calc(68px + env(safe-area-inset-bottom, 0px));
            gap: 8px;
          }
          .cmf-wrap.is-viewer {
            left: auto;
            right: 10px;
            top: 56px;
            bottom: auto;
            max-width: calc(100vw - 20px);
          }
          /* Keep mobile viewer completely unobstructed; user taps the pulsing Swastik icon to open the 3-language popup */
          .cmf-wrap.is-viewer .cmf-bubble {
            display: none;
          }
          .cmf-icon-btn {
            width: 54px;
            height: 54px;
          }
          .cmf-bubble {
            padding: 11px 12px 11px 14px;
            min-width: 0;
            max-width: min(260px, calc(100vw - 84px));
            border-radius: 15px;
          }
          .cmf-wrap:not(.is-viewer):not(.is-moved) .cmf-bubble {
            position: static;
            width: auto;
            max-width: min(255px, calc(100vw - 92px));
          }
          .cmf-lang-pills button {
            padding: 2px 9px;
            font-size: 10.5px;
          }
          .cmf-bubble-cta span {
            font-size: 13px;
            line-height: 1.32;
          }
          .cmf-bubble-cta strong {
            font-size: 13.5px;
          }
          .cmf-backdrop {
            align-items: end;
            padding: 0;
          }
          .cmf-modal {
            width: 100%;
            max-height: 92dvh;
            border-radius: 24px 24px 0 0;
            border-bottom: 0;
            padding: 22px 18px calc(24px + env(safe-area-inset-bottom, 0px));
          }
          .cmf-modal-brand img {
            width: 52px;
            height: 52px;
          }
          .cmf-modal-head h3 {
            font-size: 20px;
          }
          .cmf-modal-langs button,
          .cmf-btn-wa,
          .cmf-btn-apply,
          .cmf-btn-plans,
          .cmf-contact-tile {
            min-height: 46px;
            font-size: 14px;
          }
          .cmf-msg-box textarea {
            font-size: 14.5px;
          }
          .cmf-contact-grid { grid-template-columns: 1fr; }
        }
        @media (max-width: 390px) {
          .cmf-wrap.is-viewer .cmf-bubble {
            max-width: min(240px, calc(100vw - 78px));
          }
          .cmf-lang-pills button {
            padding: 2px 7px;
            font-size: 10px;
          }
        }
      `}</style>

      <style>{`
        /* ============================================================
           Lead-gen upgrade layer — premium visuals + mobile tuning
           (later stylesheet wins over the base block above)
           ============================================================ */
        .cmf-wrap { z-index: 10040; }
        .contact-actions { z-index: 10035; }

        /* ---- Main Swastik FAB ---- */
        .cmf-icon-btn {
          width: 70px;
          height: 70px;
          border-width: 3px;
        }
        .cmf-notify {
          position: absolute;
          top: -2px;
          right: -2px;
          z-index: 3;
          width: 19px;
          height: 19px;
          border-radius: 50%;
          border: 3px solid #1c1408;
          background: linear-gradient(135deg, #ff5a4d, #c81e1e);
          box-shadow: 0 3px 10px #0009;
          pointer-events: none;
        }
        .cmf-notify::after {
          content: '';
          position: absolute;
          inset: 4px;
          border-radius: 50%;
          background: #fff;
        }

        /* ---- Persistent compact chip after bubble auto-minimizes ---- */
        .cmf-mini-chip {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 12px 16px;
          border-radius: 999px;
          border: 1.5px solid #fb923c;
          background: linear-gradient(135deg, rgba(46, 27, 14, 0.97), rgba(17, 21, 29, 0.97));
          color: #ffd9bf;
          font-family: Manrope, sans-serif;
          font-size: 13.5px;
          font-weight: 800;
          letter-spacing: -0.01em;
          white-space: nowrap;
          cursor: pointer;
          pointer-events: auto;
          box-shadow: 0 16px 38px #0009, 0 0 24px rgba(249, 115, 22, 0.35);
          animation: cmf-chip-in 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
          transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.25s ease;
        }
        .cmf-mini-chip svg:first-child { color: #fb923c; flex: none; }
        .cmf-mini-chip svg:last-child { transition: transform 0.25s ease; flex: none; }
        .cmf-mini-chip:hover {
          transform: translateY(-2px) scale(1.03);
          box-shadow: 0 20px 44px #000a, 0 0 34px rgba(249, 115, 22, 0.55);
        }
        .cmf-mini-chip:hover svg:last-child { transform: translateX(4px); }
        @keyframes cmf-chip-in {
          from { opacity: 0; transform: translateX(22px) scale(0.88); }
          to { opacity: 1; transform: translateX(0) scale(1); }
        }

        /* ---- Redesigned conversation bubble ---- */
        .cmf-bubble {
          display: flex;
          flex-direction: column;
          gap: 10px;
          width: 312px;
          min-width: 0;
          max-width: min(340px, calc(100vw - 96px));
          padding: 14px 15px 13px;
          max-height: min(62dvh, 460px);
          overflow-y: auto;
          overscroll-behavior: contain;
          animation:
            cmf-bubble-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) both,
            cmf-bubble-glow 2.8s ease-in-out 0.6s infinite;
        }
        @keyframes cmf-bubble-in {
          from { opacity: 0; transform: translateX(26px) scale(0.94); }
          to { opacity: 1; transform: translateX(0) scale(1); }
        }
        .cmf-bubble-top {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          align-items: center;
          gap: 9px 10px;
        }
        .cmf-online-pill {
          grid-column: 1;
          grid-row: 1;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          width: max-content;
          max-width: 100%;
          padding: 4px 9px;
          border-radius: 999px;
          border: 1px solid rgba(74, 222, 128, 0.35);
          background: rgba(22, 163, 74, 0.16);
          color: #bbf7d0;
          font: 700 9.5px 'DM Mono', monospace;
          letter-spacing: 0.02em;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .cmf-online-dot {
          flex: none;
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #4ade80;
          animation: cmf-online-pulse 1.8s ease-out infinite;
        }
        @keyframes cmf-online-pulse {
          0% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.65); }
          70% { box-shadow: 0 0 0 7px rgba(74, 222, 128, 0); }
          100% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0); }
        }
        .cmf-bubble-close {
          grid-column: 2;
          grid-row: 1;
          width: 24px;
          height: 24px;
        }
        .cmf-bubble-top .cmf-lang-pills {
          grid-column: 1 / -1;
          grid-row: 2;
        }
        .cmf-lang-pills button { min-height: 26px; }
        .cmf-bubble-cta {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 3px;
          width: 100%;
          text-align: left;
        }
        .cmf-bubble-cta .cmf-bubble-title {
          margin: 0 0 1px;
          color: #ffffff;
          font-family: Manrope, sans-serif;
          font-size: 16.5px;
          font-weight: 800;
          letter-spacing: -0.02em;
          line-height: 1.2;
        }
        .cmf-bubble-cta > span {
          font-size: 12.5px;
          font-weight: 600;
          line-height: 1.45;
          color: #e7ddd6;
        }
        .cmf-bubble-action {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          margin-top: 5px;
          font-style: normal;
          font-size: 14.5px;
          font-weight: 900;
          color: #ffb089;
        }
        .cmf-bubble-action svg { transition: transform 0.25s ease; }
        .cmf-bubble-cta:hover .cmf-bubble-action svg { transform: translateX(4px); }
        .cmf-bubble-trust {
          display: flex;
          align-items: center;
          gap: 7px;
          padding-top: 10px;
          border-top: 1px solid rgba(255, 255, 255, 0.13);
          color: #fcd9c2;
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: 0.01em;
        }
        .cmf-bubble-trust svg { color: #4ade80; flex: none; }

        /* ---- Modal: fixed header/scroll/action layout ---- */
        .cmf-backdrop { animation: cmf-fade 0.28s ease both; }
        .cmf-modal {
          padding: 0;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          animation: cmf-modal-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @keyframes cmf-fade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes cmf-modal-in {
          from { opacity: 0; transform: translateY(48px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .cmf-modal-scroll {
          flex: 1 1 auto;
          min-height: 0;
          overflow-y: auto;
          overscroll-behavior: contain;
          padding: 24px 26px 18px;
        }
        .cmf-modal-head { align-items: center; }
        .cmf-close-btn { transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), background 0.2s ease; }
        .cmf-close-btn:hover { transform: rotate(90deg); background: rgba(255, 255, 255, 0.14); }

        .cmf-trust-strip {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin: 2px 0 14px;
        }
        .cmf-trust-strip span {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 6px 11px;
          border-radius: 999px;
          border: 1px solid rgba(251, 146, 60, 0.32);
          background: rgba(251, 146, 60, 0.1);
          color: #ffd2b8;
          font-size: 10.5px;
          font-weight: 800;
          white-space: nowrap;
        }
        .cmf-trust-strip svg { color: #fb923c; flex: none; }

        .cmf-chips-label {
          display: block;
          margin: 11px 0 7px;
          font-size: 11px;
          font-weight: 800;
          color: #bbf7d0;
        }
        .cmf-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin-bottom: 12px;
        }
        .cmf-chip {
          border: 1px solid rgba(74, 222, 128, 0.38);
          background: rgba(22, 163, 74, 0.13);
          color: #dcfce7;
          border-radius: 999px;
          padding: 8px 13px;
          font-family: Manrope, sans-serif;
          font-size: 11.5px;
          font-weight: 800;
          cursor: pointer;
          transition: transform 0.18s ease, background 0.2s ease, border-color 0.2s ease;
        }
        .cmf-chip:hover {
          background: rgba(22, 163, 74, 0.3);
          border-color: rgba(74, 222, 128, 0.85);
          transform: translateY(-1px);
        }
        .cmf-chip:active { transform: scale(0.95); }

        /* ---- Sticky bottom conversion bar ---- */
        .cmf-sticky-cta {
          flex: none;
          display: grid;
          grid-template-columns: 0.92fr 1.28fr;
          gap: 10px;
          padding: 12px 20px calc(13px + env(safe-area-inset-bottom, 0px));
          border-top: 1px solid rgba(251, 146, 60, 0.3);
          background: linear-gradient(180deg, rgba(20, 23, 31, 0.9), #0e1118 55%);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
        }
        .cmf-sticky-cta a {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 48px;
          border-radius: 13px;
          font-family: Manrope, sans-serif;
          font-size: 14px;
          font-weight: 900;
          text-decoration: none;
          cursor: pointer;
          transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.25s ease, filter 0.2s ease;
        }
        .cmf-sticky-wa {
          background: linear-gradient(135deg, #22c55e, #15803d);
          color: #fff;
          box-shadow: 0 12px 28px rgba(22, 163, 74, 0.4);
        }
        .cmf-sticky-apply {
          background: linear-gradient(135deg, #fb923c, #ea580c);
          color: #fff;
          box-shadow: 0 12px 28px rgba(234, 88, 12, 0.45);
        }
        .cmf-sticky-cta a:hover { transform: translateY(-2px); filter: brightness(1.06); }
        .cmf-sticky-cta a:active { transform: scale(0.97); }
        .cmf-sticky-apply span {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* ---- Smartphone tuning ---- */
        @media (max-width: 720px) {
          .cmf-wrap {
            right: 12px;
            bottom: calc(66px + env(safe-area-inset-bottom, 0px));
            gap: 8px;
          }
          .cmf-icon-btn { width: 58px; height: 58px; }
          .cmf-notify { width: 16px; height: 16px; border-width: 2.5px; }
          .cmf-mini-chip { padding: 10px 14px; font-size: 12.5px; gap: 6px; }
          .cmf-bubble {
            width: min(300px, calc(100vw - 88px));
            max-width: calc(100vw - 88px);
            padding: 12px 13px 11px;
            border-radius: 17px;
            gap: 8px;
          }
          .cmf-bubble-cta .cmf-bubble-title { font-size: 15px; }
          .cmf-bubble-cta > span { font-size: 12px; }
          .cmf-bubble-action { font-size: 13.5px; }
          .cmf-bubble-trust { font-size: 9.5px; padding-top: 8px; }
          .cmf-online-pill { font-size: 8.5px; padding: 3px 8px; }
          .cmf-modal-scroll { padding: 18px 16px 14px; }
          .cmf-modal-head h3 { font-size: 19px; }
          .cmf-trust-strip span { font-size: 9.5px; padding: 5px 9px; }
          .cmf-chip { padding: 9px 13px; font-size: 12.5px; min-height: 38px; }
          .cmf-sticky-cta {
            grid-template-columns: 0.85fr 1.15fr;
            gap: 9px;
            padding: 10px 14px calc(12px + env(safe-area-inset-bottom, 0px));
          }
          .cmf-sticky-cta a { min-height: 50px; font-size: 14.5px; }
          .cmf-wrap.is-viewer .cmf-mini-chip { display: none; }
        }
        @media (max-width: 380px) {
          .cmf-bubble { width: min(272px, calc(100vw - 80px)); }
          .cmf-bubble-cta .cmf-bubble-title { font-size: 14px; }
          .cmf-bubble-cta > span { font-size: 11.5px; }
          .cmf-sticky-cta { grid-template-columns: 1fr 1.3fr; gap: 8px; padding-left: 10px; padding-right: 10px; }
          .cmf-sticky-cta a { font-size: 13px; gap: 6px; }
        }
        @media (max-height: 560px) and (orientation: landscape) {
          .cmf-bubble { max-height: 46dvh; }
        }

        /* ---- Reduced motion ---- */
        @media (prefers-reduced-motion: reduce) {
          .cmf-bubble,
          .cmf-mini-chip,
          .cmf-modal,
          .cmf-backdrop,
          .cmf-online-dot,
          .cmf-icon-btn {
            animation: none !important;
          }
          .cmf-mini-chip,
          .cmf-bubble,
          .cmf-modal { opacity: 1 !important; transform: none !important; }
        }
      `}</style>
    </>
  );
}
