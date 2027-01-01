import { lazy, Suspense, useEffect, useState, type CSSProperties } from 'react';
import { ArrowRight, BadgeCheck, Box, ChevronDown, ExternalLink, FileText, Instagram, Layers3, MapPin, Menu, MessageCircle, Sparkles, X } from 'lucide-react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { INSTAGRAM_URL, whatsappUrl } from './lib/contact';
import { clientDocuments, clientProjects, DEFAULT_PROJECT_SLUG, documentsForProject, findPublishedProject, publishedProjects, type ClientProject } from './lib/clientProjects';
import CompanyBranding from './components/shared/CompanyBranding';
import CreateMapFab from './components/shared/CreateMapFab';
import BusinessMapBar from './components/shared/BusinessMapBar';
import type { SvgProjectPlotData } from './components/viewer3d/AestheticMapCanvas';
import {
  GEO_CORNERS_BAKED_AT,
  isValidBlocks,
  isValidCorners,
  isValidDimensionOverrides,
  isValidLabelOverrides,
  loadGeoCalibration,
} from './lib/geoCalibration';
import plotDataJson from './lib/plotData.json';
import { AuthProvider, homeRouteForRole, useAuth } from './context/AuthContext';
import { useScrollReveal } from './lib/useScrollReveal';
import './pricing.css';
import './client-projects.css';

const plotCountsBySlug: Record<string, number> = Object.fromEntries(
  Object.entries(plotDataJson as Record<string, { plotCount?: number }>).map(([slug, data]) => [slug, data.plotCount ?? 0]),
);

const HERO_MAP_OPTIONS = [
  {
    slug: 'regal-farms',
    label: 'Regal Farms',
    meta: 'Luxury Farm Houses · Kutch',
    src: '/regal-map/',
    title: 'Regal Farms - Interactive 3D Plot Map',
  },
  ...publishedProjects.map((project) => ({
    slug: project.slug,
    label: project.name,
    meta: project.category,
    src: `/viewer/${project.slug}`,
    title: `${project.name} - Interactive 3D Plot Map`,
  })),
] as const;

const ProjectViewerPage = lazy(() => import('./pages/public/ProjectViewerPage'));
const AestheticMapCanvas = lazy(() => import('./components/viewer3d/AestheticMapCanvas'));
const AdminApp = lazy(() => import('./admin/AdminApp'));
const PortalApp = lazy(() => import('./pages/portal/PortalApp'));
const SuperAdminDashboardApp = lazy(() => import('./pages/super-admin/SuperAdminDashboardApp'));
const TechSupportApp = lazy(() => import('./pages/technician/TechSupportApp'));
const UnifiedLoginPage = lazy(() => import('./pages/auth/UnifiedLoginPage'));
const SignupPage = lazy(() => import('./pages/auth/SignupPage'));
const VerifyOtpPage = lazy(() => import('./pages/auth/VerifyOtpPage'));
const OnboardingPage = lazy(() => import('./pages/public/OnboardingPage'));
const BuilderAdminPage = lazy(() => import('./pages/public/BuilderAdminPage'));
const SuperAdminPage = lazy(() => import('./pages/public/SuperAdminPage'));
const MAP_URL = clientProjects[0].mapUrl;
const DEFAULT_VIEWER_PATH = `/viewer/${DEFAULT_PROJECT_SLUG}`;
const customerPlans = [
  { years: 1, price: 5000 },
  { years: 2, price: 10000 },
  { years: 3, price: 15000 },
  { years: 4, price: 18000 },
];
const formatCurrency = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

