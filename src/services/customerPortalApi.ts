import { clientProjects } from '../lib/clientProjects';
import { applyPlotStatusOverrides } from '../lib/plotStatusOverrides';
import plotDataJson from '../lib/plotData.json';
import type { SvgProjectPlotData } from '../components/viewer3d/plotGeometry';

// ---------------------------------------------------------------------------
// Customer Portal Types
// ---------------------------------------------------------------------------
export type CustomerRole = 'customer';

export interface CustomerSession {
  token: string;
  role: CustomerRole;
  customerId: string;
  fullName: string;
  email: string;
  phone: string;
  loginMethod: 'password' | 'otp' | 'magic-link';
  loggedInAt: string;
}

export interface OwnedPlot {
  id: string;
  projectSlug: string;
  projectName: string;
  plotId: string;
  plotLabel: string;
  areaSqYds: number;
  areaSqFt: number;
  facing: string;
  dimensions: string;
  possessionStatus: 'Registered' | 'Allotted' | 'Booked' | 'Possession Ready';
  registryNumber: string;
  acquiredDate: string;
  totalValue: number;
  amountPaid: number;
  nextDueDate: string | null;
  nextDueAmount: number;
}

export interface InstallmentMilestone {
  id: string;
  order: number;
  title: string;
  stage: 'Booking Token' | 'Down Payment' | 'Development Linked' | 'Final Registry';
  projectSlug: string;
  plotId: string;
  dueDate: string;
  amount: number;
  status: 'Paid' | 'Due Soon' | 'Upcoming';
  paidDate?: string;
}

export interface PaymentTransaction {
  id: string;
  date: string;
  receiptNo: string;
  projectSlug: string;
  projectName: string;
  plotId: string;
  milestoneTitle: string;
  mode: 'NEFT' | 'RTGS' | 'Cheque' | 'UPI';
  utrOrRef: string;
  amount: number;
  status: 'Verified' | 'Pending';
  proofFileName?: string;
}

export type DocumentCategory =
  | 'Allotment Letter'
  | 'Agreement to Sale / Sale Deed'
  | 'Approved Layout / CAD Plot Map'
  | 'NOC & Tax Receipts'
  | 'Uploaded KYC (Aadhaar / PAN)';

export interface PortalDocument {
  id: string;
  title: string;
  category: DocumentCategory;
  projectSlug?: string;
  projectName?: string;
  plotId?: string;
  uploadedAt: string;
  fileSize: string;
  format: 'PDF' | 'SVG' | 'IMAGE';
  verified: boolean;
  previewUrl?: string;
  referenceCode: string;
}

export interface SiteVisitRequest {
  id: string;
  projectSlug: string;
  projectName: string;
  plotId: string;
  visitType: 'On-Site Visit' | 'Video Walkthrough';
  preferredDate: string;
  timeSlot: string;
  notes?: string;
  status: 'Confirmed' | 'Requested' | 'Completed';
  managerName: string;
  managerPhone: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  subject: string;
  category: 'Documentation' | 'Boundary Demarcation' | 'Maintenance' | 'Resale / Transfer';
  projectSlug: string;
  plotId: string;
  priority: 'Normal' | 'High';
  description: string;
  status: 'Open' | 'In Progress' | 'Resolved';
  createdAt: string;
  updatedAt: string;
  latestNote?: string;
}

export interface CustomerDashboardPayload {
  customer: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    address: string;
    kycStatus: 'Verified' | 'Partial' | 'Pending';
    managerName: string;
    managerPhone: string;
    managerEmail: string;
  };
  plots: OwnedPlot[];
  milestones: InstallmentMilestone[];
  transactions: PaymentTransaction[];
  documents: PortalDocument[];
  siteVisits: SiteVisitRequest[];
  tickets: SupportTicket[];
}

// ---------------------------------------------------------------------------
// Storage keys (kept strictly separate from swastik_admin_auth_v1)
// ---------------------------------------------------------------------------
const SESSION_KEY = 'swastik_customer_auth_v1';
const DASHBOARD_STATE_KEY = 'swastik_customer_portal_state_v1';
const ACCESS_REQUESTS_KEY = 'swastik_customer_access_requests_v1';

