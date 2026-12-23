export type Coordinates = [number, number];

export type NearbyPlace = {
  id: string;
  name: string;
  category: 'Temple' | 'School' | 'Hospital' | 'Highway' | 'Commercial' | 'Transit' | 'Other';
  coordinates: Coordinates;
  distanceMeters: number;
};

export type DetectedArea = {
  locality: string;
  village: string;
  taluka: string;
  district: string;
  state: string;
  displayName: string;
  places: NearbyPlace[];
  source: 'live' | 'fallback';
};

const fallback: DetectedArea = {
  locality: 'Kutch region',
  village: 'Gandhidham area',
  taluka: 'Gandhidham',
  district: 'Kachchh',
  state: 'Gujarat',
  displayName: 'Gandhidham · Kachchh · Gujarat',
  places: [],
  source: 'fallback',
};

export const createFallbackArea = (knownPlaces: NearbyPlace[] = []): DetectedArea => ({
  ...fallback,
  places: [...knownPlaces].sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 28),
});

const distanceBetween = (a: Coordinates, b: Coordinates) => {
  const earthRadius = 6371000;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const latDelta = toRadians(b[1] - a[1]);
  const lngDelta = toRadians(b[0] - a[0]);
  const latA = toRadians(a[1]);
  const latB = toRadians(b[1]);
  const haversine = Math.sin(latDelta / 2) ** 2 + Math.cos(latA) * Math.cos(latB) * Math.sin(lngDelta / 2) ** 2;
  return Math.round(earthRadius * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine)));
};

const categoryFor = (tags: Record<string, string>) => {
  if (tags.amenity === 'place_of_worship') return 'Temple' as const;
  if (tags.amenity === 'school' || tags.amenity === 'college' || tags.education) return 'School' as const;
  if (tags.amenity === 'hospital' || tags.healthcare) return 'Hospital' as const;
  if (tags.highway) return 'Highway' as const;
  if (tags.shop || tags.amenity === 'marketplace' || tags.tourism === 'mall') return 'Commercial' as const;
  if (tags.public_transport || tags.railway || tags.amenity === 'bus_station') return 'Transit' as const;
  return 'Other' as const;
};

const reverseGeocode = async ([lng, lat]: Coordinates, signal?: AbortSignal) => {
  const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) throw new Error(`Reverse geocoding failed: ${response.status}`);
  return response.json() as Promise<{ display_name?: string; address?: Record<string, string> }>;
};

const overpassNearby = async ([lng, lat]: Coordinates, signal?: AbortSignal) => {
  const query = `[out:json][timeout:20];(nwr(around:3000,${lat},${lng})[amenity~"place_of_worship|school|college|hospital|marketplace|bus_station"];nwr(around:3000,${lat},${lng})[highway];nwr(around:3000,${lat},${lng})[shop];nwr(around:3000,${lat},${lng})[railway];);out center tags;`;
  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: `data=${encodeURIComponent(query)}`,
    signal,
  });
  if (!response.ok) throw new Error(`Overpass failed: ${response.status}`);
  const data = await response.json() as { elements?: Array<{ id: number; type?: string; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }> };
  return (data.elements ?? []).flatMap((element) => {
    const tags = element.tags ?? {};
    const point = element.lat !== undefined && element.lon !== undefined ? [element.lon, element.lat] as Coordinates : element.center ? [element.center.lon, element.center.lat] as Coordinates : null;
    if (!point || !tags.name) return [];
    return [{ id: `${element.type ?? 'place'}-${element.id}`, name: tags.name, category: categoryFor(tags), coordinates: point, distanceMeters: distanceBetween([lng, lat], point) }];
  }).filter((place) => place.category !== 'Other').sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 28);
};

export async function autoDetectArea(center: Coordinates, signal?: AbortSignal, knownPlaces: NearbyPlace[] = []): Promise<DetectedArea> {
  const [geocode, places] = await Promise.allSettled([reverseGeocode(center, signal), overpassNearby(center, signal)]);
  const address = geocode.status === 'fulfilled' ? geocode.value.address ?? {} : {};
  const nearbyPlaces = places.status === 'fulfilled' ? places.value : [];
  for (const knownPlace of knownPlaces) {
    const alreadyIncluded = nearbyPlaces.some((place) =>
      place.name.trim().toLocaleLowerCase() === knownPlace.name.trim().toLocaleLowerCase()
      || distanceBetween(place.coordinates, knownPlace.coordinates) < 75
    );
    if (!alreadyIncluded) nearbyPlaces.push(knownPlace);
  }
  nearbyPlaces.sort((a, b) => a.distanceMeters - b.distanceMeters);
  const locality = address.city_district ?? address.suburb ?? address.neighbourhood ?? address.village ?? address.town ?? fallback.locality;
  const village = address.village ?? address.town ?? address.city ?? fallback.village;
  const taluka = address.county ?? address.municipality ?? fallback.taluka;
  const district = address.state_district ?? address.district ?? fallback.district;
  const state = address.state ?? fallback.state;
  return {
    locality,
    village,
    taluka,
    district,
    state,
    displayName: `${locality} · ${district} · ${state}`,
    places: nearbyPlaces.slice(0, 28),
    source: geocode.status === 'fulfilled' || places.status === 'fulfilled' ? 'live' : 'fallback',
  };
}

export const formatDistance = (meters: number) => meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`;