function Logo() { return <Link className="app-logo" to="/"><img src={`${import.meta.env.BASE_URL}swastik-logo.png?v=20261231b`} alt="Swastik Enterprises" loading="eager" decoding="sync" /><span>SWASTIK<small>Interactive land experiences</small></span></Link>; }
function SiteHeader() {
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname, hash } = useLocation();

  useEffect(() => {
    setMenu(false);
  }, [pathname, hash]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={scrolled ? 'app-header is-scrolled' : 'app-header'}>
      <span className="scroll-progress" aria-hidden="true" />
      <div className="app-header-inner">
        <Logo />
        <nav className={menu ? 'app-nav mobile-open' : 'app-nav'} aria-label="Primary navigation">
          <Link to="/#projects" className={hash === '#projects' ? 'is-active' : ''} onClick={() => setMenu(false)}>Projects</Link>
          <Link to="/plans" className={pathname === '/plans' ? 'is-active' : ''} onClick={() => setMenu(false)}>Pricing</Link>
          <Link to="/#features" className={hash === '#features' ? 'is-active' : ''} onClick={() => setMenu(false)}>Capabilities</Link>
          <Link to="/#requirements" className={hash === '#requirements' ? 'is-active' : ''} onClick={() => setMenu(false)}>Requirements</Link>
          <Link to="/onboard" className={pathname === '/onboard' || pathname === '/create' ? 'is-active' : ''} onClick={() => setMenu(false)}>Create your project</Link>
          <div className="mobile-nav-actions">
            <Link to={DEFAULT_VIEWER_PATH} className="primary-button" onClick={() => setMenu(false)}>
              Open 3D viewer <ArrowRight size={14} />
            </Link>
          </div>
        </nav>
        <div className="header-tools">
          <Link to={DEFAULT_VIEWER_PATH} className="header-button">Open viewer <ArrowRight size={14} /></Link>
        </div>
        <button className="menu-toggle" aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={() => setMenu(!menu)}>
          {menu ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}

function ExploreConfirmModal({
  open,
  title,
  onYes,
  onClose,
}: {
  open: boolean;
  title: string;
  onYes: () => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="explore-confirm-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Explore ${title}`}
      onClick={onClose}
    >
      <div className="explore-confirm-modal" onClick={(e) => e.stopPropagation()}>
        <span className="kicker"><Layers3 size={12} /> {title}</span>
        <h4>Do you want to explore the map?</h4>
        <p>Tap Yes to open the full interactive 3D satellite map for {title}.</p>
        <div className="explore-confirm-actions">
          <button type="button" className="primary-button" onClick={onYes}>
            Yes, Open Map <ArrowRight size={15} />
          </button>
          <button type="button" className="secondary-button" onClick={onClose}>
            No, Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function InlineProjectPreviewMap({ project }: { project: ClientProject }) {
  const navigate = useNavigate();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const svgPlotData = (plotDataJson as unknown as Record<string, SvgProjectPlotData>)[project.slug];
  const saved = loadGeoCalibration(project.slug);
  const geoCorners =
    saved && isValidCorners(saved.corners) && saved.updatedAt >= GEO_CORNERS_BAKED_AT
      ? saved.corners
      : project.cadPreview?.geoCorners && isValidCorners(project.cadPreview.geoCorners)
        ? project.cadPreview.geoCorners
        : undefined;
  const blocks = saved && isValidBlocks(saved.blocks) ? saved.blocks : [];
  const labelOverrides = saved && isValidLabelOverrides(saved.labelOverrides) ? saved.labelOverrides : {};
  const dimensionOverrides =
    saved && isValidDimensionOverrides(saved.dimensionOverrides) ? saved.dimensionOverrides : {};
  const documents = [
    ...documentsForProject(project.slug),
    ...clientDocuments.filter((doc) => !doc.projectSlug),
  ];

  // Start preloading AestheticMapCanvas chunk immediately
  useEffect(() => {
    void import('./components/viewer3d/AestheticMapCanvas');
  }, []);

  return (
    <>
      <div className="regal-farms-frame-wrap is-inline-map">
        <Suspense
          fallback={
            <div className="inline-map-loading">
              <span>Loading {project.name}…</span>
            </div>
          }
        >
          <AestheticMapCanvas
            projectName={project.name}
            projectSlug={project.slug}
            center={project.center}
            plots={[]}
            locationLabel={project.location}
            mapUrl={project.mapUrl}
            summary={project.summary}
            highlights={project.highlights}
            nearbyFallback={project.nearbyFallback}
            cadPreview={project.cadPreview}
            documents={documents}
            svgPlotData={svgPlotData}
            geoCorners={geoCorners}
            blocks={blocks}
            labelOverrides={labelOverrides}
            googleMapsUrl={project.mapUrl}
            dimensionOverrides={dimensionOverrides}
          />
          <BusinessMapBar
            projectSlug={project.slug}
            fallbackName={project.name}
            fallbackLocation={project.location}
            fallbackMapUrl={project.mapUrl}
          />
        </Suspense>
        <button
          type="button"
          className="map-touch-shield"
          onClick={() => setConfirmOpen(true)}
          aria-label={`Explore ${project.name} map`}
        >
          <span>Tap to explore map</span>
        </button>
      </div>
      <ExploreConfirmModal
        open={confirmOpen}
        title={project.name}
        onYes={() => {
          setConfirmOpen(false);
          navigate(`/viewer/${project.slug}`);
        }}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  );
}

function EmbeddedMapFrame({ src, title }: { src: string; title: string }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  return (
    <>
      <div className="regal-farms-frame-wrap">
        <iframe
          className="regal-farms-frame"
          src={src}
          title={title}
          allow="fullscreen; geolocation"
          loading="eager"
        />
        <button
          type="button"
          className="map-touch-shield"
          onClick={() => setConfirmOpen(true)}
          aria-label={`Explore ${title}`}
        >
          <span>Tap to explore map</span>
        </button>
      </div>
      <ExploreConfirmModal
        open={confirmOpen}
        title={title.replace(/\s*—.*$/, '')}
        onYes={() => {
          setConfirmOpen(false);
          window.location.href = src;
        }}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  );
}

function HomeV2() {
  const [heroMapSlug, setHeroMapSlug] = useState<string>(HERO_MAP_OPTIONS[0].slug);
  const heroMap = HERO_MAP_OPTIONS.find((option) => option.slug === heroMapSlug) ?? HERO_MAP_OPTIONS[0];
  useScrollReveal();
  return <div className="app-shell"><SiteHeader /><main className="home-main">
    <section className="hero-v2"><div className="hero-v2-copy"><span className="kicker"><Sparkles size={14} /> Interactive project intelligence</span><h1>See the site.<br /><em>Sell the vision.</em></h1><p>Swastik turns approved layouts into a beautiful, shareable plot experience with live status, satellite context, and clear buyer journeys.</p><div className="hero-v2-actions">
  <Link className="primary-button" to={DEFAULT_VIEWER_PATH}><Box size={16} /> Launch 3D viewer <ArrowRight size={16} /></Link>
  <a className="secondary-button" href={MAP_URL} target="_blank" rel="noreferrer">Open Regal Commercial Plot map <ExternalLink size={15} /></a>
  <a className="secondary-button" href="#regal-farms">Regal Farms Map <ArrowRight size={15} /></a>
</div><div className="hero-note"><BadgeCheck size={15} /> One link for every buyer conversation</div></div><div className="hero-v2-map hero-v2-map--regal">
  <div className="project-selector" role="tablist" aria-label="Choose a project map">
    {HERO_MAP_OPTIONS.map((option) => (
      <button
        key={option.slug}
        type="button"
        role="tab"
        aria-selected={heroMap.slug === option.slug}
        className={`project-selector-btn${heroMap.slug === option.slug ? ' is-active' : ''}`}
        onClick={() => setHeroMapSlug(option.slug)}
      >
        <span className="project-selector-label">{option.label}</span>
        <small className="project-selector-meta">{option.meta}</small>
      </button>
    ))}
  </div>
  <div className="hero-v2-map-frame">
    <EmbeddedMapFrame key={heroMap.slug} src={heroMap.src} title={heroMap.title} />
  </div>
</div></section>
    <section className="trust-row" aria-label="Why teams choose Swastik">
      <span className="trust-marquee">
        {[0, 1].map((copy) => (
          <span className="trust-track" aria-hidden={copy === 1} key={copy}>
            <span>Inspired by the best plot-viewing experiences</span><i />
            <span>Built for Indian real-estate teams</span><i />
            <span>Mobile · Desktop · WhatsApp</span><i />
            <span>Live 3D plot maps</span><i />
            <span>Instant buyer-ready links</span><i />
          </span>
        ))}
      </span>
    </section>
    <section className="home-section" id="projects">
      <div className="section-lead" data-reveal="up">
        <div><span className="kicker">Client projects</span><h2>Explore the places<br /><em>and their context.</em></h2></div>
        <p>Each preview shows the project layout and its nearby surroundings. Open a map for detailed context.</p>
      </div>
      <div className="project-map-embeds">
        {publishedProjects.map((project, index) => {
          const plotCount = plotCountsBySlug[project.slug] ?? 0;
          const viewerPath = `/viewer/${project.slug}`;
          return (
            <article
              className="regal-farms-embed project-map-embed"
              key={project.slug}
              data-reveal="up"
              style={{ '--reveal-delay': `${index * 90}ms` } as CSSProperties}
            >
              <div className="regal-farms-embed-header">
                <div>
                  <span className="kicker">
                    <Layers3 size={13} /> {project.category}
                    {plotCount > 0 ? ` · ${plotCount} plots · live 3D map` : ' · live 3D map'}
                  </span>
                  <h3>{project.name}</h3>
                  <p>
                    <MapPin size={13} /> {project.location}
                    {project.highlights?.length ? ` · ${project.highlights.slice(0, 3).join(' · ')}` : ''}
                  </p>
                </div>
                <div className="regal-farms-embed-actions">
                  <Link className="primary-button" to={viewerPath}>
                    Open full screen <ExternalLink size={14} />
                  </Link>
                  {project.mapUrl && (
                    <a className="secondary-button" href={project.mapUrl} target="_blank" rel="noreferrer">
                      Google Maps <ExternalLink size={14} />
                    </a>
                  )}
                </div>
              </div>
              <InlineProjectPreviewMap project={project} />
            </article>
          );
        })}
        <article
          className="regal-farms-embed project-map-embed"
          id="regal-farms"
          data-reveal="up"
          style={{ '--reveal-delay': `${publishedProjects.length * 90}ms` } as CSSProperties}
        >
          <div className="regal-farms-embed-header">
            <div>
              <span className="kicker"><Layers3 size={13} /> Farm plots · live 3D map</span>
              <h3>Regal Farms</h3>
              <p><MapPin size={13} /> State Highway 6, Nagavaladiya, Kutch · Interactive 2D/3D satellite map, live plot status, search, filters, gallery &amp; brochure</p>
            </div>
            <div className="regal-farms-embed-actions">
              <a className="secondary-button" href="/regal-map/" target="_blank" rel="noreferrer">
                Open full screen <ExternalLink size={14} />
              </a>
            </div>
          </div>
          <EmbeddedMapFrame src="/regal-map/" title="Regal Farms — Interactive 3D Plot Map" />
        </article>
      </div>
    </section>
    <section className="home-section home-pricing-section" id="pricing">
      <div className="section-lead" data-reveal="up">
        <div><span className="kicker">Customer plans</span><h2>Simple terms.<br /><em>Clear pricing.</em></h2></div>
        <p>Choose a plan duration. GST at 18% is added to the listed plan price.</p>
      </div>
      <div className="home-pricing-grid">
        {customerPlans.map(({ years, price }, index) => {
          const gst = Math.round(price * 0.18);
          return <article
            className={`home-pricing-card${years === 4 ? ' is-featured' : ''}`}
            key={years}
            data-reveal="up"
            style={{ '--reveal-delay': `${index * 85}ms` } as CSSProperties}
          >
            <div className="pricing-card-top">
              <span>{years} {years === 1 ? 'year' : 'years'}</span>
              {years === 4 && <em className="pricing-badge">Best value</em>}
            </div>
            <strong>{formatCurrency(price)}</strong>
            <small>+ {formatCurrency(gst)} GST</small>
            <b>Total {formatCurrency(price + gst)}</b>
          </article>;
        })}
      </div>
      <Link className="primary-button home-pricing-link" to="/plans" data-reveal="fade">View plans and contact us <ArrowRight size={15} /></Link>
    </section>
    <section className="home-section client-files-section">
      <div className="section-lead" data-reveal="up">
        <div><span className="kicker">Client documents</span><h2>Brochures and<br /><em>original drawings.</em></h2></div>
        <p>Client brochures and AutoCAD drawings are listed here. Public downloads are not available yet.</p>
      </div>
      <div className="client-files-grid">
        {clientDocuments.map((document, index) => (
          <div
            className="client-file-card is-pending"
            aria-disabled="true"
            key={document.id}
            data-reveal="up"
            style={{ '--reveal-delay': `${index * 70}ms` } as CSSProperties}
          >
            <span className="client-file-format">{document.format}</span>
            <span className="client-file-copy">
              <strong>{document.title}</strong>
              <small>{document.fileName}</small>
              <small>{document.format === 'DWG' ? 'AutoCAD DWG · Not published' : 'PDF · Not published'}</small>
            </span>
            <FileText size={16} />
          </div>
        ))}
      </div>
    </section>
    <section className="feature-band home-section" id="features">
      <div className="section-lead centered" data-reveal="up">
        <span className="kicker">A complete sales system</span>
        <h2>From drawing to<br /><em>decision day.</em></h2>
        <p>Every module is designed to help owners, sales teams, and buyers move with more confidence.</p>
      </div>
      <div className="feature-matrix">
        {['Satellite & live GPS', 'Plot search & filters', 'Gallery & walkthroughs', '3-tier role access', 'Dynamic dimensions', 'Zones & phases', 'Custom plot labels', 'Live inventory updates', 'Public / private links', 'WhatsApp deep-links', 'Var / sq ft / sq m', 'Project info panels'].map((name, index) => (
          <div
            className="feature-chip"
            key={name}
            data-reveal="up"
            style={{ '--reveal-delay': `${(index % 4) * 65}ms` } as CSSProperties}
          >
            <span>{String(index + 1).padStart(2, '0')}</span>
            <strong>{name}</strong>
            <ArrowRight size={14} />
          </div>
        ))}
      </div>
    </section>
    <section className="home-section requirement-row" id="requirements">
      <div data-reveal="left">
        <span className="kicker">Start with what you have</span>
        <h2>Bring a drawing.<br /><em>Leave with a map.</em></h2>
        <p>Approved CAD/PDF layout, GPS location, and brand assets are enough to begin building the digital project experience.</p>
        <Link className="primary-button" to="/admin">Prepare a project <ArrowRight size={16} /></Link>
      </div>
      <div className="requirements-steps" data-reveal="right">
        <div><b>01</b><span><strong>Layout file</strong><small>DXF, GeoJSON, or vector PDF</small></span></div>
        <div><b>02</b><span><strong>Project location</strong><small>GPS pin and surrounding context</small></span></div>
        <div><b>03</b><span><strong>Brand system</strong><small>Logo, colour, imagery, and story</small></span></div>
      </div>
    </section>
    <section className="faq-v2" id="faq">
      <span className="kicker" data-reveal="up">Questions, answered</span>
      <h2 data-reveal="up">A smooth start<br /><em>for every project.</em></h2>
      <Faq />
    </section>
    <section className="closing-cta" data-reveal="scale">
      <div><span className="kicker">Your next project starts here</span><h2>Make the map<br /><em>the first meeting.</em></h2></div>
      <Link className="light-button" to={DEFAULT_VIEWER_PATH}>View the experience <ArrowRight size={16} /></Link>
    </section>
  </main><AppFooter /></div>;
}

function PlansPage() {
  useScrollReveal();
  return <div className="app-shell">
    <SiteHeader />
    <main className="plans-page">
      <div className="plans-heading">
        <span className="kicker" data-reveal="up">Customer plans</span>
        <h1 data-reveal="up" style={{ '--reveal-delay': '70ms' } as CSSProperties}>Choose the plan<br /><em>that fits your term.</em></h1>
        <p data-reveal="up" style={{ '--reveal-delay': '140ms' } as CSSProperties}>Pick a plan duration. GST at 18% is added to the listed price.</p>
      </div>
      <div className="plans-grid">
        {customerPlans.map(({ years, price }, index) => {
          const gst = Math.round(price * 0.18);
          const total = price + gst;
          const message = `Hi, I am interested in the ${years}-year customer plan: ${formatCurrency(price)} + 18% GST (${formatCurrency(gst)}), total ${formatCurrency(total)}.`;
          return <article
            className={`plan-card${years === 4 ? ' is-featured' : ''}`}
            key={years}
            data-reveal="up"
            style={{ '--reveal-delay': `${140 + index * 80}ms` } as CSSProperties}
          >
            <div className="pricing-card-top">
              <span className="plan-term">{years} {years === 1 ? 'year' : 'years'}</span>
              {years === 4 && <em className="pricing-badge">Best value</em>}
            </div>
            <h2>{formatCurrency(price)}</h2>
            <p className="plan-gst">+ {formatCurrency(gst)} GST (18%)</p>
            <p className="plan-total">Total with GST <strong>{formatCurrency(total)}</strong></p>
            <a className="primary-button" href={whatsappUrl(message)} target="_blank" rel="noreferrer">Choose plan <ArrowRight size={14} /></a>
          </article>;
        })}
      </div>
      <p className="plans-payment-note" data-reveal="fade" style={{ '--reveal-delay': '420ms' } as CSSProperties}>Contact our team to confirm your plan and payment method.</p>
    </main>
    <AppFooter />
  </div>;
}

function Faq() {
  const [open, setOpen] = useState(0);
  const items: Array<[string, string]> = [
    ['What do we need to start?', 'An approved CAD or vector layout, GPS location, and your brand assets.'],
    ['Can public links hide sold or held plots?', 'Yes. Public and internal links use separate visibility modes.'],
    ['Does it support irregular plots?', 'Yes. The geometry workflow supports regular, corner, curved, and irregular boundaries.'],
    ['Will it work on mobile?', 'Yes. The viewer is designed for WhatsApp, mobile, tablet, and desktop.'],
  ];
  return (
    <div className="faq-items">
      {items.map(([q, a], i) => {
        const isOpen = open === i;
        return (
          <div
            className={`faq-row${isOpen ? ' is-open' : ''}`}
            key={q}
            data-reveal="up"
            style={{ '--reveal-delay': `${i * 70}ms` } as CSSProperties}
          >
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? -1 : i)}>
              <span>{q}</span>
              <ChevronDown size={17} />
            </button>
            <div className="faq-answer">
              <div><p>{a}</p></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AdminRoute() {
  return <Suspense fallback={<div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0d0d0d', color: '#c7e86a' }}>Loading workspace…</div>}>
    <AdminApp />
  </Suspense>;
}
function AppFooter() { return <footer className="app-footer"><div><Logo /><p>Interactive land experiences for teams who build places people believe in.</p><CompanyBranding compact /></div><div className="footer-links"><Link to="/#projects">Projects</Link><Link to="/plans">Customer plans</Link><Link to="/#features">Capabilities</Link><Link to="/onboard">Create your project</Link><a href={INSTAGRAM_URL} target="_blank" rel="noreferrer"><Instagram size={12} /> Instagram</a></div><small>© 2026 Swastik Enterprises · Powered by Swastik · Technology Partner: Wixfox Solutions · <a href="tel:+918511083277" style={{ color: '#fbbf24' }}>+91 85110 83277</a> · <a href="https://www.wixfox.com" target="_blank" rel="noreferrer" style={{ color: '#fbbf24' }}>www.wixfox.com</a></small></footer>; }

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const targetId = hash.slice(1);
      const scrollToEl = () => {
        const el = document.getElementById(targetId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      scrollToEl();
      const timer = window.setTimeout(scrollToEl, 80);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [pathname, hash]);
  return null;
}

function ProjectMapRoute() {
  return <Suspense fallback={<div role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#111827', color: '#fed7aa' }}>Loading project map…</div>}>
    <ProjectViewerPage />
  </Suspense>;
}

function RequireSuperAdmin({ children }: { children: JSX.Element }) {
  const { effectiveRole, impersonation } = useAuth();
  if (impersonation?.targetRole === 'super_admin' || effectiveRole === 'super_admin') return children;
  if (effectiveRole) return <Navigate to={homeRouteForRole(effectiveRole)} replace />;
  return <Navigate to="/login" replace />;
}

function RequireTechSupport({ children }: { children: JSX.Element }) {
  const { effectiveRole } = useAuth();
  if (effectiveRole === 'technician' || effectiveRole === 'super_admin') return children;
  if (effectiveRole) return <Navigate to={homeRouteForRole(effectiveRole)} replace />;
  return <Navigate to="/login" replace />;
}

function LazyFallback({ text = 'Loading…' }: { text?: string }) {
  return <div role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#07110e', color: '#a7f3d0' }}>{text}</div>;
}

function PortalRoute() {
  return <Suspense fallback={<LazyFallback text="Loading buyer portal…" />}>
    <PortalApp />
  </Suspense>;
}

function TenantRoute({ page }: { page: 'onboard' | 'builder-admin' | 'super-admin' }) {
  const Page = page === 'onboard' ? OnboardingPage : page === 'builder-admin' ? BuilderAdminPage : SuperAdminPage;
  return <Suspense fallback={<div role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0b1220', color: '#fbbf24' }}>Loading…</div>}>
    <Page />
  </Suspense>;
}

function ContactActions() {
  const path = useLocation().pathname;
  const isViewer = path.startsWith('/viewer') || path.startsWith('/p/') || path.startsWith('/view/');
  const isAdmin = path.startsWith('/admin') || path.startsWith('/super-admin') || path.startsWith('/tech-support') || path.startsWith('/technician');
  const isPortal = path.startsWith('/portal') || path.startsWith('/customer') || path === '/login' || path === '/signup' || path === '/verify-otp';
  if (isAdmin || isViewer || isPortal) return null;
  return <div className="contact-actions">
    <a className="whatsapp-fab" href={whatsappUrl('Hi, I would like to know more about Swastik Enterprises projects.')} target="_blank" rel="noreferrer" aria-label="Chat with Swastik Enterprises on WhatsApp">
      <MessageCircle size={20} />
      <span>WhatsApp</span>
    </a>
    <a className="instagram-fab" href={INSTAGRAM_URL} target="_blank" rel="noreferrer" aria-label="Visit Swastik Enterprises on Instagram">
      <Instagram size={20} />
      <span>Instagram</span>
    </a>
  </div>;
}

function RouteMeta() {
  const { pathname } = useLocation();
  useEffect(() => {
    let title = 'Swastik Enterprises — Interactive Plot Experiences';
    if (pathname === '/plans') title = 'Customer Plans — Swastik Enterprises';
    else if (pathname === '/onboard' || pathname === '/create') title = 'Create Your 3D Project Viewer — Swastik Enterprises';
    else if (pathname.startsWith('/portal') || pathname.startsWith('/customer')) title = 'Buyer Portal — Swastik Enterprises';
    else if (pathname.startsWith('/tech-support') || pathname.startsWith('/technician')) title = 'Technician Console — Swastik Enterprises';
    else if (pathname.startsWith('/super-admin')) title = 'Super Admin — Swastik Enterprises';
    else if (pathname.startsWith('/admin')) title = 'Estate Workspace — Swastik Enterprises';
    else if (pathname.startsWith('/viewer')) {
      const project = findPublishedProject(pathname.split('/')[2]);
      title = project ? `${project.name} — Swastik Enterprises` : 'Project Map — Swastik Enterprises';
    }
    document.title = title;
  }, [pathname]);
  return null;
}

function NotFoundPage() {
  return <div className="app-shell">
    <SiteHeader />
    <main className="not-found-page">
      <span className="kicker">Page not found</span>
      <h1>This address has<br /><em>moved or closed.</em></h1>
      <p>The page you opened is not part of the current Swastik experience. Jump back to the website or open one of the live project maps.</p>
      <div className="not-found-actions">
        <Link className="primary-button" to="/">Back to website <ArrowRight size={15} /></Link>
        <Link className="secondary-button" to={DEFAULT_VIEWER_PATH}>Open live viewer</Link>
      </div>
      <div className="not-found-projects">
        {publishedProjects.map((project) => <Link key={project.slug} to={`/viewer/${project.slug}`}>
          <span>{project.category}</span>
          <strong>{project.name}</strong>
          <MapPin size={12} /> {project.location}
        </Link>)}
      </div>
    </main>
    <AppFooter />
  </div>;
}

/**
 * Role-based subdomain routing: each staff subdomain is locked to its portal.
 * Primary host is GitHub Pages (Option 3 — free, auto-deploys on push);
 * the same SPA serves every host, so the hostname decides the entry portal.
 *  admin.swastiklands.online      -> Workspace (/admin/* only; anything else goes to /admin)
 *  superadmin.swastiklands.online -> Super Admin (/super-admin/* only; anything else goes to /super-admin)
 *  create.swastiklands.online     -> Builder Onboarding (/onboard, /create; anything else goes to /onboard)
 * Client-facing hosts (apex, www) are unaffected.
 */
const SUBDOMAIN_RULES: Array<{ host: string; home: string; allowed: (p: string) => boolean }> = [
  { host: 'admin.swastiklands.online', home: '/admin', allowed: (p) => p === '/admin' || p.startsWith('/admin/') || p === '/login' || p === '/signup' || p === '/verify-otp' },
  { host: 'superadmin.swastiklands.online', home: '/super-admin', allowed: (p) => p === '/super-admin' || p.startsWith('/super-admin/') || p === '/login' || p === '/signup' || p === '/verify-otp' },
  {
    host: 'create.swastiklands.online',
    home: '/onboard',
    allowed: (p) => p === '/onboard' || p === '/create' || p.startsWith('/onboard/') || p.startsWith('/create/') || p === '/login' || p === '/signup' || p === '/verify-otp',
  },
];

function SubdomainEntry() {
  const { pathname } = useLocation();
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const rule = SUBDOMAIN_RULES.find((r) => r.host === host);
  if (rule && !rule.allowed(pathname)) return <Navigate to={rule.home} replace />;
  return null;
}

export default function AppV2() {
  return <AuthProvider>
    <ScrollManager />
    <RouteMeta />
    <SubdomainEntry />
    <Routes>
      <Route path="/" element={<HomeV2 />} />
      <Route path="/plans" element={<PlansPage />} />
      <Route path="/login" element={<Suspense fallback={<LazyFallback />}><UnifiedLoginPage /></Suspense>} />
      <Route path="/signup" element={<Suspense fallback={<LazyFallback />}><SignupPage /></Suspense>} />
      <Route path="/verify-otp" element={<Suspense fallback={<LazyFallback />}><VerifyOtpPage /></Suspense>} />
      <Route path="/viewer" element={<Navigate to={DEFAULT_VIEWER_PATH} replace />} />
      <Route path="/viewer/:slug" element={<ProjectMapRoute />} />
      <Route path="/view/:slug" element={<ProjectMapRoute />} />
      <Route path="/onboard" element={<TenantRoute page="onboard" />} />
      <Route path="/create" element={<Navigate to="/onboard" replace />} />
      <Route path="/p/:slug" element={<ProjectMapRoute />} />
      <Route path="/p/:slug/admin" element={<TenantRoute page="builder-admin" />} />
      <Route
        path="/super-admin/*"
        element={
          <RequireSuperAdmin>
            <Suspense fallback={<LazyFallback text="Loading Super Admin…" />}>
              <SuperAdminDashboardApp />
            </Suspense>
          </RequireSuperAdmin>
        }
      />
      <Route
        path="/tech-support/*"
        element={
          <RequireTechSupport>
            <Suspense fallback={<LazyFallback text="Loading Technician Console…" />}>
              <TechSupportApp />
            </Suspense>
          </RequireTechSupport>
        }
      />
      <Route path="/technician/*" element={<Navigate to="/tech-support" replace />} />
      <Route path="/portal/*" element={<PortalRoute />} />
      <Route path="/customer/*" element={<Navigate to="/portal" replace />} />
      <Route path="/admin/*" element={<AdminRoute />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    <ContactActions />
    <CreateMapFab />
  </AuthProvider>;
}