const inDaysIso = (daysFromNow: number): string => {
  const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
};

// ---------------------------------------------------------------------------
// Seed realistic fallback data for Riva Farms & Riva Residency
// ---------------------------------------------------------------------------
const buildDefaultPayload = (): CustomerDashboardPayload => ({
  customer: {
    id: 'CUST-SWK-2045',
    fullName: 'Nilesh Kumar',
    email: 'nilesh@kumarestates.in',
    phone: '+91 95370 62209',
    address: 'Plot 14, Sector 8, Gandhidham, Kachchh, Gujarat 370201',
    kycStatus: 'Partial',
    managerName: 'Aarav Jadeja · Swastik Relationship Desk',
    managerPhone: '+91 98250 11234',
    managerEmail: 'care@swastiklands.online',
  },
  plots: [
    {
      id: 'owned-rf-014',
      projectSlug: 'riva-farms',
      projectName: 'Riva Farms',
      plotId: 'RF-014',
      plotLabel: 'Riva Farms - Plot #14',
      areaSqYds: 498,
      areaSqFt: 4482,
      facing: 'East Facing · Avenue Plot',
      dimensions: '22.50 m × 18.50 m (73\'10" × 60\'8")',
      possessionStatus: 'Allotted',
      registryNumber: 'FARMS-AL-2026-014',
      acquiredDate: '2026-02-10',
      totalValue: 4850000,
      amountPaid: 3395000,
      nextDueDate: inDaysIso(9),
      nextDueAmount: 727500,
    },
    {
      id: 'owned-ri-045',
      projectSlug: 'riva-residency',
      projectName: 'Riva Residency',
      plotId: 'RI-045',
      plotLabel: 'Riva Residency - Plot #45',
      areaSqYds: 116,
      areaSqFt: 1044,
      facing: 'North-West · 9.00m Road',
      dimensions: '6.20 m × 14.50 m (20\'4" × 47\'7")',
      possessionStatus: 'Registered',
      registryNumber: '24/AA/RIVA/045',
      acquiredDate: '2025-11-24',
      totalValue: 2650000,
      amountPaid: 2650000,
      nextDueDate: null,
      nextDueAmount: 0,
    },
    {
      id: 'owned-ri-012',
      projectSlug: 'riva-residency',
      projectName: 'Riva Residency',
      plotId: 'RI-012',
      plotLabel: 'Riva Residency - Plot #12',
      areaSqYds: 116,
      areaSqFt: 1044,
      facing: 'East · Garden Proximity',
      dimensions: '6.20 m × 14.50 m (20\'4" × 47\'7")',
      possessionStatus: 'Booked',
      registryNumber: 'RIVA-BK-2026-012',
      acquiredDate: '2026-08-16',
      totalValue: 2790000,
      amountPaid: 1116000,
      nextDueDate: inDaysIso(28),
      nextDueAmount: 558000,
    },
  ],
  milestones: [
    {
      id: 'ms-1',
      order: 1,
      title: 'Booking Token · Riva Farms (RF-014)',
      stage: 'Booking Token',
      projectSlug: 'riva-farms',
      plotId: 'RF-014',
      dueDate: '2026-02-10',
      amount: 500000,
      status: 'Paid',
      paidDate: '2026-02-10',
    },
    {
      id: 'ms-2',
      order: 2,
      title: 'Down Payment (30%) · Riva Farms (RF-014)',
      stage: 'Down Payment',
      projectSlug: 'riva-farms',
      plotId: 'RF-014',
      dueDate: '2026-04-15',
      amount: 1455000,
      status: 'Paid',
      paidDate: '2026-04-12',
    },
    {
      id: 'ms-3',
      order: 3,
      title: '18m Spine Road & Club Development Linked (30%)',
      stage: 'Development Linked',
      projectSlug: 'riva-farms',
      plotId: 'RF-014',
      dueDate: '2026-08-20',
      amount: 1440000,
      status: 'Paid',
      paidDate: '2026-08-19',
    },
    {
      id: 'ms-4',
      order: 4,
      title: 'Boundary Demarcation & Utilities Linked (15%)',
      stage: 'Development Linked',
      projectSlug: 'riva-farms',
      plotId: 'RF-014',
      dueDate: inDaysIso(9),
      amount: 727500,
      status: 'Due Soon',
    },
    {
      id: 'ms-5',
      order: 5,
      title: 'Final Registry & Possession Handover (15%)',
      stage: 'Final Registry',
      projectSlug: 'riva-farms',
      plotId: 'RF-014',
      dueDate: inDaysIso(75),
      amount: 727500,
      status: 'Upcoming',
    },
  ],
  transactions: [
    {
      id: 'tx-101',
      date: '2026-08-19',
      receiptNo: 'SWK-RCP-260819',
      projectSlug: 'riva-farms',
      projectName: 'Riva Farms',
      plotId: 'RF-014',
      milestoneTitle: '18m Spine Road & Club Development Linked',
      mode: 'RTGS',
      utrOrRef: 'HDFCR5202608198821',
      amount: 1440000,
      status: 'Verified',
    },
    {
      id: 'tx-102',
      date: '2026-08-16',
      receiptNo: 'SWK-RCP-260816',
      projectSlug: 'riva-residency',
      projectName: 'Riva Residency',
      plotId: 'RI-012',
      milestoneTitle: 'Booking Token + Allotment Tranche',
      mode: 'NEFT',
      utrOrRef: 'ICICN202608164419',
      amount: 1116000,
      status: 'Verified',
    },
    {
      id: 'tx-103',
      date: '2026-04-12',
      receiptNo: 'SWK-RCP-260412',
      projectSlug: 'riva-farms',
      projectName: 'Riva Farms',
      plotId: 'RF-014',
      milestoneTitle: 'Down Payment (30%)',
      mode: 'RTGS',
      utrOrRef: 'HDFCR5202604121902',
      amount: 1455000,
      status: 'Verified',
    },
    {
      id: 'tx-104',
      date: '2026-02-10',
      receiptNo: 'SWK-RCP-260210',
      projectSlug: 'riva-farms',
      projectName: 'Riva Farms',
      plotId: 'RF-014',
      milestoneTitle: 'Booking Token',
      mode: 'UPI',
      utrOrRef: 'UPI604182910334',
      amount: 500000,
      status: 'Verified',
    },
    {
      id: 'tx-105',
      date: '2025-11-24',
      receiptNo: 'SWK-RCP-251124',
      projectSlug: 'riva-residency',
      projectName: 'Riva Residency',
      plotId: 'RI-045',
      milestoneTitle: 'Full Settlement & Sale Deed',
      mode: 'Cheque',
      utrOrRef: 'CHQ-008412-SBI',
      amount: 2650000,
      status: 'Verified',
    },
  ],
  documents: [
    {
      id: 'doc-allot-rf14',
      title: 'Allotment Letter — Riva Farms Plot RF-014',
      category: 'Allotment Letter',
      projectSlug: 'riva-farms',
      projectName: 'Riva Farms',
      plotId: 'RF-014',
      uploadedAt: '2026-02-14',
      fileSize: '420 KB',
      format: 'PDF',
      verified: true,
      referenceCode: 'FARMS-AL-2026-014',
    },
    {
      id: 'doc-deed-ri45',
      title: 'Registered Sale Deed — Riva Residency Plot RI-045',
      category: 'Agreement to Sale / Sale Deed',
      projectSlug: 'riva-residency',
      projectName: 'Riva Residency',
      plotId: 'RI-045',
      uploadedAt: '2025-11-28',
      fileSize: '1.8 MB',
      format: 'PDF',
      verified: true,
      referenceCode: '24/AA/RIVA/045',
    },
    {
      id: 'doc-cad-rf14',
      title: 'Approved Layout & CAD Plot Map — Riva Farms (RF-014)',
      category: 'Approved Layout / CAD Plot Map',
      projectSlug: 'riva-farms',
      projectName: 'Riva Farms',
      plotId: 'RF-014',
      uploadedAt: '2026-02-15',
      fileSize: '640 KB',
      format: 'SVG',
      verified: true,
      previewUrl: `${import.meta.env.BASE_URL}cad-previews/riva-farms.svg`,
      referenceCode: 'FINAL-R3-SURVEY-210',
    },
    {
      id: 'doc-cad-ri45',
      title: 'Approved Layout & CAD Plot Map — Riva Residency (RI-045)',
      category: 'Approved Layout / CAD Plot Map',
      projectSlug: 'riva-residency',
      projectName: 'Riva Residency',
      plotId: 'RI-045',
      uploadedAt: '2025-11-24',
      fileSize: '510 KB',
      format: 'SVG',
      verified: true,
      previewUrl: `${import.meta.env.BASE_URL}cad-previews/riva-residency.svg`,
      referenceCode: 'SURVEY-299-SHINAY',
    },
    {
      id: 'doc-noc-ri45',
      title: 'GDA No Objection Certificate (NOC) & Property Tax Receipt',
      category: 'NOC & Tax Receipts',
      projectSlug: 'riva-residency',
      projectName: 'Riva Residency',
      plotId: 'RI-045',
      uploadedAt: '2026-01-11',
      fileSize: '310 KB',
      format: 'PDF',
      verified: true,
      referenceCode: 'GDA-NOC-2026-883',
    },
    {
      id: 'doc-kyc-pan',
      title: 'PAN Card — Nilesh Kumar (Verified)',
      category: 'Uploaded KYC (Aadhaar / PAN)',
      uploadedAt: '2025-11-20',
      fileSize: '285 KB',
      format: 'IMAGE',
      verified: true,
      referenceCode: 'KYC-PAN-ABCPK1234F',
    },
  ],
  siteVisits: [
    {
      id: 'sv-1',
      projectSlug: 'riva-farms',
      projectName: 'Riva Farms',
      plotId: 'RF-014',
      visitType: 'On-Site Visit',
      preferredDate: inDaysIso(4),
      timeSlot: '11:00 AM – 12:30 PM',
      notes: 'Inspect corner boundary stone marking and clubhouse road progress.',
      status: 'Confirmed',
      managerName: 'Aarav Jadeja',
      managerPhone: '+91 98250 11234',
      createdAt: inDaysIso(-2),
    },
  ],
  tickets: [
    {
      id: 'TKT-408',
      subject: 'Boundary demarcation pegging confirmation for RF-014',
      category: 'Boundary Demarcation',
      projectSlug: 'riva-farms',
      plotId: 'RF-014',
      priority: 'Normal',
      description: 'Please confirm when the site engineer will complete stone pegging along the East avenue edge.',
      status: 'In Progress',
      createdAt: inDaysIso(-5),
      updatedAt: inDaysIso(-1),
      latestNote: 'Site surveyor scheduled for this Friday ahead of your site visit.',
    },
    {
      id: 'TKT-392',
      subject: 'Copy of Index-II & Tax Mutation for RI-045',
      category: 'Documentation',
      projectSlug: 'riva-residency',
      plotId: 'RI-045',
      priority: 'Normal',
      description: 'Requested digital copy of updated municipal tax receipt.',
      status: 'Resolved',
      createdAt: inDaysIso(-22),
      updatedAt: inDaysIso(-16),
      latestNote: 'Uploaded to your Document Vault under NOC & Tax Receipts.',
    },
  ],
});

