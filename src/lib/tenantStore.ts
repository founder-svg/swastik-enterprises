import type { Coordinates } from './autoDetectArea';
import type { DrawnBlock, GeoCorners } from './geoCalibration';
import { isValidCorners } from './geoCalibration';
import { apiUrl } from './apiBase';

export type TenantPlotStatus = 'Available' | 'Hold' | 'Reserved' | 'Sold';

export interface TenantPlot {
  id: string;
  name: string;
  status: TenantPlotStatus;
  zone: string;
  /** Normalized polygon in unit-square drawing space: [u, v] with v measured from the top (image/DXF-flipped). */
  polygonUV: [number, number][];
  areaSqFt: number;
  facing: string;
  price: number;
  buyerNote: string;
  /** Edited land dimensions in metres (shown in Admin/Customer panels). */
  lengthM?: number;
  length2M?: number;
  breadthM?: number;
  breadth2M?: number;
}

export interface TenantZone {
  name: string;
  color: string;
}

export interface TenantGalleryItem {
  id: string;
  title: string;
  url: string; // data URL or remote URL
}

export interface TenantProject {
  slug: string;
  createdAt: string;
  updatedAt: string;
  active: boolean;
  builder: { name: string; company: string; mobile: string; email: string };
  project: {
    name: string;
    city: string;
    tagline: string;
    summary: string;
    logoUrl: string;
    whatsapp: string;
    instagram: string;
    googleMapsUrl?: string;
  };
  geoCorners: GeoCorners | null;
  plots: TenantPlot[];
  zones: TenantZone[];
  blocks: DrawnBlock[];
  hiddenPlotIds: string[];
  /** Custom parcel display labels keyed by original plot name/id (edited from the map popup). */
  labelOverrides?: Record<string, string>;
  /** Edited land dimensions keyed by plot name (length/breadth metres + area sq ft). */
  dimensionOverrides?: Record<string, import('./geoCalibration').PlotDimensions>;
  media: { gallery: TenantGalleryItem[]; brochure: { name: string; url: string } | null };
  payment: { status: 'draft' | 'pending' | 'paid' | 'demo-paid'; plan?: string; amount?: number; paidAt?: string };
  /** Builder Admin PIN — stored server-side (Blobs) and in this browser's local copy only; stripped on public reads. */
  pin?: string;
}

export interface BuilderLead {
  id: string;
  name: string;
  company: string;
  mobile: string;
  email: string;
  projectName: string;
  city: string;
  slug?: string;
  paymentStatus: string;
  plan?: string;
  createdAt: string;
}

const PROJECTS_KEY = 'swastik_tenant_projects_v1';
const LEADS_KEY = 'swastik_tenant_leads_v1';

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full/blocked — cloud save may still succeed.
  }
}

export const slugifyProjectName = (name: string): string =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'project';

const isJsonResponse = (res: Response) => (res.headers.get('content-type') || '').includes('application/json');

/* ---------------- Local store (always works, offline-first) ---------------- */

