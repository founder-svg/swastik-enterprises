import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, Layers, MapPin, Pencil } from 'lucide-react';
import AestheticMapCanvas, { SvgProjectPlotData } from '../../components/viewer3d/AestheticMapCanvas';
import BusinessMapBar from '../../components/shared/BusinessMapBar';
import { homeRouteForRole, useAuth } from '../../context/AuthContext';
import { isCustomerAuthenticated } from '../../services/customerPortalApi';
import { clientProjects, clientDocuments, documentsForProject, DEFAULT_PROJECT_SLUG, findPublishedProject, publishedProjects } from '../../lib/clientProjects';

const GeoCalibrationMap = lazy(() => import('../../components/viewer3d/GeoCalibrationMap'));
const PlotLayoutEngine = lazy(() => import('../../components/shared/PlotLayoutEngine'));
import type { Coordinates } from '../../lib/autoDetectArea';
import { applyPlotStatusOverrides, subscribeToInventoryChanges } from '../../lib/plotStatusOverrides';
import {
  fetchGeoCalibrationFromSupabase,
  GEO_CORNERS_BAKED_AT,
  isValidBlocks,
  isValidCorners,
  isValidDimensionOverrides,
  isValidLabelOverrides,
  loadGeoCalibration,
  subscribeToGeoCalibrationChanges,
  type DrawnBlock,
  type GeoCorners,
  type PlotDimensions,
} from '../../lib/geoCalibration';
import plotDataJson from '../../lib/plotData.json';
import {
  fetchCloudTenant,
  loadLocalTenant,
  tenantCentroid,
  type TenantProject,
} from '../../lib/tenantStore';
import { tenantPlotsToSvgData } from './OnboardingPage';

const plotData = plotDataJson as unknown as Record<string, SvgProjectPlotData>;

