import { clientProjects } from '../lib/clientProjects';
import { logActivity, projectDisplayName } from './workspace';

// ---------------------------------------------------------------------------
// Customer workspace data (demo persistence, ready to swap for Supabase)
// ---------------------------------------------------------------------------
const PROFILE_KEY = 'swastik_customer_profile_v1';
const DOCUMENTS_KEY = 'swastik_customer_documents_v1';
const REQUESTS_KEY = 'swastik_customer_requests_v1';

export type CustomerProfile = {
  fullName: string;
  company: string;
  businessType: string;
  phone: string;
  email: string;
  gstin: string;
  address: string;
  memberSince: string;
  managerName: string;
  managerPhone: string;
  managerEmail: string;
};

export const defaultCustomerProfile: CustomerProfile = {
  fullName: 'Nilesh Kumar',
  company: 'Kumar Estate & Developers',
  businessType: 'Land development & estate advisory',
  phone: '+91 95370 62209',
  email: 'nilesh@kumarestates.in',
  gstin: '24ABCDE1234F1Z5',
  address: 'Plot 14, Sector 8, Gandhidham, Kachchh, Gujarat 370201',
  memberSince: '2023-04-18',
  managerName: 'Swastik Relationship Desk',
  managerPhone: '+91 98250 11234',
  managerEmail: 'care@swastiklands.online',
};

export type CustomerPlot = {
  projectSlug: string;
  plotId: string;
  ownership: 'Registered' | 'Booked' | 'Allotted';
  reference: string;
  acquired: string;
};

export const customerPlotKey = (projectSlug: string, plotId: string) => `${projectSlug}::${plotId}`;

export const CUSTOMER_PLOTS: CustomerPlot[] = [
  {
    projectSlug: 'riva-residency',
    plotId: 'RI-045',
    ownership: 'Registered',
    reference: '24/AA/RIVA/045',
    acquired: '2023-11-24',
  },
  {
    projectSlug: 'riva-residency',
    plotId: 'RI-012',
    ownership: 'Booked',
    reference: 'RIVA-BK-2024-012',
    acquired: '2024-02-16',
  },
  {
    projectSlug: 'riva-farms',
    plotId: 'RI-003',
    ownership: 'Allotted',
    reference: 'FARMS-AL-2024-003',
    acquired: '2024-07-08',
  },
];

export const projectNameFor = (slug: string) =>
  clientProjects.find((project) => project.slug === slug)?.name ?? projectDisplayName(slug);

// ---------------------------------------------------------------------------
// Storage helpers
// ---------------------------------------------------------------------------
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

function writeJson<T>(key: string, value: T): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------
export function loadCustomerProfile(): CustomerProfile {
  const stored = readJson<Partial<CustomerProfile> | null>(PROFILE_KEY, null);
  return { ...defaultCustomerProfile, ...(stored ?? {}) };
}

