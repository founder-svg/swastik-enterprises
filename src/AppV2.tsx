import { lazy, Suspense, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BadgeCheck, Box, ChevronDown, ExternalLink, FileText, Filter, Home, Instagram, Layers3, MapPin, MapPinned, Menu, MessageCircle, Navigation, Search, Share2, ShieldCheck, SlidersHorizontal, Sparkles, UserRound, X } from 'lucide-react';
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { INSTAGRAM_URL, whatsappUrl } from './lib/contact';
import { clientDocuments, clientProjects } from './lib/clientProjects';
import { formatDistance } from './lib/autoDetectArea';
import './pricing.css';
import './client-projects.css';

const ProjectViewerPage = lazy(() => import('./pages/public/ProjectViewerPage'));
const MAP_URL = clientProjects[0].mapUrl;
const spacerUrl = 'https://spacer.land/SpDemo?status=IChCP';
const plots = [
  { id: 'A-12', area: '1,080 sq ft', status: 'Available', zone: 'Garden edge', color: '#a9dc9e' },
  { id: 'B-07', area: '1,250 sq ft', status: 'Featured', zone: 'Main boulevard', color: '#f4bd77' },
  { id: 'C-21', area: '980 sq ft', status: 'Reserved', zone: 'Corner plot', color: '#a9a1dd' },
  { id: 'D-03', area: '1,440 sq ft', status: 'Available', zone: 'East sector', color: '#a9dc9e' },
  { id: 'E-16', area: '1,120 sq ft', status: 'On hold', zone: 'Park facing', color: '#f0a875' },
  { id: 'F-04', area: '1,560 sq ft', status: 'Available', zone: 'Clubhouse side', color: '#a9dc9e' },
];
const nearbyPlaces = [
  { id: 'airport', name: 'Kandla Airport', category: 'Transport', distance: '18 min', detail: 'Regional airport access via Gandhidham highway', position: 'nearby-marker-1' },
  { id: 'school', name: 'Delhi Public School', category: 'Education', distance: '9 min', detail: 'School and everyday family amenities nearby', position: 'nearby-marker-2' },
  { id: 'hospital', name: 'GK General Hospital', category: 'Healthcare', distance: '12 min', detail: 'Multi-speciality hospital and emergency care', position: 'nearby-marker-3' },
  { id: 'market', name: 'Gandhidham Market', category: 'Retail', distance: '14 min', detail: 'Shopping, food, banking, and daily essentials', position: 'nearby-marker-4' },
];
const customerPlans = [
  { years: 1, price: 5000 },
  { years: 2, price: 10000 },
  { years: 3, price: 15000 },
  { years: 4, price: 18000 },
];
const formatCurrency = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

function Logo() { return <Link className="app-logo" to="/"><img src={`${import.meta.env.BASE_URL}swastik-logo.png`} alt="Swastik Enterprises" /><span>SWASTIK<small>Interactive land experiences</small></span></Link>; }
function SiteHeader() { const [menu, setMenu] = useState(false); return <header className="app-header"><div className="app-header-inner"><Logo /><nav className={menu ? 'app-nav mobile-open' : 'app-nav'}><a href="/#projects" onClick={() => setMenu(false)}>Projects</a><Link to="/plans" onClick={() => setMenu(false)}>Pricing</Link><a href="/#features" onClick={() => setMenu(false)}>Capabilities</a><a href="/#requirements" onClick={() => setMenu(false)}>Requirements</a><Link to="/admin" onClick={() => setMenu(false)}>Workspace</Link></nav><div className="header-tools"><Link to="/admin" className="header-login"><UserRound size={14} /> Team login</Link><Link to="/viewer/swastik-greens" className="header-button">Open viewer <ArrowRight size={14} /></Link></div><button className="menu-toggle" aria-label="Open menu" onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button></div></header>; }