// ---------------------------------------------------------------------------
// Storage helpers
// ---------------------------------------------------------------------------
function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota failures
  }
}

// ---------------------------------------------------------------------------
// Auth & Session Management (Strictly isolated from Admin auth)
// ---------------------------------------------------------------------------
export const getCustomerSession = (): CustomerSession | null => {
  const session = readStorage<CustomerSession | null>(SESSION_KEY, null);
  if (!session || session.role !== 'customer' || !session.token) return null;
  return session;
};

export const isCustomerAuthenticated = (): boolean => Boolean(getCustomerSession());

export const logoutCustomer = (): void => {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(SESSION_KEY);
};

async function tryApi<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const loginWithEmailPassword = async (
  email: string,
  password: string,
): Promise<{ ok: true; session: CustomerSession } | { ok: false; error: string }> => {
  const trimmedEmail = email.trim().toLowerCase();
  if (!trimmedEmail || !password.trim()) {
    return { ok: false, error: 'Please enter your registered email and password.' };
  }

  const remote = await tryApi<{ session?: CustomerSession; error?: string }>('/api/customer-portal/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: trimmedEmail, password }),
  });
  if (remote?.session) {
    writeStorage(SESSION_KEY, remote.session);
    return { ok: true, session: remote.session };
  }

  // Demo credential fallback (matches customer.ts & portal demo)
  const validDemo =
    (trimmedEmail === 'nilesh@kumarestates.in' && password === 'swastik@123') ||
    (trimmedEmail === 'buyer@swastiklands.online' && password === 'buyer@123');

  if (!validDemo) {
    return {
      ok: false,
      error: 'Invalid credentials. Try demo buyer: nilesh@kumarestates.in / swastik@123',
    };
  }

  const session: CustomerSession = {
    token: `cust-tok-${Date.now()}`,
    role: 'customer',
    customerId: 'CUST-SWK-2045',
    fullName: 'Nilesh Kumar',
    email: trimmedEmail,
    phone: '+91 95370 62209',
    loginMethod: 'password',
    loggedInAt: new Date().toISOString(),
  };
  writeStorage(SESSION_KEY, session);
  return { ok: true, session };
};

