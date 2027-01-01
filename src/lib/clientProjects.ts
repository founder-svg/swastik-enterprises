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
    location: 'Bhadreshwar–Mathak Road · Anjar Taluka · Kachchh · Gujarat 370110',
    // Relocated from broken goo.gl link to client Google Maps pin (22.989659, 70.005974)
    // and pixel-aligned to the site boundary & hedgerows on Esri + Google Satellite.
    center: [70.006299, 22.991583],
    mapUrl: 'https://maps.app.goo.gl/2xTj7F6cb8roBjBp7?g_st=awb',
    summary: 'Premium commercial plots on a 12 m internal road off Bhadreshwar–Mathak Road, Anjar Taluka, Kachchh — tap any parcel to see its exact area (Sq.Ft / Sq.Yd / Acre / Katha / Bigha), length × width and live availability. Green is available, amber is on hold, blue is reserved and red is sold.',
    highlights: ['13 commercial plots', '12 m internal road', 'Common plot', '262 m × 136 m site', 'Areas in Sq.Yd · Sq.Ft · Acre'],
    cadPreview: {
      asset: 'cad-previews/regal-commercial.svg?v=20261227',
      widthMeters: 262,
      heightMeters: 136,
      rotationDeg: -14.5,
      geoCorners: [
        [70.004895, 22.991881],
        [70.007370, 22.992475],
        [70.007703, 22.991284],
        [70.005228, 22.990690],
      ],
    },
    nearbyFallback: [
      { id: 'regal-bhadreshwar-mathak-road', name: 'Bhadreshwar–Mathak Road', category: 'Highway', coordinates: [70.0079, 22.9891], distanceMeters: 321 },
      { id: 'regal-mathak-village', name: 'Mathak Village', category: 'Other', coordinates: [70.0255, 22.9950], distanceMeters: 2002 },
      { id: 'regal-riva-farms', name: 'Riva Farms, Mathak', category: 'Commercial', coordinates: [70.03622, 22.99672], distanceMeters: 3116 },
      { id: 'regal-atmiya-school', name: 'Atmiya Vidyapeeth School Gandhidham', category: 'School', coordinates: [70.0672302, 23.0296223], distanceMeters: 7535 },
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
    summary: 'A project by Anjani Developers featuring 60 planned 2 & 3 BHK bungalow plots (standard 14.79 × 6.55 m · 115.86 Sq.Yd) on 9.00 m internal roads with 1.50 m rear lanes, three Common Plots (702.89, 378.80 & 253.86 Sq.M), gym, multipurpose hall, landscape garden, entrance gate security, and direct connectivity to the 45 m Mathak–Shinay GDA DP Road.',
    highlights: ['60 bungalow plots', '2 & 3 BHK Bungalows', '9.00 m internal road', '1.50 m rear lanes', '3 Common Plots', '14.79 × 6.55 m · 115.86 Sq.Yd'],
    cadPreview: {
      asset: 'cad-previews/riva-residency.svg?v=20270102',
      widthMeters: 95,
      heightMeters: 131,
      rotationDeg: -21.8,
      geoCorners: [
        [70.061402, 23.034273],
        [70.062263, 23.034592],
        [70.062738, 23.033491],
        [70.061877, 23.033172],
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
