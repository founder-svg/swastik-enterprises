import type { GeoCorners } from './geoCalibration';
import { apiUrl } from './apiBase';

export interface ResolvedMapLocation {
  lng: number;
  lat: number;
  resolvedUrl: string;
  source: 'coords' | 'url' | 'worker';
}

const isValidLatLng = (lat: number, lng: number) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180 &&
  !(lat === 0 && lng === 0);

/**
 * Instantly extract [lng, lat] from raw coordinates or full Google Maps URLs
 * without any network round-trip. Returns null for short links (maps.app.goo.gl).
 */
export function parseGoogleMapsCoords(input: string): [number, number] | null {
  const raw = input.trim();
  if (!raw) return null;

  // 1. Plain "lat, lng" or "lat lng"
  const plain = raw.match(/^\s*(-?\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (plain) {
    const lat = Number(plain[1]);
    const lng = Number(plain[2]);
    if (isValidLatLng(lat, lng)) return [lng, lat];
  }

  // 2. Google Maps !3dLAT!4dLNG pin (highest accuracy — actual placed pin)
  const bang = raw.match(/!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/);
  if (bang) {
    const lat = Number(bang[1]);
    const lng = Number(bang[2]);
    if (isValidLatLng(lat, lng)) return [lng, lat];
  }

  // 3. /place/LAT,LNG or ?q=LAT,LNG or ?ll=LAT,LNG or ?query=LAT,LNG
  const param = raw.match(/(?:\/place\/|[?&](?:q|ll|query|center)=)(-?\d{1,3}(?:\.\d+)?)(?:,|%2C|\s+)(-?\d{1,3}(?:\.\d+)?)/i);
  if (param) {
    const lat = Number(param[1]);
    const lng = Number(param[2]);
    if (isValidLatLng(lat, lng)) return [lng, lat];
  }

  // 4. @LAT,LNG camera center fallback
  const at = raw.match(/@(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/);
  if (at) {
    const lat = Number(at[1]);
    const lng = Number(at[2]);
    if (isValidLatLng(lat, lng)) return [lng, lat];
  }

  return null;
}

export const isShortMapUrl = (input: string): boolean =>
  /^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/maps)\//i.test(input.trim());

/**
 * Resolve ANY Google Maps link (full URL, short maps.app.goo.gl link, or raw
 * "lat, lng" string) to exact WGS84 coordinates.
 */
export async function resolveGoogleMapsLink(input: string): Promise<ResolvedMapLocation> {
  const raw = input.trim();
  if (!raw) throw new Error('Please paste a Google Maps link or latitude, longitude.');

  const direct = parseGoogleMapsCoords(raw);
  if (direct) {
    return {
      lng: direct[0],
      lat: direct[1],
      resolvedUrl: raw.startsWith('http')
        ? raw
        : `https://www.google.com/maps/search/?api=1&query=${direct[1]},${direct[0]}`,
      source: raw.startsWith('http') ? 'url' : 'coords',
    };
  }

  if (isShortMapUrl(raw)) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timer = controller ? window.setTimeout(() => controller.abort(), 9000) : undefined;
    try {
      const res = await fetch(apiUrl(`/api/resolve-map-link?url=${encodeURIComponent(raw)}`), {
        signal: controller?.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; lat?: number; lng?: number; resolvedUrl?: string };
        if (data?.ok && Number.isFinite(data.lat) && Number.isFinite(data.lng) && isValidLatLng(data.lat!, data.lng!)) {
          return {
            lat: data.lat!,
            lng: data.lng!,
            resolvedUrl: data.resolvedUrl || raw,
            source: 'worker',
          };
        }
      }
    } catch {
      // Fall through to helpful message below
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
    }

    if (/goo\.gl\/maps\//i.test(raw)) {
      throw new Error(
        'Old goo.gl/maps links cannot be resolved automatically. Please open the pin in Google Maps → tap Share → Copy link (maps.app.goo.gl/...) or copy the "23.xxxx, 70.xxxx" numbers directly.',
      );
    }
    throw new Error(
      'Could not resolve this short Google Maps link right now (backend offline). Open it once, copy the full URL or the "23.xxxx, 70.xxxx" numbers, and paste them here.',
    );
  }

  // Try free OpenStreetMap Nominatim lookup for place names (e.g. "Shinay Gandhidham")
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(raw)}`,
    { headers: { Accept: 'application/json' } },
  );
  if (res.ok) {
    const list = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const first = list?.[0];
    if (first?.lat && first?.lon) {
      const lat = Number(first.lat);
      const lng = Number(first.lon);
      if (isValidLatLng(lat, lng)) {
        return {
          lat,
          lng,
          resolvedUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
          source: 'url',
        };
      }
    }
  }

  throw new Error('Could not find coordinates for that input. Paste a Google Maps link or "lat, lng".');
}

/**
 * Compute a real-world meter-accurate WGS84 quad [TL, TR, BR, BL] centered
 * on the resolved Google Maps pin.
 */
export function computeAutoGeoCorners(
  center: [number, number],
  widthMeters: number,
  heightMeters: number,
  rotationDeg = 0,
): GeoCorners {
  const [clng, clat] = center;
  const w = Math.max(widthMeters || 120, 20);
  const h = Math.max(heightMeters || 120, 20);
  const mPerLat = 110540;
  const mPerLng = 111320 * Math.cos((clat * Math.PI) / 180);
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const pts: Array<[number, number]> = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ];
  return pts.map(([mx, my]) => {
    const rx = mx * cos - my * sin;
    const ry = mx * sin + my * cos;
    return [+(clng + rx / mPerLng).toFixed(6), +(clat - ry / mPerLat).toFixed(6)];
  }) as GeoCorners;
}
