import { ChangeEvent, FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  FileText,
  ImagePlus,
  Instagram,
  MapPin,
  MessageCircle,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  formatInstagramHandle,
  getPlatformState,
  normalizeInstagramUrl,
  upsertCompanyWorkspace,
  type BusinessGalleryItem,
  type CompanyWorkspace,
} from '../../services/platformStore';

const SWASTIK_LOGO = `${import.meta.env.BASE_URL}swastik-logo.png?v=20261231`;

export default function CompanyBrandingStudio({ companySlugOverride }: { companySlugOverride?: string } = {}) {
  const { effectiveCompanySlug } = useAuth();
  const slug = companySlugOverride || effectiveCompanySlug || 'regal-commercial-plot';
  const existing = getPlatformState().companies.find((c) => c.companySlug === slug);

  const [companyName, setCompanyName] = useState(existing?.companyName ?? 'Your Real Estate Agency');
  const [logoUrl, setLogoUrl] = useState(existing?.logoUrl ?? SWASTIK_LOGO);
  const [whatsappNumber, setWhatsappNumber] = useState(existing?.whatsappNumber ?? '');
  const [whatsappMessage, setWhatsappMessage] = useState(
    existing?.whatsappMessage ?? 'Hi, I am interested in your project plots. Please share details.',
  );
  const [instagramInput, setInstagramInput] = useState(existing?.instagramUrl ?? '');
  const [address, setAddress] = useState(existing?.address ?? '');
  const [locationUrl, setLocationUrl] = useState(existing?.locationUrl ?? '');
  const [brochureName, setBrochureName] = useState(existing?.brochureName ?? '');
  const [brochureUrl, setBrochureUrl] = useState(existing?.brochureUrl ?? '');
  const [gallery, setGallery] = useState<BusinessGalleryItem[]>(existing?.gallery ?? []);
  const [newPhotoTitle, setNewPhotoTitle] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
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

  const handleBrochureFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBrochureName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setBrochureUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleGalleryUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setGallery((prev) => [
            ...prev,
            {
              id: `gal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              title: file.name.replace(/\.[^.]+$/, ''),
              url: reader.result as string,
            },
          ]);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const addGalleryByUrl = () => {
    const url = newPhotoUrl.trim();
    if (!url) return;
    setGallery((prev) => [
      ...prev,
      {
        id: `gal-${Date.now()}`,
        title: newPhotoTitle.trim() || `Site View ${prev.length + 1}`,
        url,
      },
    ]);
    setNewPhotoTitle('');
    setNewPhotoUrl('');
  };

  const removeGalleryItem = (id: string) => {
    setGallery((prev) => prev.filter((item) => item.id !== id));
  };

  const cleanWa = whatsappNumber.replace(/[^\d]/g, '');
  const normalizedIg = normalizeInstagramUrl(instagramInput);
  const igHandle = formatInstagramHandle(instagramInput);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const record: CompanyWorkspace = {
      id: existing?.id ?? `comp-${slug}`,
      companyName: companyName.trim() || 'Your Real Estate Agency',
      companySlug: slug,
      contactName: existing?.contactName ?? companyName.trim(),
      phone: cleanWa ? `+${cleanWa}` : existing?.phone ?? '',
      email: existing?.email ?? '',
      address: address.trim(),
      logoUrl: logoUrl.trim() || undefined,
      whatsappNumber: cleanWa,
      whatsappMessage: whatsappMessage.trim(),
      instagramUrl: normalizedIg,
      locationUrl: locationUrl.trim(),
      brochureName: brochureName.trim(),
      brochureUrl: brochureUrl.trim(),
      gallery,
      status: existing?.status ?? 'Active',
      paymentRef: existing?.paymentRef ?? '',
      amountPaid: existing?.amountPaid ?? 0,
      cadFileName: existing?.cadFileName,
      cadFileFormat: existing?.cadFileFormat,
      plotCount: existing?.plotCount ?? 0,
      calibrated: existing?.calibrated ?? false,
      published: existing?.published ?? true,
      assignedAdminEmail: existing?.assignedAdminEmail,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    upsertCompanyWorkspace(record);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 3500);
  };

  const waHref = cleanWa
    ? `https://wa.me/${cleanWa}?text=${encodeURIComponent(whatsappMessage || `Hi ${companyName}, I would like plot details.`)}`
    : '';

  return (
    <div className="business-module-grid">
      {/* Left: Unified Your Business Form (All 7 Client Modules) */}
      <form className="portal-card business-module-form" onSubmit={handleSave}>
        <div className="business-module-head">
          <span className="portal-kicker">
            <Building2 size={13} /> Your Business Module
          </span>
          <h2>Agency Profile &amp; Map Details</h2>
          <p>
            Enter your agency details once below. Your logo, WhatsApp, Instagram, location, brochure, and gallery
            automatically appear on your live interactive map layout.
          </p>
        </div>

        {/* 1. Agency / Company Name & Customer Logo */}
        <section className="business-section-block">
          <div className="business-section-title">
            <span className="business-step-num">01</span>
            <strong>Agency / Company Name &amp; Customer Logo</strong>
          </div>
          <div className="business-two-col">
            <div className="portal-field">
              <label htmlFor="biz-name">Agency / Company Name</label>
              <input
                id="biz-name"
                className="portal-input"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Regal Group Kutch"
                required
              />
            </div>
            <div className="portal-field">
              <label htmlFor="biz-logo-url">Logo URL (or upload below)</label>
              <input
                id="biz-logo-url"
                className="portal-input"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://example.com/logo.png"
              />
            </div>
          </div>
          <div className="business-logo-row">
            <div className="business-logo-preview">
              <img src={logoUrl || SWASTIK_LOGO} alt={companyName} />
            </div>
            <label className="portal-ghost-btn" style={{ cursor: 'pointer' }}>
              <UploadCloud size={15} /> Upload Customer Logo
              <input type="file" accept="image/*" onChange={handleLogoFile} style={{ display: 'none' }} />
            </label>
            <span className="business-hint">PNG, JPG, or SVG · Shown on your map header</span>
          </div>
        </section>

        {/* 2. WhatsApp */}
        <section className="business-section-block">
          <div className="business-section-title">
            <span className="business-step-num">02</span>
            <strong>WhatsApp Inquiry</strong>
          </div>
          <div className="business-two-col">
            <div className="portal-field">
              <label htmlFor="biz-wa">WhatsApp Number (with country code)</label>
              <input
                id="biz-wa"
                className="portal-input"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="919825011234"
              />
            </div>
            <div className="portal-field">
              <label htmlFor="biz-wa-msg">Pre-filled Greeting Message</label>
              <input
                id="biz-wa-msg"
                className="portal-input"
                value={whatsappMessage}
                onChange={(e) => setWhatsappMessage(e.target.value)}
                placeholder="Hi, I am interested in plot details."
              />
            </div>
          </div>
        </section>

        {/* 3. Instagram ID */}
        <section className="business-section-block">
          <div className="business-section-title">
            <span className="business-step-num">03</span>
            <strong>Instagram ID</strong>
          </div>
          <div className="portal-field">
            <label htmlFor="biz-ig">Instagram Handle or Profile URL</label>
            <input
              id="biz-ig"
              className="portal-input"
              value={instagramInput}
              onChange={(e) => setInstagramInput(e.target.value)}
              placeholder="@your_agency or https://instagram.com/your_agency"
            />
            {igHandle && <small className="business-hint">Linked as {igHandle} ({normalizedIg})</small>}
          </div>
        </section>

        {/* 4. Location */}
        <section className="business-section-block">
          <div className="business-section-title">
            <span className="business-step-num">04</span>
            <strong>Project Location</strong>
          </div>
          <div className="business-two-col">
            <div className="portal-field">
              <label htmlFor="biz-address">Site Address / Landmark</label>
              <input
                id="biz-address"
                className="portal-input"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="State Highway 6, Gandhidham, Kutch"
              />
            </div>
            <div className="portal-field">
              <label htmlFor="biz-map-url">Google Maps Link</label>
              <input
                id="biz-map-url"
                className="portal-input"
                value={locationUrl}
                onChange={(e) => setLocationUrl(e.target.value)}
                placeholder="https://maps.app.goo.gl/..."
              />
            </div>
          </div>
        </section>

        {/* 5. Brochure */}
        <section className="business-section-block">
          <div className="business-section-title">
            <span className="business-step-num">05</span>
            <strong>Project Brochure (PDF)</strong>
          </div>
          <div className="business-two-col">
            <div className="portal-field">
              <label htmlFor="biz-brochure-name">Brochure Display Name</label>
              <input
                id="biz-brochure-name"
                className="portal-input"
                value={brochureName}
                onChange={(e) => setBrochureName(e.target.value)}
                placeholder="Project_Brochure.pdf"
              />
            </div>
            <div className="portal-field">
              <label htmlFor="biz-brochure-url">Brochure PDF URL (or upload below)</label>
              <input
                id="biz-brochure-url"
                className="portal-input"
                value={brochureUrl.startsWith('data:') ? '' : brochureUrl}
                onChange={(e) => setBrochureUrl(e.target.value)}
                placeholder="https://example.com/brochure.pdf"
              />
            </div>
          </div>
          <div className="business-logo-row">
            <label className="portal-ghost-btn" style={{ cursor: 'pointer' }}>
              <FileText size={15} /> Upload PDF Brochure
              <input type="file" accept="application/pdf" onChange={handleBrochureFile} style={{ display: 'none' }} />
            </label>
            {brochureUrl && (
              <a href={brochureUrl} target="_blank" rel="noreferrer" className="business-link-chip">
                <ExternalLink size={12} /> {brochureName || 'View Brochure'}
              </a>
            )}
          </div>
        </section>

        {/* 6. Gallery */}
        <section className="business-section-block">
          <div className="business-section-title">
            <span className="business-step-num">06</span>
            <strong>Site Gallery Photos</strong>
          </div>
          <div className="business-two-col">
            <div className="portal-field">
              <label htmlFor="biz-photo-title">Photo Caption</label>
              <input
                id="biz-photo-title"
                className="portal-input"
                value={newPhotoTitle}
                onChange={(e) => setNewPhotoTitle(e.target.value)}
                placeholder="e.g. Grand Entrance Gate"
              />
            </div>
            <div className="portal-field">
              <label htmlFor="biz-photo-url">Photo URL</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="biz-photo-url"
                  className="portal-input"
                  value={newPhotoUrl}
                  onChange={(e) => setNewPhotoUrl(e.target.value)}
                  placeholder="https://..."
                />
                <button type="button" className="portal-ghost-btn" onClick={addGalleryByUrl} style={{ whiteSpace: 'nowrap' }}>
                  <Plus size={14} /> Add
                </button>
              </div>
            </div>
          </div>
          <div className="business-logo-row">
            <label className="portal-ghost-btn" style={{ cursor: 'pointer' }}>
              <ImagePlus size={15} /> Upload Gallery Photos
              <input type="file" accept="image/*" multiple onChange={handleGalleryUpload} style={{ display: 'none' }} />
            </label>
            <span className="business-hint">{gallery.length} photo{gallery.length === 1 ? '' : 's'} added</span>
          </div>
          {gallery.length > 0 && (
            <div className="business-gallery-grid">
              {gallery.map((item) => (
                <figure className="business-gallery-tile" key={item.id}>
                  <img src={item.url} alt={item.title} />
                  <figcaption>
                    <span>{item.title}</span>
                    <button
                      type="button"
                      onClick={() => removeGalleryItem(item.id)}
                      aria-label={`Remove ${item.title}`}
                      title="Remove photo"
                    >
                      <Trash2 size={13} />
                    </button>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>

        {saved && (
          <div className="business-saved-banner">
            <CheckCircle2 size={16} />
            Your Business profile saved! All details are now live on <strong>/viewer/{slug}</strong>.
          </div>
        )}

        <div className="business-submit-row">
          <button type="submit" className="portal-btn is-gold">
            Save Your Business Details
          </button>
          <Link to={`/viewer/${slug}`} className="portal-ghost-btn">
            <ExternalLink size={14} /> View Live Map Layout
          </Link>
        </div>
      </form>

      {/* Right: Live Professional Map Layout Preview */}
      <aside className="portal-card business-preview-sticky">
        <span className="portal-kicker">07 · Live Map Layout Preview</span>
        <h3 style={{ margin: '6px 0 12px', fontSize: 18 }}>How buyers see your map</h3>

        <div className="business-map-mock">
          {/* Top Branded Header on Map */}
          <div className="business-mock-header">
            <img src={logoUrl || SWASTIK_LOGO} alt={companyName} className="business-mock-logo" />
            <div className="business-mock-copy">
              <strong>{companyName || 'Your Agency Name'}</strong>
              <span>
                <MapPin size={11} /> {address || 'Project location appears here'}
              </span>
            </div>
          </div>

          {/* Action Chips Bar */}
          <div className="business-mock-actions">
            {waHref ? (
              <a href={waHref} target="_blank" rel="noreferrer" className="biz-chip is-wa">
                <MessageCircle size={13} /> WhatsApp
              </a>
            ) : (
              <span className="biz-chip is-muted">
                <MessageCircle size={13} /> WhatsApp
              </span>
            )}
            {normalizedIg ? (
              <a href={normalizedIg} target="_blank" rel="noreferrer" className="biz-chip">
                <Instagram size={13} /> {igHandle || 'Instagram'}
              </a>
            ) : (
              <span className="biz-chip is-muted">
                <Instagram size={13} /> Instagram
              </span>
            )}
            <span className={`biz-chip ${gallery.length ? '' : 'is-muted'}`}>
              <ImagePlus size={13} /> Gallery ({gallery.length})
            </span>
            {brochureUrl ? (
              <a href={brochureUrl} target="_blank" rel="noreferrer" className="biz-chip">
                <FileText size={13} /> Brochure
              </a>
            ) : (
              <span className="biz-chip is-muted">
                <FileText size={13} /> Brochure
              </span>
            )}
            {locationUrl ? (
              <a href={locationUrl} target="_blank" rel="noreferrer" className="biz-chip">
                <MapPin size={13} /> Location
              </a>
            ) : (
              <span className="biz-chip is-muted">
                <MapPin size={13} /> Location
              </span>
            )}
          </div>

          {/* Simulated Map Canvas Area */}
          <div className="business-mock-stage">
            <div className="business-mock-grid" />
            <div className="business-mock-plots">
              <span>Plot 01</span>
              <span className="is-sold">Plot 02</span>
              <span>Plot 03</span>
              <span className="is-hold">Plot 04</span>
            </div>
          </div>

          {/* Dual Branding Footer (Mandatory) */}
          <div className="business-mock-footer">
            <div className="business-partner-pill">
              <img src={SWASTIK_LOGO} alt="Swastik" />
              <span>
                <small>Powered by</small>
                <strong>Swastik</strong>
              </span>
            </div>
            <div className="business-partner-divider" />
            <div className="business-partner-pill">
              <svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <rect width="32" height="32" rx="8" fill="#1e293b" stroke="#fb923c" strokeWidth="1.6" />
                <path d="M7 9L12 22L16 14L20 22L25 9" stroke="#fb923c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>
                <small>Technology Partner</small>
                <strong>Wixfox Solutions</strong>
              </span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
