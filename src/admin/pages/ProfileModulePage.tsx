import { useMemo, useState } from 'react';
import { ExternalLink, UserCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import CompanyBrandingStudio from '../../components/portal/CompanyBrandingStudio';
import { clientProjects } from '../../lib/clientProjects';
import { getPlatformState } from '../../services/platformStore';
import '../../pages/portal/portal.css';

export default function ProfileModulePage() {
  const projectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of clientProjects) map.set(p.slug, p.name);
    for (const c of getPlatformState().companies) {
      if (!map.has(c.companySlug)) map.set(c.companySlug, c.companyName);
    }
    return Array.from(map.entries()).map(([slug, name]) => ({ slug, name }));
  }, []);

  const [selectedSlug, setSelectedSlug] = useState<string>(
    projectOptions[0]?.slug || 'regal-commercial-plot',
  );

  return (
    <div style={{ padding: '24px 28px 40px', maxWidth: 1380, margin: '0 auto', width: '100%' }}>
      <header
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          marginBottom: 22,
          paddingBottom: 16,
          borderBottom: '1px solid rgba(255,255,255,0.1)',
        }}
      >
        <div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              color: '#fb923c',
              font: "600 11px 'DM Mono', monospace",
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
            }}
          >
            <UserCircle2 size={14} /> Profile Module
          </span>
          <h1 style={{ margin: '6px 0 4px', fontSize: 'clamp(24px, 3vw, 32px)', color: '#ffffff' }}>
            Business Profile &amp; Map Branding
          </h1>
          <p style={{ margin: 0, color: '#94a3b8', fontSize: 13.5 }}>
            Enter agency name, customer logo, WhatsApp, Instagram ID, location, brochure, and gallery. All saved
            details show live on the selected project map layout.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <label
            htmlFor="admin-profile-project"
            style={{ fontSize: 12, color: '#cbd5e1', fontWeight: 600 }}
          >
            Project:
          </label>
          <select
            id="admin-profile-project"
            className="portal-select"
            value={selectedSlug}
            onChange={(e) => setSelectedSlug(e.target.value)}
            style={{ width: 'auto', minWidth: 220 }}
          >
            {projectOptions.map((opt) => (
              <option key={opt.slug} value={opt.slug}>
                {opt.name} ({opt.slug})
              </option>
            ))}
          </select>
          <Link to={`/viewer/${selectedSlug}`} className="portal-ghost-btn" style={{ whiteSpace: 'nowrap' }}>
            <ExternalLink size={14} /> Open Live Map
          </Link>
        </div>
      </header>

      <CompanyBrandingStudio key={selectedSlug} companySlugOverride={selectedSlug} />
    </div>
  );
}
