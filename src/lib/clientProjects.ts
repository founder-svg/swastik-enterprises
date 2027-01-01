import type { Coordinates, NearbyPlace } from './autoDetectArea';

export type ClientDocument = {
  id: string;
  title: string;
  fileName: string;
  format: 'PDF' | 'DWG';
  projectSlug?: string;
};

export type CadPreview = {
  asset: string;
  widthMeters: number;
  heightMeters: number;
  /** Clockwise rotation in degrees relative to true North. */
  rotationDeg?: number;
  /**
   * Calibrated WGS84 corner quad [TL, TR, BR, BL] pinned to the real compound
   * corners on satellite imagery (Super Admin 4-corner calibration).
   * When present this wins over the auto-fitted center/rotation rectangle.
   */
  geoCorners?: [Coordinates, Coordinates, Coordinates, Coordinates];
};

export type ClientProject = {
  slug: string;
  name: string;
  category: string;
  location: string;
  center: Coordinates;
  mapUrl: string;
  summary: string;
  highlights?: string[];
  nearbyFallback: NearbyPlace[];
  cadPreview?: CadPreview;
  /** When false, the project is kept safely in code/data but hidden from the public web (restore by setting true). */
  published?: boolean;
  /** Marks the single flagship project showcased across the site. */
  featured?: boolean;
};

export const clientProjects: ClientProject[] = [
  {
    slug: 'regal-commercial-plot',
    name: 'Regal Commercial Plot',
    category: 'Commercial land',
    published: true,
    featured: true,
    location: 'Gandhidham · Kachchh · Gujarat',
    center: [70.1418956, 23.0670268],
    mapUrl: 'https://goo.gl/maps/NJFkK3CrmxMVHK296?g_st=aw',
    summary: 'Premium commercial plots on a 12 m internal road near Gandhidham — tap any parcel to see its exact area (Sq.Ft / Sq.Yd / Acre / Katha / Bigha), length × width and live availability. Green is available, amber is on hold, blue is reserved and red is sold.',
    highlights: ['13 commercial plots', '12 m internal road', 'Common plot', '262 m × 136 m site', 'Areas in Sq.Yd · Sq.Ft · Acre'],
    cadPreview: {
      asset: 'cad-previews/regal-commercial.svg?v=20261227',
      widthMeters: 262,
      heightMeters: 136,
      rotationDeg: 4,
      geoCorners: [
        [70.14088, 23.06771],
        [70.14300, 23.06756],
        [70.14291, 23.06634],
        [70.14079, 23.06649],
      ],
    },
    nearbyFallback: [
      { id: 'regal-modern-school', name: 'Modern Preprimary School', category: 'School', coordinates: [70.1367429, 23.0679475], distanceMeters: 537 },
      { id: 'regal-sanjeevani-hospital', name: "Sanjeevani Women's Hospital", category: 'Hospital', coordinates: [70.1346584, 23.0664326], distanceMeters: 743 },
      { id: 'regal-atlas-hospital', name: 'Atlas Hospital', category: 'Hospital', coordinates: [70.1320819, 23.0640292], distanceMeters: 1058 },
      { id: 'regal-savvy-school', name: 'SAVVY Juniors, Shaktinagar', category: 'School', coordinates: [70.1289333, 23.065501], distanceMeters: 1337 },
    ],
  },
  {
    slug: 'riva-residency',
    name: 'Riva Residency',
    category: '2 & 3 BHK Bungalows',
    published: true,
    location: 'Survey No. 299, B/h. BPC Petrol Pump, Shinay – Mathak Road, Gandhidham, Kutch 370205',
    // Exact pin resolved from client Google Maps link + aligned with Google Satellite compound axis.
    center: [70.062070, 23.033882],
    mapUrl: 'https://maps.app.goo.gl/pBXSX8J9eqwxhzySA?g_st=awb',
    summary: 'A project by Anjani Developers featuring 60 planned 2 & 3 BHK bungalow plots (116 Sq.Yd) on 9.00 m internal roads with gym, multipurpose hall, landscape garden, children play area, entrance gate security, and direct connectivity to the 45 m Mathak–Shinay GDA DP Road.',
    highlights: ['60 bungalow plots', '2 & 3 BHK Bungalows', '9.00 m internal road', 'Gym & Multipurpose Hall', 'Garden & Play Area', '116 Sq.Yd plots'],
    cadPreview: {
      asset: 'cad-previews/riva-residency.svg',
      widthMeters: 82,
      heightMeters: 168,
      rotationDeg: -21.8,
      geoCorners: [
        [70.06146, 23.03428],
        [70.06220, 23.03465],
        [70.06278, 23.03320],
        [70.06204, 23.03283],
      ],
    },
    nearbyFallback: [
      { id: 'residency-mathak-shinay-road', name: 'Mathak-Shinay Road', category: 'Highway', coordinates: [70.0626903, 23.0329594], distanceMeters: 97 },
      { id: 'residency-podar-school', name: 'Podar International School Gandhidham', category: 'School', coordinates: [70.0613125, 23.0372392], distanceMeters: 484 },
      { id: 'residency-atmiya-school', name: 'Atmiya Vidyapeeth School Gandhidham', category: 'School', coordinates: [70.0672302, 23.0296223], distanceMeters: 607 },
    ],
  },
  {
    slug: 'riva-farms',
    name: 'Riva Farms',
    category: 'Farm villas',
    published: false,
    location: 'Mathak · Anjar · Gujarat 370205',
    // Centre/rotation measured directly from Google Satellite z17 compound wall pixels.
    center: [70.03622, 22.99672],
    mapUrl: 'https://maps.app.goo.gl/jSno6y2aDHE5g52C8?g_st=awb',
    summary: 'A countryside villa retreat designed around community, leisure, and open space.',
    highlights: ['157 villas', '36 amenities', '6 villa types', '1 hotel'],
    cadPreview: {
      asset: 'cad-previews/riva-farms.svg',
      widthMeters: 185,
      heightMeters: 575,
      rotationDeg: -14.4,
      geoCorners: [
        [70.03466, 22.99926],
        [70.03653, 22.99965],
        [70.03755, 22.99412],
        [70.03616, 22.99387],
      ],
    },
    nearbyFallback: [
      { id: 'farms-mathak-shinay-road', name: 'Mathak-Shinay Road', category: 'Highway', coordinates: [70.0346023, 23.0000937], distanceMeters: 371 },
      { id: 'farms-atmiya-school', name: 'Atmiya Vidyapeeth School Gandhidham', category: 'School', coordinates: [70.0672302, 23.0296223], distanceMeters: 4817 },
    ],
  },
];