function HomeV2() {
  return <div className="app-shell"><SiteHeader /><main className="home-main">
    <section className="hero-v2"><div className="hero-v2-copy"><span className="kicker"><Sparkles size={14} /> Interactive project intelligence</span><h1>See the site.<br /><em>Sell the vision.</em></h1><p>Swastik turns approved layouts into a beautiful, shareable plot experience with live status, satellite context, and clear buyer journeys.</p><div className="hero-v2-actions"><Link className="primary-button" to="/viewer/swastik-greens"><Box size={16} /> Launch 3D viewer <ArrowRight size={16} /></Link><a className="secondary-button" href={MAP_URL} target="_blank" rel="noreferrer">Open Regal Commercial Plot map <ExternalLink size={15} /></a></div><div className="hero-note"><BadgeCheck size={15} /> One link for every buyer conversation</div></div><div className="hero-v2-map"><div className="map-surface" /><div className="map-polygon polygon-a" /><div className="map-polygon polygon-b" /><div className="map-polygon polygon-c" /><span className="map-tag tag-a">A-12 <small>Available</small></span><span className="map-tag tag-b">B-07 <small>Featured</small></span><span className="map-tag tag-c">C-21 <small>Reserved</small></span><div className="map-topbar"><span><Layers3 size={14} /> Satellite</span><span><span className="live-dot" /> Live inventory</span></div><div className="map-bottom"><span>SWASTIK GREENS</span><small>PROJECT PREVIEW · PHASE 01</small></div></div></section>
    <section className="trust-row"><span>Inspired by the best plot-viewing experiences</span><div /><span>Built for Indian real-estate teams</span><div /><span>Mobile · Desktop · WhatsApp</span></section>
    <section className="home-section" id="projects">
      <div className="section-lead">
        <div><span className="kicker">Client projects</span><h2>Explore the places<br /><em>and their context.</em></h2></div>
        <p>Each preview shows the project layout and its nearby surroundings. Open a map for detailed context.</p>
      </div>
      <div className="project-list">
        {clientProjects.map((project, index) => <Link className={`project-tile tile-${index}`} to={`/viewer/${project.slug}`} key={project.slug}>
          <div className="tile-art">
            {project.cadPreview && <img className="tile-cad-preview" src={`${import.meta.env.BASE_URL}${project.cadPreview.asset}`} alt={`${project.name} AutoCAD layout preview`} />}
            <span className="tile-live"><i /> CAD layout preview</span>
            <span className="tile-cad-caption">Indicative placement · open map</span>
            <span className="tile-plot tile-plot-a">{project.category}</span>
            <span className="tile-plot tile-plot-c">{project.highlights?.[0] ?? 'Nearby map'}</span>
          </div>
          <div className="tile-copy">
            <span>{project.category}</span>
            <h3>{project.name}</h3>
            <p><MapPin size={13} /> {project.location}</p>
            {project.nearbyFallback.length > 0 && <div className="tile-surroundings">
              <span className="tile-surroundings-label">Nearby</span>
              <div>{project.nearbyFallback.slice(0, 2).map((place) => <p key={place.id}>
                <MapPin size={11} /><span>{place.name}</span><small>{place.category} · ~{formatDistance(place.distanceMeters)}</small>
              </p>)}</div>
            </div>}
            <strong>Explore project map <ArrowRight size={14} /></strong>
          </div>
        </Link>)}
      </div>
    </section>
    <section className="home-section home-pricing-section" id="pricing">
      <div className="section-lead">
        <div><span className="kicker">Customer plans</span><h2>Simple terms.<br /><em>Clear pricing.</em></h2></div>
        <p>Choose a plan duration. GST at 18% is added to the listed plan price.</p>
      </div>
      <div className="home-pricing-grid">
        {customerPlans.map(({ years, price }) => {
          const gst = Math.round(price * 0.18);
          return <article className="home-pricing-card" key={years}>
            <span>{years} {years === 1 ? 'year' : 'years'}</span>
            <strong>{formatCurrency(price)}</strong>
            <small>+ {formatCurrency(gst)} GST</small>
            <b>Total {formatCurrency(price + gst)}</b>
          </article>;
        })}
      </div>
      <Link className="primary-button home-pricing-link" to="/plans">View plans and contact us <ArrowRight size={15} /></Link>
    </section>
    <section className="home-section client-files-section"><div className="section-lead"><div><span className="kicker">Client documents</span><h2>Brochures and<br /><em>original drawings.</em></h2></div><p>Client brochures and AutoCAD drawings are listed here. Public downloads are not available yet.</p></div><div className="client-files-grid">{clientDocuments.map((document) => <div className="client-file-card is-pending" aria-disabled="true" key={document.id}><span className="client-file-format">{document.format}</span><span className="client-file-copy"><strong>{document.title}</strong><small>{document.fileName}</small><small>{document.format === 'DWG' ? 'AutoCAD DWG · Not published' : 'PDF · Not published'}</small></span><FileText size={16} /></div>)}</div></section>
    <section className="feature-band home-section" id="features"><div className="section-lead centered"><span className="kicker">A complete sales system</span><h2>From drawing to<br /><em>decision day.</em></h2><p>Every module is designed to help owners, sales teams, and buyers move with more confidence.</p></div><div className="feature-matrix">{['Satellite & live GPS', 'Plot search & filters', 'Gallery & walkthroughs', '3-tier role access', 'Dynamic dimensions', 'Zones & phases', 'Custom plot labels', 'Live inventory updates', 'Public / private links', 'WhatsApp deep-links', 'Var / sq ft / sq m', 'Project info panels'].map((name, index) => <div className="feature-chip" key={name}><span>{String(index + 1).padStart(2, '0')}</span><strong>{name}</strong><ArrowRight size={14} /></div>)}</div></section>
    <section className="home-section requirement-row" id="requirements"><div><span className="kicker">Start with what you have</span><h2>Bring a drawing.<br /><em>Leave with a map.</em></h2><p>Approved CAD/PDF layout, GPS location, and brand assets are enough to begin building the digital project experience.</p><Link className="primary-button" to="/admin">Prepare a project <ArrowRight size={16} /></Link></div><div className="requirements-steps"><div><b>01</b><span><strong>Layout file</strong><small>DXF, GeoJSON, or vector PDF</small></span></div><div><b>02</b><span><strong>Project location</strong><small>GPS pin and surrounding context</small></span></div><div><b>03</b><span><strong>Brand system</strong><small>Logo, colour, imagery, and story</small></span></div></div></section>
    <section className="faq-v2" id="faq"><span className="kicker">Questions, answered</span><h2>A smooth start<br /><em>for every project.</em></h2><Faq /></section>
    <section className="closing-cta"><div><span className="kicker">Your next project starts here</span><h2>Make the map<br /><em>the first meeting.</em></h2></div><Link className="light-button" to="/viewer/riva-farms">View the experience <ArrowRight size={16} /></Link></section>
  </main><AppFooter /></div>;
}

