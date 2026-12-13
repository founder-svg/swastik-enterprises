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
};

export const clientProjects: ClientProject[] = [
  {
    slug: 'regal-commercial-plot',
    name: 'Regal Commercial Plot',
    category: 'Commercial land',
    location: 'Gandhidham · Kachchh · Gujarat',
    center: [70.1418956, 23.0670268],
    mapUrl: 'https://goo.gl/maps/NJFkK3CrmxMVHK296?g_st=aw',
    summary: 'Commercial plots on a 12 m internal road — tap any parcel for its size and availability. Green is available, amber is on hold, blue is reserved and red is sold.',
    highlights: ['13 commercial plots', '12 m internal road', 'Common plot', '218 m × 136 m site'],
    cadPreview: {
      asset: 'cad-previews/regal-commercial.svg',
      widthMeters: 218,
      heightMeters: 136,
      rotationDeg: 0,
      geoCorners: [
        [70.14083, 23.06764],
        [70.14296, 23.06764],
        [70.14296, 23.06641],
        [70.14083, 23.06641],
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
    category: 'Residential project',
    location: 'Shinay · Gujarat 370205',
    // Centre/rotation calibrated against satellite boundary & Mathak-Shinay Road frontage.
    center: [70.06204, 23.0338],
    mapUrl: 'https://maps.app.goo.gl/SgA8YapWSJEx1bpw8?g_st=awb',
    summary: 'View the Riva Residency location, nearby places, and the supplied project document.',
    cadPreview: {
      asset: 'cad-previews/riva-residency.svg',
      widthMeters: 82,
      heightMeters: 168,
      rotationDeg: -20,
      // Calibrated 2026-12-14 against satellite compound walls north of Mathak-Shinay Road:
      geoCorners: [
        [70.06138, 23.03438],
        [70.06214, 23.03465],
        [70.06269, 23.03322],
        [70.06193, 23.03295],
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
    location: 'Mathak · Anjar · Gujarat 370205',
    // Centre/rotation calibrated against the paved main road & graded road grid on satellite.
    center: [70.03659, 22.99736],
    mapUrl: 'https://maps.app.goo.gl/jSno6y2aDHE5g52C8?g_st=awb',
    summary: 'A countryside villa retreat designed around community, leisure, and open space.',
    highlights: ['157 villas', '36 amenities', '6 villa types', '1 hotel'],
    cadPreview: {
      asset: 'cad-previews/riva-farms.svg',
      widthMeters: 285,
      heightMeters: 490,
      rotationDeg: -10,
      // Calibrated 2026-12-14 against satellite compound walls, gate & spine road:
      geoCorners: [
        [70.03472, 22.99938],
        [70.03765, 22.99985],
        [70.03845, 22.99535],
        [70.03555, 22.99485],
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
export const DEFAULT_PROJECT_SLUG = 'riva-residency';

export const findClientProject = (slug?: string) =>
  clientProjects.find((project) => project.slug === slug);
