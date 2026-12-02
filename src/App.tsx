import { ArrowRight, Compass, Layers3, MapPinned, ShieldCheck, Sparkles } from 'lucide-react';
import { Link, Route, Routes } from 'react-router-dom';

const features = [
  { icon: MapPinned, title: 'Interactive plot map', text: 'Turn approved layouts into a clear, shareable viewing experience.' },
  { icon: Layers3, title: 'Live inventory', text: 'Keep availability, holds, reservations, and sales visible to the right people.' },
  { icon: Compass, title: 'Location context', text: 'Connect every plot to its real-world surroundings and directions.' },
];

function Header() {
  return <header className="site-header"><Link className="brand" to="/"><span className="brand-mark">S</span><span>Swastik <small>Enterprises</small></span></Link><nav><Link to="/viewer">View project</Link><Link className="button button-small" to="/admin">Open workspace <ArrowRight size={15} /></Link></nav></header>;
}

function Home() {
  return <div className="page"><Header /><main>
    <section className="hero"><div className="hero-copy"><p className="eyebrow"><Sparkles size={15} /> A clearer way to sell land</p><h1>Experience every plot<br /><em>before you visit.</em></h1><p className="hero-text">Swastik Enterprises is building an interactive project viewer for real-estate teams, sales partners, and buyers.</p><div className="hero-actions"><Link className="button" to="/viewer">Explore the viewer <ArrowRight size={17} /></Link><Link className="text-link" to="/admin">Management workspace</Link></div></div><div className="hero-map"><div className="map-grid" /><div className="map-pin pin-one">A-12</div><div className="map-pin pin-two">B-07</div><div className="map-pin pin-three">C-21</div><div className="map-label">PROJECT PREVIEW <span>PHASE 01</span></div></div></section>
    <section className="feature-grid">{features.map(({ icon: Icon, title, text }) => <article className="feature" key={title}><Icon size={20} /><h2>{title}</h2><p>{text}</p></article>)}</section>
    <section className="trust"><ShieldCheck size={20} /><span>Designed for controlled sharing, live updates, and a dependable sales workflow.</span></section>
  </main></div>;
}

function Viewer() {
  return <div className="page"><Header /><main className="viewer-page"><div className="viewer-top"><div><p className="eyebrow">Public project link</p><h1>Project viewer</h1><p>Select a plot to see its details. The live geometry and inventory will appear here after the project layout is imported.</p></div><span className="status-pill">Phase 1 foundation</span></div><div className="viewer-placeholder"><MapPinned size={42} /><h2>Your 3D plot map starts here</h2><p>Phase 2 will connect CAD/GeoJSON geometry, satellite context, and real-time plot availability.</p></div></main></div>;
}

function Admin() {
  return <div className="page"><Header /><main className="workspace"><p className="eyebrow">Private workspace</p><h1>Project operations</h1><p className="hero-text">The role-based management panels will be connected to Supabase in Phase 3.</p><div className="role-grid"><div><h2>Super Admin</h2><p>Projects, layout imports, pricing, team access.</p></div><div><h2>Employee</h2><p>Live plot status, holds, leads, and site visits.</p></div><div><h2>Customer</h2><p>Shortlists, booking enquiries, and documents.</p></div></div></main></div>;
}

export default function App() { return <Routes><Route path="/" element={<Home />} /><Route path="/viewer" element={<Viewer />} /><Route path="/admin" element={<Admin />} /></Routes>; }
