import { clientProjects } from '../lib/clientProjects';

// ---------------------------------------------------------------------------
// Storage keys
// ---------------------------------------------------------------------------
const LEADS_KEY = 'swastik_admin_leads_v1';
const MEDIA_KEY = 'swastik_admin_media_v1';
const DISPATCH_KEY = 'swastik_admin_dispatches_v1';
const ACTIVITY_KEY = 'swastik_admin_activity_v1';
const LAYOUT_KEY = 'swastik_admin_layouts_v1';

// ---------------------------------------------------------------------------
// Leads
// ---------------------------------------------------------------------------
export type LeadStatus = 'new' | 'contacted' | 'visit' | 'negotiation' | 'won' | 'lost';

export type Lead = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  projectSlug: string;
  projectName: string;
  plot?: string;
  type: string;
  status: LeadStatus;
  note?: string;
  createdAt: string;
  updatedAt: string;
};

export const LEAD_STATUS_ORDER: LeadStatus[] = ['new', 'contacted', 'visit', 'negotiation', 'won', 'lost'];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  visit: 'Site Visit',
  negotiation: 'Negotiation',
  won: 'Booked',
  lost: 'Lost',
};

export const LEAD_STATUS_TONE: Record<LeadStatus, 'available' | 'reserved' | 'hold' | 'sold'> = {
  new: 'available',
  contacted: 'reserved',
  visit: 'hold',
  negotiation: 'hold',
  won: 'available',
  lost: 'sold',
};

export const LEAD_TYPE_OPTIONS = [
  'WhatsApp enquiry',
  'Website enquiry',
  'Call back',
  'Site visit',
  'Walk-in',
  'Referral',
];

export const projectDisplayName = (slug: string) =>
  clientProjects.find((project) => project.slug === slug)?.name ?? slug.replaceAll('-', ' ');

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

const seedLeads: Lead[] = [
  {
    id: 'L-1001',
    name: 'Rahul Mehta',
    phone: '+91 98250 11234',
    projectSlug: 'riva-residency',
    projectName: 'Riva Residency',
    plot: 'RI-012',
    type: 'WhatsApp enquiry',
    status: 'new',
    note: 'Asked for pricing and a weekend site visit.',
    createdAt: hoursAgo(2),
    updatedAt: hoursAgo(2),
  },
  {
    id: 'L-1002',
    name: 'Priya Shah',
    phone: '+91 97690 27781',
    projectSlug: 'riva-farms',
    projectName: 'Riva Farms',
    plot: 'RF-003',
    type: 'Call back',
    status: 'contacted',
    note: 'Interested in a farm-villa corner plot.',
    createdAt: hoursAgo(6),
    updatedAt: hoursAgo(3),
  },
  {
    id: 'L-1003',
    name: 'Amit Patel',
    phone: '+91 99040 44410',
    projectSlug: 'regal-commercial-plot',
    projectName: 'Regal Commercial Plot',
    plot: 'RP-001',
    type: 'Site visit',
    status: 'visit',
    note: 'Wants commercial frontage and road-width details.',
    createdAt: hoursAgo(28),
    updatedAt: hoursAgo(18),
  },
  {
    id: 'L-1004',
    name: 'Nilesh Kumar',
    phone: '+91 95370 62209',
    projectSlug: 'riva-residency',
    projectName: 'Riva Residency',
    plot: 'RI-045',
    type: 'WhatsApp enquiry',
    status: 'won',
    note: 'Booked after the site visit. Documentation in progress.',
    createdAt: hoursAgo(72),
    updatedAt: hoursAgo(20),
  },
];

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked; the UI will still work for this session.
  }
}