export const requestMobileOtpOrMagicLink = async (
  identifier: string,
  channel: 'otp' | 'magic-link',
): Promise<{ ok: true; demoHint: string }> => {
  await tryApi('/api/customer-portal/auth/request-otp', {
    method: 'POST',
    body: JSON.stringify({ identifier, channel }),
  });
  return {
    ok: true,
    demoHint: channel === 'otp' ? 'Demo OTP sent: use 482910' : 'Magic link ready — click Verify to sign in.',
  };
};

export const verifyMobileOtp = async (
  identifier: string,
  otpCode: string,
  channel: 'otp' | 'magic-link',
): Promise<{ ok: true; session: CustomerSession } | { ok: false; error: string }> => {
  const remote = await tryApi<{ session?: CustomerSession }>('/api/customer-portal/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ identifier, otpCode, channel }),
  });
  if (remote?.session) {
    writeStorage(SESSION_KEY, remote.session);
    return { ok: true, session: remote.session };
  }

  if (channel === 'otp' && otpCode.trim() !== '482910') {
    return { ok: false, error: 'Invalid OTP code. Use demo OTP 482910.' };
  }

  const session: CustomerSession = {
    token: `cust-otp-${Date.now()}`,
    role: 'customer',
    customerId: 'CUST-SWK-2045',
    fullName: 'Nilesh Kumar',
    email: identifier.includes('@') ? identifier.trim() : 'nilesh@kumarestates.in',
    phone: identifier.includes('@') ? '+91 95370 62209' : identifier.trim() || '+91 95370 62209',
    loginMethod: channel,
    loggedInAt: new Date().toISOString(),
  };
  writeStorage(SESSION_KEY, session);
  return { ok: true, session };
};