export function saveCustomerProfile(profile: CustomerProfile): boolean {
  const saved = writeJson(PROFILE_KEY, profile);
  if (saved) logActivity('system', `Customer profile updated for ${profile.company}.`);
  return saved;
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------
export type CustomerDocumentKind = 'allotment' | 'sale-deed' | 'payment' | 'layout' | 'tax' | 'other';

export const DOCUMENT_KIND_ORDER: CustomerDocumentKind[] = [
  'allotment',
  'sale-deed',
  'payment',
  'layout',
  'tax',
  'other',
];

export const DOCUMENT_KIND_LABELS: Record<CustomerDocumentKind, string> = {
  allotment: 'Allotment letter',
  'sale-deed': 'Sale deed',
  payment: 'Payment receipt',
  layout: 'Layout / plan',
  tax: 'Tax receipt',
  other: 'Other record',
};

export type CustomerDocument = {
  id: string;
  projectSlug: string;
  plotId: string;
  kind: CustomerDocumentKind;
  title: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  url: string;
  uploadedAt: string;
};

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
const daysAgo = (days: number) => hoursAgo(days * 24);

function demoDocument(title: string, subtitle: string, reference: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200">
    <rect width="900" height="1200" fill="#f5f1ed"/>
    <rect x="38" y="38" width="824" height="1124" fill="none" stroke="#d8d1cc" stroke-width="2"/>
    <text x="72" y="110" fill="#e3563b" font-family="Arial, sans-serif" font-size="22" letter-spacing="4">SWASTIK ENTERPRISES</text>
    <text x="72" y="170" fill="#282225" font-family="Georgia, serif" font-size="44">${title}</text>
    <text x="72" y="214" fill="#8f8985" font-family="Arial, sans-serif" font-size="18">${subtitle}</text>
    <rect x="72" y="260" width="756" height="1" fill="#d8d1cc"/>
    <text x="72" y="330" fill="#8f8985" font-family="Arial, sans-serif" font-size="15" letter-spacing="3">DOCUMENT REFERENCE</text>
    <text x="72" y="370" fill="#282225" font-family="Arial, sans-serif" font-size="28">${reference}</text>
    <text x="72" y="470" fill="#8f8985" font-family="Arial, sans-serif" font-size="15" letter-spacing="3">ISSUED FOR</text>
    <text x="72" y="510" fill="#282225" font-family="Arial, sans-serif" font-size="24">Nilesh Kumar · Kumar Estate &amp; Developers</text>
    <rect x="72" y="570" width="756" height="260" rx="12" fill="#efe9e3"/>
    <text x="104" y="620" fill="#282225" font-family="Arial, sans-serif" font-size="18">Demo document record</text>
    <text x="104" y="660" fill="#8f8985" font-family="Arial, sans-serif" font-size="15">This preview is generated for the demo workspace.</text>
    <text x="104" y="690" fill="#8f8985" font-family="Arial, sans-serif" font-size="15">Upload the signed document to replace it in your vault.</text>
    <text x="72" y="1090" fill="#8f8985" font-family="Arial, sans-serif" font-size="13">Swastik Enterprises · Gandhidham, Kachchh, Gujarat</text>
    <circle cx="760" cy="1070" r="42" fill="none" stroke="#a7d88b" stroke-width="3"/>
    <text x="760" y="1076" text-anchor="middle" fill="#6f8f57" font-family="Arial, sans-serif" font-size="12">VERIFIED</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const seedDocuments: CustomerDocument[] = [
  {
    id: 'doc-sale-deed-045',
    projectSlug: 'riva-residency',
    plotId: 'RI-045',
    kind: 'sale-deed',
    title: 'Registered sale deed — RI-045',
    fileName: 'sale-deed-ri-045.svg',
    fileSize: 186_400,
    fileType: 'image/svg+xml',
    url: demoDocument('Registered Sale Deed', 'Riva Residency · Plot RI-045', '24/AA/RIVA/045'),
    uploadedAt: daysAgo(140),
  },
  {
    id: 'doc-allotment-012',
    projectSlug: 'riva-residency',
    plotId: 'RI-012',
    kind: 'allotment',
    title: 'Allotment letter — RI-012',
    fileName: 'allotment-ri-012.svg',
    fileSize: 142_800,
    fileType: 'image/svg+xml',
    url: demoDocument('Allotment Letter', 'Riva Residency · Plot RI-012', 'RIVA-BK-2024-012'),
    uploadedAt: daysAgo(90),
  },
  {
    id: 'doc-receipt-003',
    projectSlug: 'riva-farms',
    plotId: 'RI-003',
    kind: 'payment',
    title: 'Booking payment receipt — RI-003',
    fileName: 'receipt-ri-003.svg',
    fileSize: 98_200,
    fileType: 'image/svg+xml',
    url: demoDocument('Payment Receipt', 'Riva Farms · Plot RI-003', 'FARMS-AL-2024-003'),
    uploadedAt: daysAgo(45),
  },
  {
    id: 'doc-layout-residency',
    projectSlug: 'riva-residency',
    plotId: 'RI-045',
    kind: 'layout',
    title: 'Riva Residency approved layout',
    fileName: 'riva-residency-layout.svg',
    fileSize: 97_734,
    fileType: 'image/svg+xml',
    url: 'cad-previews/riva-residency.svg',
    uploadedAt: daysAgo(150),
  },
  {
    id: 'doc-layout-farms',
    projectSlug: 'riva-farms',
    plotId: 'RI-003',
    kind: 'layout',
    title: 'Riva Farms master layout',
    fileName: 'riva-farms-layout.svg',
    fileSize: 162_411,
    fileType: 'image/svg+xml',
    url: 'cad-previews/riva-farms.svg',
    uploadedAt: daysAgo(120),
  },
];

export function loadCustomerDocuments(): CustomerDocument[] {
  const stored = readJson<CustomerDocument[] | null>(DOCUMENTS_KEY, null);
  if (!stored || !Array.isArray(stored)) return [...seedDocuments];
  return [...stored].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export function addCustomerDocument(
  input: Omit<CustomerDocument, 'id' | 'uploadedAt'>,
): CustomerDocument | null {
  const record: CustomerDocument = {
    ...input,
    id: `cust-doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    uploadedAt: new Date().toISOString(),
  };
  const saved = writeJson(DOCUMENTS_KEY, [record, ...loadCustomerDocuments()]);
  if (!saved) return null;
  logActivity(
    'media',
    `${record.title} uploaded for ${projectDisplayName(record.projectSlug)} plot ${record.plotId}.`,
  );
  return record;
}

export function deleteCustomerDocument(id: string): boolean {
  const documents = loadCustomerDocuments();
  const removed = documents.find((item) => item.id === id);
  if (!removed) return false;
  const saved = writeJson(
    DOCUMENTS_KEY,
    documents.filter((item) => item.id !== id),
  );
  if (saved) logActivity('media', `${removed.title} removed from the customer vault.`);
  return saved;
}

// ---------------------------------------------------------------------------
// Support requests
// ---------------------------------------------------------------------------
export type CustomerRequestKind = 'document' | 'site-visit' | 'callback' | 'other';

export const REQUEST_KIND_LABELS: Record<CustomerRequestKind, string> = {
  document: 'Document request',
  'site-visit': 'Site visit',
  callback: 'Call back',
  other: 'Other',
};

export type CustomerRequestStatus = 'open' | 'resolved';

export type CustomerRequest = {
  id: string;
  plotKey?: string;
  kind: CustomerRequestKind;
  message: string;
  status: CustomerRequestStatus;
  createdAt: string;
  updatedAt: string;
};

const seedRequests: CustomerRequest[] = [
  {
    id: 'req-1001',
    plotKey: customerPlotKey('riva-residency', 'RI-045'),
    kind: 'document',
    message: 'Please share the latest payment receipt for RI-045.',
    status: 'open',
    createdAt: hoursAgo(20),
    updatedAt: hoursAgo(20),
  },
  {
    id: 'req-1002',
    plotKey: customerPlotKey('riva-farms', 'RI-003'),
    kind: 'site-visit',
    message: 'Would like a site visit at Riva Farms this weekend.',
    status: 'open',
    createdAt: daysAgo(2),
    updatedAt: daysAgo(2),
  },
  {
    id: 'req-1003',
    kind: 'other',
    message: 'Updated the estate contact details for future correspondence.',
    status: 'resolved',
    createdAt: daysAgo(9),
    updatedAt: daysAgo(8),
  },
];

export function loadCustomerRequests(): CustomerRequest[] {
  const stored = readJson<CustomerRequest[] | null>(REQUESTS_KEY, null);
  if (!stored || !Array.isArray(stored)) return [...seedRequests];
  return [...stored].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addCustomerRequest(input: {
  kind: CustomerRequestKind;
  message: string;
  plotKey?: string;
}): CustomerRequest | null {
  const now = new Date().toISOString();
  const record: CustomerRequest = {
    ...input,
    id: `cust-req-${Date.now()}`,
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };
  const saved = writeJson(REQUESTS_KEY, [record, ...loadCustomerRequests()]);
  if (!saved) return null;
  logActivity('lead', `Customer request received — ${REQUEST_KIND_LABELS[record.kind]}.`);
  return record;
}

export function resolveCustomerRequest(id: string): boolean {
  const requests = loadCustomerRequests();
  const next = requests.map((request) =>
    request.id === id
      ? { ...request, status: 'resolved' as const, updatedAt: new Date().toISOString() }
      : request,
  );
  return writeJson(REQUESTS_KEY, next);
}

export function deleteCustomerRequest(id: string): boolean {
  return writeJson(
    REQUESTS_KEY,
    loadCustomerRequests().filter((request) => request.id !== id),
  );
}

export function openRequestCount(requests: CustomerRequest[]): number {
  return requests.filter((request) => request.status === 'open').length;
}
