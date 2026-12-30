import { useState } from 'react';
import { ArrowRight, BadgeCheck, ChevronDown, Compass, FileText, GalleryHorizontal, Globe2, Layers3, MapPin, Menu, Navigation, Play, Ruler, Search, ShieldCheck, Sparkles, Users, X, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';

const features = [
  ['Satellite View', 'Place every layout into its real-world location.', Globe2],
  ['Live GPS & Directions', 'Guide buyers from the city to the project gate.', Navigation],
  ['Instant Plot Search', 'Find any plot, sector, or corner unit in seconds.', Search],
  ['Gallery & Walkthroughs', 'Keep site images and video close to every project.', GalleryHorizontal],
  ['Three Role Workspaces', 'Separate controls for owners, teams, and buyers.', Users],
  ['Dynamic Dimensions', 'Show side lengths and areas from approved geometry.', Ruler],
  ['Zones & Phases', 'Organise residential, commercial, and amenity areas.', Layers3],
  ['Custom Plot Labels', 'Highlight garden-facing, corner, or premium plots.', BadgeCheck],
  ['Live Inventory', 'Available, hold, reserved, sold, and owner status.', Zap],
  ['Private Sharing', 'Public showcase and internal inventory links.', ShieldCheck],
  ['One-Link Experience', 'A smooth viewer for WhatsApp, mobile, and desktop.', Compass],
  ['Unit Conversion', 'Switch between Var, square feet, and square metres.', FileText],
] as const;

const projects = [
  { name: 'Swastik Greens', place: 'Kutch · Gujarat', type: 'Residential plotting', plots: '148 plots', tone: 'sage' },
  { name: 'Swastik Industrial Park', place: 'Mundra corridor · Gujarat', type: 'Industrial development', plots: '64 plots', tone: 'sand' },
  { name: 'Swastik Royal Enclave', place: 'Adipur · Gujarat', type: 'Premium villa plots', plots: '92 plots', tone: 'rose' },
];

const faqs = [
  ['What do we need to start?', 'An approved CAD or vector layout, the project GPS location, and your brand assets. We can then prepare the geometry for the interactive viewer.'],
  ['Can public visitors see sold or held plots?', 'No. Public and internal links are separate. Public links can hide sensitive inventory and pricing while staff links show live operations data.'],
  ['Does the system support irregular plots?', 'Yes. The planned geometry pipeline supports regular, corner, curved, and irregular polygon boundaries with commercial area overrides.'],
  ['Will the map work on mobile?', 'Yes. The viewer is designed for a single link shared through WhatsApp and will adapt to mobile, tablet, and desktop screens.'],
];

function Logo({ compact = false }: { compact?: boolean }) {
  return <Link className="brand" to="/"><img src="/swastik-logo.png?v=20261231" alt="Swastik Enterprises logo" /><span>{compact ? 'SWASTIK' : 'SWASTIK ENTERPRISES'}<small>Interactive land experiences</small></span></Link>;
}

function Header() {
  const [open, setOpen] = useState(false);
  return <header className="site-header"><div className="header-inner"><Logo /><nav className={open ? 'nav-open' : ''}><a href="#projects" onClick={() => setOpen(false)}>Projects</a><a href="#features" onClick={() => setOpen(false)}>Capabilities</a><a href="#requirements" onClick={() => setOpen(false)}>Requirements</a><a href="#faq" onClick={() => setOpen(false)}>FAQ</a></nav><div className="header-actions"><Link className="login-link" to="/admin">Team login</Link><Link className="button button-small" to="/viewer">Open viewer <ArrowRight size={15} /></Link></div><button className="menu-button" onClick={() => setOpen(!open)} aria-label="Toggle menu">{open ? <X /> : <Menu />}</button></div></header>;
}

function ProjectCard({ project }: { project: typeof projects[number] }) {
  return <Link className={`project-card ${project.tone}`} to="/viewer"><div className="project-art"><span className="project-orbit" /><span className="project-chip"><span /> Live project</span><span className="project-coordinates">23° 15' 16.8" N<br />69° 38' 05.2" E</span><span className="plot-mini plot-a">A-12</span><span className="plot-mini plot-b">B-07</span><span className="plot-mini plot-c">C-21</span></div><div className="project-info"><span className="eyebrow">{project.type}</span><h3>{project.name}</h3><p><MapPin size={14} /> {project.place}</p><div className="project-meta"><span>{project.plots} · 3D layout</span><span className="arrow-link">Explore <ArrowRight size={14} /></span></div></div></Link>;
}

function Home() {
  const [openFaq, setOpenFaq] = useState(0);
  return <div className="marketing"><Header /><main className="marketing-main">
    <section className="hero-section"><div className="hero-content"><div className="eyebrow eyebrow-pill"><Sparkles size={14} /> The future of plotted developments</div><h1>Sell the place<br /><em>before the visit.</em></h1><p className="hero-lede">Turn your approved land layout into a premium interactive experience with live plot availability, satellite context, and a single shareable link.</p><div className="hero-actions"><Link className="button" to="/viewer"><Play size={15} fill="currentColor" /> Explore a project <ArrowRight size={16} /></Link><a className="quiet-link" href="#projects">See live examples <ArrowRight size={15} /></a></div><div className="hero-proof"><span className="avatar-stack"><i /><i /><i /></span><span>Built for modern real-estate teams</span><span className="stars">★★★★★</span></div></div><div className="hero-visual"><div className="visual-glow" /><div className="satellite-card"><div className="satellite-lines" /><div className="satellite-ring ring-one" /><div className="satellite-ring ring-two" /><span className="hero-plot plot-1">A-12 <small>Available</small></span><span className="hero-plot plot-2">B-07 <small>Featured</small></span><span className="hero-plot plot-3">C-21 <small>Reserved</small></span><div className="map-toolbar"><span><Layers3 size={14} /> Satellite</span><span><MapPin size={14} /> Live map</span></div><div className="map-scale">N<br /><b>↑</b><small>100 m</small></div></div><div className="floating-stat"><span className="stat-dot" /><div><strong>148</strong><small>plots mapped</small></div></div></div></section>
    <section className="intro-strip"><span>From a drawing to a decision</span><div className="intro-line" /><span>No PDF. No Excel. Just the full picture.</span></section>
    <section className="marketing-section" id="projects"><div className="section-heading"><div><span className="eyebrow">Live project showcase</span><h2>Make every plot<br /><em>easy to understand.</em></h2></div><p>Give buyers the confidence to explore location, layout, and availability before they arrive on site.</p></div><div className="project-grid">{projects.map((project) => <ProjectCard key={project.name} project={project} />)}</div></section>
    <section className="feature-section marketing-section" id="features"><div className="section-heading centered"><span className="eyebrow">One complete experience</span><h2>Everything your team needs<br /><em>to present land better.</em></h2><p>From the first project link to the final booking conversation, every detail stays clear and connected.</p></div><div className="feature-grid">{features.map(([title, text, Icon]) => <article className="feature-card" key={title}><div className="feature-icon"><Icon size={19} /></div><h3>{title}</h3><p>{text}</p></article>)}</div></section>
    <section className="split-section marketing-section" id="requirements"><div className="split-copy"><span className="eyebrow">Ready when your layout is</span><h2>Bring the drawing.<br /><em>We’ll bring it to life.</em></h2><p>Swastik converts your approved plan and project location into an experience your buyers can actually understand.</p><Link className="button" to="/admin">Prepare your project <ArrowRight size={16} /></Link></div><div className="requirements-card"><div className="requirements-top"><span className="eyebrow">Three things to begin</span><FileText size={20} /></div>{[['01', 'CAD / PDF layout', 'Share the approved drawing or GeoJSON geometry for plot boundaries.'], ['02', 'Project location', 'Pin the site on the map so the viewer is anchored to reality.'], ['03', 'Brand details', 'Logo, colours, type, photography, and the story behind the project.']].map(([number, title, text]) => <div className="requirement" key={number}><span className="requirement-number">{number}</span><div><h3>{title}</h3><p>{text}</p></div></div>)}</div></section>
    <section className="quote-section"><div className="quote-mark">“</div><blockquote>When buyers can see the roads, the plot position, and the surroundings, the conversation changes completely.</blockquote><div className="quote-person"><span>SE</span><div><strong>Swastik Enterprises</strong><small>Interactive plot viewing platform</small></div></div></section>
    <section className="faq-section marketing-section" id="faq"><div className="section-heading centered"><span className="eyebrow">Questions, answered</span><h2>A smoother start<br /><em>for every project.</em></h2></div><div className="faq-list">{faqs.map(([question, answer], index) => <div className={`faq-item ${openFaq === index ? 'faq-open' : ''}`} key={question}><button onClick={() => setOpenFaq(openFaq === index ? -1 : index)}><span>{question}</span><ChevronDown size={18} /></button>{openFaq === index && <p>{answer}</p>}</div>)}</div></section>
    <section className="cta-section"><div><span className="eyebrow">Your next project starts here</span><h2>Make the map<br /><em>the first meeting.</em></h2></div><Link className="button button-light" to="/viewer">View the experience <ArrowRight size={16} /></Link></section>
  </main><footer className="site-footer"><div><Logo compact /><p>Interactive land experiences for teams who build places people believe in.</p></div><div className="footer-links"><a href="#projects">Projects</a><a href="#features">Capabilities</a><a href="#requirements">Requirements</a><a href="#faq">FAQ</a></div><small>© 2026 Swastik Enterprises · Powered by Wixfox Technologies</small></footer></div>;
}

function Viewer() { return <div className="marketing"><Header /><main className="simple-page"><span className="eyebrow">Project viewer</span><h1>Explore the<br /><em>next plot.</em></h1><p>The live 3D map will connect here when the project geometry and GPS data are imported.</p><div className="viewer-preview"><MapPin size={34} /><strong>3D project viewer</strong><span>Phase 2 · geometry and satellite layers</span></div></main></div>; }
function Admin() { return <div className="marketing"><Header /><main className="simple-page"><span className="eyebrow">Team workspace</span><h1>Run every project<br /><em>from one place.</em></h1><p>Secure project, plot, team, and customer controls will be connected to Supabase in the operations phase.</p><div className="role-cards"><div><Users /><h3>Sales workspace</h3><p>Live availability, holds, leads, and site visits.</p></div><div><ShieldCheck /><h3>Admin studio</h3><p>Projects, layouts, pricing, users, and sharing.</p></div><div><MapPin /><h3>Customer portal</h3><p>Shortlists, enquiries, bookings, and documents.</p></div></div></main></div>; }

export default function MarketingApp() { const path = window.location.pathname; if (path === '/viewer') return <Viewer />; if (path === '/admin') return <Admin />; return <Home />; }