export const submitPortalAccessRequest = async (payload: {
  fullName: string;
  phone: string;
  email: string;
  projectSlug: string;
  plotNumber: string;
}): Promise<{ ok: true; requestId: string }> => {
  const remote = await tryApi<{ requestId?: string }>('/api/customer-portal/auth/access-request', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const requestId = remote?.requestId ?? `REQ-${Date.now().toString().slice(-5)}`;
  const existing = readStorage<unknown[]>(ACCESS_REQUESTS_KEY, []);
  writeStorage(ACCESS_REQUESTS_KEY, [{ ...payload, requestId, createdAt: new Date().toISOString() }, ...existing]);
  return { ok: true, requestId };
};

// ---------------------------------------------------------------------------
// Dashboard Data & Actions
// ---------------------------------------------------------------------------
export const fetchCustomerDashboard = async (): Promise<CustomerDashboardPayload> => {
  const remote = await tryApi<CustomerDashboardPayload>('/api/customer-portal/dashboard');
  if (remote && Array.isArray(remote.plots)) {
    writeStorage(DASHBOARD_STATE_KEY, remote);
    return remote;
  }
  const stored = readStorage<CustomerDashboardPayload | null>(DASHBOARD_STATE_KEY, null);
  if (stored) return stored;
  const fresh = buildDefaultPayload();
  writeStorage(DASHBOARD_STATE_KEY, fresh);
  return fresh;
};

export const submitPaymentProof = async (input: {
  projectSlug: string;
  plotId: string;
  milestoneTitle: string;
  mode: PaymentTransaction['mode'];
  utrOrRef: string;
  amount: number;
  proofFileName?: string;
}): Promise<PaymentTransaction> => {
  const projectName =
    clientProjects.find((p) => p.slug === input.projectSlug)?.name ?? input.projectSlug;
  const tx: PaymentTransaction = {
    id: `tx-${Date.now()}`,
    date: new Date().toISOString().slice(0, 10),
    receiptNo: `SWK-PND-${Date.now().toString().slice(-6)}`,
    projectSlug: input.projectSlug,
    projectName,
    plotId: input.plotId,
    milestoneTitle: input.milestoneTitle,
    mode: input.mode,
    utrOrRef: input.utrOrRef.trim(),
    amount: input.amount,
    status: 'Pending',
    proofFileName: input.proofFileName,
  };

  await tryApi('/api/customer-portal/payments/proof', {
    method: 'POST',
    body: JSON.stringify(tx),
  });

  const current = await fetchCustomerDashboard();
  const next: CustomerDashboardPayload = {
    ...current,
    transactions: [tx, ...current.transactions],
  };
  writeStorage(DASHBOARD_STATE_KEY, next);
  return tx;
};

export const uploadCustomerKycDocument = async (input: {
  title: string;
  fileName: string;
  fileSize: string;
  referenceCode: string;
  previewUrl?: string;
}): Promise<PortalDocument> => {
  const doc: PortalDocument = {
    id: `doc-kyc-${Date.now()}`,
    title: input.title,
    category: 'Uploaded KYC (Aadhaar / PAN)',
    uploadedAt: new Date().toISOString().slice(0, 10),
    fileSize: input.fileSize,
    format: input.fileName.toLowerCase().endsWith('.pdf') ? 'PDF' : 'IMAGE',
    verified: false,
    previewUrl: input.previewUrl,
    referenceCode: input.referenceCode,
  };

  await tryApi('/api/customer-portal/documents/kyc', {
    method: 'POST',
    body: JSON.stringify(doc),
  });

  const current = await fetchCustomerDashboard();
  const next: CustomerDashboardPayload = {
    ...current,
    documents: [doc, ...current.documents],
  };
  writeStorage(DASHBOARD_STATE_KEY, next);
  return doc;
};

export const bookCustomerSiteVisit = async (input: {
  projectSlug: string;
  plotId: string;
  visitType: SiteVisitRequest['visitType'];
  preferredDate: string;
  timeSlot: string;
  notes?: string;
}): Promise<SiteVisitRequest> => {
  const projectName =
    clientProjects.find((p) => p.slug === input.projectSlug)?.name ?? input.projectSlug;
  const visit: SiteVisitRequest = {
    id: `sv-${Date.now()}`,
    projectSlug: input.projectSlug,
    projectName,
    plotId: input.plotId,
    visitType: input.visitType,
    preferredDate: input.preferredDate,
    timeSlot: input.timeSlot,
    notes: input.notes?.trim() || undefined,
    status: 'Requested',
    managerName: 'Aarav Jadeja',
    managerPhone: '+91 98250 11234',
    createdAt: new Date().toISOString().slice(0, 10),
  };

  await tryApi('/api/customer-portal/visits', {
    method: 'POST',
    body: JSON.stringify(visit),
  });

  const current = await fetchCustomerDashboard();
  const next: CustomerDashboardPayload = {
    ...current,
    siteVisits: [visit, ...current.siteVisits],
  };
  writeStorage(DASHBOARD_STATE_KEY, next);
  return visit;
};

export const createCustomerTicket = async (input: {
  subject: string;
  category: SupportTicket['category'];
  projectSlug: string;
  plotId: string;
  priority: SupportTicket['priority'];
  description: string;
}): Promise<SupportTicket> => {
  const now = new Date().toISOString().slice(0, 10);
  const ticket: SupportTicket = {
    id: `TKT-${Math.floor(500 + Math.random() * 499)}`,
    subject: input.subject.trim(),
    category: input.category,
    projectSlug: input.projectSlug,
    plotId: input.plotId,
    priority: input.priority,
    description: input.description.trim(),
    status: 'Open',
    createdAt: now,
    updatedAt: now,
    latestNote: 'Ticket assigned to Swastik Relationship Desk.',
  };

  await tryApi('/api/customer-portal/tickets', {
    method: 'POST',
    body: JSON.stringify(ticket),
  });

  const current = await fetchCustomerDashboard();
  const next: CustomerDashboardPayload = {
    ...current,
    tickets: [ticket, ...current.tickets],
  };
  writeStorage(DASHBOARD_STATE_KEY, next);
  return ticket;
};

// ---------------------------------------------------------------------------
// Helpers for map integration & printable PDF receipts
// ---------------------------------------------------------------------------
const plotData = plotDataJson as unknown as Record<string, SvgProjectPlotData>;

export const getSvgPlotDataForProject = (projectSlug: string): SvgProjectPlotData | undefined => {
  const source = plotData[projectSlug];
  if (!source) return undefined;
  return {
    ...source,
    plots: applyPlotStatusOverrides(projectSlug, source.plots),
  };
};

export const formatInr = (amount: number): string =>
  `₹${Math.round(amount).toLocaleString('en-IN')}`;

export const daysUntilDate = (isoDate: string | null): number | null => {
  if (!isoDate) return null;
  const diffMs = new Date(`${isoDate}T00:00:00`).getTime() - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
};

export const downloadReceiptPdf = (tx: PaymentTransaction, customerName: string): void => {
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Payment Receipt ${tx.receiptNo}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; padding: 36px; max-width: 720px; margin: auto; }
  .head { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 24px; }
  .brand h1 { margin: 0; font-size: 20px; letter-spacing: 0.04em; }
  .brand p { margin: 4px 0 0; color: #475569; font-size: 12px; }
  .badge { display: inline-block; padding: 5px 10px; border-radius: 99px; font-size: 12px; font-weight: 700; background: ${tx.status === 'Verified' ? '#dcfce7' : '#fef3c7'}; color: ${tx.status === 'Verified' ? '#166534' : '#92400e'}; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
  th { color: #475569; width: 38%; }
  .total { font-size: 18px; font-weight: 800; color: #065f46; }
  .foot { margin-top: 32px; font-size: 11px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 12px; }
</style>
</head>
<body>
  <div class="head">
    <div class="brand">
      <h1>SWASTIK ENTERPRISES</h1>
      <p>swastiklands.online · Official Customer Payment Receipt</p>
    </div>
    <div style="text-align:right">
      <div style="font-size:12px;color:#475569;">Receipt No.</div>
      <strong>${tx.receiptNo}</strong><br/>
      <span class="badge">${tx.status}</span>
    </div>
  </div>
  <table>
    <tr><th>Buyer Name</th><td>${customerName}</td></tr>
    <tr><th>Project & Plot</th><td>${tx.projectName} · Plot ${tx.plotId}</td></tr>
    <tr><th>Payment Date</th><td>${tx.date}</td></tr>
    <tr><th>Milestone</th><td>${tx.milestoneTitle}</td></tr>
    <tr><th>Payment Mode</th><td>${tx.mode}</td></tr>
    <tr><th>UTR / Reference No.</th><td>${tx.utrOrRef}</td></tr>
    <tr><th>Amount Received</th><td class="total">${formatInr(tx.amount)}</td></tr>
  </table>
  <div class="foot">
    This is a system-generated digital receipt from Swastik Enterprises Customer Portal (swastiklands.online).
  </div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=820,height=680');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
};
