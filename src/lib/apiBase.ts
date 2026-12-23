// Shared cloud API origin: Cloudflare Worker (free) backed by the private
// GitHub repo `swastik-data` (JSON files). Panels hosted on GitHub Pages call
// this absolute origin so calibrations, blocks, tenant projects and leads sync
// cross-device from every host (www, admin, superadmin, create).
// The GitHub token lives ONLY as the Worker's GH_TOKEN secret — never here.
// Override with VITE_API_BASE_URL if the API ever moves; localhost dev uses
// same-origin (empty) so localStorage fallback handles everything.
const envBase = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL;
const isLocalhost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export const API_BASE_URL: string =
  envBase !== undefined && envBase !== ''
    ? envBase.replace(/\/$/, '')
    : isLocalhost
      ? ''
      : 'https://swastik-api.teamwixfox.workers.dev';

export const apiUrl = (path: string): string => `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
