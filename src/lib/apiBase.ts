// Shared cloud API origin (Netlify Functions + Blobs).
// Panels hosted on GitHub Pages call this absolute origin so calibrations,
// blocks, tenant projects and leads sync cross-device from every host
// (www, admin, superadmin, create). Override with VITE_API_BASE_URL if the
// API ever moves; empty string = same-origin (local Netlify dev).
const envBase = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL;
export const API_BASE_URL: string =
  envBase !== undefined && envBase !== ''
    ? envBase.replace(/\/$/, '')
    : typeof window !== 'undefined' && window.location.hostname.endsWith('netlify.app')
      ? ''
      : 'https://swastik-enterprises-rz8y.netlify.app';

export const apiUrl = (path: string): string => `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