function PlansPage() {
  return <div className="app-shell">
    <SiteHeader />
    <main className="plans-page">
      <div className="plans-heading">
        <span className="kicker">Customer plans</span>
        <h1>Choose the plan<br /><em>that fits your term.</em></h1>
        <p>Pick a plan duration. GST at 18% is added to the listed price.</p>
      </div>
      <div className="plans-grid">
        {customerPlans.map(({ years, price }) => {
          const gst = Math.round(price * 0.18);
          const total = price + gst;
          const message = `Hi, I am interested in the ${years}-year customer plan: ${formatCurrency(price)} + 18% GST (${formatCurrency(gst)}), total ${formatCurrency(total)}.`;
          return <article className="plan-card" key={years}>
            <span className="plan-term">{years} {years === 1 ? 'year' : 'years'}</span>
            <h2>{formatCurrency(price)}</h2>
            <p className="plan-gst">+ {formatCurrency(gst)} GST (18%)</p>
            <p className="plan-total">Total with GST <strong>{formatCurrency(total)}</strong></p>
            <a className="primary-button" href={whatsappUrl(message)} target="_blank" rel="noreferrer">Choose plan <ArrowRight size={14} /></a>
          </article>;
        })}
      </div>
      <p className="plans-payment-note">Contact our team to confirm your plan and payment method.</p>
    </main>
    <AppFooter />
  </div>;
}

