import plotDataJson from '../lib/plotData.json';
import { clientProjects } from '../lib/clientProjects';

export type PlotStatus = 'available' | 'hold' | 'reserved' | 'sold';

export type AdminPlot = {
  id: string;
  plotNumber: string;
  status: PlotStatus;
  areaSqft: number;
  width: number;
  height: number;
  zone: string;
};

export type AdminProject = {
  slug: string;
  name: string;
  location: string;
  category: string;
  mapUrl: string;
  plotCount: number;
  plots: AdminPlot[];
};

type RawPlot = { id: string; status: string; bbox: { width: number; height: number }; points: [number, number][] };
type RawProject = { projectName: string; plotCount: number; plots: RawPlot[] };
const raw = plotDataJson as unknown as Record<string, RawProject>;

const STATUS_KEY = 'swastik_admin_plot_status_v1';
const AUTH_KEY = 'swastik_admin_auth_v1';

function normalizeStatus(s: string): PlotStatus {
  const v = s.toLowerCase().trim();
  if (v === 'hold' || v === 'on hold') return 'hold';
  if (v === 'reserved' || v === 'booked') return 'reserved';
  if (v === 'sold') return 'sold';
  return 'available';
}

function polygonAreaSqft(points: [number, number][], bboxW: number, bboxH: number): number {
  // Shoelace area in drawing units. For these CAD exports 1 drawing unit ~= 1 meter (approx),
  // so convert sq units to sq ft for a readable inventory figure.
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    area += x1 * y2 - x2 * y1;
  }
  const drawingArea = Math.abs(area) / 2;
  const sqm = drawingArea > 0 ? drawingArea : Math.abs(bboxW * bboxH);
  return Math.round(sqm * 10.7639);
}

function loadStatusOverrides(): Record<string, PlotStatus> {
  try { return JSON.parse(localStorage.getItem(STATUS_KEY) || '{}'); } catch { return {}; }
}
function saveStatusOverrides(map: Record<string, PlotStatus>) {
  localStorage.setItem(STATUS_KEY, JSON.stringify(map));
}

function buildProjects(): AdminProject[] {
  return clientProjects.map((p) => {
    const rawProject = raw[p.slug];
    const plots: AdminPlot[] = (rawProject?.plots || []).map((pl, idx) => {
      const key = `${p.slug}::${pl.id}`;
      const overrides = loadStatusOverrides();
      return {
        id: pl.id,
        plotNumber: pl.id,
        status: overrides[key] || normalizeStatus(pl.status),
        areaSqft: polygonAreaSqft(pl.points, pl.bbox.width, pl.bbox.height),
        width: Math.round(pl.bbox.width * 100) / 100,
        height: Math.round(pl.bbox.height * 100) / 100,
        zone: `Zone ${String.fromCharCode(65 + (idx % 4))}`,
      };
    });
    return {
      slug: p.slug,
      name: p.name,
      location: p.location,
      category: p.category,
      mapUrl: p.mapUrl,
      plotCount: plots.length,
      plots,
    };
  });
}

export function getProjects(): AdminProject[] {
  return buildProjects();
}

export function getProject(slug: string): AdminProject | undefined {
  return buildProjects().find((p) => p.slug === slug);
}

export function setPlotStatus(projectSlug: string, plotId: string, status: PlotStatus) {
  const overrides = loadStatusOverrides();
  overrides[`${projectSlug}::${plotId}`] = status;
  saveStatusOverrides(overrides);
}

export function bulkSetPlotStatus(projectSlug: string, plotIds: string[], status: PlotStatus) {
  const overrides = loadStatusOverrides();
  for (const id of plotIds) overrides[`${projectSlug}::${id}`] = status;
  saveStatusOverrides(overrides);
}

export function getStats() {
  const projects = buildProjects();
  const allPlots = projects.flatMap((p) => p.plots);
  return {
    totalProjects: projects.length,
    totalPlots: allPlots.length,
    available: allPlots.filter((p) => p.status === 'available').length,
    hold: allPlots.filter((p) => p.status === 'hold').length,
    reserved: allPlots.filter((p) => p.status === 'reserved').length,
    sold: allPlots.filter((p) => p.status === 'sold').length,
  };
}

// Simple local auth (demo-ready). Can be swapped for Supabase auth later.
const DEMO_USER = { name: 'Swastik Admin', email: 'admin@swastiklands.online', role: 'Customer Admin' };
const DEMO_PASS = 'swastik@123';

export function isAuthed(): boolean {
  return localStorage.getItem(AUTH_KEY) === '1';
}
export function login(email: string, password: string): { ok: boolean; error?: string } {
  if (!email.trim() || !password.trim()) return { ok: false, error: 'Enter email and password.' };
  // Accept demo credentials or any email with the demo password for convenience.
  if (password === DEMO_PASS || (email.toLowerCase() === DEMO_USER.email && password.length >= 4)) {
    localStorage.setItem(AUTH_KEY, '1');
    localStorage.setItem('swastik_admin_user', JSON.stringify({ ...DEMO_USER, email: email.trim() }));
    return { ok: true };
  }
  return { ok: false, error: 'Invalid credentials. Use the demo password to sign in.' };
}
export function logout() {
  localStorage.removeItem(AUTH_KEY);
}
export function getUser() {
  try { return JSON.parse(localStorage.getItem('swastik_admin_user') || 'null') || DEMO_USER; } catch { return DEMO_USER; }
}

export function formatStatus(s: PlotStatus): string {
  return ({ available: 'Available', hold: 'On Hold', reserved: 'Reserved', sold: 'Sold' } as const)[s];
}
export function statusColor(s: PlotStatus): string {
  return ({ available: '#7dd97a', hold: '#f2b86e', reserved: '#7db7f2', sold: '#ef7a7a' } as const)[s];
}