export default function ProjectViewerPage() {
  const { slug = DEFAULT_PROJECT_SLUG } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { effectiveRole } = useAuth();
  const canEditMap =
    Boolean(effectiveRole) ||
    isCustomerAuthenticated() ||
    (typeof window !== 'undefined' && window.localStorage.getItem('swastik_admin_auth_v1') === '1');
  const wantsEdit = new URLSearchParams(location.search).get('edit') === '1';
  const [editMode, setEditMode] = useState<boolean>(() => wantsEdit);
  const [editTab, setEditTab] = useState<'geo' | 'cad'>('geo');
  const isTenantRoute = location.pathname.startsWith('/p/');
  const [inventoryVersion, setInventoryVersion] = useState(0);

  useEffect(() => {
    if (wantsEdit && canEditMap) setEditMode(true);
  }, [wantsEdit, canEditMap]);

  useEffect(() => subscribeToInventoryChanges(() => setInventoryVersion((version) => version + 1)), []);

  const project = findPublishedProject(slug);

  // Super Admin calibrated WGS84 corner quad (local first, then Supabase).
  // Falls back to the project's baked-in geoCorners (calibrated 2026-12-10).
  const [geoCorners, setGeoCorners] = useState<GeoCorners | undefined>(() => {
    const saved = loadGeoCalibration(slug);
    if (saved && isValidCorners(saved.corners) && saved.updatedAt >= GEO_CORNERS_BAKED_AT) return saved.corners;
    const baked = project?.cadPreview?.geoCorners;
    return baked && isValidCorners(baked) ? baked : undefined;
  });
  const [blocks, setBlocks] = useState<DrawnBlock[]>(() => {
    const saved = loadGeoCalibration(slug);
    return saved && isValidBlocks(saved.blocks) ? saved.blocks : [];
  });
  const [hiddenPlotIds, setHiddenPlotIds] = useState<string[]>(() => {
    const saved = loadGeoCalibration(slug);
    return saved && Array.isArray(saved.hiddenPlotIds)
      ? saved.hiddenPlotIds.filter((x) => typeof x === 'string')
      : [];
  });
  const [labelOverrides, setLabelOverrides] = useState<Record<string, string>>(() => {
    const saved = loadGeoCalibration(slug);
    return saved && isValidLabelOverrides(saved.labelOverrides) ? saved.labelOverrides : {};
  });
  const [dimensionOverrides, setDimensionOverrides] = useState<Record<string, PlotDimensions>>(() => {
    const saved = loadGeoCalibration(slug);
    return saved && isValidDimensionOverrides(saved.dimensionOverrides) ? saved.dimensionOverrides : {};
  });

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      const saved = loadGeoCalibration(slug);
      if (saved && isValidCorners(saved.corners)) setGeoCorners(saved.corners);
      if (saved && isValidBlocks(saved.blocks)) setBlocks(saved.blocks);
      if (saved && Array.isArray(saved.hiddenPlotIds)) {
        setHiddenPlotIds(saved.hiddenPlotIds.filter((x) => typeof x === 'string'));
      }
      if (saved && isValidLabelOverrides(saved.labelOverrides)) setLabelOverrides(saved.labelOverrides);
      if (saved && isValidDimensionOverrides(saved.dimensionOverrides)) setDimensionOverrides(saved.dimensionOverrides);
    };
    refresh();
    const unsubscribe = subscribeToGeoCalibrationChanges(refresh);
    fetchGeoCalibrationFromSupabase(slug).then((cloud) => {
      if (!alive || !cloud) return;
      if (isValidCorners(cloud.corners)) setGeoCorners(cloud.corners);
      if (isValidBlocks(cloud.blocks)) setBlocks(cloud.blocks);
      if (Array.isArray(cloud.hiddenPlotIds)) {
        setHiddenPlotIds(cloud.hiddenPlotIds.filter((x) => typeof x === 'string'));
      }
      if (isValidLabelOverrides(cloud.labelOverrides)) setLabelOverrides(cloud.labelOverrides);
      if (isValidDimensionOverrides(cloud.dimensionOverrides)) setDimensionOverrides(cloud.dimensionOverrides);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [slug]);

  const [tenant, setTenant] = useState<TenantProject | null>(() => loadLocalTenant(slug) ?? null);
  const [tenantChecked, setTenantChecked] = useState(false);

  useEffect(() => {
    if (!isTenantRoute) return undefined;
    let alive = true;
    const refreshLocal = () => {
      const local = loadLocalTenant(slug);
      if (local) setTenant(local);
    };
    refreshLocal();
    const unsub = subscribeToGeoCalibrationChanges(refreshLocal);
    fetchCloudTenant(slug)
      .then((cloud) => {
        if (!alive) return;
        if (cloud) {
          setTenant((prev) => {
            if (!prev) return cloud;
            return cloud.updatedAt >= prev.updatedAt ? { ...cloud, pin: prev.pin ?? cloud.pin } : prev;
          });
        }
        setTenantChecked(true);
      })
      .catch(() => { if (alive) setTenantChecked(true); });
    return () => {
      alive = false;
      unsub();
    };
  }, [isTenantRoute, slug]);

  const tenantCorners: GeoCorners | undefined = useMemo(() => {
    if (tenant?.geoCorners && isValidCorners(tenant.geoCorners)) return tenant.geoCorners;
    return geoCorners;
  }, [tenant?.geoCorners, geoCorners]);

  const tenantSvgData = useMemo<SvgProjectPlotData | undefined>(() => {
    if (!tenant) return undefined;
    const hidden = tenant.hiddenPlotIds?.length ? tenant.hiddenPlotIds : hiddenPlotIds;
    const visiblePlots = tenant.plots.filter((p) => !hidden.includes(p.name));
    return tenantPlotsToSvgData(tenant.project.name, visiblePlots);
  }, [tenant, hiddenPlotIds]);

  const svgPlotData = useMemo(() => {
    const source = project ? plotData[project.slug] : plotData[slug];
    if (!source) return undefined;
    const withOverrides = applyPlotStatusOverrides(project?.slug ?? slug, source.plots);
    const visible =
      hiddenPlotIds.length > 0 ? withOverrides.filter((p) => !hiddenPlotIds.includes(p.id)) : withOverrides;
    return {
      ...source,
      plots: visible,
    };
  }, [project, slug, inventoryVersion, hiddenPlotIds]);

  if (isTenantRoute) {
    if (!tenant) {
      return (
        <main className="viewer-missing">
          <div className="viewer-missing-card">
            <span className="viewer-missing-kicker">Builder project</span>
            <h1>{tenantChecked ? 'This project link is not live yet.' : 'Loading project…'}</h1>
            <p>
              {tenantChecked
                ? 'This builder project may have been renamed or unpublished. Explore the live Swastik projects below, or create your own 3D viewer in minutes.'
                : 'Finding the builder’s 3D map…'}
            </p>
            <div className="viewer-missing-links">
              {clientProjects.map((item) => (
                <Link key={item.slug} to={`/viewer/${item.slug}`}>
                  <span>{item.category}</span>
                  <strong>{item.name}</strong>
                  <small><MapPin size={12} /> {item.location}</small>
                </Link>
              ))}
            </div>
            <div className="viewer-missing-links">
              <Link className="viewer-missing-back" to="/onboard">Create your own project <ArrowRight size={15} /></Link>
              <Link className="viewer-missing-back" to="/">
                <ArrowLeft size={15} /> Back to website
              </Link>
            </div>
          </div>
        </main>
      );
    }

    if (tenant.active === false) {
      return (
        <main className="viewer-missing">
          <div className="viewer-missing-card">
            <span className="viewer-missing-kicker">Temporarily unavailable</span>
            <h1>{tenant.project.name} is offline right now.</h1>
            <p>The builder has temporarily paused this project viewer. Please check back shortly, or contact the builder on WhatsApp.</p>
            <Link className="viewer-missing-back" to="/">
              <ArrowLeft size={15} /> Back to website
            </Link>
          </div>
        </main>
      );
    }

    const effectiveBlocks = tenant.blocks && tenant.blocks.length > 0 ? tenant.blocks : blocks;
    const centerPoint = tenantCentroid(tenantCorners) ?? ([70.062175, 23.033689] as Coordinates);
    const brochureDocs = tenant.media.brochure
      ? [{ id: 'tenant-brochure', title: 'Project Brochure', fileName: tenant.media.brochure.name, format: 'PDF' as const, projectSlug: tenant.slug }]
      : [];
    return (
      <AestheticMapCanvas
        projectName={tenant.project.name}
        projectSlug={tenant.slug}
        center={centerPoint}
        plots={[]}
        locationLabel={[tenant.project.tagline, tenant.project.city].filter(Boolean).join(' · ') || tenant.project.city}
        summary={tenant.project.summary || tenant.project.tagline || ''}
        highlights={[`${tenant.plots.length} plots`, tenant.project.city, tenant.payment.plan ? `${tenant.payment.plan} plan` : ''].filter(Boolean)}
        nearbyFallback={[]}
        documents={brochureDocs}
        svgPlotData={tenantSvgData}
        geoCorners={tenantCorners}
        blocks={effectiveBlocks}
        brandLogoUrl={tenant.project.logoUrl || undefined}
        whatsappNumber={tenant.project.whatsapp || tenant.builder.mobile || undefined}
        instagram={tenant.project.instagram || undefined}
        googleMapsUrl={tenant.project.googleMapsUrl || undefined}
        dimensionOverrides={(() => {
          const fromOverrides = tenant.dimensionOverrides ?? {};
          const merged: Record<string, import('../../lib/geoCalibration').PlotDimensions> = { ...fromOverrides };
          for (const p of tenant.plots) {
            const existing = merged[p.name];
            const lengthM = p.lengthM && p.lengthM > 0 ? p.lengthM : existing?.lengthM ?? 0;
            const length2M = p.length2M && p.length2M > 0 ? p.length2M : existing?.length2M;
            const breadthM = p.breadthM && p.breadthM > 0 ? p.breadthM : existing?.breadthM ?? 0;
            const breadth2M = p.breadth2M && p.breadth2M > 0 ? p.breadth2M : existing?.breadth2M;
            if (lengthM || length2M || breadthM || breadth2M || p.areaSqFt) {
              merged[p.name] = {
                ...(existing ?? {}),
                lengthM,
                ...(length2M ? { length2M } : {}),
                breadthM,
                ...(breadth2M ? { breadth2M } : {}),
                areaSqFt: p.areaSqFt,
              };
            }
          }
          return merged;
        })()}
        labelOverrides={{ ...labelOverrides, ...(tenant.labelOverrides ?? {}) }}
      />
    );
  }

  if (!project) {
    return (
      <main className="viewer-missing">
        <div className="viewer-missing-card">
          <span className="viewer-missing-kicker">Project not found</span>
          <h1>This map link is no longer active.</h1>
          <p>
            The project may have been renamed or unpublished. Choose one of the live Swastik maps below, or return to
            the main website.
          </p>
          <div className="viewer-missing-links">
            {publishedProjects.map((item) => (
              <Link key={item.slug} to={`/viewer/${item.slug}`}>
                <span>{item.category}</span>
                <strong>{item.name}</strong>
                <small><MapPin size={12} /> {item.location}</small>
              </Link>
            ))}
          </div>
          <Link className="viewer-missing-back" to="/">
            <ArrowLeft size={15} /> Back to website <ArrowRight size={15} />
          </Link>
        </div>
      </main>
    );
  }

  const projectName = project.name;
  const documents = [
    ...documentsForProject(project.slug),
    ...clientDocuments.filter((document) => !document.projectSlug),
  ];
  const center: Coordinates | undefined = project.center;

  return (
    <div style={{ position: 'relative', width: '100%', minHeight: '100dvh', background: '#0b0f14' }}>
      {canEditMap && (
        <div
          style={{
            position: 'fixed',
            top: 16,
            right: 74,
            zIndex: 80,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          {effectiveRole && (
            <Link
              to={homeRouteForRole(effectiveRole)}
              style={{
                padding: '8px 12px',
                borderRadius: 10,
                border: '1px solid rgba(251, 146, 60, 0.35)',
                background: 'rgba(15, 20, 28, 0.9)',
                color: '#fed7aa',
                fontSize: 12,
                fontWeight: 700,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <ArrowLeft size={13} /> Back to Portal
            </Link>
          )}
          {editMode && (
            <>
              <button
                type="button"
                onClick={() => setEditTab('geo')}
                style={{
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px solid rgba(251, 146, 60, 0.45)',
                  background: editTab === 'geo' ? '#ea580c' : 'rgba(15, 20, 28, 0.9)',
                  color: '#ffffff',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Geo-Align &amp; Blocks
              </button>
              <button
                type="button"
                onClick={() => setEditTab('cad')}
                style={{
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px solid rgba(251, 146, 60, 0.45)',
                  background: editTab === 'cad' ? '#ea580c' : 'rgba(15, 20, 28, 0.9)',
                  color: '#ffffff',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Layers size={13} /> CAD &amp; Plot Studio
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              const next = !editMode;
              setEditMode(next);
              if (!next && wantsEdit) navigate(location.pathname, { replace: true });
            }}
            style={{
              padding: '8px 14px',
              borderRadius: 10,
              border: '1px solid rgba(254, 215, 170, 0.5)',
              background: editMode ? 'rgba(15, 23, 42, 0.92)' : 'linear-gradient(135deg, #f97316, #ea580c)',
              color: '#ffffff',
              fontSize: 12.5,
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            }}
          >
            {editMode ? (
              <>
                <Eye size={14} /> View Live 3D Map
              </>
            ) : (
              <>
                <Pencil size={14} /> Edit Map
              </>
            )}
          </button>
        </div>
      )}

      {editMode && canEditMap ? (
        <Suspense fallback={<div style={{ padding: 32, color: '#fed7aa' }}>Loading Map Editor…</div>}>
          {editTab === 'geo' ? (
            <div style={{ paddingTop: 58, height: '100dvh', boxSizing: 'border-box' }}>
              <GeoCalibrationMap
                projectSlug={project.slug}
                projectName={projectName}
                center={project.center}
                cadPreview={project.cadPreview}
                svgPlotData={svgPlotData}
              />
            </div>
          ) : (
            <div style={{ padding: '68px 20px 32px', maxWidth: 1320, margin: '0 auto' }}>
              <PlotLayoutEngine
                companySlug={project.slug}
                actorRoleLabel={effectiveRole ? `${effectiveRole.replace('_', ' ').toUpperCase()} Map Editor` : 'Portal Map Editor'}
              />
            </div>
          )}
        </Suspense>
      ) : (
        <>
          <AestheticMapCanvas
            projectName={projectName}
            projectSlug={project.slug}
            center={center}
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
            fallbackName={projectName}
            fallbackLocation={project.location}
            fallbackMapUrl={project.mapUrl}
          />
        </>
      )}
    </div>
  );
}