function Faq() { const [open, setOpen] = useState(0); const items = [['What do we need to start?', 'An approved CAD or vector layout, GPS location, and your brand assets.'], ['Can public links hide sold or held plots?', 'Yes. Public and internal links use separate visibility modes.'], ['Does it support irregular plots?', 'Yes. The geometry workflow supports regular, corner, curved, and irregular boundaries.'], ['Will it work on mobile?', 'Yes. The viewer is designed for WhatsApp, mobile, tablet, and desktop.']]; return <div className="faq-items">{items.map(([q, a], i) => <div className="faq-row" key={q}><button onClick={() => setOpen(open === i ? -1 : i)}><span>{q}</span><ChevronDown size={17} /></button>{open === i && <p>{a}</p>}</div>)}</div>; }

function Viewer() { const { slug = 'swastik-greens' } = useParams(); const [query, setQuery] = useState(''); const [filter, setFilter] = useState('All'); const [selected, setSelected] = useState(plots[0]); const [showExternal, setShowExternal] = useState(false); const [mode3d, setMode3d] = useState(true); const navigate = useNavigate(); const visiblePlots = useMemo(() => plots.filter(plot => (filter === 'All' || plot.status === filter) && plot.id.toLowerCase().includes(query.toLowerCase())), [filter, query]); return <div className="viewer-app"><header className="viewer-header"><button className="back-button" onClick={() => navigate('/')}><ArrowLeft size={16} /> Home</button><div className="viewer-title"><span>SWASTIK ENTERPRISES</span><strong>{slug.replaceAll('-', ' ')}</strong></div><div className="viewer-header-actions"><button onClick={() => setMode3d(!mode3d)}><Box size={15} /> {mode3d ? '3D view' : '2D view'}</button><button onClick={() => navigator.clipboard?.writeText(window.location.href)}><Share2 size={15} /> Share</button></div></header><div className="viewer-body"><aside className="plot-sidebar"><div className="sidebar-heading"><div><span className="kicker">Interactive inventory</span><h1>Find your<br /><em>plot.</em></h1></div><button aria-label="Close sidebar" onClick={() => navigate('/')}><X size={16} /></button></div><div className="search-box"><Search size={15} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search plot number" /></div><div className="filter-row">{['All', 'Available', 'Reserved', 'On hold'].map(item => <button className={filter === item ? 'active' : ''} onClick={() => setFilter(item)} key={item}>{item}</button>)}</div><div className="plot-results">{visiblePlots.map(plot => <button className={`plot-result ${selected.id === plot.id ? 'selected' : ''}`} onClick={() => setSelected(plot)} key={plot.id}><span className="plot-swatch" style={{ background: plot.color }} /><span><strong>{plot.id}</strong><small>{plot.zone}</small></span><b>{plot.area}</b></button>)}{visiblePlots.length === 0 && <p className="empty-state">No plots match this search.</p>}</div><a className="regal-link" href={MAP_URL} target="_blank" rel="noreferrer"><Navigation size={15} /> Open Regal Farms 3D layout <ExternalLink size={13} /></a></aside><section className={`viewer-canvas ${mode3d ? 'is-3d' : 'is-2d'}`}><div className="canvas-grid" /><div className="canvas-roads road-a" /><div className="canvas-roads road-b" /><div className="viewer-plots">{plots.map((plot, index) => <button key={plot.id} className={`canvas-plot canvas-plot-${index + 1} ${selected.id === plot.id ? 'is-selected' : ''}`} onClick={() => setSelected(plot)} style={{ background: `${plot.color}b8` }}>{plot.id}</button>)}</div><div className="viewer-canvas-tools"><button onClick={() => setShowExternal(true)}><Navigation size={15} /> Open live map</button><button onClick={() => alert('Map reset to project centre.') }><Home size={15} /> Reset view</button></div><div className="viewer-legend"><span><i className="available" /> Available</span><span><i className="reserved" /> Reserved</span><span><i className="hold" /> On hold</span></div>{showExternal && <div className="map-modal"><div className="map-modal-head"><strong>Regal Farms 3D Plot Layout</strong><button onClick={() => setShowExternal(false)}><X size={17} /></button></div><iframe title="Regal Farms 3D Plot Layout" src={MAP_URL} /><a className="primary-button" href={MAP_URL} target="_blank" rel="noreferrer">Open in a new tab <ExternalLink size={15} /></a></div>}</section><aside className="plot-inspector"><span className="kicker">Selected plot</span><div className="inspector-id"><h2>{selected.id}</h2><span className="status-badge">{selected.status}</span></div><p className="inspector-zone"><MapPin size={14} /> {selected.zone} · Swastik Greens</p><div className="inspector-stats"><div><small>Published area</small><strong>{selected.area}</strong></div><div><small>Facing</small><strong>East</strong></div></div><div className="inspector-actions"><button className="primary-button" onClick={() => alert(`Hold request started for ${selected.id}.`)}>Request a hold <ArrowRight size={15} /></button><a className="secondary-button" href={`https://www.google.com/maps/search/?api=1&query=23.254746,69.634778`} target="_blank" rel="noreferrer"><Navigation size={15} /> Directions</a><a className="whatsapp-button" href={`https://wa.me/?text=I%20am%20interested%20in%20plot%20${selected.id}%20at%20Swastik%20Greens`} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Ask on WhatsApp</a></div><div className="inspector-note"><ShieldCheck size={15} /><span>Public viewer mode hides internal pricing and customer details.</span></div></aside></div></div>; }

function ViewerWithNearby() {
  const { slug = 'swastik-greens' } = useParams();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [selected, setSelected] = useState(plots[0]);
  const [selectedNearby, setSelectedNearby] = useState<typeof nearbyPlaces[number] | null>(null);
  const [nearbyFilter, setNearbyFilter] = useState('All');
  const [showNearby, setShowNearby] = useState(true);
  const [showExternal, setShowExternal] = useState(false);
  const [mode3d, setMode3d] = useState(true);
  const navigate = useNavigate();
  const visiblePlots = useMemo(() => plots.filter(plot => (filter === 'All' || plot.status === filter) && plot.id.toLowerCase().includes(query.toLowerCase())), [filter, query]);
  const visibleNearby = useMemo(() => nearbyPlaces.filter(place => nearbyFilter === 'All' || place.category === nearbyFilter), [nearbyFilter]);

  return <div className="viewer-app">
    <header className="viewer-header">
      <button className="back-button" onClick={() => navigate('/')}><ArrowLeft size={16} /> Home</button>
      <div className="viewer-title"><span>SWASTIK ENTERPRISES</span><strong>{slug.replaceAll('-', ' ')}</strong></div>
      <div className="viewer-header-actions"><button onClick={() => setMode3d(!mode3d)}><Box size={15} /> {mode3d ? '3D view' : '2D view'}</button><button onClick={() => navigator.clipboard?.writeText(window.location.href)}><Share2 size={15} /> Share</button></div>
    </header>
    <div className="viewer-body">
      <aside className="plot-sidebar">
        <div className="sidebar-heading"><div><span className="kicker">Interactive inventory</span><h1>Find your<br /><em>plot.</em></h1></div><button aria-label="Close sidebar" onClick={() => navigate('/')}><X size={16} /></button></div>
        <div className="search-box"><Search size={15} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search plot number" /></div>
        <div className="filter-row">{['All', 'Available', 'Reserved', 'On hold'].map(item => <button className={filter === item ? 'active' : ''} onClick={() => setFilter(item)} key={item}>{item}</button>)}</div>
        <div className="plot-results">{visiblePlots.map(plot => <button className={`plot-result ${selected.id === plot.id ? 'selected' : ''}`} onClick={() => setSelected(plot)} key={plot.id}><span className="plot-swatch" style={{ background: plot.color }} /><span><strong>{plot.id}</strong><small>{plot.zone}</small></span><b>{plot.area}</b></button>)}{visiblePlots.length === 0 && <p className="empty-state">No plots match this search.</p>}</div>
        <div className="nearby-sidebar-section"><div className="nearby-sidebar-heading"><span><MapPinned size={15} /> Nearby surroundings</span><button className={showNearby ? 'active' : ''} onClick={() => setShowNearby(!showNearby)}>{showNearby ? 'Shown' : 'Hidden'}</button></div>{showNearby && <><div className="filter-row nearby-filters">{['All', 'Education', 'Healthcare', 'Retail', 'Transport'].map(item => <button className={nearbyFilter === item ? 'active' : ''} onClick={() => setNearbyFilter(item)} key={item}>{item}</button>)}</div><div className="nearby-list">{visibleNearby.map(place => <button className={selectedNearby?.id === place.id ? 'selected' : ''} onClick={() => setSelectedNearby(place)} key={place.id}><span className="nearby-icon"><MapPin size={14} /></span><span><strong>{place.name}</strong><small>{place.category} · {place.distance}</small></span><ArrowRight size={14} /></button>)}</div></>}</div>
        <a className="regal-link" href={MAP_URL} target="_blank" rel="noreferrer"><Navigation size={15} /> Open Regal Farms 3D layout <ExternalLink size={13} /></a>
      </aside>
      <section className={`viewer-canvas ${mode3d ? 'is-3d' : 'is-2d'}`}>
        <div className="canvas-grid" /><div className="canvas-roads road-a" /><div className="canvas-roads road-b" />
        <div className="viewer-plots">{plots.map((plot, index) => <button key={plot.id} className={`canvas-plot canvas-plot-${index + 1} ${selected.id === plot.id ? 'is-selected' : ''}`} onClick={() => setSelected(plot)} style={{ background: `${plot.color}b8` }}>{plot.id}</button>)}</div>
        {showNearby && <div className="nearby-markers">{nearbyPlaces.map(place => <button key={place.id} className={`nearby-marker ${place.position} ${selectedNearby?.id === place.id ? 'is-selected' : ''}`} onClick={() => setSelectedNearby(place)} title={`View ${place.name}`}><MapPin size={16} /><span>{place.name}</span></button>)}</div>}
        <div className="map-context-label"><MapPinned size={14} /> Nearby context <small>Tap a marker to explore</small></div>
        <div className="viewer-canvas-tools"><button onClick={() => setShowExternal(true)}><Navigation size={15} /> Open live map</button><button onClick={() => { setSelectedNearby(null); setNearbyFilter('All'); }}><Home size={15} /> Reset view</button></div>
        <div className="viewer-legend"><span><i className="available" /> Available</span><span><i className="reserved" /> Reserved</span><span><i className="hold" /> On hold</span><span><i className="nearby-dot" /> Nearby</span></div>
        {selectedNearby && <div className="nearby-detail-card"><button aria-label="Close nearby detail" onClick={() => setSelectedNearby(null)}><X size={15} /></button><span className="kicker">Nearby detail</span><h3>{selectedNearby.name}</h3><p>{selectedNearby.detail}</p><strong><MapPin size={14} /> {selectedNearby.distance} from project</strong><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedNearby.name + ' Gujarat')}`} target="_blank" rel="noreferrer">Open directions <ExternalLink size={13} /></a></div>}
        {showExternal && <div className="map-modal"><div className="map-modal-head"><strong>Regal Farms 3D Plot Layout</strong><button onClick={() => setShowExternal(false)}><X size={17} /></button></div><iframe title="Regal Farms 3D Plot Layout" src={MAP_URL} /><a className="primary-button" href={MAP_URL} target="_blank" rel="noreferrer">Open in a new tab <ExternalLink size={15} /></a></div>}
      </section>
      <aside className="plot-inspector"><span className="kicker">Selected plot</span><div className="inspector-id"><h2>{selected.id}</h2><span className="status-badge">{selected.status}</span></div><p className="inspector-zone"><MapPin size={14} /> {selected.zone} · Swastik Greens</p><div className="inspector-stats"><div><small>Published area</small><strong>{selected.area}</strong></div><div><small>Facing</small><strong>East</strong></div></div><div className="inspector-actions"><button className="primary-button" onClick={() => alert(`Hold request started for ${selected.id}.`)}>Request a hold <ArrowRight size={15} /></button><a className="secondary-button" href="https://www.google.com/maps/search/?api=1&query=23.254746,69.634778" target="_blank" rel="noreferrer"><Navigation size={15} /> Directions</a><a className="whatsapp-button" href={`https://wa.me/?text=I%20am%20interested%20in%20plot%20${selected.id}%20at%20Swastik%20Greens`} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Ask on WhatsApp</a></div><div className="inspector-note"><ShieldCheck size={15} /><span>Public viewer mode hides internal pricing and customer details.</span></div></aside>
    </div>
  </div>;
}