export function listLocalTenants(): TenantProject[] {
  const all = readJson<Record<string, TenantProject>>(PROJECTS_KEY, {});
  return Object.values(all).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function loadLocalTenant(slug: string): TenantProject | undefined {
  const all = readJson<Record<string, TenantProject>>(PROJECTS_KEY, {});
  return all[slug];
}

export function saveLocalTenant(project: TenantProject): TenantProject {
  const saved: TenantProject = { ...project, updatedAt: new Date().toISOString() };
  const all = readJson<Record<string, TenantProject>>(PROJECTS_KEY, {});
  all[saved.slug] = saved;
  writeJson(PROJECTS_KEY, all);
  try {
    window.dispatchEvent(new CustomEvent('swastik-tenant-updated', { detail: { slug: saved.slug } }));
  } catch {}
  return saved;
}

export function listLocalLeads(): BuilderLead[] {
  return readJson<BuilderLead[]>(LEADS_KEY, []);
}

export function saveLocalLead(lead: BuilderLead) {
  writeJson(LEADS_KEY, [...listLocalLeads(), lead].slice(-1000));
}

/* ---------------- Cloud store (Netlify Functions + Blobs) ---------------- */

export async function fetchCloudTenant(slug: string): Promise<TenantProject | undefined> {
  try {
    const res = await fetch(apiUrl(`/api/tenant-projects?slug=${encodeURIComponent(slug)}`));
    if (!res.ok || !isJsonResponse(res)) return undefined;
    const data = (await res.json()) as TenantProject;
    if (!data || typeof data !== 'object' || !data.slug) return undefined;
    return data;
  } catch {
    return undefined;
  }
}

export async function saveCloudTenant(
  project: TenantProject,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(apiUrl(`/api/tenant-projects?slug=${encodeURIComponent(project.slug)}`), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(project),
    });
    if (!isJsonResponse(res)) return { ok: false, error: 'Cloud API not reachable from this environment.' };
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, error: body?.error || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function verifyTenantPinCloud(slug: string, pin: string): Promise<boolean> {
  try {
    const res = await fetch(apiUrl(`/api/tenant-projects?slug=${encodeURIComponent(slug)}&action=verify-pin`), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    if (!isJsonResponse(res)) return false;
    const body = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    return Boolean(body?.ok);
  } catch {
    return false;
  }
}

export async function saveCloudLead(lead: BuilderLead): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(apiUrl('/api/tenant-leads'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(lead),
    });
    if (!isJsonResponse(res)) return { ok: false, error: 'Cloud API not reachable from this environment.' };
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, error: body?.error || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export interface TenantSummary {
  slug: string;
  name: string;
  builderName: string;
  mobile: string;
  payment: TenantProject['payment'] | null;
  active: boolean;
  plotCount: number;
  updatedAt: string | null;
  createdAt: string | null;
}

export async function listCloudTenants(): Promise<TenantSummary[]> {
  try {
    const res = await fetch(apiUrl('/api/tenant-projects'));
    if (!res.ok || !isJsonResponse(res)) return [];
    const body = (await res.json()) as { projects?: TenantSummary[] };
    return Array.isArray(body.projects) ? body.projects : [];
  } catch {
    return [];
  }
}

export async function listCloudLeads(): Promise<BuilderLead[]> {
  try {
    const res = await fetch(apiUrl('/api/tenant-leads'));
    if (!res.ok || !isJsonResponse(res)) return [];
    const body = (await res.json()) as { leads?: BuilderLead[] };
    return Array.isArray(body.leads) ? body.leads : [];
  } catch {
    return [];
  }
}

/** Save everywhere: local first (instant), then cloud. Returns where it landed. */
export async function saveTenantProject(
  project: TenantProject,
): Promise<{ local: TenantProject; cloud: 'netlify' | 'not-configured' | 'failed'; error?: string }> {
  const local = saveLocalTenant(project);
  const cloudRes = await saveCloudTenant(local);
  if (cloudRes.ok) return { local, cloud: 'netlify' };
  return { local, cloud: 'not-configured', error: cloudRes.error };
}

export async function saveBuilderLead(lead: BuilderLead): Promise<{ cloud: 'netlify' | 'failed'; error?: string }> {
  saveLocalLead(lead);
  const res = await saveCloudLead(lead);
  return res.ok ? { cloud: 'netlify' } : { cloud: 'failed', error: res.error };
}

/** Unique slug against local records (cloud check is best-effort at provision time). */
export function suggestUniqueSlug(baseName: string): string {
  const base = slugifyProjectName(baseName);
  const existing = new Set(listLocalTenants().map((p) => p.slug));
  if (!existing.has(base)) return base;
  let n = 2;
  while (existing.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export const isValidGeoCorners = isValidCorners;

export const tenantCentroid = (corners: GeoCorners | null | undefined): Coordinates | null => {
  if (!corners || corners.length !== 4) return null;
  return [
    corners.reduce((s, c) => s + c[0], 0) / 4,
    corners.reduce((s, c) => s + c[1], 0) / 4,
  ];
};