export const clientDocuments: ClientDocument[] = [
  {
    id: 'riva-farms-brochure',
    title: 'Riva Farms brochure',
    fileName: 'BROCHURE_RIVA_FARMS_NEW_V01.pdf',
    format: 'PDF',
    projectSlug: 'riva-farms',
  },
  {
    id: 'riva-residency-document',
    title: 'Riva Residency project document',
    fileName: 'Riva Residency.pdf',
    format: 'PDF',
    projectSlug: 'riva-residency',
  },
  {
    id: '248-model',
    title: '248 OP-2 model drawing',
    fileName: '248 op-2-Model.pdf',
    format: 'PDF',
  },
  {
    id: '210-212-drawing',
    title: '210–212 final subdivision drawing',
    fileName: '210-212 final sub 1-7-25.dwg',
    format: 'DWG',
  },
  {
    id: '248-drawing',
    title: '248 OP drawing',
    fileName: '248 op.dwg',
    format: 'DWG',
  },
  {
    id: '299-drawing',
    title: '299-2 subdivision drawing',
    fileName: '299-2 sub 17-3-22.dwg',
    format: 'DWG',
  },
];

export const documentsForProject = (slug: string) =>
  clientDocuments.filter((document) => document.projectSlug === slug);

/** Flagship project used whenever a viewer link does not include a slug. */
export const DEFAULT_PROJECT_SLUG = 'regal-commercial-plot';

/** Projects visible on the public website (unpublished ones stay in admin/data only). */
export const publishedProjects: ClientProject[] = clientProjects.filter((project) => project.published !== false);

export const findClientProject = (slug?: string) =>
  clientProjects.find((project) => project.slug === slug);

/** Public lookup: unpublished projects behave as if they don't exist on the web. */
export const findPublishedProject = (slug?: string) =>
  publishedProjects.find((project) => project.slug === slug);