function Admin() { const [tab, setTab] = useState('Overview'); const [notice, setNotice] = useState(''); return <div className="app-shell"><SiteHeader /><main className="admin-page"><div className="admin-heading"><div><span className="kicker">Private workspace</span><h1>Project<br /><em>operations.</em></h1></div><button className="primary-button" onClick={() => setNotice('New project form is ready for the project data.')}>+ New project</button></div><div className="admin-tabs">{['Overview', 'Projects', 'Inventory', 'Team'].map(item => <button className={tab === item ? 'active' : ''} onClick={() => setTab(item)} key={item}>{item}</button>)}</div>{notice && <div className="admin-notice">{notice}<button onClick={() => setNotice('')}><X size={14} /></button></div>}<div className="admin-grid"><section className="admin-panel"><span className="kicker">{tab}</span><h2>{tab === 'Overview' ? 'Your project control centre.' : `${tab} management`}</h2><p>Connect live projects, plots, enquiries, and team activity from a single controlled workspace.</p><div className="admin-metrics"><div><strong>3</strong><small>Projects</small></div><div><strong>304</strong><small>Mapped plots</small></div><div><strong>148</strong><small>Available</small></div></div><Link className="primary-button" to="/viewer/swastik-greens">Open live viewer <ArrowRight size={15} /></Link></section><section className="admin-panel admin-list"><div className="panel-top"><h3>Quick actions</h3><SlidersHorizontal size={16} /></div>{[['Import a layout', 'DXF, GeoJSON, or PDF geometry'], ['Update inventory', 'Available, hold, reserved, sold'], ['Manage team', 'Owner, employee, customer access'], ['Share a project', 'Public and internal link modes']].map(([title, text]) => <button onClick={() => setNotice(`${title} module selected.`)} key={title}><span className="action-icon"><Layers3 size={15} /></span><span><strong>{title}</strong><small>{text}</small></span><ArrowRight size={15} /></button>)}</section></div></main></div>; }
function AppFooter() { return <footer className="app-footer"><div><Logo /><p>Interactive land experiences for teams who build places people believe in.</p></div><div className="footer-links"><a href="/#projects">Projects</a><Link to="/plans">Customer plans</Link><a href="/#features">Capabilities</a><Link to="/admin">Workspace</Link><a href={INSTAGRAM_URL} target="_blank" rel="noreferrer"><Instagram size={12} /> Instagram</a><a href={spacerUrl} target="_blank" rel="noreferrer">Reference demo <ExternalLink size={11} /></a></div><small>© 2026 Swastik Enterprises · Powered by Wixfox Technologies</small></footer>; }

function ProjectMapRoute() {
  return <Suspense fallback={<div role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#111827', color: '#fed7aa' }}>Loading project map…</div>}>
    <ProjectViewerPage />
  </Suspense>;
}

function ContactActions() {
  const isViewer = useLocation().pathname.startsWith('/viewer');
  return <div className={`contact-actions${isViewer ? ' contact-actions-viewer' : ''}`}>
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

export default function AppV2() { return <><Routes><Route path="/" element={<HomeV2 />} /><Route path="/plans" element={<PlansPage />} /><Route path="/viewer" element={<ProjectMapRoute />} /><Route path="/viewer/:slug" element={<ProjectMapRoute />} /><Route path="/admin" element={<Admin />} /><Route path="*" element={<HomeV2 />} /></Routes><ContactActions /></>; }