export function loadLeads(): Lead[] {
  const stored = readJson<Lead[] | null>(LEADS_KEY, null);
  if (!stored || !Array.isArray(stored)) return [...seedLeads];
  return [...stored].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function saveLeads(leads: Lead[]) {
  writeJson(LEADS_KEY, leads);
}

export function addLead(input: Omit<Lead, 'id' | 'createdAt' | 'updatedAt'>): Lead {
  const now = new Date().toISOString();
  const lead: Lead = {
    ...input,
    id: `L-${Date.now().toString().slice(-6)}`,
    projectName: input.projectName || projectDisplayName(input.projectSlug),
    createdAt: now,
    updatedAt: now,
  };
  const leads = [lead, ...loadLeads()];
  saveLeads(leads);
  logActivity('lead', `New lead added — ${lead.name} (${lead.projectName}).`);
  return lead;
}

export function updateLeadStatus(id: string, status: LeadStatus): Lead | undefined {
  const leads = loadLeads();
  let updated: Lead | undefined;
  const next = leads.map((lead) => {
    if (lead.id !== id) return lead;
    updated = { ...lead, status, updatedAt: new Date().toISOString() };
    return updated;
  });
  saveLeads(next);
  if (updated) {
    logActivity('lead', `${updated.name} moved to ${LEAD_STATUS_LABELS[status]}.`);
  }
  return updated;
}

export function deleteLead(id: string): Lead | undefined {
  const leads = loadLeads();
  const removed = leads.find((lead) => lead.id === id);
  if (!removed) return undefined;
  saveLeads(leads.filter((lead) => lead.id !== id));
  logActivity('lead', `Lead removed — ${removed.name}.`);
  return removed;
}

export function leadStats(leads: Lead[]) {
  const byStatus = LEAD_STATUS_ORDER.reduce(
    (acc, status) => ({ ...acc, [status]: leads.filter((lead) => lead.status === status).length }),
    {} as Record<LeadStatus, number>,
  );
  const open = leads.filter((lead) => lead.status !== 'won' && lead.status !== 'lost').length;
  return { total: leads.length, open, won: byStatus.won, lost: byStatus.lost, byStatus };
}

// ---------------------------------------------------------------------------
// Media studio
// ---------------------------------------------------------------------------
export type MediaType = 'photo' | 'video' | 'layout';

export type MediaItem = {
  id: string;
  title: string;
  mediaType: MediaType;
  projectSlug: string;
  url: string;
  description: string;
  createdAt: string;
};

export const MEDIA_TYPE_LABELS: Record<MediaType, string> = {
  photo: 'Site photo',
  video: 'Drone / walkthrough video',
  layout: 'Layout / blueprint',
};

const seedMedia: MediaItem[] = [
  {
    id: 'media-riva-farms-layout',
    title: 'Riva Farms master layout',
    mediaType: 'layout',
    projectSlug: 'riva-farms',
    url: 'cad-previews/riva-farms.svg',
    description:
      'Approved farm-villa master layout showing the 109-villa parcel grid, internal avenue network, and open-space belts.',
    createdAt: hoursAgo(96),
  },
  {
    id: 'media-riva-residency-layout',
    title: 'Riva Residency layout drawing',
    mediaType: 'layout',
    projectSlug: 'riva-residency',
    url: 'cad-previews/riva-residency.svg',
    description:
      'Residential plot layout with 60 parcels, corner-plot frontages, and the main Mathak–Shinay Road approach.',
    createdAt: hoursAgo(120),
  },
  {
    id: 'media-regal-layout',
    title: 'Regal Commercial Plot boundary plan',
    mediaType: 'layout',
    projectSlug: 'regal-commercial-plot',
    url: 'cad-previews/regal-commercial.svg',
    description:
      'Commercial plot boundary plan with main-road frontage, approved access point, and surrounding amenity context.',
    createdAt: hoursAgo(150),
  },
];

export function loadMedia(): MediaItem[] {
  const stored = readJson<MediaItem[] | null>(MEDIA_KEY, null);
  if (!stored || !Array.isArray(stored)) return [...seedMedia];
  return [...stored].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function saveMedia(items: MediaItem[]) {
  writeJson(MEDIA_KEY, items);
}

export function addMedia(input: Omit<MediaItem, 'id' | 'createdAt'>): MediaItem {
  const item: MediaItem = {
    ...input,
    id: `media-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  saveMedia([item, ...loadMedia()]);
  logActivity('media', `Published "${item.title}" to the media studio.`);
  return item;
}

export function deleteMedia(id: string): MediaItem | undefined {
  const items = loadMedia();
  const removed = items.find((item) => item.id === id);
  if (!removed) return undefined;
  saveMedia(items.filter((item) => item.id !== id));
  logActivity('media', `Removed "${removed.title}" from the media studio.`);
  return removed;
}

// ---------------------------------------------------------------------------
// WhatsApp dispatches
// ---------------------------------------------------------------------------
export type Dispatch = {
  id: string;
  leadId?: string;
  clientName: string;
  phone: string;
  projectName: string;
  message: string;
  createdAt: string;
};

const seedDispatches: Dispatch[] = [
  {
    id: 'dispatch-1001',
    leadId: 'L-1001',
    clientName: 'Rahul Mehta',
    phone: '+91 98250 11234',
    projectName: 'Riva Residency',
    message: 'Hi Rahul, sharing the latest availability and pricing for Riva Residency. Would you like a site visit this weekend?',
    createdAt: hoursAgo(2),
  },
  {
    id: 'dispatch-1002',
    leadId: 'L-1002',
    clientName: 'Priya Shah',
    phone: '+91 97690 27781',
    projectName: 'Riva Farms',
    message: 'Hi Priya, we have a corner farm-villa plot available at Riva Farms. I can share the layout and payment plan.',
    createdAt: hoursAgo(5),
  },
];

export function loadDispatches(): Dispatch[] {
  const stored = readJson<Dispatch[] | null>(DISPATCH_KEY, null);
  if (!stored || !Array.isArray(stored)) return [...seedDispatches];
  return [...stored].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function saveDispatches(dispatches: Dispatch[]) {
  writeJson(DISPATCH_KEY, dispatches);
}

export function logDispatch(input: Omit<Dispatch, 'id' | 'createdAt'>): Dispatch {
  const dispatch: Dispatch = {
    ...input,
    id: `dispatch-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  saveDispatches([dispatch, ...loadDispatches()]);
  logActivity('dispatch', `WhatsApp message queued for ${dispatch.clientName}.`);
  return dispatch;
}

export function deleteDispatch(id: string): Dispatch | undefined {
  const dispatches = loadDispatches();
  const removed = dispatches.find((dispatch) => dispatch.id === id);
  if (!removed) return undefined;
  saveDispatches(dispatches.filter((dispatch) => dispatch.id !== id));
  return removed;
}

export function dispatchStats(dispatches: Dispatch[]) {
  const today = new Date().toDateString();
  const sentToday = dispatches.filter((dispatch) => new Date(dispatch.createdAt).toDateString() === today).length;
  const uniqueRecipients = new Set(dispatches.map((dispatch) => normalizePhone(dispatch.phone))).size;
  return { total: dispatches.length, sentToday, uniqueRecipients };
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return digits;
}

export function whatsappLink(phone: string, message: string): string {
  return `https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(message)}`;
}

// ---------------------------------------------------------------------------
// Layout metadata
// ---------------------------------------------------------------------------
export type LayoutMeta = {
  projectSlug: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  rera: string;
  notes: string;
  googleMapsUrl?: string;
  status: 'published' | 'draft';
  previewUrl?: string;
  updatedAt: string;
};

export function loadLayoutMeta(): Record<string, LayoutMeta> {
  return readJson<Record<string, LayoutMeta>>(LAYOUT_KEY, {});
}

export function getLayoutMeta(projectSlug: string): LayoutMeta | undefined {
  return loadLayoutMeta()[projectSlug];
}

export function saveLayoutMeta(meta: Omit<LayoutMeta, 'updatedAt'>): LayoutMeta {
  const record: LayoutMeta = { ...meta, updatedAt: new Date().toISOString() };
  const all = loadLayoutMeta();
  all[meta.projectSlug] = record;
  writeJson(LAYOUT_KEY, all);
  logActivity(
    'project',
    `${record.status === 'published' ? 'Published' : 'Saved draft'} layout for ${projectDisplayName(record.projectSlug)}.`,
  );
  return record;
}

// ---------------------------------------------------------------------------
// Activity feed
// ---------------------------------------------------------------------------
export type ActivityKind = 'project' | 'plot' | 'lead' | 'media' | 'dispatch' | 'system';

export type ActivityEvent = {
  id: string;
  kind: ActivityKind;
  message: string;
  at: string;
};

const seedActivity: ActivityEvent[] = [
  {
    id: 'activity-welcome',
    kind: 'system',
    message: 'Workspace ready — project layouts, lead pipeline, and inventory are connected.',
    at: hoursAgo(1),
  },
];

export function loadActivity(): ActivityEvent[] {
  const stored = readJson<ActivityEvent[] | null>(ACTIVITY_KEY, null);
  if (!stored || !Array.isArray(stored)) return [...seedActivity];
  return [...stored].sort((a, b) => b.at.localeCompare(a.at));
}

export function logActivity(kind: ActivityKind, message: string) {
  const event: ActivityEvent = {
    id: `activity-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    message,
    at: new Date().toISOString(),
  };
  const next = [event, ...loadActivity()].slice(0, 60);
  writeJson(ACTIVITY_KEY, next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('swastik-admin-activity', { detail: event }));
  }
}

export function clearActivity() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(ACTIVITY_KEY);
}

// ---------------------------------------------------------------------------
// Workspace data export / reset
// ---------------------------------------------------------------------------
export const WORKSPACE_STORAGE_KEYS = [
  LEADS_KEY,
  MEDIA_KEY,
  DISPATCH_KEY,
  ACTIVITY_KEY,
  LAYOUT_KEY,
  'swastik_admin_plot_status_v1',
  'swastik_customer_profile_v1',
  'swastik_customer_documents_v1',
  'swastik_customer_requests_v1',
];

export function exportWorkspaceData() {
  return {
    exportedAt: new Date().toISOString(),
    leads: loadLeads(),
    media: loadMedia(),
    dispatches: loadDispatches(),
    activity: loadActivity(),
    layouts: loadLayoutMeta(),
    plotStatuses: readJson<Record<string, string>>('swastik_admin_plot_status_v1', {}),
    customer: {
      profile: readJson<Record<string, unknown> | null>('swastik_customer_profile_v1', null),
      documents: readJson<unknown[]>('swastik_customer_documents_v1', []),
      requests: readJson<unknown[]>('swastik_customer_requests_v1', []),
    },
  };
}

export function resetWorkspaceData() {
  if (typeof window === 'undefined') return;
  for (const key of WORKSPACE_STORAGE_KEYS) window.localStorage.removeItem(key);
}
